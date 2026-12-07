import { expect, test } from "@playwright/test";
import path from "node:path";
import { debordementHorizontal, sansSyntheseAlertes } from "./aides";

// « Mon abonnement », côté propriétaire bailleur et côté agence.
//
// MISSION THIRA, PHASE 5 (07/12/2026) : PÉRIODE DE LANCEMENT GRATUITE. Le dirigeant a demandé, mot pour mot :
// « N'affiche aucun prix et aucune date de fin. » et « Pendant le lancement, aucun paiement ne doit pouvoir être
// déclenché (Stripe ou autre). » Un espace sans abonnement en cours lit donc, sur cet écran, le texte du lancement — ni
// tarif, ni montant, ni bouton de paiement — et garde les conditions générales et le contact. Ces tests tenaient
// jusqu'ici l'écran des tarifs « à titre d'information » (7,98 €, 79,80 €, barème des agences) : cet écran revient
// tel quel à la fin du lancement, et reste couvert par les tests unitaires (tests/abonnement-proprietaire.test.ts,
// tests/abonnement-agence-souscription-fermee.test.ts, tests/tarification-2026.test.ts). Le refus de chaque geste qui
// ferait payer : tests/lancement-gratuit.test.ts.
//
// LE BANC N'A PAS DE CLÉS STRIPE, et c'est délibéré : rien ici ne peut atteindre un prestataire de paiement.

const ORG = "3c1d1e95-3570-400b-8012-44530be145b1";
const TEXTE_DU_DIRIGEANT = [
  "Thira est gratuit pendant toute sa période de lancement, sans limite de logements.",
  "Les premiers inscrits garderont un avantage à vie quand l'offre évoluera.",
  "Vous serez toujours prévenu à l'avance, et rien ne sera jamais prélevé sans votre accord.",
];
/** Ni prix ni date de fin : pas de « € », pas de montant, pas de date, pas de durée chiffrée. */
const PRIX_OU_DATE = /€|\b\d+[,.]\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d+\s*(jours?|mois|ans?)\b|jusqu.au/i;

// CHAQUE PUBLIC DANS SON BLOC, et ce n'est pas de la cosmétique : un
// `beforeEach` au niveau du fichier s'exécute AUSSI pour les blocs imbriqués,
// et enverrait la session de l'agence sur l'espace du propriétaire — qui la
// renvoie à /espaces, faute d'adhésion. Le test échouerait avant d'avoir
// commencé, sur un défaut qui n'existe pas.
// LE CONTACT N'ARRIVE PAS AU MÊME ENDROIT (D27) : le propriétaire direct est renvoyé vers l'aide intégrée à son espace
// (« Contacter Thira ») ; l'agence n'a pas d'aide intégrée et reste sur /assistance (« Nouvelle demande »).
for (const [public_, etat, adresse, contact, titreContact] of [
  ["propriétaire bailleur", "proprietaire.json", `/espace/${ORG}/abonnement`,
    new RegExp(`/espace/${ORG}/faq\\?ecran=[^#]*&retour=[^#]*#nouvelle$`), "Contacter Thira"],
  ["agence", "admin.json", "/agence/c14c3187-1258-4e58-8822-368c6007e3fa/abonnement",
    /\/assistance\?ecran=[^#]*&retour=[^#]*$/, "Nouvelle demande"],
] as const) {
  test.describe(`Côté ${public_}, pendant le lancement gratuit`, () => {
    test.use({ storageState: path.join(__dirname, ".auth", etat) });

    test.beforeEach(async ({ page }) => {
      await sansSyntheseAlertes(page);
      await page.goto(adresse);
      await expect(page.getByRole("heading", { name: "Mon abonnement" })).toBeVisible();
    });

    test("le texte du lancement, mot pour mot, sans prix ni date de fin", async ({ page }) => {
      const main = page.locator("main");
      const encadre = main.locator("[data-lancement-gratuit]");
      await expect(encadre).toBeVisible();
      for (const phrase of TEXTE_DU_DIRIGEANT) await expect(encadre).toContainText(phrase);
      await expect(main).toContainText("Aucun abonnement pendant le lancement");
      expect(await main.innerText()).not.toMatch(PRIX_OU_DATE);
      await expect(main).not.toContainText("Tarifs à titre d’information");
      await expect(main).not.toContainText("Tarif indicatif");
    });

    test("aucun geste de paiement : ni bouton, ni formulaire, ni choix de formule", async ({ page }) => {
      const main = page.locator("main");
      await expect(main.getByRole("button")).toHaveCount(0);
      await expect(main.locator("form")).toHaveCount(0);
      await expect(page.getByRole("radio", { name: /Annuel|Mensuel/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /paiement sécurisé|S'abonner|Souscrire/ })).toHaveCount(0);
      await expect(main).not.toContainText("STRIPE");
      await expect(main).not.toContainText("Error");
    });

    test("les conditions générales et le contact restent accessibles", async ({ page }) => {
      const main = page.locator("main");
      await expect(main.getByRole("link", { name: "Conditions générales", exact: true })).toHaveAttribute("href", "/conditions");
      await main.getByRole("link", { name: "Contacter Thira", exact: true }).click();
      // D27 : le lien pointe /assistance, qui ouvre le formulaire de contact adapté au public (voir plus haut).
      await expect(page).toHaveURL(contact);
      await expect(page.getByRole("heading", { name: titreContact, exact: true })).toBeVisible();
    });

    test("la barre de l'espace ne compte plus de jours d'essai", async ({ page }) => {
      const pied = page.locator(".coquille-essai");
      if (await pied.count()) {
        await expect(pied).toContainText("Gratuit pendant le lancement");
        await expect(pied).not.toContainText(/restant|Essai gratuit|Essai terminé/);
      }
      await expect(page.locator("body")).not.toContainText(/\d+ jours? restants?/);
    });

    test("aucun identifiant Stripe ne descend jusqu'au navigateur", async ({ page }) => {
      // Le test lit la page ENTIÈRE, code compris.
      const html = await page.content();
      expect(html).not.toMatch(/\bcus_[A-Za-z0-9]/);
      expect(html).not.toMatch(/\bsub_[A-Za-z0-9]/);
      expect(html).not.toMatch(/\bsk_(test|live)_/);
    });

    test("l'écran tient dans 390 px", async ({ page }) => {
      expect(await debordementHorizontal(page)).toBe(0);
    });
  });
}

// Un agent n'est pas le responsable : la facture de l'agence ne le regarde pas,
// et la base refuse déjà de la lui rendre. L'écran doit refuser AUSSI — sans
// quoi il afficherait une page vide au lieu d'un refus net.
test.describe("Un agent ne voit pas la facture de son agence", () => {
  test.use({ storageState: path.join(__dirname, ".auth", "agent.json") });

  test("l'écran est introuvable pour un agent", async ({ page }) => {
    await sansSyntheseAlertes(page);
    await page.goto("/agence/c14c3187-1258-4e58-8822-368c6007e3fa/abonnement");
    // On vérifie CE QUE L'AGENT VOIT, pas le code HTTP : en développement,
    // Next sert sa page « introuvable » dans une enveloppe 200 (le squelette
    // part avant que la page ne décide). Le code varierait selon le mode ; le
    // contenu, lui, est ce qui compte.
    await expect(page.locator("body")).toContainText("404");
    const texte = await page.locator("body").innerText();
    // Ni montant, ni bouton : la facture de l'agence ne le regarde pas.
    expect(texte).not.toContain("Mon abonnement");
    expect(texte).not.toContain("Total mensuel");
    expect(texte).not.toMatch(/S'abonner/);
  });
});
