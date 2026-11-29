import { expect, test, type BrowserContext } from "@playwright/test";
import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { debordementHorizontal, sansSyntheseAlertes } from "./aides";
import { creerEspaceLot61, creerLocataireLot61 } from "./local/lot61-locataires";
import { pdfFictif } from "./pdf-fictif";

function bancFictif(site: string | undefined) {
  const cible = process.env.SUPALOCAL_DB;
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const boucle = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;
  if (!cible || !/^postgres(?:ql)?:\/\/postgres(?::gerimmo-ci-local)?@127\.0\.0\.1:\d{1,5}\/gerimmo_ci_(?:sql|patrimoine)_api$/.test(cible)
    || !site || !boucle.test(site) || !api || !boucle.test(api) || !cle) {
    throw new Error("Application et base API fictives locales obligatoires.");
  }
  return { db: new Client({ connectionString: cible }), site, api, cle };
}

async function creerCompte(db: Client, orgId: string, role: "admin_agence" | "proprietaire_direct" | "agent") {
  const id = randomUUID();
  const email = `import-${id}@example.invalid`;
  const password = `${randomUUID()}!A`;
  await db.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
    values($1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}')`, [id, email, password]);
  await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,$3)", [orgId, id, role]);
  return { id, email, password };
}

async function ouvrirSession(context: BrowserContext, banc: ReturnType<typeof bancFictif>, compte: Awaited<ReturnType<typeof creerCompte>>) {
  const cookies = new Map<string, string>();
  const client = createBrowserClient(banc.api, banc.cle, {
    isSingleton: false,
    cookies: {
      getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
      setAll: (nouveaux) => nouveaux.forEach(({ name, value }) => cookies.set(name, value)),
    },
  });
  const { error } = await client.auth.signInWithPassword({ email: compte.email, password: compte.password });
  expect(error).toBeNull();
  expect(cookies.size).toBeGreaterThan(0);
  await context.addCookies(Array.from(cookies, ([name, value]) => ({ name, value, url: banc.site })));
}

test("100 biens fictifs, deux doublons repérés et une adresse corrigée au clavier", async ({ page, browser, baseURL }, info) => {
  test.setTimeout(150_000);
  const banc = bancFictif(baseURL);
  const { db } = banc;
  await db.connect();
  try {
    const orgId = randomUUID();
    await db.query("begin");
    await db.query("select public.tache_systeme()");
    await db.query("insert into organizations(id,name,type,status) values($1,'Import fictif 100 biens','agence','active')", [orgId]);
    const compte = await creerCompte(db, orgId, "admin_agence");
    const { rows: [bien] } = await db.query(
      "insert into biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'Recette fictive 2','appartement','2 rue Fictive','75001','Paris') returning id", [orgId],
    );
    await db.query("insert into lots(organization_id,bien_id,nom) values($1,$2,'Logement')", [orgId, bien.id]);
    await db.query("commit");

    await sansSyntheseAlertes(page);
    await ouvrirSession(page.context(), banc, compte);
    const route = `/agence/${orgId}/parc/import`;
    await page.goto(route);
    const prefixe = "Recette fictive";
    const biens = Array.from({ length: 100 }, (_, i) =>
      `${prefixe} ${i + 1};appartement;${i + 1} rue Fictive;75001;Paris;Logement;Titulaire fictif`
    );
    const contenu = [
      "bien;type;adresse;code_postal;ville;lot;proprietaire_nom",
      ...biens,
      biens[9].replace("rue Fictive", "rue  fictive"),
      biens[23].replace("Paris;Logement", "PARIS;logement"),
    ].join("\n");
    await page.locator('input[type="file"]').setInputFiles({
      name: "100-biens-fictifs.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(contenu),
    });
    const debutApercu = performance.now();
    await page.getByRole("button", { name: "Contrôler le fichier" }).click();
    await expect(page.getByText("2 lignes identiques écartées.")).toBeVisible();
    await expect(page.getByText("Lot existant", { exact: true })).toHaveCount(1);
    const apercuMs = performance.now() - debutApercu;
    expect((await db.query("select count(*)::int as lots from lots where organization_id=$1", [orgId])).rows[0].lots).toBe(1);

    await page.getByRole("button", { name: "Modifier la ligne 1", exact: true }).click();
    const adresse = page.getByRole("group", { name: "Modifier la ligne 1", exact: true }).getByLabel("Adresse", { exact: true });
    await expect(adresse).toHaveValue("1 rue Fictive");
    await adresse.fill("1 rue de la Recette fictive");
    await expect(page.getByRole("button", { name: "Contrôler la correction" })).toBeEnabled();
    await adresse.press("Enter");
    await expect(page.getByText(/1 rue de la Recette fictive/)).toBeVisible();

    const capturerApercu = async (ecran: typeof page, width: number) => {
      await expect.poll(() => debordementHorizontal(ecran)).toBeLessThanOrEqual(0);
      const premiereLigne = ecran.getByText(/1 rue de la Recette fictive/);
      await expect(premiereLigne).toBeVisible();
      await expect.poll(() => premiereLigne.evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(160);
      await ecran.getByText("Lot existant", { exact: true }).evaluate(element => {
        element.scrollIntoView({ block: "center", behavior: "instant" });
      });
      await ecran.screenshot({ path: info.outputPath(`import-apercu-${width}.png`), animations: "disabled", scale: "css" });
    };
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await capturerApercu(page, width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const bureau = await browser.newContext({
      baseURL: banc.site, viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false,
      locale: "fr-FR", timezoneId: "Europe/Paris", storageState: await page.context().storageState(),
    });
    try {
      const ecran = await bureau.newPage();
      await sansSyntheseAlertes(ecran);
      await ecran.goto(route);
      await ecran.locator('input[type="file"]').setInputFiles({
        name: "100-biens-corriges.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(contenu.replace("1 rue Fictive;", "1 rue de la Recette fictive;")),
      });
      await ecran.getByRole("button", { name: "Contrôler le fichier" }).click();
      await expect(ecran.getByText(/1 rue de la Recette fictive/)).toBeVisible();
      await capturerApercu(ecran, 1440);
    } finally {
      await bureau.close();
    }
    const debutImport = performance.now();
    await page.getByRole("button", { name: "Importer 100 lignes" }).click();
    const resultat = page.getByRole("list", { name: "Résultat ligne par ligne de l'import" });
    await expect(resultat.getByRole("link")).toHaveCount(100, { timeout: 45_000 });
    const importMs = performance.now() - debutImport;
    const mesures = info.outputPath("mesures.json");
    writeFileSync(mesures, JSON.stringify({ apercuMs: Math.round(apercuMs), importMs: Math.round(importMs) }));
    await info.attach("Mesure du banc local", { path: mesures, contentType: "application/json" });

    const liens = await resultat.getByRole("link").evaluateAll((elements) => elements.map((element) => element.getAttribute("href")));
    expect(new Set(liens).size).toBe(100);
    await resultat.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/parc\/[^/]+\/lots\/[^/]+/);
    const { rows: [bilan] } = await db.query(
      `select count(distinct b.id)::int biens, count(l.id)::int lots,
         count(*) filter (where b.address_line1 = '1 rue de la Recette fictive')::int adresses_corrigees
       from biens b join lots l on l.bien_id = b.id where b.organization_id = $1`, [orgId],
    );
    expect(bilan).toEqual({ biens: 100, lots: 100, adresses_corrigees: 1 });
  } finally {
    await db.end();
  }
});

test("un agent délégué ne voit que son portefeuille et perd le lot après le retrait du mandat", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const banc = bancFictif(baseURL);
  const { db } = banc;
  await db.connect();
  try {
    const espace = await creerEspaceLot61(db, "agence", true);
    const bien = (await db.query("select bien_id from lots where id=$1", [espace.lot])).rows[0].bien_id;
    const nomVisible = `Mandat de recette ${espace.marque}`;
    const nomHorsPortefeuille = `Lot hors portefeuille ${espace.marque}`;
    await db.query("begin");
    await db.query("select public.tache_systeme()");
    const agent = await creerCompte(db, espace.org, "agent");
    await db.query("update lots set nom=$1 where id=$2", [nomVisible, espace.lot]);
    await db.query("insert into lots(organization_id,bien_id,nom) values($1,$2,$3)", [espace.org, bien, nomHorsPortefeuille]);
    const { rows: [mandat] } = await db.query(`insert into mandats(organization_id,person_id,etat,date_debut,agent_account_id)
      values($1,$2,'actif',public.aujourdhui_paris()-10,$3) returning id`, [espace.org, espace.bailleur, agent.id]);
    await db.query(`insert into mandat_lignes(organization_id,mandat_id,lot_id,date_debut)
      values($1,$2,$3,public.aujourdhui_paris()-10)`, [espace.org, mandat.id, espace.lot]);
    await db.query("commit");

    await sansSyntheseAlertes(page);
    await ouvrirSession(page.context(), banc, agent);
    const parc = `/agence/${espace.org}/parc`;
    await page.goto(parc);
    await expect(page.getByRole("heading", { name: "Mon portefeuille" })).toBeVisible();
    await expect(page.getByText(nomVisible, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(nomHorsPortefeuille, { exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Reprendre le parc|Importer/ })).toHaveCount(0);
    await page.goto(`${parc}/import`);
    await expect(page.getByRole("heading", { name: "Reprendre le parc", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Contrôler le fichier" })).toHaveCount(0);
    await page.goto("/compte/donnees");
    await expect(page.getByRole("button", { name: "Préparer l’archive complète" })).toHaveCount(0);

    await db.query("begin");
    await db.query("select public.tache_systeme()");
    await db.query("update mandat_lignes set date_fin=public.aujourdhui_paris()-1 where mandat_id=$1", [mandat.id]);
    await db.query("commit");
    await page.goto(parc);
    await expect(page.getByRole("heading", { name: "Mon portefeuille" })).toBeVisible();
    await expect(page.getByText(nomVisible, { exact: true })).toHaveCount(0);
    await expect(page.getByText(nomHorsPortefeuille, { exact: true })).toHaveCount(0);
  } finally {
    await db.end();
  }
});

test("le relais temporaire reste en lecture et sa révocation vaut pour la session ouverte", async ({ browser, page, baseURL }) => {
  test.setTimeout(120_000);
  const banc = bancFictif(baseURL);
  const { db } = banc;
  await db.connect();
  const supervision = await browser.newContext({
    baseURL: banc.site, storageState: path.join(__dirname, ".auth", "superadmin.json"),
  });
  try {
    const espace = await creerEspaceLot61(db, "agence", true);
    const remplaçant = await creerCompte(db, espace.org, "agent");
    const dirigeant = await supervision.newPage();
    await sansSyntheseAlertes(dirigeant);
    await dirigeant.goto("/admin/relais");
    await dirigeant.getByRole("heading", { name: "Accès de remplacement" }).click();
    await dirigeant.getByText("Désigner un remplaçant", { exact: true }).click();
    const formulaire = dirigeant.locator("form").filter({ has: dirigeant.getByLabel("Adresse du remplaçant") });
    await formulaire.getByLabel("Adresse du remplaçant").fill(remplaçant.email);
    await formulaire.getByLabel("Durée en jours").fill("1");
    const motif = `Relais fictif ${espace.marque}`;
    await formulaire.getByLabel("Motif", { exact: true }).fill(motif);
    await formulaire.getByRole("button", { name: "Ouvrir le relais de suivi" }).click();
    const fiche = dirigeant.getByText(motif, { exact: true }).locator("..");
    await expect(fiche).toContainText(remplaçant.email);
    await expect(fiche.getByRole("button", { name: "Retirer l’accès" })).toBeVisible();

    await sansSyntheseAlertes(page);
    await ouvrirSession(page.context(), banc, remplaçant);
    await page.goto("/relais");
    await expect(page.getByText("Aucun relais actif", { exact: true })).toBeVisible();
    await page.goto("/securite?suite=%2Frelais");
    await page.getByRole("button", { name: "Configurer mon application" }).click();
    await page.getByText("Saisir une clé à la place du QR code").click();
    const { totp } = await import("./local/mfa-local.mjs");
    const facteurFictif = (await page.locator("details p").first().innerText()).trim();
    await page.getByLabel("Code à six chiffres").fill(totp(facteurFictif));
    await page.getByRole("button", { name: "Activer et continuer" }).click();
    await expect(page).not.toHaveURL(/\/securite/);
    await page.goto("/relais");
    await expect(page.getByText(/Votre délégation temporaire vous permet de suivre les priorités/)).toBeVisible();
    await expect(page.getByText(/dossiers? à traiter/).first()).toBeVisible();
    await page.goto("/admin/relais");
    await expect(page.getByRole("button", { name: "Ouvrir le relais de suivi" })).toHaveCount(0);
    await expect(page).not.toHaveURL(/\/admin\/relais/);

    await fiche.getByRole("button", { name: "Retirer l’accès" }).click();
    await expect(fiche).toContainText("Terminé le");
    await expect(fiche.getByRole("button", { name: "Retirer l’accès" })).toHaveCount(0);
    await page.goto("/relais");
    await expect(page.getByText("Aucun relais actif", { exact: true })).toBeVisible();
  } finally {
    await supervision.close();
    await db.end();
  }
});

test("le titulaire prépare et télécharge une vraie archive nom propre et SCI avec ses originaux", async ({ page, baseURL }, info) => {
  test.setTimeout(120_000);
  const banc = bancFictif(baseURL);
  const { db } = banc;
  const cleService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!cleService) throw new Error("Stockage fictif local obligatoire.");
  const stockage = createClient(banc.api, cleService, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from("documents");
  await db.connect();
  try {
    const espace = await creerEspaceLot61(db, "proprietaire_direct", true);
    const locataire = await creerLocataireLot61(db, espace, "actif");
    const lotNomPropre = espace.lot;
    const facture = pdfFictif();
    const piecePersonnelle = pdfFictif();
    const documents = [
      { nom: "facture-sci.pdf", titre: "Facture SCI fictive", type: "autre", contenu: facture },
      { nom: "identite-fictive.pdf", titre: "Pièce personnelle fictive", type: "piece_identite", contenu: piecePersonnelle },
    ];
    const ids = new Map<string, string>();
    for (const d of documents) {
      const chemin = `${espace.org}/${d.nom}`;
      const { error } = await stockage.upload(chemin, d.contenu, { contentType: "application/pdf" });
      expect(error).toBeNull();
      const { rows: [document] } = await db.query(`insert into documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte)
        values($1,$2,$3,$4,'application/pdf',$5,$6) returning id`,
        [espace.org, d.type, d.titre, chemin, d.contenu.length, createHash("sha256").update(d.contenu).digest("hex")]);
      ids.set(d.nom, document.id);
    }

    await db.query("begin");
    await db.query("select public.tache_systeme()");
    const titulaire = await creerCompte(db, espace.org, "proprietaire_direct");
    const { rows: [bien] } = await db.query(`insert into biens(organization_id,nom,type,address_line1,postal_code,city)
      values($1,'Résidence des Aulnes','appartement','3 rue des Aulnes','69003','Lyon') returning id`, [espace.org]);
    const { rows: [lotSci] } = await db.query("insert into lots(organization_id,bien_id,nom) values($1,$2,'Appartement des Aulnes') returning id", [espace.org, bien.id]);
    const { rows: [sci] } = await db.query("insert into persons(organization_id,nom,qualite) values($1,'SCI des Aulnes','SCI') returning id", [espace.org]);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part) values($1,$2,$3,100)", [espace.org, lotSci.id, sci.id]);
    await db.query(`insert into document_liens(organization_id,document_id,entite,entite_id)
      values($1,$2,'lot',$3),($1,$4,'personne',$5)`, [espace.org, ids.get("facture-sci.pdf"), lotSci.id, ids.get("identite-fictive.pdf"), locataire.personne]);
    await db.query("commit");

    await sansSyntheseAlertes(page);
    await ouvrirSession(page.context(), banc, titulaire);
    await page.goto("/compte/donnees#archive");
    const archive = page.getByRole("region", { name: "Archive complète de mes espaces" });
    await archive.getByRole("button", { name: "Préparer l’archive complète" }).click();
    await expect(page.getByText("Votre archive est en préparation", { exact: false })).toBeVisible();
    const lireEtat = async () => (await db.query("select statut, erreur from exports_complets where organisation_id_export=$1 and demande_par=$2", [espace.org, titulaire.id])).rows[0];
    await expect.poll(lireEtat, { timeout: 30_000 }).toEqual({ statut: "pret", erreur: null });
    await page.reload();
    const promesse = page.waitForEvent("download");
    await archive.getByRole("link", { name: "Télécharger", exact: true }).click();
    const telechargement = await promesse;
    const zip = info.outputPath("patrimoine-fictif-nom-propre-et-sci.zip");
    await telechargement.saveAs(zip);
    const entrees = execFileSync("unzip", ["-Z", "-1", zip], { encoding: "utf8" }).trim().split("\n");
    const lire = (nom: string): Buffer => execFileSync("unzip", ["-p", zip, nom]);
    expect(entrees.filter(nom => nom.endsWith("/facture-sci.pdf"))).toEqual(["fichiers/facture-sci.pdf"]);
    expect(lire("fichiers/facture-sci.pdf")).toEqual(facture);
    expect(lire("fichiers/identite-fictive.pdf")).toEqual(piecePersonnelle);
    expect(lire("logements/index.csv").toString()).toContain("Appartement des Aulnes");
    expect(lire(`logements/${lotSci.id}/index.csv`).toString()).toContain("fichiers/facture-sci.pdf");
    expect(lire(`logements/${lotSci.id}/historique/persons.csv`).toString()).toContain("SCI des Aulnes");
    expect(lire(`logements/${lotNomPropre}/historique/persons.csv`).toString()).toContain("Fictive");
    expect(lire(`logements/${lotNomPropre}/index.csv`).toString()).not.toContain("identite-fictive.pdf");
    await info.attach("Archive de deux logements fictifs", { path: zip, contentType: "application/zip" });
  } finally {
    await db.end();
  }
});
