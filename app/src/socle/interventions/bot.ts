import "server-only";
import sharp from "sharp";
import type { Pool, PoolClient } from "pg";
import type { PhotoBot } from "@/domaines/07-incidents/bot";
import type { Signalement } from "@/domaines/07-incidents/signalement";
import { compteConnecte } from "../droits-bail";
import { verifierHabitant, type Logement } from "../droits-intervention";
import { declarerIncident } from "../signalements";
import { dansTransaction } from "../transaction";
import { coffre, deposerPiece } from "./pieces";

// Seul le dépôt le plus récent est repris. Après l’envoi ou un remplacement,
// une photo précédente ne redevient jamais un brouillon.
async function dernierePhoto(db: PoolClient, compte: string, l: Logement) {
  const { rows: [photo] } = await db.query<{ cle: string; id: string; envoye: boolean }>(
    `select p.cle,p.id,exists (
       select 1 from socle.signalements s where s.organization_id=p.organization_id
         and s.auteur_id=p.auteur_id and s.cle=p.cle
     ) envoye
     from socle.pieces_interventions p
     where p.organization_id=$1 and p.auteur_id=$2 and p.lot_id=$3 and p.bail_id=$4
       and p.type_piece='signalement'
     order by p.cree_le desc,p.id desc limit 1 for share of p`,
    [l.organisationId,compte,l.lotId,l.bailId]);
  return photo;
}

export async function reprendreBot(db: PoolClient, compte: string, logement: Logement): Promise<PhotoBot | null> {
  await verifierHabitant(db,compte,logement);
  const photo = await dernierePhoto(db,compte,logement);
  if (!photo || photo.envoye) return null;
  const piece = await coffre(logement.organisationId).signalement(db,photo.id);
  if (!piece) throw new Error("Photo indisponible.");
  const image = await sharp(piece.contenu).resize(360,360,{ fit: "inside", withoutEnlargement: true }).jpeg().toBuffer();
  return { cle: photo.cle, photoId: photo.id, apercu: "data:image/jpeg;base64," + image.toString("base64") };
}

export async function joindreAuBot(pool: Pool, logement: Logement, cle: string, fichier: File) {
  const compte = await compteConnecte();
  const id = await deposerPiece(pool,{ type: "signalement", logement },cle,fichier);
  return dansTransaction(pool, async db => {
    const photo = await reprendreBot(db,compte,logement);
    if (photo?.photoId !== id) throw new Error("Actualisez le dossier.");
    return photo;
  });
}

// Le navigateur ne choisit ni l’auteur, ni le titre, ni une photo d’un autre
// dialogue. Le service existant revérifie le bail et garde son unicité I1.
export async function confirmerBot(pool: Pool, s: Signalement) {
  if (s.auteur !== "locataire" || s.titre !== "") throw new Error("Accès refusé.");
  const compte = await compteConnecte();
  return declarerIncident(pool,s,async (db,id) => {
    const photo = await dernierePhoto(db,compte,s);
    if (photo?.cle !== s.cle || photo.id !== id) {
      // Une réponse peut arriver après le début du signalement suivant.
      const deja = await db.query(
        `select 1 from socle.signalements where organization_id=$1 and auteur_id=$2 and cle=$3 and photo_id=$4`,
        [s.organisationId,compte,s.cle,id]);
      if (!deja.rowCount) throw new Error("Photo indisponible.");
    }
    return coffre(s.organisationId).signalement(db,id);
  });
}
