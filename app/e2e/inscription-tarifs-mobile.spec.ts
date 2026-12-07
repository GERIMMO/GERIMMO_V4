import { expect, test } from "@playwright/test";
import { dateParis, euros, finEssaiInitial, montantAbonnementUnique } from "../src/lib/tarifs";
import { datePremierPrelevement } from "../src/lib/stripe-offres";
import { jourEnLettres } from "../src/lib/delai-retractation";
import { LANCEMENT_GRATUIT } from "../src/lib/lancement";

test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } });

for (const chemin of ["/", "/tarifs"]) {
  test(`le premier écran de ${chemin} invite à s’inscrire`, async ({ page }) => {
    await page.goto(chemin);
    const inscription = page.locator('main header a[href="/inscription"]');
    await expect(inscription).toHaveAttribute("href", "/inscription");
    await expect(inscription).toBeInViewport({ ratio: 1 });
  });
}

test("le bouton d’inscription est entièrement visible sans défilement", async ({ page }) => {
  await page.goto("/inscription");
  await expect(page.getByRole("button", { name: "Ouvrir mon espace", exact: true }))
    .toBeInViewport({ ratio: 1 });
});

test("les exemples de premier prélèvement affichent le tarif du code", async ({ page }) => {
  test.skip(LANCEMENT_GRATUIT, "Lancement gratuit : aucun prix ni simulateur à l’écran (décision du dirigeant du 07/12/2026). Ce parcours revient avec la grille.");
  await page.goto("/tarifs");
  // L'exemple part du jour même depuis l'audit du 01/12/2026 (il était daté en dur du 27/11/2026).
  const maintenant = new Date();
  await expect(page.locator("main")).toContainText(`le ${jourEnLettres(dateParis(maintenant))}`);
  await expect(page.locator("main")).toContainText(`a lieu le ${jourEnLettres(datePremierPrelevement(finEssaiInitial(maintenant), maintenant.getTime())!)}`);
  const exemples = page.getByRole("table", { name: "Exemples de premier prélèvement" });
  for (const biens of [1, 2, 8]) {
    const ligne = exemples.getByRole("row").filter({ has: page.getByRole("rowheader", { name: String(biens), exact: true }) });
    await expect(ligne).toContainText(euros(montantAbonnementUnique(biens, "mensuel")));
    await expect(ligne).toContainText(euros(montantAbonnementUnique(biens, "annuel")));
  }
});

test("la saisie exacte affiche six quantités aux deux tarifs du code", async ({ page }) => {
  test.skip(LANCEMENT_GRATUIT, "Lancement gratuit : aucun prix ni simulateur à l’écran (décision du dirigeant du 07/12/2026). Ce parcours revient avec la grille.");
  await page.goto("/tarifs");
  const simulateur = page.getByRole("region", { name: "Simuler mon abonnement" });
  const nombre = simulateur.getByRole("spinbutton", { name: "Nombre exact de biens" });
  const prix = simulateur.locator(".offre-prix");
  for (const biens of [1, 2, 7, 8, 20, 21]) {
    await nombre.fill(String(biens));
    await expect(simulateur.getByRole("slider")).toHaveValue(String(biens));
    for (const periode of ["mensuel", "annuel"] as const) {
      await simulateur.getByRole("button", { name: periode }).click();
      await expect(prix).toContainText(euros(montantAbonnementUnique(biens, periode)));
    }
  }
  await expect(page.locator("main")).not.toContainText(/\b(Solo|Investisseur|Patrimoine)\b|offre de lancement/i);
});

test("la saisie invalide ne laisse pas le prix d’un autre nombre de biens à l’écran", async ({ page }, info) => {
  test.skip(LANCEMENT_GRATUIT, "Lancement gratuit : aucun prix ni simulateur à l’écran (décision du dirigeant du 07/12/2026). Ce parcours revient avec la grille.");
  await page.goto("/tarifs");
  const simulateur = page.getByRole("region", { name: "Simuler mon abonnement" });
  const nombre = simulateur.getByRole("spinbutton", { name: "Nombre exact de biens" });
  const prix = simulateur.locator(".offre-prix");
  for (const invalide of ["0", "-3", "2.5"]) {
    await nombre.fill(invalide);
    await expect(nombre).toHaveAttribute("aria-invalid", "true");
    await expect(simulateur.getByText(/Saisissez un nombre entier de biens/)).toBeVisible();
    await expect(prix).toHaveCount(0);
  }
  if (!process.env.CI) {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await simulateur.screenshot({ path: info.outputPath(`tarifs-saisie-invalide-${width}.png`), animations: "disabled" });
    }
  }
  await simulateur.getByRole("slider").focus();
  await page.keyboard.press("ArrowRight");
  await expect(nombre).toHaveValue("2");
  await expect(nombre).toHaveAttribute("aria-invalid", "false");
  await expect(prix).toContainText(euros(montantAbonnementUnique(2, "mensuel")));
});
