import { FUSEAU_PARIS, formaterDateHeureLongueParis, NOTE_FUSEAU } from "@/lib/heure-paris";

// Le calendrier donne le fuseau du logement. Ne jamais utiliser celui
// du téléphone pour décider de l'heure d'une visite.
const heuresLocales = {
  [FUSEAU_PARIS]: NOTE_FUSEAU,
  "America/Guadeloupe":"Heures affichées à l’heure de la Guadeloupe.",
  "America/Martinique":"Heures affichées à l’heure de la Martinique.",
  "America/Cayenne":"Heures affichées à l’heure de la Guyane.",
  "Indian/Reunion":"Heures affichées à l’heure de La Réunion.",
  "Indian/Mayotte":"Heures affichées à l’heure de Mayotte.",
};

export type Fuseau = keyof typeof heuresLocales;

export function noteHoraire(fuseau: Fuseau) {
  if (!Object.hasOwn(heuresLocales, fuseau)) throw new Error("Le fuseau horaire du logement reste à vérifier.");
  return heuresLocales[fuseau];
}

export function lireHeure(instant: string, fuseau: Fuseau) {
  if (fuseau === FUSEAU_PARIS) return formaterDateHeureLongueParis(instant);
  return new Date(instant).toLocaleString("fr-FR", { timeZone:fuseau, dateStyle:"medium", timeStyle:"short" });
}
