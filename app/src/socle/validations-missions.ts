import "server-only";
import type { Pool } from "pg";
import { traiterUneLivraison } from "./evenements";

// 08 rapproche la réponse de son propre envoi, jamais du dossier de 07.
// Un accusé ne valide pas une facture et ne donne aucun ordre de règlement.
export function livrerValidation(pool: Pool, organisationId: string) {
  return traiterUneLivraison(pool,organisationId,"08","intervention.terminee",async (db,fait) => {
    const { intervention_id, compte_rendu_id } = fait.donnees;
    const cible = [organisationId,intervention_id,compte_rendu_id];
    const mission = await db.query(
      `select 1 from socle.suivi_missions s join socle.evenements e
         on e.organization_id=s.organization_id and e.id=$3 and e.emetteur='08'
        and e.type=case when s.a_revoir then 'compte_rendu.a_reexaminer' else 'compte_rendu.depose' end
        and e.cle=s.intervention_id::text and e.donnees->>'creneau_id'=s.creneau_id::text
        and e.donnees->>'intervention_id'=s.intervention_id::text
       where s.organization_id=$1 and s.intervention_id=$2 and s.fin is not null for update of s`,cible);
    if (!mission.rowCount) throw new Error("Compte rendu incompatible.");
    const ajoute = await db.query(
      `insert into socle.validations_missions(organization_id,intervention_id,compte_rendu_id,evenement_id)
       values ($1,$2,$3,$4) on conflict (organization_id,intervention_id) do nothing`,[...cible,fait.id]);
    if (ajoute.rowCount) return;
    const meme = await db.query(
      `select 1 from socle.validations_missions where organization_id=$1 and intervention_id=$2
        and compte_rendu_id=$3`,cible);
    if (!meme.rowCount) throw new Error("Validation incompatible.");
  });
}
