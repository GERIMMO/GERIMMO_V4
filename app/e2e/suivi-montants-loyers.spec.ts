import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { connecterVers, debordementHorizontal, sansSyntheseAlertes } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";

const montant = /640,00\s*€.*240,00\s*€.*400,00\s*€/;
const montantTousBiens = /1\s?540,00\s*€.*300,00\s*€.*700,00\s*€.*540,00\s*€/;
const montantSCI = /1\s?240,00\s*€.*300,00\s*€.*400,00\s*€.*540,00\s*€/;
const groupe = 'dl[aria-label="Montants des échéances"]';

for (const largeur of [390, 768, 1440]) test(`suivi des loyers : SCI, versement partiel et décompte distinct, jusqu’aux exports à ${largeur} px`, async ({ browser, baseURL }) => {
  baseApiFictive(process.env.SUPALOCAL_DB);
  expect(new URL(baseURL!).hostname).toMatch(/^(?:localhost|127\.0\.0\.1)$/);
  const db = new Client({ connectionString: process.env.SUPALOCAL_DB });
  const [org, compte, titulaire, bien, lot, locataire, bail, bienArchive, lotARattacher, bailARattacher, lotClos, bailClos, ancienLocataire] = Array.from({ length: 13 }, () => randomUUID());
  const email = `suivi-${compte}@example.invalid`;
  const motDePasse = randomUUID();
  const nomSci = "SCI fictive du Verger et des Logements du Centre";
  const espace = `/espace/${org}`;
  await db.connect();
  const contexte = await browser.newContext({
    baseURL, locale: "fr-FR", timezoneId: "Europe/Paris",
    viewport: { width: largeur, height: 960 }, isMobile: largeur === 390, hasTouch: largeur === 390,
  });
  const page = await contexte.newPage();
  const captures = join(__dirname, ".audit", "reste-du-mois");
  try {
    await mkdir(captures, { recursive: true });
    await db.query("begin");
    await db.query("insert into organizations(id,name,type,status,essai_fin) values($1,$2,'proprietaire_direct','essai',current_date+14)", [org, "Recette loyers"]);
    await db.query("insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values($1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}')", [compte, email, motDePasse]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [org, compte]);
    await db.query("insert into persons(id,organization_id,nom,qualite) values($1,$3,$4,'SCI'),($2,$3,'Camille Fictive',null)", [titulaire, locataire, org, nomSci]);
    await db.query("insert into biens(id,organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'Maison de recette','maison','1 rue de recette','75001','Paris')", [bien, org]);
    await db.query("insert into lots(id,organization_id,bien_id,nom,etat) values($1,$2,$3,'Logement SCI de recette','loue')", [lot, org, bien]);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2020-01-01')", [org, lot, titulaire]);
    await db.query("insert into baux(id,organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,jour_echeance) values($1,$2,$3,$4,'nu','actif',public.aujourdhui_paris()-45,600,40,1)", [bail, org, lot, locataire]);
    await db.query("insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) values($1,$2,date_trunc('month',public.aujourdhui_paris()),date_trunc('month',public.aujourdhui_paris()),600,40,640)", [org, bail]);
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) values($1,$2,240,public.aujourdhui_paris(),'virement')", [org, bail]);
    // Bien ancien archivé et bail toujours actif : à compter dans le parc global.
    // La détention SCI démarre après son échéance, qui reste hors du total filtré.
    await db.query("insert into biens(id,organization_id,nom,type,address_line1,postal_code,city,archived_at) values($1,$2,'Ancienne maison de recette','maison','2 rue de recette','75001','Paris',now())", [bienArchive, org]);
    await db.query("insert into lots(id,organization_id,bien_id,nom,etat) values($1,$2,$3,'Logement à rattacher','loue')", [lotARattacher, org, bienArchive]);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,date_trunc('month',public.aujourdhui_paris())::date+1)", [org, lotARattacher, titulaire]);
    await db.query("insert into baux(id,organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,jour_echeance) values($1,$2,$3,$4,'nu','actif',public.aujourdhui_paris()-45,300,0,1)", [bailARattacher, org, lotARattacher, locataire]);
    await db.query("insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) values($1,$2,date_trunc('month',public.aujourdhui_paris()),date_trunc('month',public.aujourdhui_paris()),300,0,300)", [org, bailARattacher]);
    await db.query("insert into persons(id,organization_id,nom,prenom) values($1,$2,'Fictif','Alex')", [ancienLocataire, org]);
    await db.query("insert into lots(id,organization_id,bien_id,nom,etat) values($1,$2,$3,'Logement du départ','disponible')", [lotClos, org, bien]);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2020-01-01')", [org, lotClos, titulaire]);
    await db.query(`insert into baux(id,organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,loyer_hc,charges,jour_echeance)
      values($1,$2,$3,$4,'nu','termine',public.aujourdhui_paris()-90,public.aujourdhui_paris(),550,50,1)`, [bailClos, org, lotClos, ancienLocataire]);
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      values($1,$2,date_trunc('month',public.aujourdhui_paris()),date_trunc('month',public.aujourdhui_paris()),550,50,600)`, [org, bailClos]);
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) values($1,$2,60,public.aujourdhui_paris(),'virement')", [org, bailClos]);
    await db.query(`insert into restitutions(organization_id,bail_id,date_remise_cles,delai_mois,impayes,solde,statut,date_emission)
      values($1,$2,public.aujourdhui_paris(),1,540,-540,'finalise',public.aujourdhui_paris())`, [org, bailClos]);
    await db.query("commit");
    await sansSyntheseAlertes(page);
    await connecterVers(page, email, motDePasse, espace);
    // Le tableau de bord (maquette du 30/12/2026) dit la même chose en chiffres clés.
    const chiffres = page.getByRole("region", { name: "Votre patrimoine en bref" });
    await expect(chiffres).toContainText(/300\s*€\s*encaissés sur 1\s?540\s*€/);
    await expect(chiffres).toContainText(/700\s*€\s*à encaisser/);
    await expect(page.getByRole("main")).toContainText(/540\s*€ repris au décompte de départ/);
    await expect(page.getByRole("heading", { name: "À faire maintenant", exact: true })).toBeVisible();
    expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
    await page.getByRole("main").screenshot({ scale: "css", path: join(captures, `accueil-${largeur}.png`) });
    await chiffres.getByRole("link", { name: /encaissés sur/ }).click();
    const details = page.locator("#detail-total-loyers");
    await expect(details).toHaveAttribute("open", "");
    await expect(page.locator(groupe).first()).toContainText(montantTousBiens);
    await expect(details).toContainText("Logement à rattacher");
    await expect(details).toContainText("Logement SCI de recette");
    // Le patrimoine se choisit par les pastilles du bandeau ; un seul détenteur n'en affiche pas, son adresse reste valable.
    await page.goto(`${espace}/loyers?entite=${titulaire}&detail=1`);
    const pastille = page.getByRole("navigation", { name: "Choisir un patrimoine" }).getByRole("link", { name: nomSci, exact: true });
    await expect(pastille).toHaveAttribute("aria-current", "true");
    // 44 px au doigt ; 32 px à la souris, densité validée par le propriétaire le 30/12/2026.
    const souris = await page.evaluate(() => matchMedia("(min-width: 641px) and (hover: hover) and (pointer: fine)").matches);
    expect((await pastille.boundingBox())!.height).toBeGreaterThanOrEqual(souris ? 32 : 44);
    await expect(page.getByText(`Loyers attribuables à ${nomSci}`, { exact: false })).toBeVisible();
    // La grille de l'année n'attribue pas à la SCI le mois où elle est devenue propriétaire du logement.
    const grille = page.getByRole("region", { name: /^Loyers reçus en/ });
    await expect(grille).toContainText("Logement SCI de recette");
    await expect(grille).not.toContainText("Logement à rattacher");
    await expect(page.locator(groupe).first()).toContainText(montantSCI);
    await expect(page.locator(groupe).first()).not.toContainText("Compensé");
    const exclusion = page.getByRole("status").filter({ hasText: "Loyers à rattacher" });
    await expect(exclusion).toContainText(`Ces sommes sont exclues du total de ${nomSci}`);
    await expect(exclusion).toContainText(/Logement à rattacher · 300,00\s*€ demandé/);
    expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
    await page.getByRole("main").screenshot({ scale: "css", path: join(captures, `finances-${largeur}.png`) });
    const dl = (format: string) => page.getByRole("link", { name: `Exporter en ${format}`, exact: true }).getAttribute("href");
    const csv = await page.request.get((await dl("CSV"))!);
    expect(csv.ok()).toBeTruthy();
    const texteCsv = await csv.text();
    expect(texteCsv).toContain("Logement;Locataire;Attendu;Reçu;Compensé;À encaisser;Repris au décompte de départ");
    expect(texteCsv).toContain("Total;;1240,00;300,00;;400,00;540,00");
    expect(texteCsv.split("\r\n").find(ligne => ligne.startsWith("Total;"))?.split(";")[4]).toBe("");
    expect(texteCsv).toMatch(/"Loyers à rattacher, exclus du total";{6}\r\n"Logement à rattacher · 300,00\s*€ demandé";{6}\r\n/);
    const pdf = await page.request.get((await dl("PDF"))!);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const chargement = getDocument({ data: new Uint8Array(await pdf.body()), useSystemFonts: false });
    const document = await chargement.promise;
    try {
      const premiere = await document.getPage(1);
      const texte = (await premiere.getTextContent()).items.map(item => "str" in item ? item.str : "").join(" ");
      expect(texte).toMatch(/Total\s+1\s*240,00\s*€\s+300,00\s*€\s+400,00\s*€\s+540,00\s*€/);
      // Les titres du gabarit sont espacés par lettre dans le texte extrait du PDF.
      const titres = texte.replace(/\s/g, "").toLocaleUpperCase("fr");
      expect(titres).not.toContain("COMPENSÉ");
      expect(titres).toContain("LOYERSÀRATTACHER,EXCLUSDUTOTAL");
      expect(texte).toMatch(/Logement à rattacher · 300,00\s*€ demandé/);
    } finally { await chargement.destroy(); }
    const ligneActive = details.getByRole("listitem").filter({ hasText: "Logement SCI de recette" });
    const lienActif = ligneActive.getByRole("link", { name: "Consulter les règlements du bail" });
    if (!await lienActif.isVisible()) {
      await details.locator("summary").click();
    }
    const versDecompte = details.getByRole("link", { name: "Repris au décompte de départ", exact: true });
    await expect(versDecompte).toHaveAttribute("href", `${espace}/baux/${bailClos}#restitution`);
    await versDecompte.click();
    await expect(page.locator("#restitution")).toBeAttached();
    await page.goBack();
    if (!await lienActif.isVisible()) await details.locator("summary").click();
    await lienActif.click();
    await expect(page).toHaveURL(new RegExp(`/baux/${bail}#versements-loyers$`));
    await expect(page.locator("#versements-loyers")).toContainText("240,00");
    await expect(page.locator("#loyers").locator(groupe).first()).toContainText(montant);
    await expect(page.locator("#loyers").locator(groupe).first()).not.toContainText("Compensé");
    await expect(page.locator("#loyers .rang-echeance").locator(groupe)).toContainText(montant);
    expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
    await page.locator("#loyers").screenshot({ scale: "css", path: join(captures, `bail-${largeur}.png`) });
  } finally {
    await contexte.close();
    await db.end();
  }
});
