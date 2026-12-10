import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { connecterVers, debordementHorizontal } from "./aides";

test.use({ storageState: { cookies: [], origins: [] } });

test("grand livre, clôture, FEC, report et dossier fiscal sur données fictives", async ({ page }, info) => {
  const url = process.env.SUPALOCAL_DB;
  test.skip(!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/gerimmo_ci_[a-z_]+_api$/.test(url), "Base API locale fictive requise");
  expect(["localhost", "127.0.0.1"]).toContain(new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").hostname);
  const db = new Client({ connectionString: url });
  const [org, owner, patrimoine, sci, loueur, bien, lot] = Array.from({ length: 7 }, () => randomUUID());
  const secretFictif = randomUUID();
  const email = `livre-${owner}@example.invalid`;
  const base = `/agence/${org}/comptabilite/generale`;
  await db.connect();
  try {
    await db.query("begin");
    await db.query("insert into organizations(id,name,type,status,essai_fin) values($1,'Agence fictive','agence','essai',current_date+14),($2,'Patrimoine fictif','proprietaire_direct','essai',current_date+14)", [org, patrimoine]);
    await db.query("insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values($1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}')", [owner, email, secretFictif]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'admin_agence'),($3,$2,'proprietaire_direct')", [org, owner, patrimoine]);
    await db.query("insert into persons(id,organization_id,nom,qualite) values($1,$2,'SCI fictive de recette','SCI'),($3,$2,'Loueur fictif','Personne physique')", [sci, patrimoine, loueur]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,1,'SCI','is','reel','non_concerne','Données fictives',$3),
      ($1,$4,2025,1,'Personne physique','ir','non_concerne','reel','Données fictives',$3)`, [patrimoine, sci, owner, loueur]);
    await db.query("insert into biens(id,organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'Bien fictif','appartement','1 rue TEST','75001','Paris')", [bien, patrimoine]);
    await db.query("insert into lots(id,organization_id,bien_id,nom,meuble) values($1,$2,$3,'Studio fictif',true)", [lot, patrimoine, bien]);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2025-01-01')", [patrimoine, lot, loueur]);
    await db.query("commit");

    await connecterVers(page, email, secretFictif, `/agence/${org}/comptabilite`);
    await page.getByRole("link", { name: "Comptabilité générale" }).click();
    async function ouvrir(debut: string, fin: string, reprise: boolean) {
      await page.getByText("Ouvrir un exercice", { exact: true }).click();
      await page.getByLabel("SIREN de l’entité").fill("123456782");
      await page.getByLabel("Date d’ouverture").fill(debut);
      await page.getByLabel("Date de clôture").fill(fin);
      if (reprise) await page.getByLabel(/L’activité existait déjà/).check();
      await page.getByRole("button", { name: "Ouvrir l’exercice" }).click();
      await expect(page.getByRole("heading", { name: "Agence fictive", exact: true })).toBeVisible();
    }
    await ouvrir("2024-01-01", "2024-12-31", true);
    await page.getByText("Reprendre la balance d’ouverture", { exact: true }).click();
    await page.getByLabel("Libellé de l’écriture").fill("Solde d’ouverture fictif");
    await page.getByLabel("Référence de la pièce").fill("OUVERTURE-TEST");
    await page.getByLabel("Date de la pièce").fill("2024-01-01");
    await page.getByRole("button", { name: "Coller les lignes d’un tableur" }).click();
    await page.getByLabel("Compte, intitulé, débit, crédit").fill("512;Banque;1000;\n101;Capital;;1000");
    await page.getByLabel(/J’ai vérifié la pièce et le détail/).check();
    await page.getByRole("button", { name: "Valider l’écriture", exact: true }).click();
    await expect(page.getByText(/1 · .*Solde d’ouverture fictif/)).toBeVisible();

    await page.getByText("Saisir une écriture", { exact: true }).click();
    await page.getByLabel("Date d’écriture").fill("2024-04-04");
    await page.getByLabel("Libellé de l’écriture").fill("Produit fictif");
    await page.getByLabel("Référence de la pièce").fill("RECETTE-TEST");
    await page.getByLabel("Date de la pièce").fill("2024-04-04");
    await page.getByRole("button", { name: "Coller les lignes d’un tableur" }).click();
    await page.getByLabel("Compte, intitulé, débit, crédit").fill("512;Banque;800,00;\n706;Gestion;;799,99");
    await page.getByLabel(/J’ai vérifié la pièce et le détail/).check();
    await page.getByRole("button", { name: "Valider l’écriture", exact: true }).click();
    await expect(page.getByText("Le total des débits doit égaler le total des crédits.", { exact: true })).toBeVisible();
    await page.getByLabel("Compte, intitulé, débit, crédit").fill("512;Banque;800,00;\n706;Gestion;;800,00");
    await page.getByRole("button", { name: "Valider l’écriture", exact: true }).click();
    await expect(page.getByText(/2 · .*Produit fictif/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Télécharger le fichier des écritures (FEC)" })).toHaveCount(0);
    for (const largeur of [390, 768, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`livre-${largeur}.png`), fullPage: true });
    }
    await page.getByText("Clôturer l’exercice", { exact: true }).click();
    await page.getByLabel(/J’ai vérifié l’inventaire et le journal complet/).check();
    await page.getByRole("button", { name: "Confirmer la clôture définitive" }).click();
    const urlFec = await page.getByRole("link", { name: "Télécharger le fichier des écritures (FEC)" }).getAttribute("href");
    const fec = await page.request.get(urlFec!);
    expect(fec.ok()).toBe(true);
    expect(fec.headers()["content-disposition"]).toContain("123456782FEC20241231.txt");
    const contenuFec = await fec.text();
    await writeFile(info.outputPath("123456782FEC20241231.txt"), contenuFec, "utf8");
    const lignes = contenuFec.trimEnd().split("\r\n");
    expect(lignes).toHaveLength(5);
    expect(lignes.every(l => l.split("|").length === 18)).toBe(true);
    expect(lignes[3]).toContain("RECETTE-TEST");
    const urlDescription = await page.getByRole("link", { name: "Télécharger la description du FEC" }).getAttribute("href");
    const description = await page.request.get(urlDescription!);
    expect(description.ok()).toBe(true);
    expect(await description.text()).toContain("ValidDate · Date · Date de validation");
    await page.reload();
    await expect(page.getByText("Saisir une écriture", { exact: true })).toHaveCount(0);
    await page.goto(base);
    await ouvrir("2025-01-01", "2025-12-31", false);
    await expect(page.getByText(/1 · .*Report des soldes d’ouverture/)).toBeVisible();
    await expect(page.getByRole("link", { name: /120 · Résultat/ })).toBeVisible();

    await db.query("begin");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: owner, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
    const exerce = (await db.query("select public.ouvrir_exercice_comptable($1,$2,$3,'is','2025-01-01','2025-12-31',false) id", [patrimoine, sci, "123456782"])).rows[0].id;
    const mouvements = [
      { jour: "2025-03-04", lignes: [{ compte: "512", intitule: "Banque", debit: 80000, credit: 0 }, { compte: "706", intitule: "Locations", debit: 0, credit: 80000 }] },
      { jour: "2025-04-04", lignes: [{ compte: "615", intitule: "Entretien", debit: 8000, credit: 0 }, { compte: "512", intitule: "Banque", debit: 0, credit: 8000 }] },
    ];
    for (const { jour, lignes: ecritures } of mouvements) {
      await db.query("select public.valider_ecriture_comptable($1,$2,$3,'BQ',$4,$4,'Référence fictive',null,'Écriture fictive',$5)",
        [patrimoine, exerce, randomUUID(), jour, JSON.stringify(ecritures)]);
    }
    await db.query("select public.cloturer_exercice_comptable($1,$2,true)", [patrimoine, exerce]);
    await db.query("commit");
    await page.goto(`/espace/${patrimoine}/comptabilite/generale/${exerce}#etats`);
    const dossier = page.getByRole("region", { name: "Bilan et compte de résultat préparatoires" });
    await expect(dossier.getByText("Total actif préparé")).toBeVisible();
    await dossier.getByText("Consigner les retraitements fiscaux", { exact: true }).click();
    await dossier.getByLabel("Réintégrations (€)", { exact: true }).fill("30");
    await dossier.getByLabel("Déductions (€)", { exact: true }).fill("20");
    await dossier.getByLabel("Déficits antérieurs imputés (€)", { exact: true }).fill("50");
    await dossier.getByLabel("Pièces et explication des ajustements").fill("Retraitements issus du dossier fictif");
    await dossier.getByLabel(/J’ai vérifié que l’exercice relève de la liasse simplifiée/).check();
    await dossier.getByRole("button", { name: "Enregistrer les retraitements" }).click();
    await expect(dossier.getByText(/370 · Bénéfice fiscal à reporter/)).toBeVisible();
    await expect(dossier.getByText(/680,00\s*€/).first()).toBeVisible();
    await expect(dossier.getByText("112 · Total actif net")).toBeVisible();
    await expect(dossier.getByText(/2065-SD C1 · Bénéfice/)).toBeVisible();
    const exportDossier = await dossier.getByRole("link", { name: /Exporter le dossier/ }).getAttribute("href");
    const csv = await page.request.get(exportDossier!);
    expect(await csv.text()).toContain('"Après imputation";680,00');
    await page.reload();
    await expect(dossier.getByText(/Retraitements enregistrés · version 1/)).toBeVisible();
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await dossier.screenshot({ path: info.outputPath(`etats-${largeur}.png`) });
    }

    await db.query("begin");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: owner, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
    await db.query("select public.enregistrer_convention_jours_lmnp($1,'jours_exacts')", [loueur]);
    await db.query("select public.enregistrer_immobilisation_lmnp($1,$2,$3,'structure','Structure fictive',1200000,'2025-01-01','2025-01-01',20,null)", [randomUUID(), loueur, lot]);
    const bic = (await db.query("select public.ouvrir_exercice_comptable($1,$2,$3,'bic_reel','2025-01-01','2025-12-31',true) id", [patrimoine, loueur, "987654324"])).rows[0].id;
    await db.query("select public.valider_ecriture_comptable($1,$2,$3,'AN','2025-01-01','2025-01-01','OUVERTURE-LMNP',null,'Solde fictif de reprise',$4)",
      [patrimoine, bic, randomUUID(), JSON.stringify([{ compte: "213", intitule: "Constructions", debit: 1200000, credit: 0 }, { compte: "101", intitule: "Capital", debit: 0, credit: 1200000 }])]);
    await db.query("commit");
    await page.goto(`/espace/${patrimoine}/comptabilite/generale/${bic}`);
    await page.getByRole("link", { name: "Préparer l’écriture d’amortissement" }).click();
    await expect(page.getByText(/Dotation calculée.*600,00/)).toBeVisible();
    await expect(page.getByLabel("Compte, intitulé, débit, crédit")).toHaveValue(/2813;Amortissement des constructions;;600,00/);
    await expect(page.getByLabel("Référence de la pièce")).toHaveValue("AMORT-LMNP-2025");
    await page.getByLabel(/J’ai vérifié la pièce et le détail/).check();
    await page.getByRole("button", { name: "Valider l’écriture", exact: true }).click();
    await expect(page.getByText(/2 · .*Dotation du registre LMNP/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Préparer l’écriture d’amortissement" })).toHaveCount(0);
    await page.getByText("Clôturer l’exercice", { exact: true }).click();
    await page.getByLabel(/J’ai vérifié l’inventaire et le journal complet/).check();
    await page.getByRole("button", { name: "Confirmer la clôture définitive" }).click();
    await page.getByText("Consigner les retraitements fiscaux", { exact: true }).click();
    await expect(page.getByLabel("Déficits antérieurs imputés (€)", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Les déficits antérieurs se traitent dans la déclaration personnelle/)).toBeVisible();
    await page.getByLabel("Pièces et explication des ajustements").fill("Dossier fictif sans autre retraitement");
    await page.getByLabel(/J’ai vérifié que l’exercice relève de la liasse simplifiée/).check();
    await page.getByRole("button", { name: "Enregistrer les retraitements" }).click();
    await expect(page.getByText("2031-SD C1 · Déficit, colonne 2")).toBeVisible();
  } finally {
    await db.query("rollback");
    await db.query("begin");
    try {
      for (const table of ["compta_dossiers_fiscaux", "compta_ecritures_validees", "compta_exercices",
        "lmnp_immobilisations", "lmnp_conventions_jours", "fiscal_profils_detenteurs", "detentions", "lots", "biens", "persons", "memberships", "audit_log", "alerts"]) {
        await db.query(`delete from ${table} where organization_id in ($1,$2)`, [org, patrimoine]);
      }
      await db.query("delete from organizations where id in ($1,$2)", [org, patrimoine]);
      await db.query("delete from auth.users where id=$1", [owner]);
      await db.query("commit");
    } finally { await db.end(); }
  }
});
