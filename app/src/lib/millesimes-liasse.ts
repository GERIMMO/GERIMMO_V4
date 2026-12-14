const site = "https://www.impots.gouv.fr/sites/default/files/formulaires/2033-sd";
const NOTICES = { 2024: 4597, 2025: 5016, 2026: 5395 } as const;
export type MillesimeLiasse = keyof typeof NOTICES;

export function millesimeLiasse(fin: string): MillesimeLiasse | null {
  const annee = Number(fin.slice(0, 4)) + 1;
  return Object.hasOwn(NOTICES, annee) ? annee as MillesimeLiasse : null;
}

export function noticeLiasse(millesime: MillesimeLiasse) {
  return `${site}/${millesime}/2033-sd_${NOTICES[millesime]}.pdf`;
}
