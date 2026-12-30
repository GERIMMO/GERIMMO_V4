import "server-only";
import type { Pool, PoolClient } from "pg";
import { confirmerChoix, type Confirmation } from "@/domaines/03-mise-en-location/choix";
import { estUuid } from "@/lib/identifiants";
import { compteConnecte } from "./droits-bail";
import { verrouillerDossiers, type CibleDossiers } from "./lecture-candidatures";
import { livrerAvisVisite } from "./demande-visite";
import { reprendreRetraits, type PartenaireFictif } from "./diffusion-location";
import { reserverFermeture } from "./fermeture-location";
import { dansTransaction } from "./transaction";

const champs = ["offreId","revisionOffre","candidatureId","revision","confirmation"];
const refus = "Choix indisponible. Actualisez les candidatures.";

// Même en cas de réponse perdue, seul l'auteur habilité peut retrouver
// sa propre confirmation. La relecture ne rouvre aucun dossier.
async function retrouverChoix(db: PoolClient, cible: CibleDossiers, compte: string, choix: Confirmation) {
  const { rows: [fait] } = await db.query<{ id: string }>(
    `select e.id from socle.selections_location s
       join socle.evenements e on e.organization_id=s.organization_id and e.cle=s.id::text
       where s.organization_id=$1 and s.offre_id=$2 and s.etat='retenue'
         and s.candidature_id=$3 and s.revision_source=$4 and s.choisi_par=$5
         and e.type='candidature.retenue' and e.emetteur='03' and e.version=1 and e.donnees=$6`,
    [cible.organisationId,cible.offreId,choix.candidatureId,choix.revision,compte,
      { candidature_id:choix.candidatureId, lot_id:cible.lotId }]);
  if (!fait) throw new Error(refus);
  return fait.id;
}

export async function retenirCandidature(pool: Pool, cible: CibleDossiers, choix: Confirmation,
  simuler?: PartenaireFictif) {
  const compte = await compteConnecte();
  const { organisationId, offreId, lotId, evenementVacanceId } = cible;
  if (!choix || choix.confirmation !== true || choix.offreId !== offreId
      || Object.keys(choix).length !== champs.length || !champs.every(c => Object.hasOwn(choix,c))
      || ![organisationId,offreId,lotId,evenementVacanceId,choix.candidatureId]
        .every(id => estUuid(id) && id === id.toLowerCase())
      || ![choix.revision,choix.revisionOffre].every(n => Number.isSafeInteger(n) && n > 0)) {
    throw new Error(refus);
  }

  let avis: string[] = [];
  const id = await dansTransaction(pool,async db => {
    // Relire la session autorisée, le lot et l'offre avant de distinguer
    // un double clic d'un nouveau choix. Q127 reste fermée hors banc local.
    const source = await verrouillerDossiers(db,compte,cible);
    if (source.revisionOffre !== choix.revisionOffre) throw new Error(refus);
    if ("retenue" in source) return retrouverChoix(db,cible,compte,choix);

    const confirme = await confirmerChoix({ ...cible, usage:"essai" },choix,async () => source,async demande => {
      // Une correction de la fiche en attente ou un nouveau bail rend
      // l'annonce périmée même si sa livraison à 03 a pris du retard.
      const offre = await db.query(
        `update socle.offres_location o set etat='retenue',modifie_le=clock_timestamp()
           where organization_id=$1 and id=$2 and version=$3 and etat='ouverte'
             and exists (select from socle.cycles_occupation x
               where x.organization_id=o.organization_id and x.evenement_id=o.evenement_vacance_id
                 and x.lot_id=o.lot_id and x.bail_suivant_id is null for share)
             and not exists (select from socle.fiches_location f
               where f.organization_id=o.organization_id and f.evenement_vacance_id=o.evenement_vacance_id
                 and f.revision_source>o.revision_source)`,
        [organisationId,offreId,demande.revisionOffre]);
      if (!offre.rowCount) throw new Error(refus);
      const { rows: [selection] } = await db.query<{ id: string }>(
        `update socle.selections_location s set etat='retenue',choisi_par=$5,choisi_le=clock_timestamp()
           where organization_id=$1 and offre_id=$2 and candidature_id=$3 and revision_source=$4
             and etat='active' and exists (
               select from socle.projections_candidatures p
                where p.organization_id=s.organization_id and p.offre_id=s.offre_id
                  and p.candidature_id=s.candidature_id and p.revision_source=s.revision_source
                  and p.purgee_le is null and (p.purger_le is null or p.purger_le>clock_timestamp())
             ) returning id`,
        [organisationId,offreId,demande.candidatureId,demande.revision,compte]);
      if (!selection) throw new Error(refus);
      const { rows: [fait] } = await db.query<{ id: string }>(
        "select socle.emettre($1,'candidature.retenue',$2,$3) id",
        [organisationId,selection.id,{ candidature_id:demande.candidatureId, lot_id:lotId }]);
      avis = await reserverFermeture(db,cible,compte,fait.id);
    });
    if (!confirme) throw new Error(refus);
    return retrouverChoix(db,cible,compte,choix);
  });

  // Seulement après validation. Chaque avis a sa livraison et les
  // retraits peuvent être repris séparément, sans rejouer la sélection.
  for (const evenement of avis) await livrerAvisVisite(pool,organisationId,"visite.annulee",evenement);
  if (simuler) await reprendreRetraits(pool,cible,simuler);
  return id;
}
