// Audit des écrans du 05/12/2026, P-46 (bloquant, accord du dirigeant le 05/12) : un décompte de sortie se finalisait
// sur un dépôt enregistré à 0 € alors que le bail en prévoyait 520 €, sans que rien ne le rappelle. Le décompte est
// figé et déjà visible du locataire : un montant non enregistré ne doit pas passer pour un dépôt jamais versé.
//
// Rend l'écart entre le dépôt prévu au bail et le dépôt enregistré dans le décompte, ou null s'il n'y en a pas
// (bail sans dépôt prévu, montant inconnu, dépôt enregistré égal ou supérieur). Comparaison au centime.
export type DepotManquant = { prevu: number; enregistre: number };

export function depotPrevuNonEnregistre(
  prevu: number | string | null | undefined,
  enregistre: number | string | null | undefined
): DepotManquant | null {
  const p = Number(prevu ?? 0);
  const e = Number(enregistre ?? 0);
  if (!Number.isFinite(p) || !Number.isFinite(e) || p <= 0) return null;
  return Math.round(e * 100) < Math.round(p * 100) ? { prevu: p, enregistre: e } : null;
}
