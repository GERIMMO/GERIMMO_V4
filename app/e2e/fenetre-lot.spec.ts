import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { debordementHorizontal, sansSyntheseAlertes } from "./aides";

// LA FENÊTRE DU LOT — au gabarit téléphone, pour les deux qui l'ouvrent.
//
// CE QUE CES TESTS PROTÈGENT.
//
// 1. **Le clic ouvre la fenêtre, et vite.** C'est toute la demande du 12/09 :
//    « lorsqu'il clique sur le lot, ça ouvre une fenêtre sur la page ». Une
//    navigation vers une autre page passerait le test de « on voit le lot » et
//    raterait la demande.
//
// 2. **Les onglets ne chargent qu'à l'ouverture.** Sur un portefeuille de
//    trois cents lots, tout ramener d'un coup se paierait trois cents fois par
//    jour. On vérifie donc qu'AVANT le clic, le contenu n'est pas là.
//
// 3. **La portée.** Le locataire ouvre la MÊME fenêtre et n'y voit ni le
//    propriétaire, ni les honoraires de l'agence. Ce test-là est le seul qui
//    regarde le produit du point de vue de celui qui le subirait.

const ORG = "c14c3187-1258-4e58-8822-368c6007e3fa";

test.beforeEach(async ({ page }) => {
  await sansSyntheseAlertes(page);
});

/** La boîte de dialogue de la fenêtre, une fois ouverte. */
function fenetre(page: Page) {
  return page.getByRole("dialog");
}

async function ouvrirMenuComplet(page: Page) {
  const bouton = page.getByRole("button", { name: /^Menu(?:\s|$)/ });
  const menu = page.locator("nav.coquille-menu:visible");
  // La coquille arrive après le chargement initial : isVisible() seul
  // n'attend pas son rendu et peut faire sauter le clic sur téléphone.
  await expect(menu.or(bouton)).toBeVisible();
  if (await bouton.isVisible()) {
    await bouton.click();
    await expect(bouton).toHaveAttribute("aria-expanded", "true");
  }
  await expect(menu).toHaveCount(1);
  return menu;
}

test.describe("Côté agence", () => {
  test.use({ storageState: path.join(__dirname, ".auth", "agent.json") });

  test("cliquer un lot ouvre la fenêtre — sans quitter le Parc", async ({ page }) => {
    await page.goto(`/agence/${ORG}/parc`);
    const urlAvant = page.url();
    await page.getByRole("button", { name: /E2E Lot 1/ }).first().click();

    const f = fenetre(page);
    await expect(f).toBeVisible();
    // Le locataire et le propriétaire, tout de suite, sans rien déplier.
    // `first()` : le mandant est nommé deux fois — comme détenteur (avec sa
    // quote-part) et comme mandant. C'est voulu : les deux rôles peuvent être
    // tenus par des personnes différentes, et l'agent doit voir les deux.
    await expect(f.getByText("Locataire", { exact: true })).toBeVisible();
    await expect(f.getByText("E2E", { exact: true })).toBeVisible();
    await expect(f.getByText(/E2E Mandant/).first()).toBeVisible();
    // On n'a pas changé de page : c'est une fenêtre, pas une navigation.
    expect(page.url()).toBe(urlAvant);
  });

  test("l'impayé et ses gestes arrivent AVANT le reste", async ({ page }) => {
    // Le cœur du gabarit : on n'ouvre pas un lot pour le lire, on l'ouvre
    // parce que quelque chose s'y passe. Le bandeau précède donc les onglets.
    await page.goto(`/agence/${ORG}/parc`);
    await page.getByRole("button", { name: /E2E Lot 1/ }).first().click();
    const f = fenetre(page);
    const bandeau = f.getByRole("region", { name: "Impayé à traiter" });
    await expect(bandeau).toBeVisible();
    await expect(bandeau.getByRole("button", { name: "Règlement partiel" })).toBeVisible();
    await expect(bandeau.getByRole("button", { name: "Relancer" })).toBeVisible();

    const hautBandeau = await bandeau.evaluate((el) => el.getBoundingClientRect().top);
    const hautOnglets = await f
      .getByRole("tablist")
      .evaluate((el) => el.getBoundingClientRect().top);
    expect(hautBandeau, "le bandeau d’action précède les onglets").toBeLessThan(hautOnglets);
  });

  test("l'échelle de relance montre les TROIS niveaux du produit", async ({ page }) => {
    // Le gabarit en dessinait quatre, dont « commandement de payer » : un acte
    // d'huissier, que la plateforme ne délivre pas. Un bouton qui ne peut rien
    // déclencher promet un pouvoir qu'on n'a pas.
    await page.goto(`/agence/${ORG}/parc`);
    await page.getByRole("button", { name: /E2E Lot 1/ }).first().click();
    const bandeau = fenetre(page).getByRole("region", { name: "Impayé à traiter" });
    await expect(bandeau.getByText("Relance simple")).toBeVisible();
    await expect(bandeau.getByText("Seconde relance")).toBeVisible();
    await expect(bandeau.getByText(/Mise en demeure/)).toBeVisible();
    await expect(bandeau.getByText(/commandement/i)).toHaveCount(0);
  });

  test("les onglets ne chargent qu'à l'ouverture", async ({ page }) => {
    await page.goto(`/agence/${ORG}/parc`);
    await page.getByRole("button", { name: /E2E Lot 1/ }).first().click();
    const f = fenetre(page);
    await expect(f).toBeVisible();

    // Rien de la comptabilité n'est dans l'arbre tant qu'on n'y va pas.
    await expect(f.getByText("Journal du lot")).toHaveCount(0);

    await f.getByRole("tab", { name: "Comptabilité" }).click();
    await expect(f.getByText("Journal du lot")).toBeVisible();
    // Le geste que la page « Loyers & charges » portait est ici, sur le lot.
    await expect(f.getByText("Dépense sur ce lot")).toBeVisible();
  });

  test("le raccourci Encaisser distingue le virement de la saisie CAF", async ({ page, browser, baseURL }, info) => {
    const ouvrir = async (ecran: Page) => {
      await ecran.goto(`/agence/${ORG}/parc`);
      await ecran.getByRole("button", { name: /E2E Lot 1/ }).first().click();
      const f = fenetre(ecran);
      await f.getByRole("tab", { name: "Comptabilité" }).click();
      const terme = f.getByRole("listitem").filter({ has: ecran.getByRole("button", { name: "Encaisser", exact: true }) }).first();
      await expect(terme.getByText("Virement uniquement. Pour une aide CAF ou MSA, saisissez le versement et son mois dans le bail.")).toBeVisible();
      await expect(terme.getByRole("button", { name: "Encaisser", exact: true })).toBeEnabled();
      return terme;
    };
    const mobile = await ouvrir(page);
    await mobile.screenshot({ path: info.outputPath("encaisser-caf-390.png"), scale: "css", animations: "disabled" });
    await page.setViewportSize({ width: 768, height: 900 });
    await mobile.screenshot({ path: info.outputPath("encaisser-caf-768.png"), scale: "css", animations: "disabled" });
    const bureau = await browser.newContext({
      baseURL, storageState: await page.context().storageState(),
      viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false,
    });
    try {
      const ecran = await bureau.newPage();
      await sansSyntheseAlertes(ecran);
      const terme = await ouvrir(ecran);
      await terme.screenshot({ path: info.outputPath("encaisser-caf-1440.png"), scale: "css", animations: "disabled" });
    } finally {
      await bureau.close();
    }
  });

  test("l'historique est reconstitué depuis les faits", async ({ page }) => {
    await page.goto(`/agence/${ORG}/parc`);
    await page.getByRole("button", { name: /E2E Lot 1/ }).first().click();
    const f = fenetre(page);
    await f.getByRole("tab", { name: "Historique" }).click();
    await expect(f.getByRole("tab", { name: "Historique", exact: true })).toHaveAttribute("aria-selected", "true");
    // L'encaissement du seed y figure, avec son montant.
    await expect(f.getByText("Encaissement").first()).toBeVisible();
    // Et la catégorie d'incident est dite en français, pas en code.
    await expect(f.getByText(/plomberie_joint/)).toHaveCount(0);
  });

  test("le rapport annonce ce qu'il couvre AVANT le clic", async ({ page }) => {
    await page.goto(`/agence/${ORG}/parc`);
    await page.getByRole("button", { name: /E2E Lot 1/ }).first().click();
    const f = fenetre(page);
    await f.getByRole("tab", { name: "Comptabilité" }).click();
    await expect(f.getByText(/Rapport de gestion/)).toBeVisible();
    await expect(f.getByText(/Adressé à E2E Mandant/)).toBeVisible();
    await expect(
      f.getByRole("button", { name: /Envoyer le compte rendu en PDF|Renvoyer le compte rendu/ })
    ).toBeVisible();
  });

  test("la fenêtre tient dans la largeur disponible et peut être fermée", async ({ page }) => {
    await page.goto(`/agence/${ORG}/parc`);
    await page.getByRole("button", { name: /E2E Lot 1/ }).first().click();
    await expect(fenetre(page)).toBeVisible();
    expect(await debordementHorizontal(page)).toBe(0);
    // Le bouton de fermeture reste atteignable au doigt (audit mobile 10/09).
    // Viser la croix du header : le bouton du footer apparaît après le chargement.
    const fermer = fenetre(page).getByLabel("Fermer", { exact: true });
    const boite = await fermer.boundingBox();
    expect(boite).not.toBeNull();
    expect(boite!.x).toBeGreaterThanOrEqual(0);
    expect(boite!.x + boite!.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
    await fermer.click();
    await expect(fenetre(page)).toBeHidden();
  });

  test("la comptabilité reste hors du menu de l'agent, les loyers et les documents y entrent", async ({ page }) => {
    await page.goto(`/agence/${ORG}/parc`);
    // Coquille v4 : au gabarit téléphone, le menu complet vit dans le tiroir
    // qu'ouvre « Menu », pas dans une colonne.
    const menu = await ouvrirMenuComplet(page);
    await expect(menu.getByRole("link", { name: /Mon portefeuille/ })).toBeVisible();
    // Décision du dirigeant (10/12) : « Ajoute documents à l'agent » — l'entrée est dans son groupe « Plus ».
    const documents = menu.getByRole("link", { name: /Documents/ });
    await expect(documents).toHaveCount(1);
    await expect(documents).toHaveAttribute("href", `/agence/${ORG}/documents`);
    await expect(menu.getByRole("link", { name: /Comptabilité/ })).toHaveCount(0);
    // « Loyers & charges » est revenu au menu de l'agent (décision du porteur, 24/09).
    await expect(menu.getByRole("link", { name: /Loyers et charges/ })).toBeVisible();
  });
});

test.describe("Côté admin d'agence", () => {
  test.use({ storageState: path.join(__dirname, ".auth", "admin.json") });

  test("l'admin garde ses deux index — sa question porte sur l'ensemble", async ({ page }) => {
    await page.goto(`/agence/${ORG}/parc`);
    const menu = await ouvrirMenuComplet(page);
    await expect(menu.getByRole("link", { name: /Documents/ })).toBeVisible();
    await expect(menu.getByRole("link", { name: /Écritures et rapports/ })).toBeVisible();
  });

  test("il ouvre la MÊME fenêtre que l'agent", async ({ page }) => {
    await page.goto(`/agence/${ORG}/parc`);
    await page.getByRole("button", { name: /E2E Lot 1/ }).first().click();
    await expect(fenetre(page).getByText(/E2E Mandant/).first()).toBeVisible();
  });
});

test.describe("Côté locataire", () => {
  test.use({ storageState: path.join(__dirname, ".auth", "locataire.json") });

  test("son logement s'ouvre dans la même fenêtre, à sa portée", async ({ page }) => {
    await page.goto(`/locataire/${ORG}/logement`);
    await page.getByRole("button", { name: /Tout mon logement/ }).click();
    const f = fenetre(page);
    await expect(f).toBeVisible();

    // Ce qu'il voit : son bail, ses loyers, ses documents.
    await expect(f.getByText("Mon bail", { exact: true })).toBeVisible();
    await expect(f.getByRole("tab", { name: "Mes loyers" })).toBeVisible();
    await expect(f.getByRole("tab", { name: "Documents" })).toBeVisible();

    // Ce qu'il NE voit PAS — et que la base ne lui rend même pas.
    const texte = await f.innerText();
    expect(texte).not.toContain("E2E Mandant");
    expect(texte.toLowerCase()).not.toContain("honoraires");
    expect(texte).not.toContain("Propriétaire");
    // Ni l'échelle de relance : relancer un locataire est un geste d'agence.
    expect(texte).not.toContain("Mise en demeure");
    expect(texte).not.toContain("Règlement partiel");
    // Le pied ne l'envoie pas dans l'espace agence, où il n'entre pas.
    // Libellé « Voir les détails de mon bail » depuis d85df82 ; l'assertion
    // visait encore l'ancien (« Voir mon bail en entier ») et ne l'a jamais
    // signalé — toute la suite navigateur était bloquée par le sas MFA du
    // setup, donc ce test ne tournait plus (constat du 19/09).
    await expect(f.getByRole("link", { name: "Voir les détails de mon bail" })).toHaveAttribute(
      "href",
      /^\/locataire\//
    );
  });

  test("« Mes loyers » remplace la comptabilité de l'agence", async ({ page }) => {
    await page.goto(`/locataire/${ORG}/logement`);
    await page.getByRole("button", { name: /Tout mon logement/ }).click();
    const f = fenetre(page);
    await f.getByRole("tab", { name: "Mes loyers" }).click();
    await expect(f.getByRole("link", { name: /Voir tous mes paiements/ })).toBeVisible();
    // La comptabilité du lot n'existe pas pour lui.
    await expect(f.getByText("Journal du lot")).toHaveCount(0);
    await expect(f.getByText("Dépense sur ce lot")).toHaveCount(0);
  });
});
