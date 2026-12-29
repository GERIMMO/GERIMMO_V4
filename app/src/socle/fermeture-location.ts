import "server-only";
import type { PoolClient } from "pg";
import { simulerFermeture } from "@/domaines/03-mise-en-location/fermeture";
import { verifierBancVisites } from "./demande-visite";
import { reserverCanal, sauverCanaux, type Destination } from "./diffusion-location";
import type { CibleDossiers } from "./lecture-candidatures";
import { annulerVisitesRetenues } from "./visites";

// Dans la transaction du choix, relire la décision enregistrée. Un simple
// export ne déclenche jamais de retrait. Une réponse perdue le peut.
export async function reserverFermeture(db: PoolClient, cible: CibleDossiers, compte: string, fait: string) {
  await verifierBancVisites(db);
  const { organisationId, offreId, lotId, evenementVacanceId } = cible;
  const { rows: [preuve] } = await db.query(
    `select o.version,o.canaux,s.id,s.choisi_le,s.candidature_id
       from socle.offres_location o join socle.selections_location s
         on s.organization_id=o.organization_id and s.offre_id=o.id
       join socle.evenements e on e.organization_id=o.organization_id and e.cle=s.id::text
       where o.organization_id=$1 and o.id=$2 and o.lot_id=$3 and o.evenement_vacance_id=$4
         and o.etat='retenue' and s.etat='retenue' and s.choisi_par=$5
         and e.id=$6 and e.type='candidature.retenue' for update of o`,
    [organisationId,offreId,lotId,evenementVacanceId,compte,fait]);
  if (!preuve) throw new Error("Choix non confirmé.");
  const version = Number(preuve.version);
  const offre = { ...cible, revisionOffre:version, etat:"ouverte", usage:"essai" } as const;
  const choix = { ...cible, revisionOffre:version, selectionId:preuve.id, candidatureId:preuve.candidature_id,
    auteurId:compte, confirmeLe:preuve.choisi_le.toISOString() };
  const lignes: Destination[] = preuve.canaux.suivi ?? [];
  // Chaque version a pu être acceptée. Ne jamais écraser le suivi d'une
  // ancienne version en retirant l'annonce corrigée.
  for (const d of lignes) {
    if (d.canal !== "partenaire" || d.retrait) continue;
    const plan = simulerFermeture(offre,choix,{ ...cible, usage:"essai", version, fuseau:"Europe/Paris", plages:[] },
      [{ ...cible, destinationId:d.destinationId, version:d.version, canal:"partenaire",
        etat:d.publication.etat === "confirmee" ? "confirmee" : "a_reprendre" }]);
    d.retrait = reserverCanal(fait+":"+plan.retraitsPartenaires[0].cle);
  }
  await sauverCanaux(db,cible,lignes);
  return annulerVisitesRetenues(db,offre,choix);
}
