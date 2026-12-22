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

  for (const desaccord of [false, true]) {
    const chemin = desaccord ? "accord du bailleur après alerte" : "réservation automatique";
    test("essai guidé • " + chemin, async ({ page }) => {
      await ouvrirEssai(page);
      const bouton = (name: RegExp) => page.getByRole("button", { name }).click();
      await bouton(/Incident et facture/);
      await bouton(/Signaler la fuite/);
      await page.getByRole("radio").first().check();
      await page.getByRole("checkbox").check();
      await bouton(/Confirmer le choix/);
      const date = page.locator('input[name="jour"]');
      const jour = await date.inputValue();
      const horaires = async (debut: string, fin: string) => {
        await page.locator('input[name="debut"]').fill(debut);
        await page.locator('input[name="fin"]').fill(fin);
      };
      if (desaccord) await horaires("14:00", "15:00");
      await bouton(/Enregistrer mes disponibilités/);
      if (desaccord) {
        await expect(page.getByText("Rôle simulé · Bailleur")).toBeVisible();
        await expect(page.getByRole("heading", { name: "Rendez-vous à arbitrer" })).toBeVisible();
        await date.fill(jour);
        await horaires("15:00", "16:00");
        await page.getByRole("checkbox").check();
        await bouton(/Enregistrer l’accord/);
      }
      await expect(page.getByRole("heading", { name: "Rendez-vous confirmé" })).toBeVisible();
      await expect(page.getByText(desaccord ? /15:00 – 16:00/ : /10:00 – 11:00/)).toBeVisible();
      await expect(page.getByRole("heading", { name: "Rendez-vous à arbitrer" })).toHaveCount(0);
    });
  }
}
