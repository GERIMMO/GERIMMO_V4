import "server-only";
import type { Pool, PoolClient } from "pg";
import { compteConnecte, verifierBail } from "./droits-bail";
import { dateCivile } from "@/domaines/01-location/calendrier";
import { figerImputations, lireCouverture } from "./livraison-loyer";

const modes = ["virement", "cheque", "especes", "prelevement", "autre"] as const;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export type CommandeEncaissement = {
  organisationId: string;
  bailId: string;
  cle: string;
  datePaiement: string;
  montantCentimes: number;
  mode: typeof modes[number];
};

export { compteConnecte, verifierBail };

// La clé historique empêche un doublon, y compris si deux sessions arrivent
// simultanément. Conserver les règles RLS sur l'encaissement lui-même.
async function enregistrer(db: PoolClient, compteId: string, c: CommandeEncaissement) {
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, true),
            set_config('request.jwt.claims', json_build_object('sub',$1::text,'role','authenticated')::text, true)`,
    [compteId],
  );
  await db.query("set local role authenticated");
  const valeurs = [c.organisationId, c.bailId, c.cle, c.montantCentimes, c.datePaiement, c.mode];
  const ajout = await db.query<{ id: string }>(
    `insert into public.encaissements (organization_id, bail_id, cle_envoi, montant, date_paiement, mode)
     values ($1,$2,$3,$4::numeric / 100,$5,$6)
     on conflict (organization_id, cle_envoi) where cle_envoi is not null do nothing
     returning id`, valeurs,
  );
  if (ajout.rows.length) return { id: ajout.rows[0].id, nouveau: true };

  const existant = await db.query<{ id: string }>(
    `select id from public.encaissements
     where organization_id = $1 and bail_id = $2 and cle_envoi = $3
       and montant = $4::numeric / 100 and date_paiement = $5 and mode = $6`, valeurs,
  );
  if (!existant.rows.length) throw new Error("Commande incompatible avec le paiement enregistré.");
  return { id: existant.rows[0].id, nouveau: false };
}

export async function enregistrerEncaissement(pool: Pool, commande: CommandeEncaissement) {
  const c = { ...commande };
  const compteId = await compteConnecte();
  const champs = ["organisationId", "bailId", "cle", "datePaiement", "montantCentimes", "mode"];
  if (Object.keys(c).some((champ) => !champs.includes(champ))
    || ![c.organisationId, c.bailId, c.cle].every((id) => typeof id === "string" && uuid.test(id))
    || !Number.isSafeInteger(c.montantCentimes) || c.montantCentimes <= 0 || !modes.includes(c.mode)) {
    throw new RangeError("Commande de paiement invalide.");
  }
  dateCivile(c.datePaiement);

  const db = await pool.connect();
  let detruire = false;
  try {
    await db.query("begin");
    await verifierBail(db, compteId, c);
    const avant = await lireCouverture(db, c);
    // Le serveur figera aussi les imputations et livrera 05 après validation.
    await db.query("set local socle.circuit_loyer = 'imputations'");
    const paiement = await enregistrer(db, compteId, c);
    // Seul le serveur peut écrire dans la file privée. Un ancien paiement
    // sans événement ne doit jamais être repris comme une nouvelle commande.
    await db.query("reset role");
    const donnees = { encaissement_id: paiement.id, bail_id: c.bailId };
    const resultat = await db.query<{ id: string }>(
      paiement.nouveau
        ? "select socle.emettre($1,'loyer.recu',$2,$3) as id"
        : `select id from socle.evenements where organization_id = $1 and type = 'loyer.recu'
             and cle = $2 and donnees = $3
             and exists (select 1 from socle.imputations_loyer i
               where i.organization_id=$1 and i.evenement_id=socle.evenements.id)`,
      [c.organisationId, c.cle, donnees],
    );
    if (!resultat.rows.length) throw new Error("Commande historique sans événement correspondant.");
    if (paiement.nouveau) {
      await figerImputations(db, c, paiement.id, resultat.rows[0].id, avant);
    }
    await db.query("commit");
    return { encaissementId: paiement.id, evenementId: resultat.rows[0].id };
  } catch (erreur) {
    await db.query("rollback").catch(() => { detruire = true; });
    throw erreur;
  } finally {
    db.release(detruire);
  }
}
