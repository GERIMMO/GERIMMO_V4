import "server-only";
import { ajouterMois } from "@/lib/delai-conge-bailleur";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import type { RegimeBail } from "./regime";

type Reference = {
  organisationId: string;
  bailId: string;
  congeId: string;
  auteurId: string;
  destinataireId: string;
};

export type ModeRemise = "lrar" | "signification" | "recepisse" | "emargement";
export type PreuveRemise = Reference & {
  preuveId: string;
  mode: ModeRemise;
  recueLe: string;
  verifiee: boolean;
};

const motifs = [
  "zone_tendue", "premier_emploi", "mutation", "perte_emploi", "emploi_apres_perte",
  "sante", "protection_violences", "rsa", "aah", "attribution_logement_social",
] as const;

// Constat de la source habilitée au moment de l'envoi. La référence peut
// désigner la lettre elle-même pour les mentions requises en zone tendue.
// Aucun diagnostic, détail de violences ou autre contenu sensible en sortie.
type Reduction = Reference & {
  motif: typeof motifs[number];
  preciseDansConge: boolean;
  justifieALenvoi: boolean;
  reference: string | null;
  eligibilite: "confirmee" | "exclue" | "a_verifier";
};

export type CongeLocataire = Reference & {
  regime: RegimeBail["regime"];
  mode: ModeRemise | "courriel" | "annonce";
  premierePresentation: string | null;
  remise: PreuveRemise | null;
  reduction: Reduction | null;
};

function memeConge(c: Reference, piece: Reference) {
  return c.organisationId === piece.organisationId && c.bailId === piece.bailId
    && c.congeId === piece.congeId && c.auteurId === piece.auteurId && c.destinataireId === piece.destinataireId;
}

function verifierJour(date: string, jour: string) {
  const d = dateCivile(date);
  if (d.getUTCFullYear() < 1000 || d.getUTCFullYear() > 9998 || d > dateCivile(jour)) {
    throw new Error("Date de notification incohérente.");
  }
}

// Articles 15 et 25-8 de la loi du 6 juillet 1989.
// https://www.service-public.gouv.fr/particuliers/vosdroits/F1168
// Le serveur de 00 fournit le congé, les comptes liés et les preuves.
// Aucun effet sur le bail, le loyer, les clés ou l'occupation.
export function preavisLocataire(contexte: ContexteBail | null, c: CongeLocataire, jourParis: string) {
  const role = contexte?.adhesion?.role;
  if (!autoriseBail(contexte, c, "lireBail") || !c.congeId.trim() || !c.auteurId.trim() || !c.destinataireId.trim()
    || c.auteurId === c.destinataireId
    || !((role === "locataire" && contexte?.compteId === c.auteurId)
      || (role === "proprietaire_direct" && contexte?.compteId === c.destinataireId))
    || (c.remise && !memeConge(c, c.remise)) || (c.reduction && !memeConge(c, c.reduction))) {
    throw new Error("Accès refusé.");
  }
  if (!["nu", "meuble", "meuble_etudiant"].includes(c.regime)) throw new Error("Régime à vérifier.");
  dateCivile(jourParis);
  if (c.premierePresentation !== null) {
    verifierJour(c.premierePresentation, jourParis);
    if (c.mode !== "lrar") throw new Error("Présentation incompatible avec ce mode.");
  }
  const preuve = c.remise;
  if (!["lrar", "signification", "recepisse", "emargement"].includes(c.mode)
    || !preuve || preuve.mode !== c.mode || preuve.verifiee !== true || !preuve.preuveId.trim()) {
    return { etat: "attente_reception" as const };
  }
  const debut = preuve.recueLe;
  verifierJour(debut, jourParis);
  if (c.premierePresentation !== null && debut < c.premierePresentation) {
    throw new Error("Réception antérieure à la présentation.");
  }

  let mois: 1 | 3 = c.regime === "nu" ? 3 : 1;
  const r = c.reduction;
  if (c.regime === "nu" && r && r.preciseDansConge === true && r.justifieALenvoi === true && r.reference?.trim()) {
    if (!motifs.includes(r.motif) || !["confirmee", "exclue"].includes(r.eligibilite)) {
      return { etat: "reduction_a_verifier" as const };
    }
    if (r.eligibilite === "confirmee") mois = 1;
  }
  // Même quantième, sinon dernier jour du mois, inclus jusqu'à minuit.
  return { etat: "calcule" as const, debut, mois, dernierJour: ajouterMois(debut, mois) };
}
