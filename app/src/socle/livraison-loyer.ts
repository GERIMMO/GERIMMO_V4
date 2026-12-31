import "server-only";
import { actualiserApresPaiement } from "./suivi-plan";
import type { Pool, PoolClient } from "pg";
import { traiterUneLivraison } from "./evenements";

type Bail = { organisationId: string; bailId: string };

// Le calcul historique tient déjà compte des aides affectées et des congés.
// Le bail est verrouillé par le producteur pour les deux lectures.
export async function lireCouverture(db: PoolClient, bail: Bail) {
  const { rows } = await db.query<{ appel_id: string; du: string; couvert: string }>(
    `select e.appel_id, (100 * e.montant_du)::bigint as du,
            (100 * e.montant_couvert)::bigint as couvert
     from public.etat_loyers_bail_brut($1) e
     join public.appels_loyer a on a.id = e.appel_id
     where a.bail_id = $1 and a.organization_id = $2`,
    [bail.bailId, bail.organisationId],
  );
  return new Map(rows.map((r) => [r.appel_id, { du: Number(r.du), couvert: Number(r.couvert) }]));
}

export async function figerImputations(
  db: PoolClient,
  paiement: Bail & { montantCentimes: number; datePaiement: string },
  encaissementId: string,
  evenementId: string,
  avant: Awaited<ReturnType<typeof lireCouverture>>,
) {
  async function ajouter(appel: string | null, montant: number, reste: number | null) {
    await db.query(
      `insert into socle.imputations_loyer
       (organization_id, evenement_id, encaissement_id, bail_id, date_paiement, appel_id, montant_centimes, reste_centimes)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [paiement.organisationId, evenementId, encaissementId, paiement.bailId, paiement.datePaiement,
        appel, montant, reste],
    );
  }

  const apres = await lireCouverture(db, paiement);
  if (avant.size !== apres.size) throw new Error("Échéancier modifié durant le paiement.");
  let credit = paiement.montantCentimes;
  for (const [appel, { du, couvert }] of apres) {
    const initial = avant.get(appel);
    if (!initial || initial.du !== du || !Number.isSafeInteger(du) || !Number.isSafeInteger(couvert)
      || !Number.isSafeInteger(initial.couvert) || initial.couvert < 0 || couvert > du
      || couvert < initial.couvert || couvert - initial.couvert > credit) {
      throw new Error("Répartition incohérente.");
    }
    const part = couvert - initial.couvert;
    if (part > 0) {
      await ajouter(appel, part, du - couvert);
      credit -= part;
    }
  }
  if (credit > 0) await ajouter(null, credit, null);
}

// Une seule transaction pour les pièces de tous les mois de ce versement.
// Le solde courant a pu changer depuis. Utiliser celui figé à la saisie.
export function livrerLoyer(pool: Pool, organisationId: string) {
  return traiterUneLivraison(pool, organisationId, "01", "loyer.recu", async (db, fait) => {
    const { bail_id, encaissement_id } = fait.donnees;
    // Le formulaire historique a déjà produit ses pièces dans la transaction SQL.
    // Ne jamais lancer une seconde remise lors du passage dans la file de 01.
    const historique = await db.query(`select 1 from socle.sources_livre
      where organization_id=$1 and evenement_id=$2 and bail_id=$3 and encaissement_id=$4 and circuit_historique`,
      [organisationId, fait.id, bail_id, encaissement_id]);
    if (historique.rowCount) {
      await actualiserApresPaiement(db, { organisationId, bailId: bail_id });
      return;
    }
    const { rows: [controle] } = await db.query(
      `select p.montant * 100 = sum(i.montant_centimes) as complet,
              bool_and(i.bail_id = p.bail_id and i.encaissement_id = p.id
                and i.date_paiement = p.date_paiement
                and (i.appel_id is null or a.id is not null)) as references_valides
       from socle.imputations_loyer i
       join socle.evenements e on e.organization_id = i.organization_id and e.id = i.evenement_id
       join public.encaissements p on p.organization_id = e.organization_id and p.cle_envoi::text = e.cle
       left join public.appels_loyer a on a.organization_id = i.organization_id
         and a.id = i.appel_id and a.bail_id = i.bail_id
       where i.organization_id = $1 and i.evenement_id = $2 and p.bail_id = $3 and p.id = $4
       group by p.id`,
      [organisationId, fait.id, bail_id, encaissement_id],
    );
    if (!controle?.complet || !controle.references_valides) throw new Error("Versement à vérifier.");
    await actualiserApresPaiement(db,{ organisationId, bailId: bail_id });

    await db.query(
      `update socle.imputations_loyer set nature = case
         when appel_id is null then 'credit'
         when reste_centimes = 0 then 'quittance'
         else 'recu' end
       where organization_id = $1 and evenement_id = $2 and bail_id = $3
         and encaissement_id = $4 and nature is null`,
      [organisationId, fait.id, bail_id, encaissement_id],
    );
  });
}
