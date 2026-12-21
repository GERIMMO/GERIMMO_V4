import "server-only";
import { dateCivile } from "./calendrier";
import type { proposerRevision } from "./irl";

export type ChoixRevision = "valider" | "ecarter";
export type PropositionIrl = Extract<ReturnType<typeof proposerRevision>, { etat: "proposition" }>;
export type VueRevision = Exclude<ReturnType<typeof proposerRevision>, PropositionIrl> | (PropositionIrl & {
  empreinte: string;
  choix: ChoixRevision | null;
  decideLe: string | null;
  demandeLe: string | null;
});

// Calendrier des loyers mensuels hors charges, en simulation. Une demande
// attestée prend effet à sa date. Aucune réécriture de mois passé et aucun
// calcul de complément sur une quittance existante (Q133).
// https://www.service-public.gouv.fr/particuliers/vosdroits/F13723
export function loyerApplicable(vue: VueRevision, jour: string) {
  const date = dateCivile(jour);
  if (vue.etat !== "proposition" || vue.choix !== "valider" || !vue.decideLe || !vue.demandeLe) {
    return vue.loyerHcCentimes;
  }
  const demande = dateCivile(vue.demandeLe);
  if (dateCivile(vue.decideLe) < dateCivile(vue.echeance) || demande < dateCivile(vue.decideLe)
    || demande > dateCivile(vue.dateLimite)) throw new Error("Dates de révision incohérentes.");
  return date < demande ? vue.loyerHcCentimes : vue.propositionCentimes;
}
