export function dateCivile(iso: string): Date {
  // Utiliser UTC comme calendrier évite de perdre un jour au changement d'heure.
  const date = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso
    || iso.startsWith("0000-")) {
    throw new RangeError("Date civile invalide.");
  }
  return date;
}
