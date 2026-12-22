import "server-only";
import type { Pool, PoolClient } from "pg";
import { lireReponse, type Reponse } from "@/domaines/08-artisans/mission";
import { artisanEligible } from "./consultations-artisans";
import { compteConnecte } from "./droits-bail";
import { dansTransaction } from "./transaction";
import { traiterUneLivraison } from "./evenements";
import { referenceMission, verrouillerConfirmation, type Mission } from "./confirmation-intervention";

// L'artisan est celui du devis choisi, avec le même compte encore habilité.
export async function missionArtisan(db: PoolClient, m: Mission, compte: string) {
  const { rows: [fiche] } = await db.query(
    `select m.incident_id,m.artisan_id,m.reponse from socle.missions_artisans m
      join socle.devis_artisans d on d.organization_id=m.organization_id and d.devis_id=m.devis_id
      where m.organization_id=$1 and m.id=$2 and d.depose_par=$3 for update of m`,
    [...referenceMission(m), compte]);
  if (!fiche) throw new Error("Accès refusé.");
  const c = { organisationId: m.organisationId, incidentId: String(fiche.incident_id) };
  if ((await artisanEligible(db, c, fiche.artisan_id, m.interventionId))?.compte !== compte) throw new Error("Accès refusé.");
  return { ...c, artisanId: String(fiche.artisan_id), reponse: fiche.reponse as string | null };
}

export async function repondreMission(pool: Pool, mission: Mission, decision: Reponse) {
  const m = { ...mission }, r = lireReponse(decision);
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const fiche = await missionArtisan(db, m, compte);
    if (fiche.reponse) {
      const meme = await db.query(
        `select 1 from socle.suivi_missions where organization_id=$1 and intervention_id=$2 and repondu_par=$3
          and motif_refus is not distinct from $4`, [...referenceMission(m), compte, r.motif]);
      if (!meme.rowCount || fiche.reponse !== r.reponse) throw new Error("Réponse déjà donnée.");
      return fiche.reponse;
    }
    await db.query("update socle.missions_artisans set reponse=$3 where organization_id=$1 and id=$2",
      [...referenceMission(m), r.reponse]);
    await db.query(`insert into socle.suivi_missions(organization_id,intervention_id,repondu_par,motif_refus)
      values ($1,$2,$3,$4)`, [...referenceMission(m), compte, r.motif]);
    await db.query("select socle.emettre($1,$2,$3,$4)", [m.organisationId, "intervention." + r.reponse,
      m.interventionId, { incident_id: fiche.incidentId, intervention_id: m.interventionId }]);
    return r.reponse;
  });
}

export function livrerReservation(pool: Pool, organisationId: string, type: "intervention.planifiee" | "creneau.libere") {
  if (type !== "intervention.planifiee" && type !== "creneau.libere") throw new Error("Type inconnu.");
  return traiterUneLivraison(pool, organisationId, "08", type, async (db, fait) => {
    const { intervention_id: intervention, creneau_id: date } = fait.donnees;
    const accord = await db.query(
      "select 1 from socle.missions_artisans where organization_id=$1 and id=$2 and reponse='acceptee' for update",
      [organisationId, intervention]);
    if (!accord.rowCount) throw new Error("Accord attendu.");
    // Les deux colonnes conservent aussi une libération reçue la première.
    const lien = await db.query(
      `insert into socle.dates_missions as d (organization_id,intervention_id,creneau_id,confirmation,liberation)
       values ($1,$2,$3,$4,$5) on conflict (organization_id,creneau_id) do update
       set confirmation=coalesce(d.confirmation,excluded.confirmation), liberation=coalesce(d.liberation,excluded.liberation)
       where d.intervention_id=excluded.intervention_id`,
      [organisationId, intervention, date, type === "intervention.planifiee" ? fait.id : null,
        type === "creneau.libere" ? fait.id : null]);
    if (!lien.rowCount) throw new Error("Autre mission.");
  });
}

export async function demarrerMission(pool: Pool, mission: Mission, creneau: string) {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const fiche = await missionArtisan(db, m, compte);
    if (fiche.reponse !== "acceptee") throw new Error("Mission non acceptée.");
    const dates = await db.query(
      `select creneau_id from socle.dates_missions where organization_id=$1 and intervention_id=$2
        and confirmation is not null and liberation is null`, referenceMission(m));
    if (dates.rowCount !== 1 || dates.rows[0].creneau_id !== creneau) throw new Error("Rendez-vous indisponible.");
    await verrouillerConfirmation(db, m, creneau, "08");
    const debut = await db.query(
      `update socle.suivi_missions set creneau_id=$3,debut=coalesce(debut,clock_timestamp())
        where organization_id=$1 and intervention_id=$2 and repondu_par=$4
          and (creneau_id is null or creneau_id=$3) returning debut`, [...referenceMission(m), creneau, compte]);
    if (!debut.rowCount) throw new Error("Mission indisponible.");
    await db.query("select socle.emettre($1,'intervention.demarree',$2,$3)",
      [m.organisationId, m.interventionId, { intervention_id: m.interventionId, creneau_id: creneau }]);
    return debut.rows[0].debut as Date;
  });
}
