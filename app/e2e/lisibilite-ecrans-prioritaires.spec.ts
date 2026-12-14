import { expect, test } from "@playwright/test";
import { join } from "node:path";
import { LANCEMENT_GRATUIT, MENTION_LANCEMENT } from "../src/lib/lancement";

test.use({ storageState: { cookies: [], origins: [] } });

for (const chemin of ["/connexion", "/mot-de-passe-oublie"]) {
  test(`${chemin} présente le formulaire et le panneau de marque côte à côte à 1440 px`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(chemin);
    const panneau = page.locator(".panneau-marque");
    const commande = page.locator("form button[type=submit]");
    await expect(panneau).toBeVisible();
    await expect(commande).toBeVisible();
    const colonnes = await page.locator("main.coquille-auth").evaluate(e => getComputedStyle(e).gridTemplateColumns.split(" "));
    expect(colonnes).toHaveLength(2);
    const marque = await panneau.boundingBox();
    const bouton = await commande.boundingBox();
    expect(bouton?.x).toBeGreaterThanOrEqual((marque?.x ?? 0) + (marque?.width ?? 1440));
    expect((bouton?.y ?? 900) + (bouton?.height ?? 0)).toBeLessThan(900);
  });
}

test("connexion : texte courant lisible et commandes de 44 pixels, aussi à 200 %", async ({ page }) => {
  await page.goto("/connexion");
  const champ = page.getByLabel("Adresse e-mail", { exact: true });
  const principal = page.getByRole("button", { name: "Se connecter", exact: true });
  const chapo = page.getByText("Propriétaire, locataire ou artisan : la même adresse e-mail ouvre votre espace.");
  await expect(champ).toBeVisible();
  for (const largeur of [390, 768, 1440, 195]) {
    // Réduit la place disponible de moitié, comme la redistribution à 200 % d'un écran de 390 px.
    await page.setViewportSize({ width: largeur, height: 844 });
    await expect(chapo).toHaveCSS("font-size", "16px");
    await expect(champ).toHaveCSS("font-size", "16px");
    for (const commande of [champ, principal]) {
      const boite = await commande.boundingBox();
      expect(boite?.height).toBeGreaterThanOrEqual(44);
      expect(boite?.width).toBeGreaterThanOrEqual(44);
    }
    const largeurPage = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(largeurPage).toBeLessThanOrEqual(largeur + 1);
    if (process.env.E2E_AUDIT_DIR) await page.screenshot({ animations: "disabled", path: join(process.env.E2E_AUDIT_DIR, `m7-public-connexion-${largeur}.jpg`), quality: 78 });
  }
});

test("tarifs : les explications de prix et d’essai gardent le corps de 16 pixels", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tarifs");
  // Pendant le lancement (décision du dirigeant du 07/12/2026), la page dit « Gratuit pendant le lancement. » et son
  // texte, sans grille : on y contrôle ce qui reste (le texte, les boutons, les outils), avec les mêmes exigences.
  await expect(page.getByRole("heading", { name: LANCEMENT_GRATUIT ? `${MENTION_LANCEMENT}.` : /L’abonnement Thira pour votre espace propriétaire/ })).toBeVisible();
  const explications = page.locator("main .public-page-intro p, main .offre-publique p:not(.offre-prix), main .public-note").filter({ visible: true });
  await expect.poll(() => explications.count()).toBeGreaterThan(LANCEMENT_GRATUIT ? 0 : 2);
  for (const texte of await explications.all()) await expect(texte).toHaveCSS("font-size", "16px");
  const mentions = page.locator("main :is(.btn-or, .btn-secondaire, .offre-publique th, .outil-lien-carte span span, .offres-choix button)").filter({ visible: true });
  expect(await mentions.count()).toBeGreaterThan(LANCEMENT_GRATUIT ? 2 : 5);
  for (const mention of await mentions.all()) await expect(mention).toHaveCSS("font-size", "16px");
  for (const largeur of [390, 768, 1440, 195]) {
    await page.setViewportSize({ width: largeur, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largeur + 1);
    // Deuxième relecture de la M7 : « Mensuel » et « Annuel » tiennent chacun sur une ligne, même à 195 px.
    if (!LANCEMENT_GRATUIT) {
      const lignesParBouton = await page.locator("main .offres-choix button").evaluateAll(boutons => boutons.map(bouton => {
        const texte = new Range();
        texte.selectNodeContents(bouton);
        return new Set([...texte.getClientRects()].map(r => Math.round(r.top))).size;
      }));
      expect(lignesParBouton.length, `boutons de rythme à ${largeur} px`).toBeGreaterThan(0);
      expect(lignesParBouton, `boutons de rythme à ${largeur} px`).toEqual(lignesParBouton.map(() => 1));
    }
    if (largeur <= 390) {
      const boite = await page.locator(".public-menu-mobile summary").boundingBox();
      expect(boite?.width).toBeGreaterThanOrEqual(44);
      expect(boite?.height).toBeGreaterThanOrEqual(44);
      expect((boite?.x ?? 0) + (boite?.width ?? largeur)).toBeLessThanOrEqual(largeur + 1);
    }
    if (process.env.E2E_AUDIT_DIR) await page.screenshot({ animations: "disabled", path: join(process.env.E2E_AUDIT_DIR, `m7-public-tarifs-${largeur}.jpg`), quality: 78 });
  }
  await page.locator(".public-menu-mobile summary").click();
  await expect(page.locator(".public-menu-mobile").getByRole("link", { name: "Se connecter" })).toBeVisible();
});
