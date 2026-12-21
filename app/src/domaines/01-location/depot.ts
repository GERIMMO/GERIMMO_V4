import "server-only";
import { ajouterMois } from "@/lib/delai-conge-bailleur";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

type Bail = { organisationId: string; bailId: string; lotId: string };
type Sortie = Bail & { edlId: string };
type Piece = Bail & { documentId: string; disponible: boolean; verifiee: boolean };
type Decision = Sortie & { ligneId: string; compteId: string; montantCentimes: number; documentId: string };

export type Retenue = Sortie & {
  ligneId: string;
  libelle: string;
  coutCentimes: number;
  justificatif: Piece | null;
  validation: Decision | null;
} & (
  | { nature: "loyer" | "charges" | "usure" }
  | {
    nature: "degradation";
    elementId: string;
    imputable: boolean;
    grille: (Bail & { reference: string; ageMois: number; dureeMois: number; lineaireVerifiee: boolean }) | null;
  }
);

// Le serveur fournit les constats signés et les pièces de ce seul bail.
// La conformité et l'imputabilité sont vérifiées séparément. Une photo
// différente ou une nouvelle valeur de compteur ne les établit pas.
export type DossierDepot = Sortie & {
  depotRecuCentimes: number;
  entreeId: string | null;
  conformite: "conforme" | "non_conforme" | null;
  ecarts: readonly string[];
  remise: (Bail & { le: string; preuveId: string; definitiveVerifiee: boolean }) | null;
  lignes: readonly Retenue[];
};

function verifierPerimetre(contexte: ContexteBail | null, d: DossierDepot) {
  const memeBail = (r: Bail) => r.organisationId === d.organisationId && r.bailId === d.bailId && r.lotId === d.lotId;
  if (!autoriseBail(contexte, d, "modifierBail") || !d.lotId.trim() || !d.edlId.trim()
    || (d.remise && !memeBail(d.remise)) || d.lignes.some(r => !memeBail(r) || r.edlId !== d.edlId
      || (r.justificatif && !memeBail(r.justificatif))
      || (r.nature === "degradation" && r.grille && !memeBail(r.grille))
      || (r.validation && (!memeBail(r.validation) || r.validation.edlId !== r.edlId
        || r.validation.ligneId !== r.ligneId || r.validation.compteId !== contexte?.compteId)))) {
    throw new Error("Accès refusé.");
  }
}

function montant(centimes: number) {
  if (!Number.isSafeInteger(centimes) || centimes < 0) throw new Error("Montant à vérifier.");
  return centimes;
}

// Convention de la grille linéaire vérifiée pour cet élément, sans durée
// de vie légale inventée. Arrondi au centime le plus proche, une seule fois.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032324427
function proposer(d: DossierDepot, r: Retenue) {
  if (!montant(r.coutCentimes)) throw new Error("Coût à vérifier.");
  if (r.nature === "loyer" || r.nature === "charges") return r.coutCentimes;
  if (r.nature === "usure") return 0;
  if (r.nature !== "degradation") throw new Error("Retenue inconnue.");
  if (r.imputable === false) return 0;
  if (!d.entreeId || d.conformite !== "non_conforme" || !r.elementId.trim()
    || !d.ecarts.includes(r.elementId) || r.imputable !== true) return null;
  const g = r.grille;
  if (!g?.reference.trim() || g.lineaireVerifiee !== true
    || !Number.isSafeInteger(g.ageMois) || g.ageMois < 0
    || !Number.isSafeInteger(g.dureeMois) || g.dureeMois <= 0) return null;
  const duree = BigInt(g.dureeMois);
  const produit = BigInt(r.coutCentimes) * BigInt(Math.max(0, g.dureeMois - g.ageMois));
  return Number((produit + duree / BigInt(2)) / duree);
}

function examiner(d: DossierDepot, r: Retenue) {
  const proposition = proposer(d, r);
  const piece = r.justificatif;
  const decision = r.validation;
  if (proposition === null) return { etat: "a_verifier" as const, proposition };
  if (!proposition) {
    return { etat: decision ? "a_verifier" as const : "exclue" as const, proposition };
  }
  if (!piece?.documentId.trim() || piece.disponible !== true || piece.verifiee !== true) {
    return { etat: "justificatif_manquant" as const, proposition };
  }
  if (!decision || decision.documentId !== piece.documentId || decision.montantCentimes !== proposition) {
    return { etat: "a_valider" as const, proposition };
  }
  return { etat: "validee" as const, proposition };
}

// Article 22. L'échéance court à la remise effective des clés, même si
// une pièce manque. En cas de doute, garder le premier rappel (Q136).
// https://www.service-public.gouv.fr/particuliers/vosdroits/F31269
export function preparerDepot(contexte: ContexteBail | null, d: DossierDepot, jourParis: string) {
  verifierPerimetre(contexte, d);
  const jour = dateCivile(jourParis);
  const depot = montant(d.depotRecuCentimes);
  if (d.entreeId !== null && (!d.entreeId.trim() || d.entreeId === d.edlId)) {
    throw new Error("Constats à vérifier.");
  }
  const cles = d.remise;
  if (cles && (dateCivile(cles.le) > jour || !cles.preuveId.trim())) throw new Error("Remise à vérifier.");
  const remiseLe = cles?.definitiveVerifiee === true ? cles.le : null;
  const delaiMois = !d.entreeId ? null : d.conformite === "conforme" ? 1 : d.conformite === "non_conforme" ? 2 : null;
  const echeance = remiseLe && delaiMois ? ajouterMois(remiseLe, delaiMois) : null;
  const alerte = echeance ?? (remiseLe && ajouterMois(remiseLe, 1));
  const vues = new Set<string>();
  let impayes = 0;
  let degradations = 0;
  const lignes = d.lignes.map(r => {
    if (!r.ligneId.trim() || vues.has(r.ligneId) || !r.libelle.trim()) throw new Error("Ligne à vérifier.");
    vues.add(r.ligneId);
    const avis = examiner(d, r);
    const retenu = avis.etat === "validee" ? avis.proposition : 0;
    if (r.nature === "degradation") degradations = montant(degradations + retenu);
    else impayes = montant(impayes + retenu);
    return { ligneId: r.ligneId, libelle: r.libelle, nature: r.nature, coutCentimes: r.coutCentimes,
      decoteCentimes: r.nature === "degradation" && avis.proposition !== null && r.imputable === true
        ? r.coutCentimes - avis.proposition : null,
      etat: avis.etat, propositionCentimes: avis.proposition, retenuCentimes: retenu,
      documentId: avis.etat === "validee" ? r.justificatif!.documentId : null };
  });
  const aRevoir = lignes.some(l => l.etat !== "validee" && l.etat !== "exclue");
  // Les impayés s'imputent en premier. Un dépassement n'est ni un
  // remboursement négatif ni une nouvelle dette enregistrée automatiquement.
  const reste = depot - montant(impayes + degradations);
  return {
    remiseLe, echeance, alerte, lignes, depotRecuCentimes: depot,
    impayesCentimes: impayes, degradationsCentimes: degradations,
    solde: !remiseLe || aRevoir ? null : {
      aRendreCentimes: Math.max(0, reste), excedentCentimes: Math.max(0, -reste),
      imputeImpayesCentimes: Math.min(depot, impayes),
      imputeDegradationsCentimes: Math.min(Math.max(0, depot - impayes), degradations),
    },
  };
}

export type DecompteDepot = ReturnType<typeof preparerDepot>;
