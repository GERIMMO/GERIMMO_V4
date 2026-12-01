import { expect, test } from "@playwright/test";
import path from "node:path";

test.use({ storageState: path.join(__dirname, ".auth", "locataire.json") });

for (const largeur of [390, 1440]) {
  test(`l’accueil locataire affiche la priorité en texte courant à ${largeur} px`, async ({ page }) => {
    await page.setViewportSize({ width: largeur, height: largeur === 390 ? 844 : 900 });
    await page.goto("/locataire/c14c3187-1258-4e58-8822-368c6007e3fa");

    const priorite = page.getByRole("region", { name: "À faire en priorité" });
    await expect(priorite).toBeVisible();
    const [intitule, explication] = await priorite.locator("p").all();
    await expect(intitule).toHaveCSS("font-size", "16px");
    await expect(explication).toHaveCSS("font-size", "16px");
    await expect(priorite.getByRole("link")).toBeInViewport();
  });
}
