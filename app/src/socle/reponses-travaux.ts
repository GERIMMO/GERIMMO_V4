import "server-only";
import type { Pool, PoolClient } from "pg";
import { type ChoixTravaux, type EtatTravaux, delaiAtteint, verifierReponse } from "@/domaines/07-incidents/reponse-travaux";
import { compteConnecte } from "./droits-bail";
import { occupantsDuDossier } from "./invitations-travaux";
import { emettreFinValidee } from "./receptions-incidents";
import { verifierAccesIncident, type Dossier } from "./signalements";
import { dansTransaction } from "./transaction";

type Invitation = {
  id: string;
  occupant: string;
  reponse: "accord" | "reserves" | "tacite" | null;
  motif: string | null;
  echeance: Date;
};

// Même ordre de verrouillage pour le locataire et l’horloge. C’est le
// serveur qui date la réponse, une fois le dossier complètement verrouillé.
async function invitations(db: PoolClient, d: Dossier) {
  const { rows } = await db.query<Invitation>(
    `select r.compte_rendu_id id,r.occupant_id occupant,r.reponse,r.motif,r.echeance
     from socle.reponses_travaux r join socle.receptions_incidents s
       on s.organization_id=r.organization_id and s.evenement_id=r.compte_rendu_id
     where s.organization_id=$1 and s.incident_id=$2 and s.nature='compte_rendu'
     order by r.occupant_id for update of r`,[d.organisationId,d.incidentId]);
  if (!rows.length) return null;
  const comptes = await occupantsDuDossier(db,d);
  const memeGroupe = comptes.length === rows.length && rows.every((l,i) => l.occupant === comptes[i] && l.id === rows[0].id);
  const { rows: [heure] } = await db.query<{ maintenant: string; restant: number }>(
    `with t as materialized (select clock_timestamp() instant)
     select t.instant::text maintenant,extract(epoch from r.echeance-t.instant)::float8 restant from t,socle.reponses_travaux r
     where r.organization_id=$1 and r.compte_rendu_id=$2 limit 1`,[d.organisationId,rows[0].id]);
  return { rows, memeGroupe, id: rows[0].id, reserve: rows.some(l => l.reponse === "reserves"), maintenant: heure.maintenant, expire: delaiAtteint(heure.restant) };
}

export async function avisTravaux(pool: Pool, d: Dossier, role: "locataire" | "bailleur"): Promise<EtatTravaux | null> {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    await verifierAccesIncident(db,d,compte,role);
    const invitation = await invitations(db,d);
    if (!invitation) return null;
    const { rows, memeGroupe, reserve, expire } = invitation;
    const moi = rows.find(l => l.occupant === compte);
    if (role === "locataire" && !moi) return null;
    const attente = rows.some(l => !l.reponse);
    return {
      echeance: rows[0].echeance.toISOString(),
      etat: reserve ? "reserves" : !attente ? (rows.some(l => l.reponse === "tacite") ? "tacite" : "accord")
        : memeGroupe ? "attente" : "suspendu",
      motifs: rows.flatMap(l => l.motif && (role === "bailleur" || l === moi) ? [l.motif] : []),
      peutRepondre: role === "locataire" && !!moi && !moi.reponse && !reserve && !expire && memeGroupe,
    };
  });
}

export async function repondreTravaux(pool: Pool, d: Dossier, choix: ChoixTravaux) {
  const motif = verifierReponse(choix);
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    await verifierAccesIncident(db,d,compte,"locataire");
    const i = await invitations(db,d);
    const moi = i?.rows.find(l => l.occupant === compte);
    if (!i || !moi) throw new Error("Invitation introuvable.");
    if (moi.reponse === choix.reponse && moi.motif === motif) return;
    if (moi.reponse || !i.memeGroupe || i.reserve || i.expire) throw new Error("Réponse indisponible.");
    await db.query(
      `update socle.reponses_travaux set reponse=$4,motif=$5,repondu_le=$6
       where organization_id=$1 and compte_rendu_id=$2 and occupant_id=$3`,
      [d.organisationId,i.id,compte,choix.reponse,motif,i.maintenant]);
    if (choix.reponse === "accord" && i.rows.every(l => l === moi || l.reponse === "accord")) {
      await emettreFinValidee(db,d,i.id);
    }
  });
}

// Un appel relance aussi un dossier interrompu. Après un échec SQL, il ne
// reste ni réponse partielle ni événement à moitié émis.
export function appliquerEcheance(pool: Pool, d: Dossier) {
  return dansTransaction(pool,async db => {
    const i = await invitations(db,d);
    if (!i || !i.expire || !i.memeGroupe || i.reserve || !i.rows.some(l => !l.reponse)) return false;
    await db.query(
      `update socle.reponses_travaux set reponse='tacite',repondu_le=$3
       where organization_id=$1 and compte_rendu_id=$2 and reponse is null`,
      [d.organisationId,i.id,i.maintenant]);
    await emettreFinValidee(db,d,i.id);
    return true;
  });
}
