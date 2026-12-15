import { FUSEAU_PARIS } from "@/lib/heure-paris";

export type HorairesPromotion = { jour_1: number; jour_2: number; heure_1: string; heure_2: string };
const formatJour = new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU_PARIS, year: "numeric", month: "2-digit", day: "2-digit" });
const formatDecalage = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU_PARIS, timeZoneName: "longOffset" });
export const jourLocal = (date: Date) => formatJour.format(date);
export const heurePromotionValide = (heure: string) => /^(?:0[6-9]|1\d|2[0-2]):[0-5][05]$/.test(heure);

export function creneauxPromotions(reglages: HorairesPromotion, articles: readonly number[], maintenant: Date, horizon = 28) {
  const creneaux: { jour: string; programmee_le: string }[] = [];
  const base = Date.parse(`${jourLocal(maintenant)}T00:00:00Z`);
  const horaires = new Map([[reglages.jour_1, reglages.heure_1], [reglages.jour_2, reglages.heure_2]]);
  for (let i = 0; i < horizon; i++) {
    const date = new Date(base + i * 86_400_000);
    const semaine = date.getUTCDay() || 7;
    const heure = horaires.get(semaine)?.slice(0, 5);
    if (!heure || !heurePromotionValide(heure) || articles.includes(semaine)) continue;
    const jour = date.toISOString().slice(0, 10);
    // Les heures permises sont postérieures à la transition de 2/3 h.
    const offset = formatDecalage.formatToParts(new Date(`${jour}T12:00:00Z`)).find(part => part.type === "timeZoneName")?.value.replace("UTC", "") || "+00:00";
    const parution = new Date(`${jour}T${heure}:00${offset}`);
    if (parution > maintenant) creneaux.push({ jour, programmee_le: parution.toISOString() });
  }
  return creneaux;
}
