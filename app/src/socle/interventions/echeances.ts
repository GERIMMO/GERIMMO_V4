import "server-only";
import type { Pool } from "pg";
import { appliquerEcheance } from "../reponses-travaux";
import { livrerValidation } from "../validations-missions";

// Banc isolé. Le rattrapage ne dépend pas d’une connexion du locataire.
// La même fonction peut être rappelée à la main pour une organisation.
export async function rattraperEcheances(pool: Pool, organisation?: string) {
  const { rows } = await pool.query<{ org: string; dossier: string }>(
    `select distinct r.organization_id org,s.incident_id dossier
     from socle.reponses_travaux r join socle.receptions_incidents s
       on s.organization_id=r.organization_id and s.evenement_id=r.compte_rendu_id
     where r.reponse is null and r.echeance<=statement_timestamp()
       and ($1::uuid is null or r.organization_id=$1) and not exists (
         select from socle.reponses_travaux x where x.organization_id=r.organization_id
         and x.compte_rendu_id=r.compte_rendu_id and x.reponse='reserves')`,[organisation ?? null]);
  let validees = 0, echecs = 0;
  for (const { org, dossier } of rows) {
    try {
      if (await appliquerEcheance(pool,{ organisationId: org, incidentId: dossier })) validees++;
    } catch { echecs++; }
  }
  // Reprendre aussi après un arrêt entre le commit de 07 et la lecture par 08.
  // Les échecs de livraison déjà tracés attendent leur ticket habituel.
  const enAttente = await pool.query(
    `select e.organization_id org from socle.evenements e join socle.livraisons l
       on e.organization_id=l.organization_id and e.id=l.evenement_id
     where e.type='intervention.terminee' and l.domaine='08' and l.etat='attente'
       and ($1::uuid is null or e.organization_id=$1)`,[organisation ?? null]);
  for (const { org } of enAttente.rows) await livrerValidation(pool,org);
  return { validees, echecs };
}

export function demarrerHorlogeLocale(pool: Pool) {
  let enCours = false;
  async function passage() {
    if (enCours) return;
    enCours = true;
    try {
      const { echecs } = await rattraperEcheances(pool);
      if (echecs) console.warn("Réponses aux travaux à reprendre au prochain passage.");
    } catch { console.warn("Horloge d’essai indisponible. Nouvelle tentative dans une minute."); }
    finally { enCours = false; }
  }
  void passage();
  const horloge = setInterval(passage,60000);
  horloge.unref();
  return () => clearInterval(horloge);
}
