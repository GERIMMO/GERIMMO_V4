// Copie pour les scripts Node. Le test d'adresse du site la compare à src/lib/site.ts.
export const ORIGINE_PRODUCTION_HISTORIQUE = "https://www.gerimmo.app";
export const ORIGINES_PRODUCTION_ADMISES = Object.freeze([
  ORIGINE_PRODUCTION_HISTORIQUE,
  "https://www.thirahome.fr",
]);

/** @param {string | null | undefined} origine */
export function estOrigineProductionAdmise(origine) {
  return typeof origine === "string" && ORIGINES_PRODUCTION_ADMISES.includes(origine);
}

/**
 * URL de base d'une recette locale uniquement, sans chemin ni identifiants.
 * @param {string | undefined} cible
 */
export function origineLocaleDeRecette(cible) {
  const valeur = cible?.trim();
  if (!valeur || !/^http:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?\/?$/.test(valeur)) return null;
  try {
    return new URL(valeur).origin;
  } catch {
    return null;
  }
}
