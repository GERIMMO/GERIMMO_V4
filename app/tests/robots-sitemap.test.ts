/**
 * robots.txt et sitemap.xml (29/09). Avant, aucun des deux n'existait, et le
 * proxy renvoyait /robots.txt vers la connexion : un moteur ne lisait ni les
 * règles ni le plan du site.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";

const APP = path.resolve(__dirname, "../src/app");
const site = process.env.NEXT_PUBLIC_SITE_URL;
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;

afterEach(() => {
  if (site === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = site;
  if (supabase === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = supabase;
});

/** Les chemins publics déclarés dans le proxy. */
function cheminsPublics(): string[] {
  const proxy = readFileSync(path.resolve(__dirname, "../src/proxy.ts"), "utf8");
  const liste = proxy.slice(proxy.indexOf("const PUBLIC_PATHS"), proxy.indexOf("const REDIRECT_SI_CONNECTE"));
  return [...liste.matchAll(/"(\/[^"]*)"/g)].map((m) => m[1]);
}

describe("robots.txt", () => {
  it("ouvre le site et ferme chaque espace privé de src/app", () => {
    const r = robots();
    const regle = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    const interdits = ([] as string[]).concat(regle.disallow ?? []);
    const permis = ([] as string[]).concat(regle.allow ?? []);
    expect(permis).toContain("/");
    const publics = new Set(cheminsPublics().map((c) => c.split("/")[1]));
    const prives = readdirSync(APP, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith("_") && !d.name.startsWith("(") && d.name !== "polices")
      .map((d) => d.name)
      .filter((nom) => !publics.has(nom) || nom === "artisan");
    for (const nom of prives) expect(interdits).toContain(`/${nom}`);
    // Aucune page publique n'est fermée aux robots.
    for (const nom of ["conditions", "confidentialite", "mentions-legales", "journal", "tarifs", "outils", "connexion", "inscription", "agences"]) {
      expect(interdits).not.toContain(`/${nom}`);
    }
    // /artisan est privé, sauf son inscription (règle la plus longue).
    expect(permis).toContain("/artisan/inscription");
  });

  // Liste d'attente des agences (20/10/2026) : /agence (espace privé, interdit) est un PRÉFIXE de /agences (page publique).
  // Dans robots.txt, une règle vaut pour tout ce qui commence par elle : sans une permission explicite, plus longue,
  // « Disallow: /agence » fermerait aussi /agences aux moteurs.
  it("/agences reste ouverte aux robots malgré l'interdiction de /agence (la règle la plus longue l'emporte)", async () => {
    const r = robots();
    const regle = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    const interdits = ([] as string[]).concat(regle.disallow ?? []);
    const permis = ([] as string[]).concat(regle.allow ?? []);
    expect(interdits).toContain("/agence");
    expect(cheminsPublics()).toContain("/agences");
    expect(permis).toContain("/agences");
    // Et aucune page du plan du site n'est fermée par un préfixe sans permission plus longue (les liens reçus par
    // e-mail, /auth/confirm…, sont publics dans le proxy mais volontairement hors du plan et fermés aux robots).
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    for (const chemin of (await sitemap()).map((e) => new URL(e.url).pathname)) {
      const fermant = interdits.find((i) => chemin.startsWith(i));
      if (fermant) expect(permis.some((p) => p.length > fermant.length && chemin.startsWith(p)), `${chemin} fermé par ${fermant}`).toBe(true);
    }
  });

  it("désigne le plan du site par une adresse absolue", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr/";
    expect(robots().sitemap).toBe("https://www.thirahome.fr/sitemap.xml");
  });

  it("est public dans le proxy, comme le plan du site", () => {
    expect(cheminsPublics()).toEqual(expect.arrayContaining(["/robots.txt", "/sitemap.xml"]));
  });
});

describe("sitemap.xml", () => {
  it("liste les pages publiques en adresses absolues, même sans base configurée", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual([
      "https://www.thirahome.fr",
      "https://www.thirahome.fr/tarifs",
      "https://www.thirahome.fr/journal",
      "https://www.thirahome.fr/outils",
      "https://www.thirahome.fr/outils/calcul-irl",
      "https://www.thirahome.fr/outils/quittance-de-loyer",
      "https://www.thirahome.fr/outils/comparateur-gli-visale",
      "https://www.thirahome.fr/outils/simulateur-lmnp",
      "https://www.thirahome.fr/outils/rentabilite-locative",
      "https://www.thirahome.fr/agences",
      "https://www.thirahome.fr/conditions",
      "https://www.thirahome.fr/conditions/artisans",
      "https://www.thirahome.fr/mentions-legales",
      "https://www.thirahome.fr/confidentialite",
    ]);
  });
});
