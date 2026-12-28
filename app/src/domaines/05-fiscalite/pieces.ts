import "server-only";
import { uuid, type Fait } from "./rapprochement";

export type ReferencePiece = {
  organisationId: string;
  evenementId: string;
  type: "facture.validee" | "depot.restitue";
  pieceId: string;
  dossierId: string;
};

// Le contrat v1 relie la facture à son intervention ou la restitution à son bail.
// Aucun des deux messages ne permet de comptabiliser un nouveau mouvement.
export function rapprocherPiece(organisationId: string, fait: Fait, connue: ReferencePiece | null) {
  if (fait.organization_id !== organisationId || (connue !== null && connue.organisationId !== organisationId)) {
    throw new Error("Accès refusé.");
  }
  const { type, donnees } = fait;
  if ((type !== "facture.validee" && type !== "depot.restitue") || fait.version !== 1
    || !donnees || typeof donnees !== "object" || Array.isArray(donnees)) {
    throw new Error("Pièce hors contrat.");
  }
  const [piece, dossier] = type === "facture.validee"
    ? ["facture_id", "intervention_id"]
    : ["restitution_id", "bail_id"];
  if (Object.keys(donnees).length !== 2 || !Object.hasOwn(donnees, piece) || !Object.hasOwn(donnees, dossier)
    || ![organisationId, fait.id, donnees[piece], donnees[dossier]].every(uuid)) {
    throw new Error("Pièce hors contrat.");
  }

  const pieceId = donnees[piece];
  const dossierId = donnees[dossier];
  // Le socle recherche par pièce ou par dossier dans l'organisation, pour ce type.
  // Une seconde annonce du même lien conserve la trace de la première.
  if (connue !== null && (!uuid(connue.evenementId) || connue.type !== type
    || connue.pieceId !== pieceId || connue.dossierId !== dossierId)) {
    throw new Error("Lien de pièce contradictoire.");
  }
  const reference: ReferencePiece = {
    organisationId, evenementId: connue?.evenementId ?? fait.id, type, pieceId, dossierId,
  };
  return { reference, nouvelle: connue === null };
}
