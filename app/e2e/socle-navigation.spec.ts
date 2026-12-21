import { expect, test } from "@playwright/test";
import { adresseEssai, ouvrirEssai } from "./local/essai-guide";

test("aperçu public • saisie fictive sans compte et sans envoi", async ({ page }) => {
  await page.goto("/outils/comparateur-gli-visale");
  await expect(page.getByTestId("cmp-gli-manque")).toContainText("le loyer");
  await page.locator("#cmp-loyer").fill("950");
  await expect(page.getByTestId("cmp-gli-manque")).not.toContainText("le loyer");
  await page.locator("#cmp-loyer").clear();
  await expect(page.getByTestId("cmp-gli-manque")).toContainText("le loyer");
});

test("l’essai guidé reste introuvable hors recette", async ({ page }) => {
  await page.goto(adresseEssai);
  // Next peut commencer à envoyer la page avant le refus. Vérifier le contenu.
  await expect(page.getByRole("heading", { name: "Cette page est introuvable" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Loyer et quittance|Incident et facture/ })).toHaveCount(0);
});

// Le travail de compilation dispose du build. Le travail de développement
// vérifie le refus ci-dessus sans démarrer de serveur à partir d'un ancien build.
if (process.env.E2E_USE_BUILD === "1") {
  test("l’essai guidé ouvre les deux parcours sur la copie locale de recette", async ({ page }) => {
    await ouvrirEssai(page);
    await page.getByRole("button", { name: /Loyer et quittance/ }).click();
    await expect(page.getByRole("button", { name: /Enregistrer 300/ })).toBeVisible();
    await page.getByRole("button", { name: /Revenir aux deux/ }).click();
    await page.getByRole("button", { name: /Incident et facture/ }).click();
    await expect(page.getByRole("button", { name: /Signaler la fuite/ })).toBeVisible();
  });
}
