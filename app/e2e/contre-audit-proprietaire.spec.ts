import { test, expect } from "@playwright/test";
import { baseApiFictive } from "./local/base-api-fictive";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { sansSyntheseAlertes, debordementHorizontal, lienLotProprietaire } from "./aides";

const base = "/espace/3c1d1e95-3570-400b-8012-44530be145b1";
test.use({ storageState: path.join(__dirname, ".auth/proprietaire.json") });
test.beforeEach(async ({ page }) => { await sansSyntheseAlertes(page); });

test("clavier : accès direct au contenu sans traverser le menu", async ({ page }) => {
  await page.goto(base, { waitUntil: "networkidle" });
  await page.keyboard.press("Tab");
  const lien = page.getByRole("link", { name: "Aller au contenu", exact: true });
  await expect(lien).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".coquille-corps main")).toBeFocused();
});

test("une seule aide dans le menu conserve l’adresse propriétaire", async ({ page }) => {
  const erreurs: string[] = [];
  page.on("console", message => { if (message.type() === "error") erreurs.push(message.text()); });
  await page.goto(base, { waitUntil: "networkidle" });
  const menuMobile = page.locator(".coquille-basse button[data-assistance]");
  if (await menuMobile.isVisible()) await menuMobile.click();
  const aide = page.getByRole("link", { name: "Aide", exact: true });
  await expect(aide).toHaveCount(1);
  await expect(aide).toHaveAttribute("href", `${base}/faq`);
  await expect(page.locator(".coquille-haut [data-assistance]")).toHaveCount(0);
  await aide.click();
  await expect(page).toHaveURL(`${base}/faq`);
  expect(erreurs).toEqual([]);
});

for (const largeur of [390, 768, 1440]) {
  test(`fiche de lot : accès direct, clavier et retour à ${largeur}px`, async ({ page }, info) => {
    await page.setViewportSize({ width: largeur, height: 950 });
    await page.goto(`${base}/parc`, { waitUntil: "networkidle" });
    const ouvrir = (await lienLotProprietaire(page));
    const href = await ouvrir.getAttribute("href");
    expect(href).toMatch(/\/parc\/[0-9a-f-]+\/lots\/[0-9a-f-]+$/);
    await ouvrir.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(href!);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("tablist", { name: "Fiche du logement" })).toHaveCount(1);
    await expect(page.getByRole("tab")).toHaveText(["Résumé", "Location", "Argent", "Documents", "Caractéristiques"]);
    for (const [onglet, noms] of [["Résumé", ["Incidents"]], ["Location", ["Bail et occupation"]], ["Caractéristiques", ["Caractéristiques", "Caractéristiques du bâtiment"]]] as const) {
      await page.getByRole("tab", { name: onglet, exact: true }).click();
      for (const nom of noms) await expect(page.getByRole("heading", { name: nom, exact: true })).toBeVisible();
    }
    await page.getByRole("tab", { name: "Documents", exact: true }).click();
    // Un logement vacant n'affiche plus de carte occupants vide.
    await expect(page.getByRole('heading', { name: 'Locataires et garants', exact: true })).toHaveCount(0);
    await page.getByRole("tab", { name: "Documents", exact: true }).click();
  const documents = page.locator("#documents-lot");
    await expect(documents).toBeVisible();
    const diagnostics = documents.locator("details").filter({ has: page.locator(":scope > summary", {hasText:"Consulter les diagnostics"}) });
    const ouvrirDocuments = diagnostics.locator(":scope > summary");
    await ouvrirDocuments.focus();
    await expect(ouvrirDocuments).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(diagnostics).toHaveAttribute("open", "");
    await expect(documents.getByRole("link", { name: "Ouvrir la bibliothèque", exact: true })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(diagnostics).not.toHaveAttribute("open", "");
    expect(await debordementHorizontal(page)).toBe(0);
    expect((await new AxeBuilder({ page }).include(".dossier-location").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
    await page.screenshot({ path: info.outputPath(`fiche-lot-${largeur}.png`), fullPage: true });
    await page.getByRole("link", { name: "← Biens et locations", exact: true }).click();
    await expect(page).toHaveURL(`${base}/parc`);
    await expect(await lienLotProprietaire(page)).toBeVisible();
  });
}

// Demande du propriétaire (30/12/2026) : « le menu doit tenir sur une seule page ».
for (const [largeur, hauteur] of [[1440, 900], [1366, 650], [1280, 560], [900, 700]]) test(`le menu tient sans défiler à ${largeur} × ${hauteur}`, async ({ page }) => {
  await page.setViewportSize({ width: largeur, height: hauteur });
  await page.goto(base, { waitUntil: "networkidle" });
  const menu = page.locator(".coquille-late .coquille-menu");
  expect(await menu.evaluate(m => m.scrollHeight - m.clientHeight)).toBeLessThanOrEqual(0);
  await expect(menu.getByRole("link").last()).toBeInViewport({ ratio: 1 });
});

test("tablette : chaque libellé du rail reste lisible sans césure", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 950 });
  await page.goto(base, { waitUntil: "networkidle" });
  const rail = page.locator(".coquille-late");
  expect((await rail.boundingBox())!.width).toBeGreaterThanOrEqual(100);
  const libelles = await rail.locator(".coquille-menu .lib:visible").evaluateAll(els => els.map(el => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return { texte: el.textContent, largeur: r.width, lignes: r.height / parseFloat(s.lineHeight), cesure: s.hyphens };
  }));
  expect(libelles.length).toBeGreaterThan(8);
  for (const l of libelles) { expect(l.largeur, l.texte ?? "").toBeGreaterThanOrEqual(72); expect(l.lignes, l.texte ?? "").toBeLessThanOrEqual(3.1); expect(l.cesure).toBe("none"); }
});

for (const largeur of [390, 768, 1440]) test(`dépôt : formulaire et retour directement accessibles à ${largeur}px`, async ({ page }, info) => {
  await page.setViewportSize({ width: largeur, height: 950 });
  await page.goto(`${base}/documents?sel=depot`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Déposer un document" })).toBeVisible();
  await expect(page.locator(".barre-filtres")).toHaveCount(0);
  const type = page.getByLabel("Type de document", { exact: true });
  await expect(type).toHaveValue("");
  expect(await type.evaluate((el: HTMLSelectElement) => el.validity.valueMissing)).toBe(true);
  const champ = page.locator('input[type="file"]').first();
  expect((await champ.boundingBox())!.y).toBeLessThan(650);
  expect(await debordementHorizontal(page)).toBe(0);
  await page.screenshot({ path: info.outputPath(`depot-${largeur}.png`), fullPage: true });
  await page.getByRole("link", { name: /Retour aux documents/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Documents", exact: true })).toBeVisible();
});

test("la fiche conserve les dépenses, les documents et l’historique sans modale", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 950 });
  await page.goto(`${base}/parc`, { waitUntil: "networkidle" });
  await (await lienLotProprietaire(page)).click();
  await expect(page).toHaveURL(/\/parc\/[0-9a-f-]+\/lots\/[0-9a-f-]+$/);
  await page.getByRole("tab", { name: "Argent", exact: true }).click();
  const depenses = page.locator("#finances-lot");
  const ajout = depenses.getByRole("link", { name: "Ajouter une facture", exact: true });
  await expect(ajout).toHaveAttribute("href", /decompte=nouvelle&lot=[0-9a-f-]+$/);
  await page.getByRole("tab", { name: "Documents", exact: true }).click();
  const documents = page.locator("#documents-lot");
  await expect(documents.getByRole("link", { name: "Déposer un document", exact: true })).toBeVisible();
  const diagnostics = documents.locator("details").filter({has:page.locator(":scope > summary", {hasText:"Consulter les diagnostics"})});
  await diagnostics.locator(":scope > summary").click();
  await diagnostics.locator(":scope > summary").click();
  await page.getByRole("tab", { name: "Argent", exact: true }).click();
  await expect(ajout).toBeVisible();
  await page.getByRole("tab", { name: "Caractéristiques", exact: true }).click();
  const historique = page.locator("details").filter({ has: page.locator("summary", { hasText: "Historique du lot" }) });
  if (await historique.count()) {
    await historique.locator("summary").click();
    await expect(historique.locator("ol")).toBeVisible();
  } else {
    await expect(page.getByText("Rien ne s’est encore passé sur ce lot.", {exact:true})).toHaveCount(0);
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await debordementHorizontal(page)).toBe(0);
});

test("les automatismes ouvrent directement les préférences du profil", async ({ page }) => {
  await page.goto(base, { waitUntil: "networkidle" });
  await page.locator("summary").filter({ hasText: "Mes automatismes et outils" }).click();
  await page.getByRole("link", { name: "Régler les envois", exact: true }).click();
  await expect(page).toHaveURL(`${base}/profil#envois`);
  await expect(page.locator("#envois")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "E-mails à vos locataires", exact: true })).toBeVisible();
});

for (const largeur of [390, 1440]) test(`incident : décider puis consulter l’historique à ${largeur}px`, async ({ page }, info) => {
  await page.setViewportSize({ width: largeur, height: 950 });
  // Les préchargements de documents ne conditionnent pas la sélection du dossier.
  await page.goto(`${base}/incidents`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Incidents", exact: true })).toBeVisible();
  const lienDossier = page.locator('.volet-liste a[href*="/incidents?sel="]').first();
  if (process.env.SUPALOCAL_DB && !await lienDossier.count()) {
    baseApiFictive(process.env.SUPALOCAL_DB);
    if (!["localhost", "127.0.0.1"].includes(new URL(page.url()).hostname)) throw new Error("Site fictif local requis.");
    await page.goto(`${base}/incidents/nouveau`);
    await page.getByLabel("Logement concerné").selectOption({index: 1});
    await page.getByLabel("Catégorie *", {exact:true}).selectOption("plomberie_canalisation");
    await page.getByLabel("Description *", {exact:true}).fill("Essai fictif — une fuite est visible sous l’évier.");
    await page.getByRole("button", {name:"Déclarer l’incident"}).click();
    await expect(page).not.toHaveURL(/incidents\/nouveau/);
    await page.goto(`${base}/incidents`);
  }
  // La liste peut déjà montrer un dossier par défaut. Attendre sa sélection
  // effective avant d’agir : sinon la réponse Next réinitialise les rubriques.
  const destinationIncident = await lienDossier.getAttribute("href");
  expect(destinationIncident).toMatch(/incidents\?sel=/);
  await lienDossier.click();
  await expect(page).toHaveURL(new URL(destinationIncident!, page.url()).href);
  const dossier = page.locator('.incident-dossier');
  await expect(dossier.locator('#qualification')).toBeVisible();
  // Le propriétaire voit la décision à prendre sans bandeau « Prochaine étape » redondant ; le seul lien vers elle est
  // l’action principale de « Ce qu’il vous reste à faire » (la flèche décorative est masquée aux lecteurs d’écran).
  await expect(dossier.locator('.incident-prochaine-action')).toHaveCount(0);
  await expect(dossier.getByRole('link', { name: 'Prendre une décision', exact: true })).toHaveCount(1);
  await expect(dossier.getByRole('region', { name: 'Ce qu’il vous reste à faire' }).getByRole('link', { name: 'Prendre une décision', exact: true })).toHaveAttribute('href', '#qualification');
  const ordre = await dossier.evaluate(el => {
    const qualification = el.querySelector('#qualification')!;
    const historique = el.querySelector('.incident-historique')!;
    return Boolean(qualification.compareDocumentPosition(historique) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(ordre).toBe(true);
  await expect(dossier.locator('.incident-historique')).not.toHaveAttribute('open', '');
  const historique = dossier.getByRole('link', { name: 'Historique', exact: true });
  await historique.click();
  await expect(historique).toHaveAttribute('aria-current', 'page');
  await dossier.locator('.incident-historique > summary').click();
  await expect(dossier.locator('.incident-historique')).toHaveAttribute('open', '');
  expect(await debordementHorizontal(page)).toBe(0);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath(`incident-${largeur}.png`), fullPage: true });
});
