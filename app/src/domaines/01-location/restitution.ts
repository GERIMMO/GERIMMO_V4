import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { ContexteBail } from "./acces";
import { suivreDepot, type SuiviDepot } from "./retard";

type Cible = { organisationId: string; bailId: string; lotId: string; edlId: string };
export type DepotPrive = Cible & { restitutionId: string };
export type DocumentDepot = Cible & { documentId: string; communicable: boolean; texte: string };
export type ArchiveDepot = { suivi: SuiviDepot; pieces: DocumentDepot[] };
export type Reglement = {
  terme: "initial" | "regularisation";
  preuveId: string;
  le: string;
  principalCentimes: number;
  majorationCentimes: number;
};
export type PreuveDepot = DepotPrive & Reglement & {
  beneficiaires: string[];
  reglementEffectifVerifie: boolean;
};

export function memeSortie(a: Cible, b: Cible) {
  return a.organisationId === b.organisationId && a.bailId === b.bailId
    && a.lotId === b.lotId && a.edlId === b.edlId;
}

// Une seule pièce par référence, y compris si plusieurs retenues reposent
// sur le même devis. Aucune preuve bancaire dans la copie du locataire.
export function verifierArchive(contexte: ContexteBail, archive: ArchiveDepot, jour: string) {
  const { suivi, pieces } = archive;
  if (suivi.initial.solde || suivi.regularisation.solde) throw new Error("Règlement à enregistrer séparément.");
  const { decompte } = suivreDepot(contexte, suivi, jour);
  if (!decompte.solde) throw new Error("Décompte incomplet.");
  const attendus = new Set(decompte.lignes.flatMap(l => l.documentId ? [l.documentId] : []));
  if (suivi.provision) {
    attendus.add(suivi.provision.documentId);
    const approbation = suivi.provision.approbation;
    if (approbation) {
      attendus.add(approbation.documentId);
      if (approbation.retenue) attendus.add(approbation.retenue.documentId);
    }
  }
  for (const piece of pieces) {
    if (!memeSortie(piece, suivi.dossier) || !attendus.delete(piece.documentId)
      || piece.communicable !== true || !piece.texte.trim()) throw new Error("Justificatif à vérifier.");
  }
  if (attendus.size) throw new Error("Justificatif indisponible.");
}

// L'approbation des comptes peut arriver plus tard. Elle complète
// l'archive sans modifier le premier calcul ni remplacer un justificatif.
export function verifierSuite(avant: ArchiveDepot, apres: ArchiveDepot) {
  const suite = structuredClone(apres.suivi);
  const accord = avant.suivi.provision?.approbation;
  if (suite.provision && !accord) suite.provision.approbation = null;
  if (suite.provision?.approbation && accord && !accord.retenue) suite.provision.approbation.retenue = null;
  if (!isDeepStrictEqual(suite, avant.suivi) || avant.pieces.some(p =>
    !isDeepStrictEqual(p, apres.pieces.find(a => a.documentId === p.documentId)))) {
    throw new Error("Décompte déjà figé.");
  }
}

export function verifierReglement(c: DepotPrive, preuve: PreuveDepot | null, id: string, destinataires: string[]) {
  if (!preuve || !memeSortie(c, preuve) || c.restitutionId !== preuve.restitutionId
    || !["initial", "regularisation"].includes(preuve.terme)
    || preuve.preuveId !== id || !id.trim() || preuve.reglementEffectifVerifie !== true
    || !Number.isSafeInteger(preuve.principalCentimes) || preuve.principalCentimes <= 0
    || !Number.isSafeInteger(preuve.majorationCentimes) || preuve.majorationCentimes < 0
    || !destinataires.length || !isDeepStrictEqual([...preuve.beneficiaires].sort(), [...destinataires].sort())) {
    throw new Error("Preuve de règlement invalide.");
  }
  return preuve;
}

export function bilanDepot(contexte: ContexteBail, archive: ArchiveDepot, reglements: Reglement[], jour: string) {
  const suivi = structuredClone(archive.suivi);
  for (const r of reglements) {
    if (suivi[r.terme].solde) throw new Error("Terme déjà réglé.");
    const { organisationId, lotId, edlId, bailId } = suivi.dossier;
    suivi[r.terme].solde = {
      organisationId, lotId, edlId, bailId,
      documentId: r.preuveId, verifie: true, le: r.le, montantCentimes: r.principalCentimes,
    };
  }
  const calcul = suivreDepot(contexte, suivi, jour);
  const { premier, second, majorationCentimes } = calcul;
  const solde = (terme: typeof premier) => terme.duCentimes === 0 || !!terme.regleLe;
  const termine = solde(premier) && (!second || solde(second));
  const verse = reglements.reduce((s, r) => s + r.majorationCentimes, 0);
  if (!Number.isSafeInteger(verse) || (majorationCentimes !== null && verse > majorationCentimes)
    || (termine && reglements.length && (majorationCentimes === null || verse !== majorationCentimes))) {
    throw new Error("Majoration à vérifier.");
  }
  return { calcul, termine };
}
