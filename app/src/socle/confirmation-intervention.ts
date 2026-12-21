import "server-only";
import type { PoolClient } from "pg";

export type Mission = { organisationId: string; interventionId: string };
export const referenceMission = (c: Mission) => [c.organisationId, c.interventionId];

// 08 et 09 prennent le même verrou avant de démarrer ou libérer la visite.
// Les seuls messages lus sont adressés au domaine qui prend la décision.
// Un fait déjà publié fait foi même si son destinataire doit encore le traiter.
export async function confirmationActive(
  db: PoolClient, mission: Mission, creneau: string, destinataire: "08" | "09",
) {
  const valeurs = [...referenceMission(mission), creneau];
  const confirmation = await db.query(
    `select e.id from socle.evenements e where e.organization_id=$1 and e.type='intervention.planifiee'
       and e.cle=$3 and e.donnees->>'intervention_id'=$2 and e.donnees->>'creneau_id'=$3 for update`, valeurs);
  if (!confirmation.rowCount) throw new Error("Confirmation absente.");
  const autre = await db.query(
    `select 1 from socle.evenements e join socle.livraisons l
        on l.organization_id=e.organization_id and l.evenement_id=e.id
      where l.organization_id=$1 and e.donnees->>'intervention_id'=$2 and e.donnees->>'creneau_id'=$3
        and l.domaine=$4 and e.type=$5`,
    [...valeurs, destinataire, destinataire === "08" ? "creneau.libere" : "intervention.demarree"]);
  return !autre.rowCount;
}

export async function verrouillerConfirmation(
  db: PoolClient, mission: Mission, creneau: string, destinataire: "08" | "09",
) {
  if (!await confirmationActive(db,mission,creneau,destinataire)) {
    throw new Error("Créneau libéré ou intervention déjà commencée.");
  }
}
