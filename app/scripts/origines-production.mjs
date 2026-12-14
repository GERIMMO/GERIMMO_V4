// Copie pour les scripts Node. Le test d'adresse du site la compare à src/lib/site.ts.
export const ORIGINE_PRODUCTION_HISTORIQUE = "https://www.gerimmo.app";
// Adresse définitive (ORIGINE_DEFINITIVE_SITE dans src/lib/site.ts) : valeur par défaut des scripts de surveillance
// et de publication (audit du 10/12, CON-10). L’ancienne adresse reste admise pendant la transition.
export const ORIGINE_DEFINITIVE_SITE = "https://www.thirahome.fr";
export const ORIGINES_PRODUCTION_ADMISES = Object.freeze([
  ORIGINE_PRODUCTION_HISTORIQUE,
  ORIGINE_DEFINITIVE_SITE,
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
