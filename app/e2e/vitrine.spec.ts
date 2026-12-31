import { test, expect } from "@playwright/test";
import { debordementHorizontal } from "./aides";
import { LANCEMENT_GRATUIT, MENTION_LANCEMENT, PHRASES_LANCEMENT } from "../src/lib/lancement";

test.use({ storageState: { cookies: [], origins: [] } });

for (const chemin of ["/", "/tarifs"]) {
  test(`vitrine ${chemin} : les tarifs changent sans ambiguïté entre mois et année`, async ({ page }) => {
    test.skip(LANCEMENT_GRATUIT, "Lancement gratuit : aucun prix ni simulateur à l’écran (décision du dirigeant du 07/12/2026). Ce parcours revient avec la grille.");
    await page.goto(chemin);
    const simulateur = page.getByRole("region", { name: "Simuler mon abonnement" });
    const prix = simulateur.locator(".offre-prix");
    const biens = simulateur.getByRole("slider");
    await expect(prix).toHaveText(/5,99\s*€ par mois/);
    await expect(biens).toBeEnabled();
    await biens.press("Home");
    for (let n = 1; n < 8; n++) await biens.press("ArrowRight");
    await expect(prix).toHaveText(/19,90\s*€ par mois/);
    await simulateur.getByRole("button", { name: "Annuel" }).click();
    await expect(simulateur.getByRole("button", { name: "Annuel" })).toHaveAttribute("aria-pressed", "true");
    await expect(prix).toHaveText(/199,00\s*€ en une fois par an/);
    await biens.press("End");
    await expect(prix).toHaveText(/991,00\s*€ en une fois par an/);
    await simulateur.getByRole("button", { name: "Mensuel" }).click();
    await expect(prix).toHaveText(/99,10\s*€ par mois/);
    await expect(simulateur.getByRole("link", { name: "Commencer mon essai gratuit" })).toHaveAttribute("href", "/inscription");
    expect(await debordementHorizontal(page)).toBe(0);
  });

  // Décision du dirigeant du 07/12/2026 (« Oui, aligne le site ») : pendant le lancement, son texte à la place des prix.
  test(`vitrine ${chemin} : pendant le lancement, le texte du dirigeant, ni prix ni essai`, async ({ page }) => {
    test.skip(!LANCEMENT_GRATUIT, "Hors lancement : la grille et le simulateur sont vérifiés par le test précédent.");
    await page.goto(chemin);
    const encadre = page.locator("main [data-lancement-gratuit]");
    await expect(encadre).toBeVisible();
    for (const phrase of PHRASES_LANCEMENT) await expect(encadre).toContainText(phrase);
    await expect(page.getByRole("region", { name: "Simuler mon abonnement" })).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/mois d[’']essai|essai gratuit|par mois|par an\b|mois offert|premier prélèvement/i);
    await expect(page.locator("main").getByText(MENTION_LANCEMENT).first()).toBeVisible();
    await expect(page.locator("main").getByRole("link", { name: "Créer mon compte", exact: true }).first()).toHaveAttribute("href", "/inscription");
    expect(await debordementHorizontal(page)).toBe(0);
  });
}

test("accueil : un seul bloc pour écrire ou être rappelé", async ({ page }) => {
  await page.goto("/#contact");
  const contact = page.locator("#contact");
  // « Écrire » d'abord : les pages légales renvoient ici pour le formulaire de contact.
  await expect(contact.getByLabel("Votre message")).toBeVisible();
  await expect(contact.getByLabel("Quand vous appeler ?")).toBeHidden();
  await contact.getByRole("radio", { name: "Être rappelé" }).check();
  await expect(contact.getByLabel("Quand vous appeler ?")).toBeVisible();
  await expect(contact.getByLabel("Votre message")).toBeHidden();
  await expect(contact.getByRole("button", { name: "Être rappelé" })).toBeVisible();
  // Au clavier, la flèche revient à « Écrire ».
  await contact.getByRole("radio", { name: "Être rappelé" }).press("ArrowLeft");
  await expect(contact.getByLabel("Votre message")).toBeVisible();
  expect(await debordementHorizontal(page)).toBe(0);
});

test("vitrine mobile : navigation, fermeture du menu et questions fréquentes", async ({ page }) => {
  await page.goto("/");
  const menu = page.locator(".public-menu-mobile");
  await menu.locator("summary").click();
  await expect(menu.getByRole("link", { name: "Outils gratuits" })).toBeVisible();
  await menu.getByRole("link", { name: "La solution" }).click();
  await expect(page).toHaveURL(/#fonctionnalites$/);
  await expect(menu).not.toHaveAttribute("open");
  await menu.locator("summary").click();
  await menu.locator("summary").press("Escape");
  await expect(menu).not.toHaveAttribute("open");
  const question = page.locator(".public-faq details").filter({ hasText: "Thira lit-il mes comptes bancaires ?" });
  await question.locator("summary").click();
  await expect(question.locator("p")).toBeVisible();
  await menu.locator("summary").click();
  await menu.getByRole("link", { name: "Tarifs", exact: true }).click();
  const titreTarifs = LANCEMENT_GRATUIT ? `${MENTION_LANCEMENT}.` : "L’abonnement Thira pour votre espace propriétaire.";
  await expect(page.getByRole("heading", { name: titreTarifs, exact: true })).toBeVisible();
  expect(await debordementHorizontal(page)).toBe(0);
});
