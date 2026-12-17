import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { sansSyntheseAlertes } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";

// Mission Thira, phase 5 (07/12/2026) : PÉRIODE DE LANCEMENT GRATUITE. Ce parcours prouvait la réouverture d'un essai
// expiré (« Rouvrir mon espace 7 jours pour ajouter mon premier bien »). Pendant le lancement, l'essai ne se ferme plus
// (migration 20261207300000) : le nouvel inscrit dont l'essai est échu garde son espace ouvert, ajoute son logement sans
// rien rouvrir, et « Mon abonnement » ne montre ni prix ni date de fin. La réouverture reste prouvée, pour l'après-
// lancement, en base (tests/reprise-premier-bien-base.test.ts) et à l'écran (tests/reprise-abonnement-accord.test.ts).
test("sur téléphone, un nouvel inscrit dont l'essai est échu garde son espace ouvert pendant le lancement et ajoute son premier bien", async ({ page, context, baseURL }, info) => {
  baseApiFictive(process.env.SUPALOCAL_DB);
  const origine = new URL(baseURL!).origin;
  expect(origine).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/);
  await context.route("**/*", route => ["localhost", "127.0.0.1"].includes(new URL(route.request().url()).hostname)
    ? route.continue() : route.abort());
  await sansSyntheseAlertes(page);
  const email = `reprise-${randomUUID()}@example.invalid`;
  await page.goto("/inscription");
  await page.getByLabel("Votre nom", { exact: true }).fill("Morel");
  await page.getByLabel("Adresse e-mail", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Ouvrir mon espace", exact: true }).click();
  await expect(page.getByText(/Vérifiez votre boîte mail/)).toBeVisible();
  const courriers = await (await page.request.get("http://127.0.0.1:25520/messages")).json() as { to: string[]; html: string }[];
  const courrier = courriers.findLast(m => m.to.includes(email));
  expect(courrier).toBeDefined();
  const confirmation = new URL(courrier!.html.match(/href="([^"]*\/auth\/confirm[^"]*)"/)![1].replaceAll("&amp;", "&"));
  expect(confirmation.origin).toBe(origine);
  await page.goto(confirmation.href);
  await page.getByRole("button", { name: /Confirmer mon adresse|Choisir mon mot de passe/ }).click();
  await page.locator("summary").filter({ hasText: "Coordonnées et parrainage (facultatif)" }).click();
  for (const [nom, valeur] of [["Prénom", "Élise"], ["Adresse", "3 rue du Test"], ["Code postal", "69003"], ["Ville", "Lyon"]]) {
    await page.getByLabel(nom, { exact: true }).fill(valeur);
  }
  const mot = randomUUID() + "!aA";
  await page.getByLabel("Nouveau mot de passe", { exact: true }).fill(mot);
  await page.getByLabel("Confirmation", { exact: true }).fill(mot);
  await page.getByRole("checkbox", { name: /accepte les conditions/ }).check();
  await page.getByRole("button", { name: "Créer mon espace", exact: true }).click();
  await expect(page).toHaveURL(/\/espace\/[a-f0-9-]{36}$/);
  const espace = new URL(page.url()).pathname;
  const org = espace.split("/").at(-1);

  const db = new Client({ connectionString: process.env.SUPALOCAL_DB });
  await db.connect();
  try {
    const { rows: [{ veille, fin }] } = await db.query<{ veille: string; fin: string }>(
      "select (public.aujourdhui_paris()-1)::text as veille, (public.aujourdhui_paris()+6)::text as fin",
    );
    const simulerFinEssai = async (date: string) => {
      await db.query("begin");
      try {
        await db.query("select set_config('gerimmo.systeme','on',true)");
        await db.query("update public.organizations set essai_fin=$2 where id=$1", [org, date]);
        await db.query("commit");
      } catch (error) {
        await db.query("rollback");
        throw error;
      }
    };
    await simulerFinEssai(veille);
    const encadre = page.locator("main [data-lancement-gratuit]");
    const sansPrixNiDate = async () => {
      const texte = await page.locator("main").innerText();
      expect(texte).not.toMatch(/€|\b\d+[,.]\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d+\s*(jours?|mois|ans?)\b|jusqu.au/i);
    };
    try {
      await page.goto(espace + "/abonnement");
      await expect(encadre).toContainText("Thira est gratuit pendant toute sa période de lancement, sans limite de logements.");
      await expect(page.getByRole("button", { name: /Rouvrir mon espace/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /paiement sécurisé|S'abonner|Souscrire/ })).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText(/Essai terminé|saisie suspendue|lecture seule|jours? restants?/);
      await sansPrixNiDate();
      if (!process.env.CI) {
        for (const width of [390, 768, 1440]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
          await page.screenshot({ path: info.outputPath(`lancement-abonnement-${width}.png`), fullPage: true, animations: "disabled", style: "nextjs-portal {display:none!important}" });
        }
        await page.setViewportSize({ width: 390, height: 844 });
      }
      // L'essai échu n'arrête rien : le premier logement s'ajoute directement, sans réouverture.
      await page.goto(espace + "/parc/nouveau");
      for (const [nom, valeur] of [["Nom du bien *", "Premier logement fictif"], ["Adresse *", "9 rue du Test"], ["Code postal", "69003"], ["Ville", "Lyon"], ["Année de construction", "1998"], ["Parties communes", "Hall"], ["Accès internet", "Fibre"]]) {
        await page.getByLabel(nom, { exact: ["Nom du bien *", "Adresse *"].includes(nom) }).fill(valeur);
      }
      await page.getByRole("button", { name: "Suivant", exact: true }).click();
      await page.getByLabel(/Surface.*m²/).fill("42");
      await page.getByLabel("Nombre de pièces").fill("2");
      await page.getByRole("button", { name: "Créer le lot et continuer" }).click();
      await expect(page).toHaveURL(/\/lots\/[a-f0-9-]{36}/);

      await page.goto(espace + "/abonnement");
      await expect(encadre).toBeVisible();
      await sansPrixNiDate();
      // Rien n'a été repoussé ni rouvert : l'essai reste échu, seul le lancement garde l'espace ouvert.
      const { rows: [etat] } = await db.query<{ ouverte: boolean; echu: boolean; reprises: number }>(
        `select public.org_ecriture_ouverte($1) ouverte, o.essai_fin < public.aujourdhui_paris() echu,
           (select count(*)::int from public.audit_log where organization_id = $1 and action = 'reprise_essai_premier_bien') reprises
         from public.organizations o where o.id = $1`, [org]);
      expect(etat).toEqual({ ouverte: true, echu: true, reprises: 0 });
      // La date d'inscription du compte est enregistrée (« premiers inscrits »).
      const { rows: [compte] } = await db.query<{ recent: boolean }>(
        "select a.created_at > now() - interval '1 hour' recent from public.accounts a join auth.users u on u.id = a.id where u.email = $1", [email]);
      expect(compte).toEqual({ recent: true });
    } finally {
      await simulerFinEssai(fin);
    }
  } finally {
    await db.end();
  }
});
