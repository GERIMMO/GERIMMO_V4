import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import type { AppelPourPiece, Imputation } from "./recu";

type Destinataire = { organisationId: string; bailId: string; compteId: string; personneId: string };
export type Reception = { numerique: boolean; modifieLe: string | null };
export type ChoixReception = { numerique: boolean; adresse: string | null };
type Piece = {
  organisationId: string;
  bailId: string;
  appelId: string;
  personneId: string;
  documentId: string;
  nature: "recu" | "quittance";
  montantCentimes: number;
  date: string;
  texte: string;
};

export type DossierLocataire = Destinataire & {
  logement: string;
  adresse: string | null;
  peutAccepter: boolean;
  reception: Reception;
  termes: (AppelPourPiece & { resteCentimes: number; versements: Imputation[]; pieces: Piece[] })[];
};

function verifier(contexte: ContexteBail | null, d: DossierLocataire) {
  if (!autoriseBail(contexte, d, "lireLoyers") || contexte?.lien?.role !== "locataire"
    || contexte.compteId !== d.compteId || !d.personneId.trim()) throw new Error("Accès refusé.");
  const ids = new Set<string>();
  for (const terme of d.termes) {
    if (terme.organisationId !== d.organisationId || terme.bailId !== d.bailId
      || [...terme.pieces, ...terme.versements].some((ligne) =>
        ligne.organisationId !== d.organisationId || ligne.bailId !== d.bailId || ligne.appelId !== terme.appelId)) {
      throw new Error("Accès refusé.");
    }
    let quittanceVue = false;
    for (const piece of terme.pieces) {
      if (piece.personneId !== d.personneId || !piece.documentId || ids.has(piece.documentId)) {
        throw new Error("Accès refusé.");
      }
      ids.add(piece.documentId);
      if (piece.nature === "quittance") {
        if (quittanceVue || terme.resteCentimes !== 0 || piece.montantCentimes !== terme.montantDuCentimes) {
          throw new Error("Quittance incohérente.");
        }
        quittanceVue = true;
      }
    }
  }
}

function choixCourant(choix: Reception) {
  if ((choix.numerique || choix.modifieLe !== null) && !Number.isFinite(Date.parse(choix.modifieLe ?? ""))) {
    throw new Error("Date du choix indisponible.");
  }
  return { numerique: choix.numerique, modifieLe: choix.modifieLe };
}

// N'exposer à la liste ni les textes nominatifs ni les références du bail.
export function mesLoyers(contexte: ContexteBail | null, dossier: DossierLocataire) {
  verifier(contexte, dossier);
  const { logement, adresse, peutAccepter } = dossier;
  const termes = dossier.termes.map(({ periode, montantDuCentimes, resteCentimes, versements, pieces }) => ({
    periode, montantDuCentimes, resteCentimes,
    versements: versements.map(({ datePaiement, montantCentimes }) => ({ datePaiement, montantCentimes })),
    pieces: pieces.map(({ documentId, nature, montantCentimes, date }) => ({ documentId, nature, montantCentimes, date })),
  }));
  return { logement, adresse, peutAccepter, reception: choixCourant(dossier.reception), termes };
}

export type VueLocataire = ReturnType<typeof mesLoyers>;

// Relire le dossier de la session sur le serveur à chaque clic.
export function telechargerPiece(contexte: ContexteBail | null, dossier: DossierLocataire, id: string) {
  verifier(contexte, dossier);
  const piece = dossier.termes.flatMap((t) => t.pieces).find((p) => p.documentId === id);
  if (!piece) throw new Error("Accès refusé.");
  return piece.texte;
}

// L'heure et le choix effectif proviennent de l'enregistrement serveur.
// Un nouvel essai après perte de réponse conserve la date du premier accord.
export async function modifierReception(
  contexte: ContexteBail | null, dossier: DossierLocataire, choix: ChoixReception,
  enregistrer: (cible: Destinataire, choix: ChoixReception) => Promise<Reception>,
) {
  verifier(contexte, dossier);
  const { organisationId, bailId, compteId, personneId, adresse, reception } = dossier;
  if (typeof choix.numerique !== "boolean" || (choix.numerique
    && (!dossier.peutAccepter || !adresse?.trim() || choix.adresse !== adresse))) {
    throw new Error("Choix indisponible.");
  }
  if (reception.numerique === choix.numerique) return choixCourant(reception);
  const resultat = await enregistrer({ organisationId, bailId, compteId, personneId },
    { numerique: choix.numerique, adresse: choix.numerique ? adresse : null });
  if (resultat.numerique !== choix.numerique || !resultat.modifieLe) throw new Error("Choix non confirmé.");
  return choixCourant(resultat);
}
