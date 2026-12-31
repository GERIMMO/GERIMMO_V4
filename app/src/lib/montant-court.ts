import { eur } from "@/lib/ged";

/** « 12 850 € » pour un montant rond, « 12 850,50 € » sinon : le tableau de bord se lit d'un coup d'œil, au centime près. */
export function eurCourt(montant: number): string {
  return eur(montant).replace(/,00(?=\u00A0€$)/, "");
}
