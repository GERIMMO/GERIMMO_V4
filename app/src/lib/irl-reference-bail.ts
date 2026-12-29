import type { CodeTrimestre, ObservationIrl } from "@/lib/outils/irl-insee";
import { zoneIrlDuCodePostal, type ZoneIrl } from "@/lib/outils/irl-logement";

export const SOURCE_PARUTIONS_IRL = "https://www.service-public.gouv.fr/particuliers/vosdroits/F13723";

type Parution = Pick<ObservationIrl, "annee" | "trimestre"> & { date: string };

export function dateContratValide(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

export function serieIrlDuBail(codePostal: string | null): ZoneIrl | null {
  const zone = zoneIrlDuCodePostal(codePostal);
  if (zone === "outre-mer" && !/^(971|972|973|974|976)/.test(codePostal ?? "")) return null;
  return zone;
}

/** Le calendrier de parution est le même pour les trois séries. La date de publication
 * de l’Insee est utilisée, y compris si elle diffère du 15 ou de celle du Journal officiel. */
export function lireParutionsIrl(html: string): Parution[] {
  const tableau = Array.from(html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)).find(([, contenu]) =>
    /IRL en métropole sur le continent/i.test(contenu) && /Publication par l['’]Insee/i.test(contenu)
  );
  if (!tableau) return [];
  const publications: Parution[] = [];
  for (const [, ligne] of tableau[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cellules = Array.from(ligne.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi), ([, texte]) => texte.replace(/<[^>]*>/g, "").trim());
    if (!cellules.length) continue;
    const trimestre = /^([1-4])(?:er|e|ᵉ|ème)\s+trimestre$/i.exec(cellules[1] ?? "")?.[1];
    const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cellules[5] ?? "");
    if (cellules.length !== 6 || !/^\d{4}$/.test(cellules[0]) || !trimestre || !date) return [];
    const iso = `${date[3]}-${date[2]}-${date[1]}`;
    if (!dateContratValide(iso)) return [];
    publications.push({ annee: parseInt(cellules[0], 10), trimestre: `T${trimestre}` as CodeTrimestre, date: iso });
  }
  publications.sort((a, b) => b.date.localeCompare(a.date));
  const rang = (p: Parution) => p.annee * 4 + parseInt(p.trimestre[1], 10);
  return publications.every((p, i) => i === 0 || (p.date < publications[i - 1].date && rang(p) === rang(publications[i - 1]) - 1))
    ? publications : [];
}

export function indicePubliePourLeBail(serie: ObservationIrl[], parutions: Parution[], date: string) {
  const parution = parutions.find(p => p.date <= date);
  if (!parution) return null;
  const indice = serie.find(i => i.annee === parution.annee && i.trimestre === parution.trimestre);
  if (!indice) return null;
  const derniere = parutions[0];
  // Entre la publication INSEE et la mise à jour de la page DILA, le dernier
  // indice connu ne peut pas être daté exactement à partir de ces deux sources.
  if (parution === derniere && serie.some(i => `${i.annee}${i.trimestre}` > `${derniere.annee}${derniere.trimestre}`)) return null;
  return { ...indice, publication: parution.date };
}
