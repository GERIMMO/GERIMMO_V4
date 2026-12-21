import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import type { NatureCharge } from "@/lib/charges";

type Fait = {
  id: string;
  organization_id: string;
  type: string;
  version: number;
  donnees: Record<string, string>;
};

export type ReferenceFacture = {
  organisationId: string;
  factureId: string;
  interventionId: string;
  evenementId: string;
};

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const valide = (v: string) => typeof v === "string" && uuid.test(v);

// Le consommateur 00 appelle cette fonction dans sa transaction de livraison.
// Le contrat v1 de 08 ne contient aucune information de facturation exploitable
// par le bail. Même après reprise, ne conserver que la première référence.
export function projeterFacture(organisationId: string, fait: Fait, connue: ReferenceFacture | null) {
  if (fait.organization_id !== organisationId || (connue && connue.organisationId !== organisationId)) {
    throw new Error("Accès refusé.");
  }
  const d = fait.donnees;
  if (fait.type !== "facture.validee" || fait.version !== 1 || !d || Array.isArray(d)
    || Object.keys(d).length !== 2 || !Object.hasOwn(d, "facture_id") || !Object.hasOwn(d, "intervention_id")
    || ![organisationId, fait.id, d.facture_id, d.intervention_id].every(valide)) {
    throw new Error("Référence de facture hors contrat.");
  }
  const ref = { organisationId, evenementId: fait.id, factureId: d.facture_id, interventionId: d.intervention_id };
  if (!connue) return { reference: ref, nouvelle: true };
  if (!valide(connue.evenementId) || connue.factureId !== ref.factureId || connue.interventionId !== ref.interventionId) {
    throw new Error("Référence de facture contradictoire.");
  }
  return { reference: connue, nouvelle: false };
}

type Bail = { organisationId: string; bailId: string; lotId: string };
type Periode = { du: string; au: string };
type Justificatif = Periode & {
  organisationId: string; factureId: string; lotId: string; posteId: string;
  documentId: string; montantCentimes: number; verifie: boolean;
};

export type PosteFacture = {
  posteId: string;
  libelle: string;
  montantCentimes: number;
  nature: NatureCharge;
  fondsTravaux: boolean;
  justificatif: Justificatif | null;
};

// Jeu de données métier simulé, séparé du message v1. Le socle devra
// vérifier le rattachement au lot et les qualifications avant raccordement.
export type DetailFacture = Periode & {
  organisationId: string; lotId: string; factureId: string; interventionId: string;
  totalCentimes: number; postes: PosteFacture[];
};

type Ligne = Pick<PosteFacture, "posteId" | "libelle" | "montantCentimes"> & {
  statut: "exclu" | "suspendu" | "retenu";
  motif: string;
  documentId: string | null;
};

// Article 23 de la loi du 6 juillet 1989 et annexe du décret 87-713.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000041587263
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000006491955
// Une suggestion par mot-clé ne constitue jamais une qualification validée.
function classer(d: DetailFacture, p: PosteFacture): Ligne {
  const { posteId, libelle, montantCentimes, justificatif: j } = p;
  const ligne = { posteId, libelle, montantCentimes, documentId: null };
  if (j && (j.organisationId !== d.organisationId || j.lotId !== d.lotId || j.factureId !== d.factureId)) {
    throw new Error("Accès refusé.");
  }
  if (p.fondsTravaux === true || p.nature === "non_recuperable") {
    return { ...ligne, statut: "exclu", motif: "À la charge du propriétaire." };
  }
  if (p.nature !== "recuperable" || p.fondsTravaux !== false || !libelle.trim()) {
    return { ...ligne, statut: "suspendu", motif: "Nature à vérifier." };
  }
  if (!j || j.verifie !== true || !valide(j.documentId) || j.posteId !== posteId
    || j.du !== d.du || j.au !== d.au || j.montantCentimes !== montantCentimes) {
    return { ...ligne, statut: "suspendu", motif: "Justificatif absent ou incohérent." };
  }
  return { ...ligne, documentId: j.documentId, statut: "retenu", motif: "Poste récupérable justifié." };
}

export function examinerFacture(
  contexte: ContexteBail | null, bail: Bail, ref: ReferenceFacture, detail: DetailFacture | null,
) {
  if (!autoriseBail(contexte, bail, "modifierBail") || bail.organisationId !== ref.organisationId
    || !valide(bail.lotId) || ![ref.factureId, ref.interventionId, ref.evenementId].every(valide)) {
    throw new Error("Accès refusé.");
  }
  if (!detail) return { etat: "reference_seule" as const };
  if (detail.organisationId !== ref.organisationId || detail.lotId !== bail.lotId
    || detail.factureId !== ref.factureId || detail.interventionId !== ref.interventionId) {
    throw new Error("Accès refusé.");
  }
  if (dateCivile(detail.du) > dateCivile(detail.au)) throw new Error("Période de facture incohérente.");
  if (!Number.isSafeInteger(detail.totalCentimes) || detail.totalCentimes <= 0 || !detail.postes.length) {
    throw new Error("Facture incomplète.");
  }
  const postes = new Set<string>();
  let total = 0;
  let recuperable = 0;
  const lignes: Ligne[] = [];
  for (const p of detail.postes) {
    if (!valide(p.posteId) || postes.has(p.posteId)
      || !Number.isSafeInteger(p.montantCentimes) || p.montantCentimes <= 0) {
      throw new Error("Poste de facture incohérent.");
    }
    postes.add(p.posteId);
    total += p.montantCentimes;
    if (!Number.isSafeInteger(total)) throw new Error("Total hors limites.");
    const ligne = classer(detail, p);
    if (ligne.statut === "retenu") recuperable += ligne.montantCentimes;
    lignes.push(ligne);
  }
  if (total !== detail.totalCentimes) throw new Error("Le total des postes diffère de la facture.");
  if (lignes.some(l => l.statut === "suspendu")) return { etat: "suspendue" as const, lignes };
  return { etat: "ventilee" as const, lignes, recuperableCentimes: recuperable };
}
