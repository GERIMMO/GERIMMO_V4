/**
 * Un terme est « en retard » quand il reste dû et que son échéance est passée : la règle de la dette échue en base
 * (`dette_echue_bail`). Le statut « partiel » ne dit rien de l'échéance — une aide au logement versée au bailleur rend
 * « partiel » un terme dont la part du locataire est impayée, et un acompte versé avant l'échéance le rend « partiel »
 * sans aucun retard (audit de cohérence du 30/11/2026).
 */
export function termeEnRetard(
  terme: { statut: string; montant_du: number | string; montant_couvert: number | string; date_echeance?: string | null },
  aujourdhui: string,
): boolean {
  if (terme.statut === "impaye") return true;
  if (terme.statut !== "partiel" || !terme.date_echeance) return false;
  return terme.date_echeance.slice(0, 10) < aujourdhui
    && Math.round(Number(terme.montant_du) * 100) > Math.round(Number(terme.montant_couvert) * 100);
}
