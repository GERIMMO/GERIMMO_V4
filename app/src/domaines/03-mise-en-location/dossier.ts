import "server-only";
import { estUuid } from "@/lib/identifiants";
import { GROUPES_DECRET, pieceDecret } from "@/lib/pieces-decret-2015";
import type { Offre } from "./vacance";

export type ModeDepot = "classique" | "dossierfacile";
type Portee = Omit<Offre,"etat"> & { offreId:string; candidatId:string };
export type ContexteDepot = Portee & { usage:"essai" | "reel"; acteur:"candidat" | "proprietaire" };

// Projection fictive relue par 00. Ni URL, ni fichier, ni identité civile
// ne sont nécessaires à 03. Le partage et les pièces restent chez 12.
export type LectureDepot = Portee & {
  version:number;
  offreOuverte:boolean;
  visiteEffectuee:boolean;
  autorise:boolean;
  piecesProposees:readonly string[];
  partage:null | { id:string; etat:"actif" | "revoque" | "retire"; mode:ModeDepot; accord:boolean };
};
type Relire = () => Promise<LectureDepot | null>;
const dossiersReelsOuverts = false; // Q127, aucune durée inventée.

// https://cnil.fr/fr/location-dun-bien-immobilier-quels-justificatifs
async function lecture(contexte: ContexteDepot, acteur: ContexteDepot["acteur"], relire: Relire) {
  if (contexte.usage !== "essai" && !(dossiersReelsOuverts && contexte.usage === "reel")) return null;
  if (contexte.acteur !== acteur) return null;
  const source = await relire();
  if (!source || source.autorise !== true || source.offreOuverte !== true || source.visiteEffectuee !== true
      || !Number.isSafeInteger(source.version) || source.version < 1) return null;
  for (const cle of ["organisationId","lotId","evenementVacanceId","offreId","candidatId"] as const) {
    if (!estUuid(contexte[cle]) || contexte[cle] !== source[cle]) return null;
  }
  return source;
}

// Décret 2015-1437, annexe I. La caution a son propre parcours.
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000046074681/2026-09-08
function rubriques(source: LectureDepot) {
  const groupes = new Set(source.piecesProposees.map(code => pieceDecret(code, ["I"])?.rubrique));
  return Object.entries(GROUPES_DECRET.I).filter(([cle]) => groupes.has(cle)).map(([,nom]) => nom);
}

export async function voirDepot(contexte: ContexteDepot, relire: Relire) {
  const source = await lecture(contexte,"candidat",relire);
  return source ? { version:source.version, rubriques:rubriques(source) } : null;
}

export type VueDepot = Awaited<ReturnType<typeof voirDepot>>;
export type DemandeDepot = { mode:ModeDepot; version:number };
type Orientation = { offreId:string; candidatId:string; version:number; mode:ModeDepot; rubriques:string[] };

// Ouvrir le parcours simulé de 12 ne transmet pas une candidature.
// Un lien de partage ne démontre ni vérification ni complétude du dossier.
// https://aide.dossierfacile.logement.gouv.fr/fr/article/comment-partager-son-dossier-valide-1orckmm/
export async function orienterDepot(contexte: ContexteDepot, demande: DemandeDepot,
  relire: Relire, ouvrirParcoursFictif: (choix: Orientation) => Promise<void>) {
  const source = await lecture(contexte,"candidat",relire);
  if (!source || source.version !== demande.version
      || (demande.mode !== "classique" && demande.mode !== "dossierfacile")
      || Object.keys(demande).some(cle => cle !== "mode" && cle !== "version")) return false;
  await ouvrirParcoursFictif({
    offreId:source.offreId, candidatId:source.candidatId, version:source.version,
    mode:demande.mode, rubriques:rubriques(source),
  });
  return true;
}

// Ne rien mémoriser dans le navigateur pour consulter les pièces. Une
// référence de partage seule ne suffit jamais à rouvrir le dossier.
export async function consulterPartage(contexte: ContexteDepot, partageId: string, version: number,
  relire: Relire, consulterParcoursFictif: (id: string, version: number) => Promise<void>) {
  const source = await lecture(contexte,"proprietaire",relire);
  const partage = source?.partage;
  if (!source || source.version !== version || !partage || !estUuid(partageId) || partage.id !== partageId
      || partage.accord !== true || partage.etat !== "actif"
      || !["classique","dossierfacile"].includes(partage.mode)) return false;
  await consulterParcoursFictif(partage.id, version);
  return true;
}
