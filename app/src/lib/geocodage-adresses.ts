const URL_API_ADRESSE = "https://data.geopf.fr/geocodage/search";

export type SuggestionAdresse = {
  label: string;
  name: string;
  postcode: string;
  city: string;
  /** Le géocodeur peut renvoyer le code d’un arrondissement municipal. */
  citycode?: string;
  type?: string;
};

/** Suggestions de la BAN via l’index des adresses de la Géoplateforme IGN. */
export function urlRechercheAdresse(saisie: string): string {
  return `${URL_API_ADRESSE}?q=${encodeURIComponent(saisie.trim())}&index=address&limit=5&autocomplete=1`;
}

export function lireSuggestionsAdresse(json: unknown): SuggestionAdresse[] {
  const features = (json as { features?: unknown })?.features;
  if (!Array.isArray(features)) return [];

  const suggestions: SuggestionAdresse[] = [];
  for (const feature of features) {
    const p = (feature as { properties?: Record<string, unknown> })?.properties;
    if (!p || typeof p.label !== "string") continue;
    suggestions.push({
      label: p.label,
      name: typeof p.name === "string" ? p.name : p.label,
      postcode: typeof p.postcode === "string" ? p.postcode : "",
      city: typeof p.city === "string" ? p.city : "",
      ...(typeof p.citycode === "string" ? { citycode: p.citycode } : {}),
      ...(typeof p.type === "string" ? { type: p.type } : {}),
    });
  }
  return suggestions;
}
