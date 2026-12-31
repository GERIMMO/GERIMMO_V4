import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { connecterVers } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";
import { creerEspaceLot61, creerLocataireLot61 } from "./local/lot61-locataires";

test.use({ storageState: { cookies: [], origins: [] } });

test("un ancien colocataire réinvité consulte son état des lieux et son dépôt pendant la préparation du nouveau bail", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  baseApiFictive(process.env.SUPALOCAL_DB);
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  for (const adresse of [baseURL, api]) {
    expect(adresse).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}\/?$/);
  }
  const cleService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!cleService) throw new Error("Clé de stockage du banc fictif absente.");
  const stockage = createClient(api, cleService, { auth: { persistSession: false, autoRefreshToken: false } });
  const db = new Client({ connectionString: process.env.SUPALOCAL_DB });
  await db.connect();
  try {
    const espace = await creerEspaceLot61(db, "proprietaire_direct", true);
    const { org, lot, marque } = espace;
    const ancien = await creerLocataireLot61(db, espace, "termine");
    const document = randomUUID();
    const fichier = `${org}/${document}.pdf`;
    const lotEnPreparation = `Logement en préparation ${marque}`;

    await page.setContent("<h1>État des lieux de sortie</h1><p>Document du logement quitté, réservé à la recette fictive.</p>");
    const pdf = await page.pdf();
    expect((await stockage.storage.from("documents").upload(fichier, pdf, { contentType: "application/pdf" })).error).toBeNull();

    await db.query("begin");
    try {
      await db.query("select public.tache_systeme()");
      const { rows: [titulaire] } = await db.query<{ id: string }>(
        "insert into persons(organization_id,nom,prenom) values($1,'Essai','Titulaire fictif') returning id", [org]);
      await db.query("update baux set type='colocation',locataire_principal=$2 where id=$1", [ancien.bail, titulaire.id]);
      await db.query(`insert into bail_personnes(organization_id,bail_id,person_id,role,date_depart)
        values($1,$2,$3,'colocataire',public.aujourdhui_paris()-30)`, [org, ancien.bail, ancien.personne]);
      await db.query(`insert into documents(id,organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte)
        values($1,$2,'etat_des_lieux','État des lieux signé par les parties',$3,'application/pdf',$4,$5)`,
      [document, org, fichier, pdf.length, createHash("sha256").update(pdf).digest("hex")]);
      await db.query(`insert into etats_des_lieux(organization_id,bail_id,type,etat,date_edl,signe_le,signature_mode,preuve_signature_document)
        select $1,id,'sortie','signe',date_fin,now(),'pdf_signe',$3 from baux where id=$2`, [org, ancien.bail, document]);
      await db.query(`insert into restitutions(organization_id,bail_id,date_remise_cles,delai_mois,depot,statut,solde,date_emission)
        select $1,id,date_fin,1,250,'finalise',250,public.aujourdhui_paris() from baux where id=$2`, [org, ancien.bail]);

      // L’invitation acceptée réactive l’adhésion. Le nouveau bail reste en préparation.
      await db.query("update memberships set status='active' where account_id=$1 and organization_id=$2 and role='locataire'", [ancien.compte, org]);
      const { rows: [nouveau] } = await db.query<{ id: string }>(`insert into lots(organization_id,bien_id,nom,etat)
        select $1,bien_id,$3,'disponible' from lots where id=$2 returning id`, [org, lot, lotEnPreparation]);
      await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges)
        values($1,$2,$3,'nu','brouillon',public.aujourdhui_paris()+15,987.65,0)`, [org, nouveau.id, ancien.personne]);
      await db.query("commit");
    } catch (erreur) {
      await db.query("rollback");
      throw erreur;
    }

    const portail = `/locataire/${org}`;
    const verifierBrouillonMasque = async () => {
      await expect(page.getByRole("main")).not.toContainText(lotEnPreparation);
      await expect(page.getByRole("main")).not.toContainText(/987,65\s*€/);
    };

    await connecterVers(page, ancien.email, ancien.mot, portail);
    await expect(page.getByRole("heading", { level: 1, name: "Votre bail n’est pas encore actif" })).toBeVisible();
    await verifierBrouillonMasque();

    await page.goto(`${portail}/logement#etats-des-lieux`);
    const boutonPdf = page.getByRole("button", { name: "Consulter le PDF signé" });
    await expect(boutonPdf).toBeVisible();
    await boutonPdf.click();
    const lecteur = page.getByRole("dialog", { name: "État des lieux de sortie" });
    await expect(lecteur.getByRole("status").filter({ hasText: "1 page" })).toBeVisible();
    const telechargement = page.waitForEvent("download");
    await lecteur.getByRole("button", { name: "Télécharger", exact: true }).click();
    expect(await readFile(await (await telechargement).path())).toEqual(pdf);
    await verifierBrouillonMasque();

    const reponse = await page.request.get(`${portail}/documents/${document}/fichier?apercu=integre`);
    expect(reponse.status()).toBe(200);
    const apercu = await reponse.json() as { url: string; mime: string };
    expect(apercu.mime).toBe("application/pdf");
    expect(new URL(apercu.url).origin).toBe(new URL(api).origin);
    const pdfDirect = await page.request.get(apercu.url, { maxRedirects: 0 });
    expect(pdfDirect.status()).toBe(200);
    expect(await pdfDirect.body()).toEqual(pdf);

    await page.goto(`${portail}/loyers#depot-garantie`);
    const depot = page.locator("#depot-garantie");
    await expect(depot.getByRole("heading", { name: "Votre dépôt de garantie" })).toBeVisible();
    await expect(depot.getByText("Décompte établi", { exact: true })).toBeVisible();
    await expect(depot.getByText(/250,00\s*€/).first()).toBeVisible();
    await verifierBrouillonMasque();

    await page.goto(`${portail}/incident`);
    await expect(page.locator('textarea[name="description"]')).toHaveCount(0);
    await verifierBrouillonMasque();
  } finally {
    await db.end();
  }
});
