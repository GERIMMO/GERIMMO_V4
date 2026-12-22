import "server-only";
import type { Pool, PoolClient } from "pg";
import { traiterUneLivraison } from "./evenements";
import { inviterOccupants } from "./invitations-travaux";
import { noterCauseDifferente } from "./imputations";
import type { Dossier } from "./signalements";
import { retrouverIncident } from "./suivi-incidents";

export const retoursArtisans = ["devis.envoye", "compte_rendu.depose", "compte_rendu.a_reexaminer"] as const;
type Retour = typeof retoursArtisans[number];

// Seuls les choix, accords et créneaux déjà reçus par 07 font foi.
// Une notification prématurée reste en échec et se reprend par ticket.
async function verifierTravaux(db: PoolClient, d: Dossier, mission: string, creneau: string) {
  const etapes = await db.query(
    `select nature,reference_id from socle.suivi_incidents
     where organization_id=$1 and incident_id=$2 and intervention_id=$3`,
    [d.organisationId,d.incidentId,mission]);
  const recus = etapes.rows;
  const libres = new Set(recus.filter(e => e.nature === "creneau.libere").map(e => e.reference_id));
  const dates = recus.filter(e => e.nature === "intervention.planifiee" && !libres.has(e.reference_id));
  if (!recus.some(e => e.nature === "intervention.acceptee") ||
    dates.length !== 1 || dates[0].reference_id !== creneau) throw new Error("Confirmation attendue.");
}

export function livrerRetourArtisan(pool: Pool, organisationId: string, type: Retour) {
  if (!retoursArtisans.includes(type)) throw new Error("Retour inconnu.");
  return traiterUneLivraison(pool,organisationId,"07",type,async (db,fait) => {
    const data = fait.donnees;
    const devis = type === "devis.envoye";
    const incidentId = devis ? data.incident_id : await retrouverIncident(db,organisationId,data.intervention_id);
    const d = { organisationId, incidentId };
    const { rows: [fiche] } = await db.query(
      "select qualification_id from socle.signalements where organization_id=$1 and id=$2 for update",
      [organisationId,incidentId]);
    if (!fiche?.qualification_id || (devis && fiche.qualification_id !== data.qualification_id)) {
      throw new Error("Qualification attendue.");
    }

    const cible = [organisationId,devis ? "devis" : "compte_rendu",devis ? data.devis_id : data.intervention_id];
    const { rows: [deja] } = await db.query(
      `select r.incident_id=$4 and e.type=$5 and e.donnees=$6::jsonb identique
         from socle.receptions_incidents r join socle.evenements e
           on e.organization_id=r.organization_id and e.id=r.evenement_id
        where r.organization_id=$1 and r.nature=$2 and r.reference_id=$3`,
      [...cible,incidentId,type,data]);
    if (deja?.identique) return;
    if (deja) throw new Error("Retour incompatible.");
    if (!devis) await verifierTravaux(db,d,data.intervention_id,data.creneau_id);
    if (type === "compte_rendu.a_reexaminer") await noterCauseDifferente(db,d,data.intervention_id);
    await db.query(
      `insert into socle.receptions_incidents(organization_id,nature,reference_id,incident_id,evenement_id)
       values ($1,$2,$3,$4,$5)`,[...cible,incidentId,fait.id]);
    if (!devis) await inviterOccupants(db,d,fait.id);
  });
}

// Entrée privée de la transaction de validation de 07. Ne jamais l’appeler
// au dépôt de la photo, à la clôture du dossier ou au paiement.
export async function emettreFinValidee(db: PoolClient, d: Dossier, compteRenduId: string) {
  const { rows: [recu] } = await db.query(
    `select reference_id from socle.receptions_incidents where organization_id=$1 and incident_id=$2
      and evenement_id=$3 and nature='compte_rendu' for share`,[d.organisationId,d.incidentId,compteRenduId]);
  if (!recu) throw new Error("Compte rendu attendu.");
  const { rows: [fait] } = await db.query(
    "select socle.emettre($1,'intervention.terminee',$2,$3) id",
    [d.organisationId,recu.reference_id,{ intervention_id: recu.reference_id, compte_rendu_id: compteRenduId }]);
  return String(fait.id);
}
