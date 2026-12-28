import "server-only";
import type { Pool, PoolClient } from "pg";
import { preparerRapport, type CompteRendu } from "@/domaines/08-artisans/mission";
import { detecterMimeReel } from "@/lib/file-type";
import { compteConnecte } from "./droits-bail";
import { verifierBailleurLot } from "./droits-intervention";
import { referenceMission, type Mission } from "./confirmation-intervention";
import { missionArtisan } from "./missions";
import { dansTransaction } from "./transaction";

// Le dépôt privé du banc est lié à une mission, une personne et une étape.
export type PhotoTravaux = (db: PoolClient, id: string) => Promise<(Mission & {
  photoId: string; auteurId: string; etape: "avant" | "pendant" | "apres";
  prive: boolean; imageVerifiee: boolean; contenu: Uint8Array;
}) | null>;

export async function verifierPhotoTravaux(
  db: PoolClient, m: Mission, auteur: string, id: string, depot: PhotoTravaux,
) {
  const piece = await depot(db, id);
  if (!piece || !piece.prive || !piece.imageVerifiee || piece.auteurId !== auteur
    || piece.interventionId !== m.interventionId || piece.organisationId !== m.organisationId
    || piece.etape !== "apres" || piece.photoId !== id) throw new Error("Photo après travaux requise.");
  const mime = detecterMimeReel(piece.contenu);
  if (mime !== "image/jpeg" && mime !== "image/png") throw new Error("Photo après travaux requise.");
}

export async function terminerMission(pool: Pool, mission: Mission, saisie: CompteRendu, depot: PhotoTravaux) {
  const m = { ...mission }, r = preparerRapport(saisie);
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const fiche = await missionArtisan(db, m, compte);
    if (fiche.reponse !== "acceptee") throw new Error("Mission non acceptée.");
    await verifierPhotoTravaux(db, m, compte, r.photoId, depot);
    const fin = await db.query(
      `update socle.suivi_missions set fin=coalesce(fin,clock_timestamp()),travaux=$4,cause=$5,
        a_revoir=$6,montant_centimes=$7,photo_id=$8
       where organization_id=$1 and intervention_id=$2 and repondu_par=$3 and debut is not null
         and (fin is null or (travaux=$4 and cause=$5 and a_revoir=$6 and montant_centimes=$7 and photo_id=$8))
       returning fin,creneau_id`, [...referenceMission(m), compte, r.travaux, r.cause, r.causeDifferente, r.centimes, r.photoId]);
    if (!fin.rowCount) throw new Error("Démarrage manquant ou compte rendu différent.");
    // Deux variantes exclusives pour ne transmettre ni motif ni photo.
    const type = r.causeDifferente ? "compte_rendu.a_reexaminer" : "compte_rendu.depose";
    await db.query("select socle.emettre($1,$2,$3,$4)", [m.organisationId,type,m.interventionId,
      { intervention_id: m.interventionId, creneau_id: fin.rows[0].creneau_id }]);
    return fin.rows[0].fin as Date;
  });
}

// Le bailleur voit l’alerte, sans changement automatique de l’imputation.
export async function rapportBailleur(pool: Pool, mission: Mission) {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const { rows: [rapport] } = await db.query(
      `select c.lot_id,s.travaux,s.cause,s.a_revoir,s.montant_centimes
         from socle.suivi_missions s join socle.missions_artisans m
           on m.organization_id=s.organization_id and m.id=s.intervention_id
         join socle.consultations_artisans c on c.organization_id=m.organization_id and c.incident_id=m.incident_id
        where s.organization_id=$1 and s.intervention_id=$2 and s.fin is not null`, referenceMission(m));
    if (!rapport) throw new Error("Accès refusé.");
    await verifierBailleurLot(db, compte, { organisationId: m.organisationId, lotId: rapport.lot_id });
    return { travaux: String(rapport.travaux), cause: String(rapport.cause), centimes: Number(rapport.montant_centimes),
      alerte: rapport.a_revoir ? "Cause différente. Imputation à revoir." : null };
  });
}
