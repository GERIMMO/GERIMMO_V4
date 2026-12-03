import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sansSyntheseAlertes } from "./aides";

const zones = [
  { session: "locataire", parc: "/locataire/c14c3187-1258-4e58-8822-368c6007e3fa", pages: ["", "/loyers", "/documents", "/demandes"] },
  { session: "proprietaire", parc: "/espace/3c1d1e95-3570-400b-8012-44530be145b1", pages: ["", "/loyers"] },
] as const;

for (const { session, parc, pages } of zones) {
  test(`les écrans prioritaires de l’espace ${session} restent lisibles`, async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    // Mesurer les cibles au repos, sans le déplacement transitoire de l’animation d’entrée.
    const contexte = await browser.newContext({ baseURL, locale: "fr-FR", reducedMotion: "reduce", storageState: `e2e/.auth/${session}.json` });
    const page = await contexte.newPage();
    try {
      await sansSyntheseAlertes(page);
      for (const chemin of pages) {
        await page.goto(`${parc}${chemin}`);
        const contenu = page.locator(".texte-lisible").first();
        await expect(contenu).toBeVisible();
        const nom = chemin.slice(1) || "accueil";
        const titre = contenu.getByRole("heading", { level: 1 });
        await expect(titre).toBeVisible();
        await page.evaluate(async () => { await document.fonts.ready; });
        const textes = contenu.locator("p.text-sm, p.text-xs, p:has(time), label, [role=tab], button.bouton-gerimmo:not(.bouton-gerimmo-icone)").filter({ visible: true });
        for (const largeur of [390, 768, 1440]) {
          await page.setViewportSize({ width: largeur, height: 900 });
          await expect(contenu).toHaveCSS("font-size", "16px");
          expect(await textes.count(), nom).toBeGreaterThan(0);
          for (const texte of await textes.all()) await expect(texte).toHaveCSS("font-size", "16px");
          // Deuxième relecture de la M7 : la carte des tâches de l'accueil du propriétaire est mesurée elle aussi.
          // La carte n'existe pas sur un compte neuf sans tâche : elle n'est mesurée que si l'accueil l'affiche.
          const carteTaches = contenu.locator("#taches-proprietaire");
          if (session === "proprietaire" && chemin === "" && await carteTaches.count()) {
            const carte = carteTaches.locator("header a, b, small, p, summary").filter({ visible: true });
            expect(await carte.count(), "carte des tâches").toBeGreaterThan(0);
            for (const texte of await carte.all()) await expect(texte).toHaveCSS("font-size", "16px");
          }
          const cibles = contenu.locator("[role=tab], .btn-or, .btn-secondaire, button.bouton-gerimmo").filter({ visible: true });
          for (const cible of await cibles.all()) {
            const boite = await cible.boundingBox();
            expect(boite?.width, `${session}/${nom}, largeur de la cible`).toBeGreaterThanOrEqual(44);
            expect(boite?.height, `${session}/${nom}, hauteur de la cible`).toBeGreaterThanOrEqual(44);
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largeur + 1);
          if (process.env.E2E_AUDIT_DIR) await page.screenshot({ animations: "disabled", path: join(process.env.E2E_AUDIT_DIR, `m7-${session}-${nom}-${largeur}.jpg`), quality: 78 });
        }
        await page.setViewportSize({ width: 195, height: 900 });
        const mesure = await page.evaluate(() => {
          const largeur = document.documentElement.scrollWidth;
          const debords = largeur <= innerWidth + 1 ? [] : [...document.body.querySelectorAll("*")]
            .filter(element => {
              const boite = element.getBoundingClientRect();
              return boite.width > 0 && boite.right > innerWidth + 1 && getComputedStyle(element).visibility === "visible";
            })
            .slice(0, 12).map(element => `${element.tagName}.${element.classList.value}`);
          return { largeur, debords };
        });
        expect(mesure.largeur, `${session}/${nom} à 195 px (${mesure.debords.join(", ")})`).toBeLessThanOrEqual(196);
        if (session === "locataire") {
          const navigation = page.getByRole("navigation", { name: /\(téléphone\)/ });
          for (const commande of await navigation.locator("a, button").all()) {
            const boite = await commande.boundingBox();
            expect(boite?.width, `${session}/${nom}, largeur de la cible`).toBeGreaterThanOrEqual(44);
            expect(boite?.height, `${session}/${nom}, hauteur de la cible`).toBeGreaterThanOrEqual(44);
            expect((boite?.x ?? 0) + (boite?.width ?? 195)).toBeLessThanOrEqual(196);
          }
          const urgence = page.locator(".loc-haut").getByRole("link", { name: "Urgence" });
          if (await urgence.isVisible()) {
            const marque = await page.locator(".loc-logo").boundingBox();
            const bouton = await urgence.boundingBox();
            expect(bouton?.y ?? 0).toBeGreaterThanOrEqual((marque?.y ?? 0) + (marque?.height ?? 0));
          }
        }
        if (process.env.E2E_AUDIT_DIR) await page.screenshot({ animations: "disabled", path: join(process.env.E2E_AUDIT_DIR, `m7-${session}-${nom}-195.jpg`), quality: 78 });
      }
    } finally { await contexte.close(); }
  });
}

test("l’agence ouvre la fiche bail avec les styles de son espace", async ({ browser, baseURL }) => {
  const matrice: { persona: string; path: string }[] = JSON.parse(readFileSync(join(__dirname, "matrice-ecrans.json"), "utf8"));
  const bail = matrice.find(ecran => ecran.persona === "admin" && /^\/agence\/[^/]+\/baux\/[^/]+$/.test(ecran.path));
  expect(bail, "la matrice doit contenir un bail fictif d’agence").toBeDefined();
  const contexte = await browser.newContext({ baseURL, storageState: "e2e/.auth/admin.json" });
  try {
    const page = await contexte.newPage();
    await page.goto(bail!.path);
    await expect(page.locator("main.dossier-bail").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main.dossier-bail.texte-lisible")).toHaveCount(0);
  } finally { await contexte.close(); }
});
