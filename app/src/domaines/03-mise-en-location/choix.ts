import "server-only";
import { estUuid } from "@/lib/identifiants";
import { comparerCandidatures, type CadreComparaison, type DossierComparaison } from "./comparaison";
import { consulterPartage, type LectureDepot } from "./dossier";

type Portee = Pick<CadreComparaison, "usage" | "organisationId" | "offreId"> & {
  lotId: string;
  evenementVacanceId: string;
};
type Candidature = DossierComparaison & {
  numero: number; // Référence opaque stable de présentation, sans lien avec le rang.
  candidatId: string;
  partageId: string | null;
  etat: "active" | "retiree";
};
export type LectureChoix = CadreComparaison & Portee & {
  logement: string;
  revisionOffre: number;
  ouverte: boolean;
  candidatures: readonly Candidature[];
};
export type ReferenceChoix = {
  offreId: string;
  revisionOffre: number;
  candidatureId: string;
  revision: number;
};
export type Confirmation = ReferenceChoix & { confirmation: true };
type Relire = () => Promise<LectureChoix | null>;

// 00 fournira l'offre et les droits à jour côté serveur. Les dossiers
// réels restent fermés comme dans la comparaison en attendant Q127.
function preparer(contexte: Portee, source: LectureChoix | null) {
  if (contexte.usage !== "essai" || !source || source.ouverte !== true || source.usage !== contexte.usage
      || !Number.isSafeInteger(source.revisionOffre) || source.revisionOffre < 1
      || !source.logement.trim()) return null;
  for (const cle of ["organisationId", "offreId", "lotId", "evenementVacanceId"] as const) {
    if (!estUuid(contexte[cle]) || contexte[cle] !== source[cle]) return null;
  }
  const ids = source.candidatures.map(c => c.candidatureId.toLowerCase());
  if (new Set(ids).size !== ids.length) return null;
  const actives = source.candidatures.filter(c => c.etat === "active");
  const tableau = comparerCandidatures(source, actives);
  if (!tableau || new Set(actives.map(c => c.numero)).size !== actives.length) return null;
  if (actives.some(c => !estUuid(c.candidatId) || !Number.isSafeInteger(c.numero) || c.numero < 1)) return null;
  const parId = new Map(actives.map(c => [c.candidatureId, c]));
  const sansRang = tableau.aCompleter.map(ligne => ({ ...ligne, rang: null }));
  const lignes = [...tableau.classes, ...sansRang].map(ligne => {
    const dossier = parId.get(ligne.candidatureId)!;
    return {
      numero: dossier.numero,
      consultable: estUuid(dossier.partageId),
      reference: { offreId: source.offreId, revisionOffre: source.revisionOffre,
        candidatureId: ligne.candidatureId, revision: ligne.revision },
      rang: ligne.rang,
      couverture: ligne.couverture, completude: ligne.completude,
    };
  });
  return { vue: { logement: source.logement, lignes }, parId };
}

export function voirChoix(contexte: Portee, source: LectureChoix | null) {
  return preparer(contexte, source)?.vue ?? null;
}
export type VueChoix = ReturnType<typeof voirChoix>;

function retrouver(contexte: Portee, source: LectureChoix | null, reference: ReferenceChoix) {
  if (!source || reference.offreId !== source.offreId
      || source.revisionOffre !== reference.revisionOffre) return null;
  const dossier = preparer(contexte, source)?.parId.get(reference.candidatureId);
  return dossier && dossier.revision === reference.revision ? dossier : null;
}

export async function voirJustificatifs(contexte: Portee, reference: ReferenceChoix,
  relire: Relire, lireDepot: (candidatId: string) => Promise<LectureDepot | null>,
  ouvrir: (partageId: string, version: number) => Promise<void>) {
  if (contexte.usage !== "essai") return false;
  const dossier = retrouver(contexte, await relire(), reference);
  if (!dossier?.partageId) return false;
  return consulterPartage({ ...contexte, acteur: "proprietaire", candidatId: dossier.candidatId },
    dossier.partageId, dossier.revision, () => lireDepot(dossier.candidatId), ouvrir);
}

// Aucune émission ici. 03-17 contrôlera et enregistrera le choix sous verrou.
// La commande d'essai ne reprend ni le classement ni les montants du navigateur.
export async function confirmerChoix(contexte: Portee, demande: Confirmation,
  relire: Relire, commander: (choix: Portee & ReferenceChoix) => Promise<void>) {
  if (contexte.usage !== "essai" || demande.confirmation !== true
      || Object.keys(demande).some(cle =>
        !["offreId", "revisionOffre", "candidatureId", "revision", "confirmation"].includes(cle))) return false;
  const source = await relire();
  const dossier = retrouver(contexte, source, demande);
  if (!source || !dossier) return false;
  await commander({
    usage: "essai", organisationId: source.organisationId, lotId: source.lotId,
    evenementVacanceId: source.evenementVacanceId, offreId: source.offreId, revisionOffre: source.revisionOffre,
    candidatureId: dossier.candidatureId, revision: dossier.revision,
  });
  return true;
}
