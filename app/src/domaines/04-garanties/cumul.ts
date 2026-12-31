import "server-only";
import { estUuid } from "@/lib/identifiants";
import { jourValide } from "@/lib/presentation-document";
import { verifierSituationCaution, type SituationCaution } from "./preuves";

type Bail = { organisationId: string; bailId: string };

// Le seul risque examiné ici est l'impayé de loyer du bail désigné.
// Une fin inconnue reste ouverte. La date de fin fournie est déjà exclue.
export type PeriodeGarantie = Bail & {
  garantieId: string;
  revision: number; // Nouvelle révision dès que les conditions ou la situation changent.
  debut: string;
  finExclue: string | null;
} & (
  | { type: "visale" }
  | { type: "gli"; cumulCautionPermis: boolean | null }
  | { type: "caution"; situation: Omit<SituationCaution, "autreGarantie"> }
);

const cumulReelOuvert = false; // En attente des références de 00 et de Q127.

function periodeValide(cible: Bail, p: PeriodeGarantie) {
  return p.organisationId === cible.organisationId && p.bailId === cible.bailId && estUuid(p.garantieId)
    && Number.isSafeInteger(p.revision) && p.revision > 0
    && (p.type === "visale" || p.type === "gli" ||
        (p.type === "caution" && Array.isArray(p.situation?.bailleurs)))
    && jourValide(p.debut) && !p.debut.startsWith("0000")
    && (p.finExclue === null || (jourValide(p.finExclue) && p.debut < p.finExclue));
}

function interdit(a: PeriodeGarantie, b: PeriodeGarantie) {
  if ((a.finExclue !== null && a.finExclue <= b.debut) ||
      (b.finExclue !== null && b.finExclue <= a.debut)) return false;

  // https://www.visale.fr/faq/le-bailleur-peut-il-cumuler-visale-avec-une-autre-garantie/
  // L'exception étudiant ou apprenti de l'article 22-1 ne lève pas cette interdiction.
  if (a.type === "visale" || b.type === "visale") return true;
  const caution = a.type === "caution" ? a : b.type === "caution" ? b : null;
  const assurance = a.type === "gli" ? a : b.type === "gli" ? b : null;
  if (!caution || !assurance) return false;

  // Le contrôle de 04-04 vérifie aussi le bailleur et le statut du locataire.
  return assurance.cumulCautionPermis !== true ||
    !verifierSituationCaution({ ...caution.situation, autreGarantie: "gli_compatible" }).conforme;
}

// Décision locale sur une proposition et toutes les périodes déjà retenues,
// y compris futures. Le verrou et l'activation en base relèvent de 04-18.
export function controlerCumul(
  cible: Bail & { usage: "essai" | "reel" },
  proposition: PeriodeGarantie,
  retenues: readonly PeriodeGarantie[] | null,
) {
  if ((cible.usage !== "essai" && !(cumulReelOuvert && cible.usage === "reel")) ||
      !estUuid(cible.organisationId) || !estUuid(cible.bailId) ||
      !periodeValide(cible, proposition) || !retenues || !retenues.every(p => periodeValide(cible, p))) {
    return "a_verifier";
  }
  // Ne pas confondre une correction avec un double envoi. Contrôler aussi
  // les autres engagements en cas de relecture du même dossier.
  const memes = retenues.filter(p => p.garantieId === proposition.garantieId);
  if (memes.some(p => p.revision !== proposition.revision || p.type !== proposition.type ||
      p.debut !== proposition.debut || p.finExclue !== proposition.finExclue)) return "a_verifier";
  if (retenues.some(p => p.garantieId !== proposition.garantieId && interdit(proposition, p))) return "conflit";
  return memes.length ? "deja_presente" : "compatible";
}
