import "server-only";
import { dateCivile, premierTermeSuivant } from "./calendrier";
import type { proposerRevision } from "./irl";

export type ChoixRevision = "valider" | "ecarter";
export type PropositionIrl = Extract<ReturnType<typeof proposerRevision>, { etat: "proposition" }>;
export type VueRevision = Exclude<ReturnType<typeof proposerRevision>, PropositionIrl> | (PropositionIrl & {
  empreinte: string;
  choix: ChoixRevision | null;
  decideLe: string | null;
  demandeLe: string | null;
});

// Calendrier simulé des loyers hors charges. La demande attestée sert à
// vérifier le délai. Par choix du propriétaire (Q133), le mois de cette
// demande reste entièrement à l'ancien loyer, sans prorata.
// https://www.service-public.gouv.fr/particuliers/vosdroits/F13723
export function loyerApplicable(vue: VueRevision, jour: string) {
  const date = dateCivile(jour);
  if (vue.etat !== "proposition" || vue.choix !== "valider" || !vue.decideLe || !vue.demandeLe) {
    return vue.loyerHcCentimes;
  }
  const demande = dateCivile(vue.demandeLe);
  if (dateCivile(vue.decideLe) < dateCivile(vue.echeance) || demande < dateCivile(vue.decideLe)
    || demande > dateCivile(vue.dateLimite)) throw new Error("Dates de révision incohérentes.");
  return date < dateCivile(premierTermeSuivant(vue.demandeLe)) ? vue.loyerHcCentimes : vue.propositionCentimes;
}
