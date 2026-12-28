import "server-only";
import { autoriseBail, type ContexteBail } from "@/domaines/01-location/acces";
import { controlerPieces, type DossierPieces } from "@/domaines/01-location/pieces";
import { compteConnecte } from "./encaissements";

type Cible = { organisationId: string; bailId: string };

// Adaptateur privé de 00. Les deux lectures sont liées à la même session
// serveur. Seuls les rapports courants accessibles à ce compte sont fournis.
// Aucune URL de stockage, clé privilégiée ou donnée de locataire en sortie.
export type SourcePieces = {
  droits(compteId: string, cible: Cible): Promise<ContexteBail | null>;
  dossierAutorise(compteId: string, cible: Cible): Promise<DossierPieces | null>;
};

export async function examinerPiecesBail(source: SourcePieces, cible: Cible) {
  const compteId = await compteConnecte();
  const droits = await source.droits(compteId, cible);
  if (droits?.compteId !== compteId || !autoriseBail(droits, cible, "modifierBail")) {
    throw new Error("Accès refusé");
  }
  const bail = await source.dossierAutorise(compteId, cible);
  if (!bail || bail.bailId !== cible.bailId || bail.organisationId !== cible.organisationId) {
    throw new Error("Accès refusé");
  }

  const { blocages, requis } = controlerPieces(droits, bail);
  // Aucun dossier partiel ne doit être confondu avec une liste prête à signer.
  if (blocages.length) return { blocages, pieces: [], reference: null };

  const pieces = bail.pieces
    .filter(p => requis.includes(p.type))
    .map(({ type, documentId, realiseLe, valableJusquAu }) => ({ type, documentId, realiseLe, valableJusquAu }));
  const r = bail.reference;
  const reference = r ? { source: r.source, du: r.du, au: r.au, plafondCentimes: r.plafondCentimes } : null;
  return { blocages, pieces, reference };
}
