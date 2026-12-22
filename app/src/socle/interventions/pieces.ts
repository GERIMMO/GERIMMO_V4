import "server-only";
import { imagePrivee } from "./image";
import type { Pool, PoolClient } from "pg";
import { compteConnecte } from "../droits-bail";
import { verifierHabitant, type Logement } from "../droits-intervention";
import type { Mission } from "../confirmation-intervention";
import { missionArtisan } from "../missions";
import type { DepotPrive } from "../signalements";
import type { Justificatifs } from "../factures-missions";
import { factureExemple } from "../recette-exemples";
import { dansTransaction } from "../transaction";

type Depot = { type: "signalement"; logement: Logement } | { type: "apres" | "facture"; mission: Mission };

export async function deposerPiece(pool: Pool, depot: Depot, cle: string, fichier?: File) {
  const auteur = await compteConnecte();
  const logement = depot.type === "signalement" ? depot.logement : null;
  const mission = depot.type === "signalement" ? null : depot.mission;
  const org = logement?.organisationId ?? mission?.organisationId;
  if (!org || (!logement && !mission)) throw new Error("Accès refusé.");
  return dansTransaction(pool, async db => {
    let centimes: number | null = null;
    if (logement) await verifierHabitant(db,auteur,logement);
    if (mission) {
      await missionArtisan(db,mission,auteur);
      const { rows: [rapport] } = await db.query(
        `select fin,photo_id,montant_centimes from socle.suivi_missions
          where organization_id=$1 and intervention_id=$2 and repondu_par=$3 and debut is not null for share`,
        [org,mission.interventionId,auteur]);
      if (!rapport || (depot.type === "facture" && !rapport.fin)) throw new Error("Étape indisponible.");
      if (depot.type === "apres" && rapport.fin) {
        // Une réponse réseau perdue peut conduire à renvoyer la même photo.
        // Après la fin, seule la pièce exacte du compte rendu est récupérable.
        const deja = await db.query(
          `select id from socle.pieces_interventions where organization_id=$1 and intervention_id=$2
             and auteur_id=$3 and type_piece='apres' and id=$4 and cle=$5 and contenu=$6`,
          [org,mission.interventionId,auteur,rapport.photo_id,cle,await imagePrivee(fichier)]);
        if (!deja.rowCount) throw new Error("Mission terminée.");
        return String(deja.rows[0].id);
      }
      if (depot.type === "facture") centimes = Number(rapport.montant_centimes);
    }
    // Pour la recette R4, le serveur produit le PDF fictif et son montant d’un seul tenant.
    // Aucun PDF ou montant déclaré vérifié par le navigateur n’est accepté.
    const contenu = centimes !== null && mission
      ? Buffer.from(factureExemple(centimes / 100,mission.interventionId),"base64")
      : await imagePrivee(fichier);
    const { rows: [piece] } = await db.query(
      `insert into socle.pieces_interventions as p
        (organization_id,auteur_id,cle,type_piece,lot_id,bail_id,intervention_id,centimes,contenu)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (organization_id,auteur_id,type_piece,cle) do update set cle=p.cle
        where p.lot_id is not distinct from excluded.lot_id and p.bail_id is not distinct from excluded.bail_id
          and p.intervention_id is not distinct from excluded.intervention_id and p.contenu=excluded.contenu
       returning id`,[org,auteur,cle,depot.type,logement?.lotId,logement?.bailId,mission?.interventionId,centimes,contenu]);
    if (!piece) throw new Error("Dépôt déjà utilisé.");
    return String(piece.id);
  });
}

// Ces lecteurs restent dans la transaction du service qui contrôle l’accès au dossier.
export function coffre(organisationId: string) {
  async function piece(db: PoolClient,id: string,type: Depot["type"]) {
    const { rows: [p] } = await db.query(
      `select auteur_id,lot_id,bail_id,intervention_id,contenu,centimes
       from socle.pieces_interventions where organization_id=$1 and id=$2 and type_piece=$3 for share`,
      [organisationId,id,type]);
    return p;
  }
  const signalement: DepotPrive = async (db,photoId) => {
    const p = await piece(db,photoId,"signalement");
    return p && { organisationId, auteurId: p.auteur_id, photoId, lotId: p.lot_id, bailId: p.bail_id,
      contenu: p.contenu, prive: true, imageVerifiee: true };
  };
  const justificatifs: Justificatifs = {
    photo: async (db,photoId) => {
      const p = await piece(db,photoId,"apres");
      return p && { organisationId, auteurId: p.auteur_id, interventionId: p.intervention_id, photoId,
        contenu: p.contenu, prive: true, imageVerifiee: true, etape: "apres" };
    },
    facture: async (db,documentId) => {
      const p = await piece(db,documentId,"facture");
      return p && { organisationId, auteurId: p.auteur_id, interventionId: p.intervention_id, documentId,
        contenu: p.contenu, prive: true, verifie: true, centimes: Number(p.centimes) };
    },
  };
  return { signalement, justificatifs };
}
