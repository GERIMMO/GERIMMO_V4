import "server-only";
import { expirationCrepPositif, expirationDiagnostic } from "@/lib/documents-bail";
import { jourValide } from "@/lib/presentation-document";
import { evaluerQualificationDiagnostic, type QualificationDiagnostic } from "@/lib/qualification-diagnostics";
import { estClasseDpe, statutDecence, territoireDuCodePostal, validiteDpe } from "@/lib/renovation/regles";
import { autoriseBail, type ContexteBail } from "./acces";

const libelles = {
  dpe: "Diagnostic de performance énergétique",
  plomb: "Constat de risque d’exposition au plomb",
  gaz: "Diagnostic gaz",
  electricite: "Diagnostic électricité",
  erp: "État des risques",
  bruit: "État des nuisances sonores aériennes",
};
type Diagnostic = keyof typeof libelles;
type Cible = { organisationId: string; bailId: string };
type Piece = Cible & {
  bienId: string;
  lotId: string | null;
  type: Diagnostic;
  documentId: string;
  realiseLe: string;
  valableJusquAu: string | null;
  validiteVerifiee: boolean;
  classeDpe?: string;
  plombAuSeuilOuPlus?: boolean;
};

// Les références et les pièces courantes viennent de 00, jamais du formulaire.
// Le montant maximal hors complément est déjà calculé pour ce logement
// à partir de la référence majorée et de la surface habitable vérifiées.
type Reference = Cible & {
  lotId: string;
  source: string;
  du: string;
  au: string;
  plafondCentimes: number;
};

export type DossierPieces = Cible & {
  bienId: string;
  lotId: string;
  codePostal: string;
  signatureLe: string;
  anneeConstruction: number | null;
  installations: readonly QualificationDiagnostic[];
  risquesRequis: boolean | null;
  bruitRequis: boolean | null;
  pieces: readonly Piece[];
  encadrement: "applicable" | "hors_zone" | "a_verifier";
  reference: Reference | null;
  loyerHcCentimes: number;
  complementCentimes: number;
  justification: string;
  complementAdmissibleVerifie: boolean;
};

function verifierAcces(contexte: ContexteBail | null, bail: DossierPieces) {
  const memeBail = (c: Cible) => c.organisationId === bail.organisationId && c.bailId === bail.bailId;
  if (!autoriseBail(contexte, bail, "modifierBail") || !bail.lotId.trim() || !bail.bienId.trim()
    || (bail.reference && (!memeBail(bail.reference) || bail.reference.lotId !== bail.lotId))) {
    throw new Error("Accès refusé");
  }
  for (const piece of bail.pieces) {
    const niveauBien = piece.type === "erp" || piece.type === "bruit";
    if (!memeBail(piece) || piece.bienId !== bail.bienId
      || (piece.lotId !== bail.lotId && !(niveauBien && piece.lotId === null))) {
      throw new Error("Accès refusé");
    }
  }
}

// Dossier technique à la signature, loi du 6 juillet 1989, article 3-3.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000043978254
// https://www.service-public.gouv.fr/particuliers/vosdroits/F33463
function diagnosticsRequis(bail: DossierPieces, blocages: string[]) {
  const requis: Diagnostic[] = ["dpe"];
  const annee = bail.anneeConstruction;
  if (!annee || !Number.isInteger(annee) || annee < 1 || annee > new Date(bail.signatureLe).getUTCFullYear()) {
    blocages.push("Précisez l’année de construction pour vérifier la présence de plomb.");
  } else if (annee < 1949) requis.push("plomb");
  for (const type of ["gaz", "electricite"] as const) {
    const installations = bail.installations.filter(i => i.type === type);
    const obligation = evaluerQualificationDiagnostic(type,
      installations.length === 1 ? installations[0] : undefined, bail.signatureLe);
    if (obligation === "a_preciser") blocages.push("Précisez l’installation pour le diagnostic " + libelles[type] + ".");
    if (obligation === "necessaire") requis.push(type);
  }
  for (const type of ["erp", "bruit"] as const) {
    const exigible = type === "erp" ? bail.risquesRequis : bail.bruitRequis;
    if (exigible === true) requis.push(type);
    else if (exigible !== false) blocages.push("Vérifiez le zonage pour la pièce « " + libelles[type] + " ».");
  }
  return requis;
}

function controlerPiece(type: Diagnostic, bail: DossierPieces, blocages: string[]) {
  const rapports = bail.pieces.filter(p => p.type === type);
  const piece = rapports[0];
  const nom = libelles[type];
  if (!piece?.documentId.trim()) return blocages.push(nom + " à joindre.");
  if (rapports.length !== 1) return blocages.push(nom + " en double. Vérifiez le rapport à retenir.");
  if (piece.validiteVerifiee !== true || !jourValide(piece.realiseLe) || piece.realiseLe > bail.signatureLe) {
    return blocages.push(nom + " à vérifier pour la date de signature.");
  }
  const fin = piece.valableJusquAu;
  if (fin !== null || !["plomb", "bruit"].includes(type)) {
    if (!jourValide(fin)) return blocages.push(nom + " sans date de validité vérifiée.");
    if (fin < bail.signatureLe) return blocages.push(nom + " expiré à la signature.");
  }
  // Le terme saisi sur le rapport ne peut prolonger la durée légale.
  // https://www.service-public.gouv.fr/particuliers/vosdroits/F12239
  // https://www.service-public.gouv.fr/particuliers/vosdroits/F17337
  // https://www.service-public.gouv.fr/particuliers/vosdroits/F18692
  // https://www.service-public.gouv.fr/particuliers/vosdroits/F1142
  if (type === "plomb" && typeof piece.plombAuSeuilOuPlus !== "boolean") {
    return blocages.push("Vérifiez le résultat du constat de risque d’exposition au plomb.");
  }
  if (type === "erp" || type === "gaz" || type === "electricite"
    || (type === "plomb" && piece.plombAuSeuilOuPlus)) {
    const limite = type === "plomb" ? expirationCrepPositif(piece.realiseLe) : expirationDiagnostic(type, piece.realiseLe);
    if (!limite || bail.signatureLe >= limite) blocages.push(nom + " à renouveler avant la signature.");
  }
  if (type !== "dpe") return;
  const territoire = territoireDuCodePostal(bail.codePostal);
  if (!territoire || !estClasseDpe(piece.classeDpe)) {
    return blocages.push("Vérifiez le territoire et la classe énergétique du logement.");
  }
  if (!validiteDpe(piece.realiseLe, fin, bail.signatureLe).valable) {
    return blocages.push("Renouvelez le diagnostic de performance énergétique.");
  }
  // Calendrier territorial, article 3 bis du décret du 30 janvier 2002.
  // https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000047983547
  const statut = statutDecence(piece.classeDpe, territoire, bail.signatureLe);
  if (statut.etat === "interdit") {
    blocages.push("Classe " + piece.classeDpe + " incompatible avec ce nouveau bail dans ce territoire depuis le "
      + statut.depuis.split("-").reverse().join("/") + ".");
  }
}

// Article 140 III de la loi ELAN. L'admissibilité des caractéristiques du
// logement doit être établie séparément. Un texte libre seul ne suffit pas.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000043977071
function controlerLoyer(bail: DossierPieces, blocages: string[]) {
  const { loyerHcCentimes, complementCentimes, reference, signatureLe } = bail;
  if (!Number.isSafeInteger(loyerHcCentimes) || loyerHcCentimes <= 0
    || !Number.isSafeInteger(complementCentimes) || complementCentimes < 0 || complementCentimes >= loyerHcCentimes) {
    return blocages.push("Vérifiez le loyer hors charges et le complément.");
  }
  if (bail.encadrement === "hors_zone" && !complementCentimes && !reference) return;
  if (bail.encadrement !== "applicable" || !reference?.source.trim()
    || !jourValide(reference.du) || !jourValide(reference.au) || signatureLe < reference.du || signatureLe > reference.au
    || !Number.isSafeInteger(reference.plafondCentimes) || reference.plafondCentimes <= 0) {
    return blocages.push("Vérifiez l’encadrement et l’arrêté applicable à la date du bail.");
  }
  const base = loyerHcCentimes - complementCentimes;
  if (base > reference.plafondCentimes) blocages.push("Le loyer de base dépasse le plafond local du logement.");
  if (!complementCentimes) return;
  const classe = bail.pieces.find(p => p.type === "dpe")?.classeDpe;
  if (classe === "F" || classe === "G") blocages.push("Le complément est interdit pour cette classe énergétique.");
  if (base !== reference.plafondCentimes || !bail.justification.trim() || bail.complementAdmissibleVerifie !== true) {
    blocages.push("Vérifiez le loyer majoré et justifiez le complément par des caractéristiques admissibles.");
  }
}

export function controlerPieces(contexte: ContexteBail | null, bail: DossierPieces) {
  verifierAcces(contexte, bail);
  const blocages: string[] = [];
  if (!jourValide(bail.signatureLe)) return { blocages: ["Indiquez une date de signature valide."], requis: [] };
  if (bail.signatureLe < "2025-01-01") {
    return { blocages: ["Vérifiez les règles antérieures à 2025 pour ce bail historique."], requis: [] };
  }
  const requis = diagnosticsRequis(bail, blocages);
  for (const type of requis) controlerPiece(type, bail, blocages);
  controlerLoyer(bail, blocages);
  return { blocages, requis };
}
