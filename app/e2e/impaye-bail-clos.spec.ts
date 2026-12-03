import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { connecterVers, debordementHorizontal } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";
import { creerEspaceLot61, creerLocataireLot61 } from "./local/lot61-locataires";

test("le bailleur peut traiter le solde d’un bail clôturé depuis ses tâches", async ({ browser, baseURL }) => {
  baseApiFictive(process.env.SUPALOCAL_DB);
  expect(baseURL && new URL(baseURL).hostname).toMatch(/^(?:localhost|127\.0\.0\.1)$/);
  const db = new Client({ connectionString: process.env.SUPALOCAL_DB });
  await db.connect();
  const contexte = await browser.newContext({ baseURL, locale: "fr-FR", timezoneId: "Europe/Paris" });
  try {
    const espace = await creerEspaceLot61(db, "proprietaire_direct", true);
    const locataire = await creerLocataireLot61(db, espace, "termine");
    const bailleur = randomUUID(), email = `bailleur-m6-${bailleur}@example.invalid`, mot = `${randomUUID()}!A`;
    await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
      created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current)
      values('00000000-0000-0000-0000-000000000000',$1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}',now(),now(),'','','','','')`,
      [bailleur, email, mot]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [espace.org, bailleur]);
    await db.query("update lots set nom = 'Appartement des Tilleuls' where id = $1", [espace.lot]);
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
      select $1,id,date_trunc('month',date_fin)::date,600,40,640,date_trunc('month',date_fin)::date from baux where id=$2`,
      [espace.org, locataire.bail]);
    await db.query(`insert into encaissements(organization_id,bail_id,montant,date_paiement,mode)
      select $1,id,500,date_fin,'virement' from baux where id=$2`, [espace.org, locataire.bail]);

    const page = await contexte.newPage();
    const base = `/espace/${espace.org}`;
    const dossier = `${base}/baux/${locataire.bail}#loyers`;
    await connecterVers(page, email, mot, base);
    const taches = page.locator("#taches-proprietaire");
    const action = taches.getByRole("link", { name: /Impayé d’un bail clôturé — Appartement des Tilleuls/ });
    await expect(action).toHaveCount(1);
    await expect(action).toContainText(/140,00\s€ échus non couverts · À traiter par le bailleur/);
    await expect(action).toHaveAttribute("href", dossier);
    await expect(taches.getByText("Confirmer les loyers reçus", { exact: true })).toHaveCount(0);
    const captures = join(__dirname, ".audit", "impaye-bail-clos");
    await mkdir(captures, { recursive: true });
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await action.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(captures, `accueil-${width}.png`), animations: "disabled", scale: "css" });
    }

    await action.click();
    await expect(page).toHaveURL(url => url.pathname + url.hash === dossier);
    await expect(page.locator("#loyers")).toBeAttached();
    await expect(page.getByText(/À traiter par le (bailleur|gestionnaire du bail)/)).toHaveCount(0);

    await page.goto(`${base}/alertes`);
    const impayeCloture = page.getByText("Impayé d’un bail clôturé — Appartement des Tilleuls", { exact: true });
    await expect(impayeCloture).toHaveCount(1);
    await expect(page.locator("[data-reception]").getByText("Appartement des Tilleuls", { exact: true })).toHaveCount(0);
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await impayeCloture.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(captures, `alertes-${width}.png`), animations: "disabled", scale: "css" });
    }

    await db.query(`insert into restitutions(organization_id,bail_id,date_remise_cles,delai_mois,impayes,solde,statut,date_emission)
      select $1,id,date_fin,1,140,-140,'finalise',public.aujourdhui_paris() from baux where id=$2`, [espace.org, locataire.bail]);
    await page.goto(base);
    await expect(taches).toBeVisible();
    await expect(action).toHaveCount(0);
    await expect(taches.getByText("Confirmer les loyers reçus", { exact: true })).toHaveCount(0);
  } finally {
    await contexte.close();
    await db.end();
  }
});
