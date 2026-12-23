import type { Localisation } from "./signalement";

export type GesteDossier = { numero: number; geste: "sans_suite" | "resolu" | "rouvrir" };
export type Repere = {
  localisation: Localisation | null;
  precedent: { dossier: string; recidive: boolean } | null;
  clos: boolean;
  action: GesteDossier | null;
};

// Ne pas déduire une clôture d’une facture. L’état reste une décision
// du bailleur. Un retour tardif ne peut pas modifier la période suivante.
export function gestePossible(numero: number, clos: boolean, qualifie: boolean, travauxFinis: boolean): GesteDossier | null {
  if (clos) return { numero, geste: "rouvrir" };
  if (!qualifie) return { numero: numero + 1, geste: "sans_suite" };
  if (travauxFinis) return { numero: numero + 1, geste: "resolu" };
  return null;
}
