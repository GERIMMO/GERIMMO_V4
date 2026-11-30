import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createBrowserClient } from "@supabase/ssr";
import { Client } from "pg";
import { debordementHorizontal, sansSyntheseAlertes } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";
import { creerEspaceLot61, creerLocataireLot61 } from "./local/lot61-locataires";

// Le parcours vérifie les paiements et les documents. Les deux sessions sont
// ouvertes auprès de l’API fictive, avec les mêmes cookies que le site.
async function ouvrirSession(context: BrowserContext, site: string, email: string, password: string) {
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!api || !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(api) || !cle) {
    throw new Error("API Supabase fictive locale obligatoire.");
  }
  const cookies = new Map<string, string>();
  const client = createBrowserClient(api, cle, {
    isSingleton: false,
    cookies: {
      getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
      setAll: (nouveaux) => nouveaux.forEach(({ name, value }) => cookies.set(name, value)),
    },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  expect(error).toBeNull();
  expect(cookies.size).toBeGreaterThan(0);
  await context.addCookies(Array.from(cookies, ([name, value]) => ({ name, value, url: site })));
}

test("CAF : reçu, quittance, Mes paiements et signalement préparé par le bailleur", async ({ browser, page, baseURL }, info) => {
  test.setTimeout(240_000);
  const url = process.env.SUPALOCAL_DB;
  baseApiFictive(url);
  if (!baseURL || !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(baseURL)) {
    throw new Error("Application fictive locale obligatoire.");
  }
  const db = new Client({ connectionString: url });
  await db.connect();
  const contexteBailleur = await browser.newContext({ locale: "fr-FR", timezoneId: "Europe/Paris" });
  try {
    const espace = await creerEspaceLot61(db, "proprietaire_direct", true);
    const locataire = await creerLocataireLot61(db, espace, "actif");
    const compteBailleur = randomUUID();
    const emailBailleur = `caf-${compteBailleur}@example.invalid`;
    const motDePasseBailleur = randomUUID();
    await db.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
      values($1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}')`,
      [compteBailleur, emailBailleur, motDePasseBailleur]);
    await db.query(`insert into memberships(organization_id,account_id,role)
      values($1,$2,'proprietaire_direct')`, [espace.org, compteBailleur]);
    const { rows: [{ jour, hier, octobre, novembre }] } = await db.query(
      `select public.aujourdhui_paris()::text as jour, (public.aujourdhui_paris()-1)::text as hier,
              (date_trunc('month',public.aujourdhui_paris()) - interval '1 month')::date::text as octobre,
              date_trunc('month',public.aujourdhui_paris())::date::text as novembre`,
    );
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
      values($1,$2,$3,560,40,600,$3),($1,$2,$4,560,40,600,$4)`, [espace.org, locataire.bail, octobre, novembre]);

    const bailleur = await contexteBailleur.newPage();
    await sansSyntheseAlertes(bailleur);
    const ficheBail = `/espace/${espace.org}/baux/${locataire.bail}#loyers`;
    await ouvrirSession(contexteBailleur, baseURL, emailBailleur, motDePasseBailleur);
    await bailleur.goto(ficheBail);
    const ouvrirAlerte = bailleur.getByText("Vérifier un impayé avec aide CAF ou MSA", { exact: true });
    const alerte = bailleur.locator("details").filter({ has: ouvrirAlerte }).last();
    const saisie = bailleur.locator("form").filter({ has: bailleur.getByLabel("Payé par", { exact: true }) });
    const cleEnvoi = saisie.locator('input[name="cle_envoi"]');
    const enregistrer = async (date: string, montant: string, mode: "caf" | "virement", mois?: string) => {
      await expect(cleEnvoi).toHaveValue(/^[a-f0-9-]{36}$/);
      const cleAvant = await cleEnvoi.inputValue();
      await saisie.getByLabel("Montant (€)", { exact: true }).fill(montant);
      await saisie.getByLabel("Date", { exact: true }).fill(date);
      await saisie.getByLabel("Payé par", { exact: true }).selectOption(mode);
      if (mois) await saisie.getByLabel("Mois concerné", { exact: true }).selectOption(mois);
      await saisie.getByRole("button", { name: "Encaisser", exact: true }).click();
      // Une connaissance de l’INSERT côté base ne signifie pas que le navigateur a reçu la réponse.
      await expect(cleEnvoi).not.toHaveValue(cleAvant);
      await expect(saisie.getByText(mode === "caf" ? /210,00\s*€ d’aide CAF ou MSA enregistrés pour/ : /390,00\s*€ encaissés/)).toBeVisible();
    };
    await expect(alerte).toHaveCount(0);
    await saisie.getByLabel("Payé par", { exact: true }).selectOption("caf");
    const mois = saisie.getByLabel("Mois concerné", { exact: true });
    await expect(mois).toBeVisible();
    await expect(mois).toHaveJSProperty("required", true);
    await enregistrer(jour, "210", "caf", octobre);
    await expect.poll(async () => (await db.query(
      "select mode, montant::float8, mois_caf::text from encaissements where bail_id=$1", [locataire.bail],
    )).rows).toEqual([{ mode: "caf", montant: 210, mois_caf: octobre }]);
    await expect(alerte).toBeVisible();
    await ouvrirAlerte.click();
    await alerte.getByRole("checkbox").check();
    if (jour < "2027-01-01") {
      await alerte.getByLabel(/Loyer mensuel et charges après déduction/).fill("390");
    }
    await expect(alerte.getByLabel("Part du locataire restant due, en euros").first()).toHaveValue("");
    await expect(alerte.getByText(/Signalez vous-même l’impayé/)).toHaveCount(0);
    await alerte.getByLabel("Date du solde 1").fill(hier);
    // Éviter un repère en double si la veille est aussi la date du deuxième terme.
    const retirerSecond = alerte.getByRole("button", { name: "Retirer le solde 2" });
    if (await retirerSecond.count()) await retirerSecond.click();
    await alerte.getByLabel("Part du locataire restant due, en euros").fill("0");
    await expect(alerte.getByText(/aucun délai de signalement n’est calculé/)).toBeVisible();
    await alerte.getByLabel("Part du locataire restant due, en euros").fill("800");
    await expect(alerte.getByText(/Signalez vous-même l’impayé à votre caisse/)).toBeVisible();
    for (const width of [390, 768, 1440]) {
      await bailleur.setViewportSize({ width, height: 1000 });
      await alerte.evaluate((encart) => encart.scrollIntoView({ block: "center" }));
      await alerte.screenshot({ path: info.outputPath(`signalement-${width}.png`), scale: "css", animations: "disabled" });
    }

    const paiements = `/locataire/${espace.org}/loyers`;
    await ouvrirSession(page.context(), baseURL, locataire.email, locataire.mot);
    await page.goto(paiements);
    await expect(page.getByText(/aide au logement versée par la CAF ou la MSA \(tiers payant\) : 210,00/)).toBeVisible();
    const octobreId = async () => (await db.query(
      "select q.id from quittances q join appels_loyer a on a.id=q.appel_id where q.bail_id=$1 and a.periode=$2", [locataire.bail, octobre],
    )).rows[0].id as string;
    const ouvrirDocument = async () => {
      const lien = page.locator(`a[href="/quittance/${await octobreId()}"]`).first();
      await expect(lien).toBeVisible();
      const href = await lien.getAttribute("href");
      if (!href) throw new Error("Le lien du document est absent.");
      const document = await page.context().newPage();
      await document.goto(href);
      await expect(document.frameLocator("iframe[srcdoc]").locator("body"))
        .toContainText("aide au logement versée par la CAF ou la MSA (tiers payant)");
      return document;
    };
    const style = "nextjs-portal { display: none !important; }";
    const capturerDocument = async (document: Page, nom: string) => {
      for (const width of [390, 768, 1440]) {
        await document.setViewportSize({ width, height: 1000 });
        // Le cadre est ouvert sur toute la hauteur pour la capture, y compris
        // lorsque l’hydratation du serveur de développement est encore en cours.
        await document.locator("iframe[srcdoc]").evaluate((cadre: HTMLIFrameElement) => {
          const hauteur = cadre.contentDocument?.documentElement.scrollHeight;
          if (hauteur) cadre.style.height = `${hauteur + 8}px`;
        });
        await document.locator("main").screenshot({
          path: info.outputPath(`${nom}-${width}.png`), style, scale: "css", animations: "disabled",
        });
      }
      await document.close();
    };
    const recu = await ouvrirDocument();
    await expect(recu.frameLocator("iframe[srcdoc]").locator("body")).toContainText("aucun versement du locataire");
    await capturerDocument(recu, "recu");

    const totalEncaissements = async () => (await db.query(
      "select count(*)::int as n from encaissements where bail_id=$1", [locataire.bail],
    )).rows[0].n;
    const cleAvantRefus = await cleEnvoi.inputValue();
    await saisie.getByLabel("Montant (€)", { exact: true }).fill("390,01");
    await saisie.getByLabel("Date", { exact: true }).fill(jour);
    await saisie.getByLabel("Payé par", { exact: true }).selectOption("caf");
    await mois.selectOption(octobre);
    await saisie.getByRole("button", { name: "Encaisser", exact: true }).click();
    await expect(saisie.getByText(/dépasse le montant encore attribuable à ce mois.*un versement par mois couvert/)).toBeVisible();
    await expect(saisie.getByLabel("Montant (€)", { exact: true })).toHaveValue("390,01");
    await expect(cleEnvoi).toHaveValue(cleAvantRefus);
    expect(await totalEncaissements()).toBe(1);

    await enregistrer(octobre, "390", "virement");
    await expect.poll(totalEncaissements).toBe(2);
    await enregistrer(novembre, "390", "virement");
    await expect.poll(totalEncaissements).toBe(3);
    const { rows: termes } = await db.query(
      "select periode::text, montant_couvert::text from public.etat_loyers_bail_brut($1)", [locataire.bail],
    );
    expect(termes).toEqual([{ periode: octobre, montant_couvert: "600.00" }, { periode: novembre, montant_couvert: "390.00" }]);
    await page.goto(paiements);
    await expect(page.getByText(/part versée par le locataire : 390,00/)).toBeVisible();
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`paiements-${width}.png`), fullPage: true, style, scale: "css", animations: "disabled" });
    }
    await capturerDocument(await ouvrirDocument(), "quittance");

    // Représenter un versement antérieur à la migration dans la seule base
    // fictive. Le rattachement, lui, passe par l'interface avec les gardes actives.
    let historique: string;
    await db.query("begin");
    try {
      await db.query("set local session_replication_role='replica'");
      historique = (await db.query(`insert into encaissements(organization_id,bail_id,montant,date_paiement,mode)
        values($1,$2,25,$3,'caf') returning id`, [espace.org, locataire.bail, hier])).rows[0].id;
      await db.query("commit");
    } catch (erreur) {
      await db.query("rollback");
      throw erreur;
    }
    await bailleur.reload();
    const rattacher = bailleur.getByText("Rattacher ce versement à un mois", { exact: true });
    const formulaireRattachement = rattacher.locator("..");
    await expect(rattacher).toBeVisible();
    await rattacher.click();
    await formulaireRattachement.getByLabel("Mois couvert").selectOption(novembre);
    for (const width of [390, 768, 1440]) {
      await bailleur.setViewportSize({ width, height: 1000 });
      await formulaireRattachement.screenshot({ path: info.outputPath(`rattachement-${width}.png`), scale: "css", animations: "disabled" });
    }
    await formulaireRattachement.getByRole("button", { name: "Confirmer le mois" }).click();
    await expect.poll(async () => (await db.query(`select date_paiement::text, mois_caf::text, montant::float8
      from encaissements where id=$1`, [historique])).rows[0]).toEqual({
      date_paiement: hier, mois_caf: novembre, montant: 25,
    });
    await expect(rattacher).toHaveCount(0);
    await expect.poll(totalEncaissements).toBe(4);
  } finally {
    await contexteBailleur.close();
    await db.end();
  }
});
