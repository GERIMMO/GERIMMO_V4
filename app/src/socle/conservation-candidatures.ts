import "server-only";
import type { Pool, PoolClient } from "pg";
import { estUuid } from "@/lib/identifiants";
import { verifierBancVisites, type AnnonceVisite } from "./demande-visite";
import { dansTransaction } from "./transaction";

type Portee = AnnonceVisite & { candidatureId:string };
type Decision = Portee & { premierEvenementId:string; purgerLe:Date };
type LireEcheance = (db: PoolClient, cible: Portee) => Promise<Decision | null>;

// Q127. Traitement interne de 00 sur la seule base fictive. Ni route
// publique, ni durée calculée, ni date provenant d'un formulaire.
// Comme pour une transmission ou un choix, prendre le verrou de l'offre.
async function verrouiller(db: PoolClient, cible: AnnonceVisite) {
  await verifierBancVisites(db);
  const ligne = await db.query(
    "select id from socle.offres_location where organization_id=$1 and id=$2 for update",
    [cible.organisationId,cible.offreId]);
  if (!ligne.rowCount) throw new Error("Offre inconnue.");
}

// Une échéance de la finalité « comparaison » couvre toutes les versions,
// même si la livraison de 12 est en panne. Pas de prolongation implicite.
export async function planifierEffacement(pool: Pool, cible: Portee, lire: LireEcheance) {
  return dansTransaction(pool,async db => {
    await verrouiller(db,cible);
    const { organisationId,offreId,candidatureId } = cible;
    const source = await lire(db,{ organisationId,offreId,candidatureId });
    if (!source || source.organisationId !== organisationId || source.offreId !== offreId
        || source.candidatureId !== candidatureId || !estUuid(source.premierEvenementId)
        || !(source.purgerLe instanceof Date) || !Number.isFinite(source.purgerLe.getTime())) {
      throw new Error("Échéance non vérifiée.");
    }
    const { rows: [origine] } = await db.query(
      `select purger_le=$5::timestamptz identique from socle.projections_candidatures
         where organization_id=$1 and offre_id=$2 and candidature_id=$3 and revision_source=1
           and evenement_id=$4 for update`,
      [organisationId,offreId,candidatureId,source.premierEvenementId,source.purgerLe]);
    if (!origine || origine.identique === false) throw new Error("Échéance incompatible.");
    if (origine.identique) return;
    await db.query(
      `update socle.projections_candidatures set purger_le=$4
         where organization_id=$1 and offre_id=$2 and candidature_id=$3`,
      [organisationId,offreId,candidatureId,source.purgerLe]);
  });
}

// Le verrou empêche une correction concurrente de réintroduire les
// agrégats. Le choix humain et les preuves de livraison restent intacts.
// Une interruption annule le lot courant. La même passe peut être rejouée.
export async function effacerProjectionsEchues(pool: Pool, organisationId: string) {
  await verifierBancVisites(pool);
  const { rows } = await pool.query<{ offre_id:string }>(
    `select distinct offre_id from socle.projections_candidatures
       where organization_id=$1 and purger_le<=now() and purgee_le is null
       order by offre_id limit 64`,[organisationId]);
  let total = 0;
  for (const { offre_id:offreId } of rows) {
    total += await dansTransaction(pool,async db => {
      await verrouiller(db,{ organisationId,offreId });
      const resultat = await db.query(
        `update socle.projections_candidatures set
           etat=case when etat='active' then 'revoquee' else etat end,
           partage_id=null,mode=null,ressources_mensuelles_centimes=null,
           rubriques_applicables=null,rubriques_satisfaites=null,purgee_le=statement_timestamp()
         where organization_id=$1 and offre_id=$2 and purger_le<=statement_timestamp() and purgee_le is null`,
        [organisationId,offreId]);
      return resultat.rowCount ?? 0;
    });
  }
  return total;
}
