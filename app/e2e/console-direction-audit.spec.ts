import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Client } from "pg";
import { debordementHorizontal, entrerDansEspace, sansSyntheseAlertes } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";

async function capturer(page: Page, ecran: string, dossier: string) {
  for (const largeur of [390, 768, 1440]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    expect(await debordementHorizontal(page)).toBe(0);
    await page.screenshot({ path: path.join(dossier, `${ecran}-${largeur}.jpg`), fullPage: true, scale: "css", quality: 78 });
  }
}

test.beforeEach(async ({ page }) => {
  await sansSyntheseAlertes(page);
});

test.describe("Direction", () => {
  test.use({ storageState: path.join(__dirname, ".auth", "superadmin.json") });

  test("les quatre repères d’un traitement conduisent au contrôle dans Santé", async ({ page }, info) => {
    await page.goto("/admin/brief");
    await page.getByText("Suivi des traitements", { exact: true }).click();
    const ligne = page.getByRole("link", { name: /contrôler.*quittance/i });
    const traitement = ligne.locator("..");
    for (const repere of ["Dernier passage", "Dernier succès", "Preuve de livraison", "Échéance suivante"]) {
      await expect(traitement.getByText(repere, { exact: true })).toBeVisible();
    }
    await capturer(page, "aujourdhui", info.outputPath("."));
    await ligne.click();
    await expect(page).toHaveURL(/\/admin\/sante#tache-quittances$/);
    await expect(page.locator("#tache-quittances").getByRole("link", { name: "Vérifier le suivi des courriels" })).toBeVisible();
    await capturer(page, "sante", info.outputPath("."));
  });

  test("les priorités commerciales tiennent sous 2 500 px à 390 px", async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/territoire");
    for (const titre of ["Demandes à rappeler", "Échéance la plus proche", "Suivi"]) {
      await expect(page.getByRole("heading", { name: titre, exact: true })).toBeVisible();
    }
    const sommaire = page.getByText("Études territoriales", { exact: true });
    await expect(sommaire.locator("..")).not.toHaveAttribute("open", "");
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(2500);
    expect(await debordementHorizontal(page)).toBe(0);
    await capturer(page, "developpement-commercial", info.outputPath("."));
    await sommaire.click();
    await expect(page.getByRole("heading", { name: "Départements à comparer" })).toBeVisible();
    await page.getByRole("link", { name: "Voir les prospects" }).click();
    await expect(page.getByRole("heading", { name: "Prospects et prochaines actions" })).toBeVisible();
  });

  test("signale une échéance en retard et laisse le portefeuille accessible dans un volet", async ({ page }, info) => {
    const cible = process.env.SUPALOCAL_DB;
    baseApiFictive(cible);
    const db = new Client({ connectionString: cible });
    const id = randomUUID();
    await db.connect();
    try {
      const { rows: [superviseur] } = await db.query<{ id: string }>(
        "select id from public.accounts where email = 'superadmin@example.com'",
      );
      expect(superviseur).toBeDefined();
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [superviseur.id]);
      await db.query(`insert into public.supervision_prospects (id, nom, email, origine, echeance, prochaine_action)
        values ($1, 'Prospect fictif : échéance passée', 'prospect-direction@example.test', 'formulaire',
          date '2000-01-01', 'Prévoir un rappel')`, [id]);
      await page.goto("/admin/territoire");
      const echeance = page.getByRole("heading", { name: "Échéance la plus proche" }).locator("..");
      await expect(echeance.getByRole("link", { name: /Prospect fictif/ })).toContainText("En retard");
      await expect(echeance.getByRole("link", { name: /actions? en retard/i })).toHaveAttribute("href", /retard=1/);
      await expect(page.getByText(/Une demande peut concerner l’assistance ou des données personnelles/)).toBeVisible();
      const portefeuille = page.getByText("Derniers espaces créés et chiffres clés", { exact: true });
      await expect(portefeuille.locator("..")).not.toHaveAttribute("open", "");
      await capturer(page, "priorites-commerciales", info.outputPath("."));
      await portefeuille.click();
      await expect(page.getByText("Propriétaires bailleurs", { exact: true })).toBeVisible();
      await expect(portefeuille.locator("..").getByRole("link", { name: /Ouvrir la fiche/ }).first()).toBeVisible();
    } finally {
      await db.query("delete from public.supervision_prospects where id = $1", [id]);
      await db.end();
    }
  });
});

test.describe("Agence", () => {
  test.use({ storageState: path.join(__dirname, ".auth", "admin.json") });

  test("les quittances et les relances sont présentées à côté de leurs gestes", async ({ page }, info) => {
    await entrerDansEspace(page, "agence");
    // Audit du 10/12 (ECR-10) : les canaux d'envoi sont rangés sous « À savoir sur vos envois », replié, après
    // « À traiter aujourd'hui » ; on l'ouvre pour les lire.
    await page.locator("summary", { hasText: "À savoir sur vos envois" }).click();
    const canaux = page.getByRole("region", { name: "Canaux d’envoi des loyers" });
    await expect(canaux.getByRole("heading", { name: "Quittances" })).toBeVisible();
    await expect(canaux.getByRole("heading", { name: "Relances d’impayé" })).toBeVisible();
    await expect(page.getByText(/Vos relances de loyer se préparent en PDF/)).toHaveCount(0);
    await capturer(page, "accueil-agence", info.outputPath("."));
    await canaux.getByRole("link", { name: "Régler l’envoi des quittances" }).click();
    await expect(page).toHaveURL(/\/profil#quittances$/);
    await expect(page.locator("#pr-envoi-auto")).toBeVisible();
  });
});

test.describe("Agent", () => {
  test.use({ storageState: path.join(__dirname, ".auth", "agent.json") });

  test("l’agent lit les canaux sans lien de réglage ni envoi groupé", async ({ page }, info) => {
    await entrerDansEspace(page, "agence");
    // Audit du 10/12 (ECR-10) : encadré replié « À savoir sur vos envois », ouvert ici pour lire les canaux.
    await page.locator("summary", { hasText: "À savoir sur vos envois" }).click();
    const canaux = page.getByRole("region", { name: "Canaux d’envoi des loyers" });
    await expect(canaux.getByRole("heading", { name: "Quittances" })).toBeVisible();
    await expect(canaux.getByRole("link", { name: /Régler l’envoi/ })).toHaveCount(0);
    await expect(canaux.getByText(/Envoi manuel groupé/)).toHaveCount(0);
    await expect(canaux.getByRole("link", { name: "Consulter les impayés" })).toBeVisible();
    await capturer(page, "accueil-agent", info.outputPath("."));
  });
});
