import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import { preparerCongeBailleur, type ProjetCongeBailleur } from "./conge-bailleur";
import { preavisLocataire, type CongeLocataire, type ModeRemise, type PreuveRemise } from "./conge-locataire";

type Bail = { organisationId: string; bailId: string };
export type CibleConge = Bail & { congeId: string };
type Destinataire = {
  personneId: string;
  compteId: string;
  mode: ModeRemise;
  presentation: string | null;
  remise: (PreuveRemise & { acteId: string }) | null;
};

// Instantané fourni par 00 depuis les actes et preuves vérifiés, jamais
// depuis le navigateur. Les références documentaires ne sortent pas de 01.
export type NotificationConge = CibleConge & {
  lotId: string;
  acteId: string;
  signeLe: string;
  signatureVerifiee: boolean;
  receptions: Destinataire[];
} & (
  | { auteur: "locataire"; sortantId: string; auteurId: string; regime: CongeLocataire["regime"];
      reduction: CongeLocataire["reduction"] }
  | { auteur: "bailleur"; projet: ProjetCongeBailleur }
);

export function verifierNotification(contexte: ContexteBail, n: NotificationConge, jour: string) {
  if (!autoriseBail(contexte, n, "modifierBail") || !n.acteId.trim() || !n.congeId.trim()
    || n.signatureVerifiee !== true || dateCivile(n.signeLe) > dateCivile(jour)) {
    throw new Error("Acte ou accès non vérifié.");
  }
  const auteurId = n.auteur === "locataire" ? n.auteurId : contexte.compteId;
  const preuves = new Set<string>();
  const personnes = new Set<string>();
  const receptions = [...n.receptions].sort((a, b) => a.personneId.localeCompare(b.personneId));
  for (const r of receptions) {
    if (!r.personneId.trim() || !r.compteId.trim() || personnes.has(r.personneId)
      || !["lrar", "signification", "recepisse", "emargement"].includes(r.mode)) {
      throw new Error("Destinataire ou mode à vérifier.");
    }
    personnes.add(r.personneId);
    if (r.presentation !== null && (r.mode !== "lrar" || dateCivile(r.presentation) > dateCivile(jour)
      || r.presentation < n.signeLe)) throw new Error("Présentation incohérente.");
    const p = r.remise;
    if (!p) continue;
    if (!p.preuveId.trim() || preuves.has(p.preuveId) || p.verifiee !== true || p.acteId !== n.acteId
      || p.congeId !== n.congeId || p.bailId !== n.bailId || p.organisationId !== n.organisationId
      || p.auteurId !== auteurId || p.destinataireId !== r.compteId || p.mode !== r.mode
      || dateCivile(p.recueLe) > dateCivile(jour) || p.recueLe < (r.presentation ?? n.signeLe)) {
      throw new Error("Preuve de réception invalide.");
    }
    preuves.add(p.preuveId);
  }
  const destinataires = receptions.map(r => ({
    personneId: r.personneId, compteId: r.compteId, mode: r.mode, presentation: r.presentation,
    recueLe: r.remise?.recueLe ?? null, preuveId: r.remise?.preuveId ?? null,
  }));
  const base = { auteurId, signeLe: n.signeLe, destinataires };
  if (n.auteur === "locataire") {
    const [r] = receptions;
    if (receptions.length !== 1 || r.compteId !== contexte.compteId) throw new Error("Bailleur à vérifier.");
    const preavis = preavisLocataire(contexte, {
      ...n, mode: r.mode, premierePresentation: r.presentation, destinataireId: r.compteId, remise: r.remise,
    }, jour);
    return { ...base, motif: "depart", justificatif: n.reduction?.reference ?? null,
      terme: preavis.etat === "calcule" ? preavis.dernierJour : null };
  }

  if (!autoriseBail(contexte, n.projet, "modifierBail") || n.projet.preparationLe > n.signeLe) {
    throw new Error("Projet de congé incohérent.");
  }
  const projet = preparerCongeBailleur(contexte, n.projet);
  if (projet.etat !== "projet") throw new Error(projet.raison);
  if (personnes.size !== projet.lettres.length || projet.lettres.some(l => !personnes.has(l.personneId))) {
    throw new Error("Vérifiez tous les destinataires.");
  }
  if (destinataires.some(r => r.recueLe && r.recueLe > projet.limite)) {
    throw new Error("Réception hors délai pour cette échéance.");
  }
  return { ...base, motif: n.projet.motif!.nature, justificatif: n.projet.notice?.documentId ?? null,
    terme: destinataires.every(r => r.recueLe) ? n.projet.terme : null };
}

export type DetailNotification = ReturnType<typeof verifierNotification>;

export type OccupationConge = CibleConge & {
  dernierJourOccupe: string | null;
  remplacement: { organisationId: string; lotId: string; personneId: string; occupeDepuis: string; accordBailleur: boolean } | null;
};

// Articles 15 et 25-8, https://www.service-public.gouv.fr/particuliers/vosdroits/F1168
// La date de remise des clés n'intervient pas. Ces jours concernent le
// préavis, indépendamment de la solidarité éventuelle d'un colocataire.
export function dernierJourDu(
  auteur: NotificationConge["auteur"], terme: string, occupation: OccupationConge, jour: string,
) {
  dateCivile(terme);
  const { dernierJourOccupe: depart, remplacement } = occupation;
  if (depart !== null && dateCivile(depart) > dateCivile(jour)) throw new Error("Départ non constaté.");
  if (auteur === "bailleur") {
    if (depart === null) return null;
    return depart < terme ? depart : terme;
  }
  if (remplacement) {
    const premier = dateCivile(remplacement.occupeDepuis);
    if (!remplacement.personneId.trim() || premier > dateCivile(jour) || !depart || depart >= remplacement.occupeDepuis) {
      throw new Error("Vérifiez les périodes d’occupation.");
    }
    if (remplacement.accordBailleur === true && remplacement.occupeDepuis <= terme) {
      premier.setUTCDate(premier.getUTCDate() - 1);
      return premier.toISOString().slice(0, 10);
    }
  }
  return terme;
}
