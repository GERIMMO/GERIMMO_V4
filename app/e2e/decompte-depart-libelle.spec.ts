import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { connecterVers, debordementHorizontal } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";
import { creerEspaceLot61, creerLocataireLot61 } from "./local/lot61-locataires";

const LIBELLE = "Repris au décompte de départ";

test("l’ancien locataire retrouve le même décompte de départ que son bailleur dès son partage", async ({ browser, page, baseURL }, info) => {
  test.setTimeout(120_000);
  baseApiFictive(process.env.SUPALOCAL_DB);
  expect(baseURL && new URL(baseURL).hostname).toMatch(/^(?:localhost|127\.0\.0\.1)$/);
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  expect(new URL(api).hostname).toMatch(/^(?:localhost|127\.0\.0\.1)$/);
  const client = createClient(api, "cle-locale", { auth: { persistSession: false, autoRefreshToken: false } });
  const db = new Client({ connectionString: process.env.SUPALOCAL_DB });
  await db.connect();
  const ctxBailleur = await browser.newContext({ baseURL });
  const ctxLocataire = await browser.newContext({ baseURL });
  try {
    const espace = await creerEspaceLot61(db, "proprietaire_direct", true);
    const locataire = await creerLocataireLot61(db, espace, "termine");
    const bailleur = randomUUID(), email = `bailleur-m3-${bailleur}@example.invalid`, mot = `${randomUUID()}!A`;
    await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
      created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current)
      values('00000000-0000-0000-0000-000000000000',$1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}',now(),now(),'','','','','')`, [bailleur, email, mot]);
    const { data: session, error: erreurSession } = await client.auth.signInWithPassword({ email, password: mot });
    expect(erreurSession).toBeNull();
    expect(session.user?.id).toBe(bailleur);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [espace.org, bailleur]);
    const { rows: [terme] } = await db.query<{ mois: string; annee: string }>(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
      select $1,id,date_trunc('month',date_fin)::date,600,40,640,date_trunc('month',date_fin)::date from baux where id=$2
      returning to_char(periode,'MM') mois,to_char(periode,'YYYY') annee`, [espace.org, locataire.bail]);
    const { rows: [restitution] } = await db.query<{ id: string }>(`insert into restitutions(organization_id,bail_id,date_remise_cles,delai_mois,impayes,solde,statut,date_emission)
      select $1,id,date_fin,1,640,-640,'finalise',public.aujourdhui_paris() from baux where id=$2 returning id`, [espace.org, locataire.bail]);
    await db.query(`insert into alerts(organization_id,type,titre,details,created_at)
      values ($1,'decompte','Décompte à envoyer',jsonb_build_object('restitution_id',$2::text,'bail_id',$3::text),now()-interval '1 minute')`,
      [espace.org, restitution.id, locataire.bail]);
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
      select $1,id,((date_trunc('month',date_fin) - interval '1 month')::date),600,40,640,((date_trunc('month',date_fin) - interval '1 month')::date)
      from baux where id=$2`, [espace.org, locataire.bail]);

    await page.setContent("<h1>Décompte de restitution du dépôt de garantie</h1><p>Dossier de recette fictif.</p>");
    const pdf = await page.pdf();
    const document = randomUUID(), fichier = `${espace.org}/${document}.pdf`;
    expect((await client.storage.from("documents").upload(fichier, pdf, { contentType: "application/pdf" })).error).toBeNull();
    await db.query(`insert into documents(id,organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte,deposited_by)
      values($1,$2,'courrier','Décompte de restitution — Ancien Essai',$3,'application/pdf',$4,$5,$6)`,
      [document, espace.org, fichier, pdf.length, createHash("sha256").update(pdf).digest("hex"), bailleur]);
    await db.query("insert into document_liens(organization_id,document_id,entite,entite_id) values($1,$2,'bail',$3),($1,$2,'personne',$4)",
      [espace.org, document, locataire.bail, locataire.personne]);

    const bail = await ctxBailleur.newPage(), loyers = await ctxLocataire.newPage();
    await connecterVers(bail, email, mot, `/espace/${espace.org}/loyers?annee=${terme.annee}&mois=${terme.mois}&detail=1`);
    const detail = bail.locator("#detail-total-loyers");
    await expect(detail.getByText(LIBELLE, { exact: true })).toBeVisible();
    await expect(detail.getByRole("link", { name: "Voir le décompte" })).toHaveAttribute("href", `/espace/${espace.org}/documents/${document}/fichier`);
    await connecterVers(loyers, locataire.email, locataire.mot, `/locataire/${espace.org}/loyers`);
    const historique = loyers.locator("#historique-loyers");
    await expect(historique.getByText(LIBELLE, { exact: true }).first()).toBeVisible();
    await expect(historique.getByRole("link", { name: "Voir le décompte" })).toHaveCount(0);

    await db.query("update documents set partage_le = now() where id = $1", [document]);
    await loyers.reload();
    const lien = historique.getByRole("link", { name: "Voir le décompte" }).first();
    await expect(lien).toHaveAttribute("href", `/locataire/${espace.org}/documents/${document}/fichier`);
    for (const width of [390, 768, 1440]) {
      for (const [ecran, repere, nom] of [[bail, detail, "finances"], [loyers, historique, "mes-paiements"]] as const) {
        await ecran.setViewportSize({ width, height: 900 });
        expect(await debordementHorizontal(ecran)).toBeLessThanOrEqual(1);
        await repere.scrollIntoViewIfNeeded();
        await ecran.screenshot({ path: info.outputPath(`${nom}-${width}.png`), animations: "disabled", scale: "css" });
      }
    }
    const reponse = await loyers.request.get(`${await lien.getAttribute("href")}?apercu=integre`);
    expect(reponse.ok()).toBe(true);
    const manifeste = await reponse.json();
    expect(manifeste.mime).toBe("application/pdf");
    expect(new URL(manifeste.url).origin).toBe(new URL(api).origin);
    const lu = await loyers.request.get(manifeste.url);
    expect(lu.ok()).toBe(true);
    expect(await lu.body()).toEqual(pdf);

    await bail.goto(`/espace/${espace.org}/baux/${locataire.bail}#loyers`);
    const echeancier = bail.locator("#loyers");
    await expect(echeancier.getByText(LIBELLE, { exact: true }).first()).toBeVisible();
    const termesRepris = echeancier.locator(".rang-echeance").filter({ hasText: LIBELLE });
    await expect(termesRepris).toHaveCount(2);
    for (const terme of await termesRepris.all()) {
      await expect(terme.getByText(LIBELLE, { exact: true })).toHaveCount(1);
      await expect(terme.locator("[data-repris-au-decompte]")).toContainText(/640,00\s*€/);
    }
    await expect(echeancier.getByText(LIBELLE, { exact: true })).toHaveCount(3); // Deux termes et leur total.
    const lienBailleur = echeancier.getByRole("link", { name: "Voir le décompte" });
    await expect(lienBailleur).toHaveCount(1);
    await expect(lienBailleur).toHaveAttribute("href", `/espace/${espace.org}/documents/${document}/fichier`);
    const pdfBailleur = await bail.request.get(`${await lienBailleur.getAttribute("href")}?apercu=integre`);
    expect(pdfBailleur.ok()).toBe(true);
    expect((await pdfBailleur.json()).url).toMatch(new RegExp(document));
    for (const width of [390, 768, 1440]) {
      await bail.setViewportSize({ width, height: 900 });
      expect(await debordementHorizontal(bail)).toBeLessThanOrEqual(1);
      await lienBailleur.scrollIntoViewIfNeeded();
      await bail.screenshot({ path: info.outputPath(`fiche-bail-${width}.png`), animations: "disabled", scale: "css" });
    }
  } finally {
    await ctxBailleur.close();
    await ctxLocataire.close();
    await db.end();
  }
});
