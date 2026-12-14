import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { connecterVers, debordementHorizontal } from "./aides";

test.use({ storageState: { cookies: [], origins: [] } });

test("distingue l’avance, le paiement direct et le remboursement d’une facture d’incident", async ({ page }, info) => {
  const url = process.env.SUPALOCAL_DB;
  test.skip(!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/gerimmo_ci_livre_incident_partage[a-z_]*_api$/.test(url), "Copie locale dédiée au règlement des incidents requise");
  expect(["localhost", "127.0.0.1"]).toContain(new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").hostname);
  const db = new Client({ connectionString: url });
  const [org, owner, bailleur, occupant, bien, lot, bail, incident, artisan, intervention, photo, document, facture] =
    Array.from({ length: 13 }, () => randomUUID());
  const email = `suivi-incident-${owner}@example.invalid`, secret = randomUUID();
  await db.connect();
  try {
    await db.query("begin");
    await db.query("insert into organizations(id,name,type,status,essai_fin) values($1,'Recette facture partagée','proprietaire_direct','essai',current_date+14)", [org]);
    await db.query("insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values($1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}')", [owner, email, secret]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [org, owner]);
    await db.query("insert into persons(id,organization_id,nom,qualite) values($1,$3,'Bailleur fictif','Personne physique'),($2,$3,'Occupant fictif','Personne physique')", [bailleur, occupant, org]);
    await db.query("insert into biens(id,organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'Bien de recette','appartement','2 rue de recette','75001','Paris')", [bien, org]);
    await db.query("insert into lots(id,organization_id,bien_id,nom,etat) values($1,$2,$3,'Studio fictif','loue')", [lot, org, bien]);
    await db.query("insert into detentions(lot_id,organization_id,person_id,quote_part,date_debut) values($1,$2,$3,100,current_date-200)", [lot, org, bailleur]);
    await db.query("insert into baux(id,organization_id,lot_id,locataire_principal,etat,date_debut,loyer_hc,charges) values($1,$2,$3,$4,'actif',current_date-180,700,25)", [bail, org, lot, occupant]);
    await db.query(`insert into incidents(id,organization_id,numero,lot_id,bail_id,declarant_person_id,canal,categorie,description,etat,imputation,imputation_justification)
      values($1,$2,'INC-PARTAGE-RECETTE',$3,$4,$5,'espace_locataire','plomberie_canalisation','Incident fictif','termine','locataire','Répartition justifiée de recette')`, [incident, org, lot, bail, occupant]);
    await db.query("insert into artisans(id,raison_sociale,siret,telephone,statut_plateforme,siret_etat,visibilite) values($1,'Artisan fictif',lpad(floor(random()*99999999999999)::text,14,'0'),'0600000000','valide','verifie','publique')", [artisan]);
    await db.query("insert into incident_interventions(id,organization_id,incident_id,artisan_id,nature_travaux,statut) values($1,$2,$3,$4,'entretien_courant','en_cours')", [intervention, org, incident, artisan]);
    await db.query("insert into intervention_comptes_rendus(organization_id,intervention_id,artisan_id,travaux_realises,montant_final_cents) values($1,$2,$3,'Travaux fictifs',10000)", [org, intervention, artisan]);
    await db.query("insert into documents(id,organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte) values($1::uuid,$3,'photo_incident','Photo fictive',$4,'image/png',10,$1::uuid::text),($2::uuid,$3,'facture_artisan','Facture fictive',$5,'application/pdf',10,$2::uuid::text)", [photo, document, org, `${org}/recette/photo.png`, `${org}/recette/facture.pdf`]);
    await db.query("insert into intervention_photos(organization_id,intervention_id,document_id,moment) values($1,$2,$3,'apres')", [org, intervention, photo]);
    await db.query("update incident_interventions set statut='terminee',terminee_le=now() where id=$1", [intervention]);
    await db.query("insert into intervention_factures(id,organization_id,intervention_id,artisan_id,numero,montant_ttc_cents,montant_reference_cents,document_id) values($1,$2,$3,$4,'FACTURE-PARTAGE',10000,10000,$5)", [facture, org, intervention, artisan, document]);
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: owner, role: "authenticated", aal: "aal1" })]);
    await db.query("set local role authenticated");
    await db.query("select public.valider_facture_artisan($1,$2,'Facture validée pour la recette')", [org, facture]);
    await db.query("select public.enregistrer_reglement_facture($1,$2,7000,public.aujourdhui_paris(),'virement','Avance fictive',$3)", [org, facture, randomUUID()]);
    await db.query("reset role");
    const date = (await db.query("select public.aujourdhui_paris()::text as jour")).rows[0].jour;
    await db.query("commit");

    await connecterVers(page, email, secret, `/espace/${org}/incidents/${incident}`);
    await page.getByRole("link", { name: "Devis et facture", exact: true }).click();
    const partage = page.getByRole("region", { name: "Part du locataire pour cette facture" });
    await expect(partage).toBeVisible();
    await partage.getByText("Confirmer la part du locataire", { exact: true }).click();
    await partage.getByLabel("Montant à la charge du locataire (€)").fill("60");
    await partage.getByLabel("Référence du justificatif de la répartition").fill("Accord fictif de recette");
    await partage.getByLabel(/J’ai vérifié la répartition/).check();
    await partage.getByRole("button", { name: "Enregistrer la part du locataire" }).click();
    await expect(partage.getByText("Part confirmée", { exact: true }).locator("..")).toContainText(/60,00\s*€/);

    for (const [titre, bouton] of [
      ["Déclarer un paiement direct à l’artisan", "Enregistrer le paiement direct"],
      ["Déclarer un remboursement reçu par le bailleur", "Enregistrer le remboursement"],
    ]) {
      const formulaire = partage.locator("details").filter({ hasText: titre });
      await formulaire.getByText(titre, { exact: true }).click();
      await formulaire.getByLabel("Montant reçu (€)").fill("30");
      await formulaire.getByLabel("Date du règlement").fill(date);
      await formulaire.getByLabel("Référence de la preuve de règlement").fill("Preuve fictive de règlement");
      await formulaire.getByRole("checkbox").check();
      await formulaire.getByRole("button", { name: bouton }).click();
      await expect(formulaire.getByRole("button", { name: bouton })).toHaveCount(0);
    }
    await page.reload();
    if (!await partage.isVisible()) await page.getByRole("link", { name: "Devis et facture", exact: true }).click();
    await expect(partage.getByText("Avance restant à rembourser au bailleur").locator("..")).toContainText(/0,00\s*€/);
    await expect(page.getByText(/La facture est réglée en totalité/)).toBeVisible();
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await partage.screenshot({ path: info.outputPath(`part-locataire-${largeur}.png`) });
    }
  } finally {
    // Ce scénario utilise exclusivement la copie de recette identifiée en tête du test.
    await db.end();
  }
});
