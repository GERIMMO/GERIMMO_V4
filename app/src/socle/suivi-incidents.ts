import "server-only";
import type { Pool, PoolClient } from "pg";
import {
  faitsSuivis, suivreIncident, verifierSuite, type Etape, type FaitSuivi,
} from "@/domaines/07-incidents/suivi";
import { compteConnecte } from "./droits-bail";
import { traiterUneLivraison } from "./evenements";
import { verifierAccesIncident, type Dossier } from "./signalements";
import { dansTransaction } from "./transaction";

async function etapes(db: PoolClient, d: Dossier) {
  const suivi = await db.query<Etape>(
    `select s.nature, s.intervention_id as intervention, s.reference_id as reference
       from socle.suivi_incidents s join socle.evenements e
         on e.organization_id=s.organization_id and e.id=s.evenement_id
      where s.organization_id=$1 and s.incident_id=$2 order by e.cree_le,e.id`,
    [d.organisationId, d.incidentId]);
  return suivi.rows;
}

// Les messages de 09 et la facture ne portent pas le numéro d’incident.
// Seul le choix précédemment reçu dans cette organisation crée ce lien.
export async function retrouverIncident(db: PoolClient, organisationId: string, intervention: string) {
  const { rows: [choix] } = await db.query<{ incident_id: string }>(
    `select incident_id from socle.suivi_incidents where organization_id=$1
      and nature='artisan.choisi' and reference_id=$2`, [organisationId, intervention]);
  if (!choix) throw new Error("Choix attendu.");
  return choix.incident_id;
}

export function livrerSuivi(pool: Pool, organisationId: string, nature: FaitSuivi) {
  if (!faitsSuivis.includes(nature)) throw new Error("Événement non suivi.");
  return traiterUneLivraison(pool, organisationId, "07", nature, async (db, fait) => {
    const donnees = fait.donnees;
    const intervention = donnees.intervention_id;
    const incidentId = nature === "artisan.choisi" ? donnees.incident_id
      : await retrouverIncident(db, organisationId, intervention);
    if (donnees.incident_id && incidentId !== donnees.incident_id) throw new Error("Dossier incompatible.");

    // Sérialiser les transitions concurrentes sur le dossier de 07.
    const { rows: [fiche] } = await db.query(
      "select qualification_id from socle.signalements where organization_id=$1 and id=$2 for update",
      [organisationId, incidentId]);
    if (!fiche?.qualification_id || (nature === "artisan.choisi" && fiche.qualification_id !== donnees.qualification_id)) {
      throw new Error("Qualification incompatible.");
    }

    const reference = donnees.creneau_id ?? donnees.facture_id ?? intervention;
    const existante = await db.query(
      `select e.donnees=$4::jsonb as identique
         from socle.suivi_incidents s join socle.evenements e
           on e.organization_id=s.organization_id and e.id=s.evenement_id
        where s.organization_id=$1 and s.nature=$2 and s.reference_id=$3`,
      [organisationId, nature, reference, donnees]);
    if (existante.rowCount) {
      if (!existante.rows[0].identique) throw new Error("Référence déjà affectée.");
      return;
    }
    const fil = await etapes(db, { organisationId, incidentId });
    verifierSuite(fil, { nature, intervention, reference });
    await db.query(
      `insert into socle.suivi_incidents
       (organization_id,incident_id,intervention_id,evenement_id,nature,reference_id)
       values ($1,$2,$3,$4,$5,$6)`, [organisationId, incidentId, intervention, fait.id, nature, reference]);
  });
}

export async function consulterSuivi(pool: Pool, dossier: Dossier, role: "bailleur" | "locataire") {
  const d = { ...dossier };
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierAccesIncident(db, d, compte, role);
    const { rows: [fiche] } = await db.query(
      "select qualification_id from socle.signalements where organization_id=$1 and id=$2 for share",
      [d.organisationId, d.incidentId]);
    return suivreIncident(!!fiche.qualification_id, await etapes(db, d));
  });
}
