export function dateCivile(iso: string): Date {
  // Utiliser UTC comme calendrier évite de perdre un jour au changement d'heure.
  const date = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso
    || iso.startsWith("0000-")) {
    throw new RangeError("Date civile invalide.");
  }
  return date;
}

// Q43 et Q133. Fixer le jour à 1 en même temps que le mois pour qu'une
// demande du 31 janvier donne le 1er février, même en année bissextile.
export function premierTermeSuivant(demandeLe: string) {
  const date = dateCivile(demandeLe);
  date.setUTCMonth(date.getUTCMonth() + 1, 1);
  return date.toISOString().slice(0, 10);
}
