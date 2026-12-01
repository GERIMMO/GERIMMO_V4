import { test, expect } from "@playwright/test";
import path from "node:path";
import { entrerDansEspace, sansSyntheseAlertes } from "./aides";

const portails = [
  { role: "locataire", page: "/locataire/c14c3187-1258-4e58-8822-368c6007e3fa" },
  { role: "artisan", page: "/artisan" },
  { role: "superadmin", page: "/admin" },
];

for (const portail of portails) {
  test.describe(portail.role, () => {
    test.use({ storageState: path.join(__dirname, ".auth", portail.role + ".json") });
    test("atteint le contenu au premier geste clavier", async ({ page }) => {
      await page.goto(portail.page);
      const lien = page.getByRole("link", { name: "Aller au contenu", exact: true });
      await expect(lien).toBeAttached();
      await page.keyboard.press("Tab");
      await expect(lien).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.locator("#contenu-espace")).toBeFocused();
    });
  });
}

test.describe("menu de supervision", () => {
  test.use({ storageState: path.join(__dirname, ".auth", "superadmin.json") });

  for (const largeur of [390, 768]) {
    test(`Échap ferme le menu à ${largeur} px et rend le focus au bouton`, async ({ page }, info) => {
      await page.setViewportSize({ width: largeur, height: 844 });
      await sansSyntheseAlertes(page);
      await page.goto("/admin");

      const bouton = page.locator('button[aria-controls="menu-supervision"]');
      const menu = page.locator("#menu-supervision");
      await page.waitForLoadState("networkidle");
      await bouton.press("Enter");
      await expect(menu).toBeVisible();
      const recherche = menu.getByRole("button", { name: "Rechercher un client ou un dossier…" });
      await recherche.focus();
      const couleurFocus = await recherche.evaluate(element => {
        const temoin = document.createElement("span");
        temoin.style.color = "var(--prestige-champagne-texte)";
        element.append(temoin);
        const couleur = getComputedStyle(temoin).color;
        temoin.remove();
        return couleur;
      });
      await expect(recherche).toHaveCSS("outline-color", couleurFocus);
      await page.screenshot({ animations: "disabled", scale: "css", style: "nextjs-portal { display: none; }", path: info.outputPath(`supervision-${largeur}.png`) });
      await page.keyboard.press("Escape");

      await expect(bouton).toHaveAttribute("aria-expanded", "false");
      await expect(menu).toBeHidden();
      await expect(bouton).toBeFocused();
    });
  }

  test("Échap dans la recherche de la page conserve le menu et le focus à 768 px", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await sansSyntheseAlertes(page);
    await page.goto("/admin/equipes");

    const bouton = page.locator('button[aria-controls="menu-supervision"]');
    const menu = page.locator("#menu-supervision");
    await bouton.click();
    await expect(menu).toBeVisible();
    const recherche = page.getByRole("searchbox", { name: "Rechercher une tâche" });
    await recherche.click();
    await expect(recherche).toBeFocused();
    await recherche.press("Escape");
    await expect(recherche).toBeFocused();
    await expect(bouton).toHaveAttribute("aria-expanded", "true");

    await bouton.press("Escape");
    await expect(menu).toBeHidden();
    await expect(bouton).toBeFocused();
  });

  test("la navigation de supervision reste visible à 1440 px", async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await sansSyntheseAlertes(page);
    await page.goto("/admin");
    await expect(page.locator("#menu-supervision")).toBeVisible();
    await expect(page.locator('button[aria-controls="menu-supervision"]')).toBeHidden();
    await page.screenshot({ animations: "disabled", scale: "css", style: "nextjs-portal { display: none; }", path: info.outputPath("supervision-1440.png") });
  });
});

test("Échap ferme le menu public et revient à son ouverture", async ({ page }) => {
  await page.goto("/");
  const bouton = page.getByLabel("Menu du site");
  const navigation = page.getByRole("navigation", { name: "Navigation mobile" });
  await page.waitForLoadState("networkidle");
  await bouton.press("Enter");
  await navigation.getByRole("link").first().focus();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(bouton).toBeFocused();
});

const tiroirs = [
  ...portails.filter(({ role }) => role !== "superadmin"),
  { role: "proprietaire", espace: "espace" as const },
  { role: "agent", espace: "agence" as const },
  { role: "admin", espace: "agence" as const },
];

for (const portail of tiroirs) {
  test.describe(`tiroir ${portail.role}`, () => {
    test.use({ storageState: path.join(__dirname, ".auth", portail.role + ".json") });
    test("Échap ferme le tiroir et revient à son ouverture", async ({ page }) => {
      await sansSyntheseAlertes(page);
      if ("espace" in portail) await entrerDansEspace(page, portail.espace);
      else await page.goto(portail.page);
      const bouton = page.getByRole("button", { name: /^Menu(?:$|\s)/ });
      const tiroir = page.getByRole("dialog", { name: /^Menu/ });
      await page.waitForLoadState("networkidle");
      await bouton.press("Enter");
      await expect(tiroir.getByRole("button", { name: "Fermer", exact: true })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(tiroir).toBeHidden();
      await expect(bouton).toBeFocused();
    });
  });
}
