import { describe, expect, it } from "vitest";
import { verifierCible } from "../e2e/recette-production/cible";
import { estOrigineProductionAdmise, origineLocaleDeRecette } from "../scripts/origines-production.mjs";

describe("cibles de la recette de production et de ses scripts", () => {
  it.each(["https://www.gerimmo.app", "https://www.thirahome.fr"])("admet exactement l'origine de production %s", origine => {
    expect(verifierCible(origine)).toBe(origine);
    expect(estOrigineProductionAdmise(origine)).toBe(true);
    expect(origineLocaleDeRecette(origine)).toBeNull();
  });

  it.each([
    "https://www.thirahome.fr.evil.test",
    "http://www.thirahome.fr",
    "https://www.thirahome.fr/",
    "https://www.thirahome.fr:443",
    "https://www.thirahome.fr/connexion",
    "https://www.thirahome.fr?parametre=1",
    "https://www.thirahome.fr#section",
    "https://identifiant@www.thirahome.fr",
    "https://thirahome.fr",
    "https://www.thirahome.com",
    "https://gerimmo-v4-gerimmo.vercel.app",
    "https://gerimmo.app",
    "https://www.gerimmo.app/",
    "http://localhost:3000/connexion",
    "http://localhost:3000/?parametre=1",
    "http://localhost:3000/#section",
    "http://identifiant@127.0.0.1:3000",
    "http://localhost.evil.test:3000",
  ])("refuse la cible hors périmètre %s", cible => {
    expect(() => verifierCible(cible)).toThrow("RECETTE_URL refusée");
    expect(estOrigineProductionAdmise(cible)).toBe(false);
    expect(origineLocaleDeRecette(cible)).toBeNull();
  });

  it.each([
    ["http://localhost", "http://localhost"],
    ["http://localhost:3000", "http://localhost:3000"],
    ["http://127.0.0.1:3503/", "http://127.0.0.1:3503"],
  ])("conserve le banc local %s", (cible, origine) => {
    expect(verifierCible(cible)).toBe(origine);
    expect(estOrigineProductionAdmise(cible)).toBe(false);
    expect(origineLocaleDeRecette(cible)).toBe(origine);
  });
});
