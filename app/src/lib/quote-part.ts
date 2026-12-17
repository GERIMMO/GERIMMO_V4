// Quotes-parts d'un bail de colocation (bail_personnes.quote_part, numeric).
//
// Audit des écrans du 05/12/2026 : l'écran du bail additionnait les valeurs telles quelles. Sur le banc local, dont
// l'API rend les numeric en texte, « 0 » + « 50 » donnait « 050 % » ; en production (PostgREST rend un nombre), le
// total était juste, mais une part décimale s'écrivait « 33.33 % ». On additionne des nombres, au centième de
// pourcent comme la fiche du lot, et on écrit le pourcentage à la française.

import { nombreAffiche } from "@/lib/nombre-affiche";

export type ValeurQuotePart = number | string | null | undefined;

export function quotePartCumulee(parts: ValeurQuotePart[]): number {
  return parts.reduce<number>((s, p) => {
    const n = Number(p ?? 0);
    return s + (Number.isFinite(n) ? Math.round(n * 100) : 0);
  }, 0) / 100;
}

export function formaterQuotePart(valeur: number | string): string {
  return `${nombreAffiche(Number(valeur), { maximumFractionDigits: 2 })} %`;
}
