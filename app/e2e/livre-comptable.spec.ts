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
  const [org, owner, patrimoine, sci, loueur, bien, lot, mandant, mandat] = Array.from({ length: 9 }, () => randomUUID());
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
    await db.query("insert into persons(id,organization_id,nom,qualite) values($1,$2,'Mandant fictif','Personne physique')", [mandant, org]);
    await db.query("insert into mandats(id,organization_id,person_id,etat,date_debut) values($1,$2,$3,'actif','2025-01-01')", [mandat, org, mandant]);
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
    await dossier.getByText("Calculer l’impôt sur les sociétés", { exact: true }).click();
    await dossier.getByLabel("Chiffre d’affaires HT de l’exercice (€)").fill("800");
    await dossier.getByLabel("Acomptes d’IS versés (en euros entiers)").fill("25");
    await dossier.getByRole("combobox", { name: /Le capital est entièrement libéré/ }).selectOption("oui");
    await dossier.getByLabel(/J’ai vérifié que la société est indépendante/).check();
    await dossier.getByRole("button", { name: "Calculer le montant de l’IS" }).click();
    await expect(dossier.getByText("Solde estimé à payer").locator("..")).toContainText(/77\s*€/);
    const [exportIs] = await Promise.all([
      page.waitForEvent("download"),
      dossier.getByRole("link", { name: "Télécharger le calcul de l’IS (CSV)" }).click(),
    ]);
    expect(exportIs.suggestedFilename()).toBe("2065-calcul-is-2025.csv");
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
    await dossier.getByRole("link", { name: "Préparer les annexes 2033-E, F et G" }).click();
    await page.getByText("Chiffre d’affaires CVAE", { exact: true }).click();
    await page.getByLabel(/108 · Ventes/).fill("800");
    await page.getByText("Charges retenues", { exact: true }).click();
    await page.getByLabel(/125 · Services extérieurs/).fill("80");
    await page.getByLabel(/Associés et actionnaires/).fill([
      "physique", "Associé fictif", "100", "Route fictive", "75001", "Paris", "France",
      "", "", "M", "Charles", "", "1980-01-01", "Paris", "75", "France",
    ].join("\t"));
    await page.getByLabel(/Filiales et participations · 2033-G/).fill("SCI fictive liée\tSCI\t10\tRoute fictive\t75002\tParis\tFrance\t987654324");
    await page.getByLabel("Références des justificatifs").fill("Registre fictif de recette");
    await page.getByLabel(/J’ai vérifié les montants retenus/).check();
    await page.getByRole("button", { name: "Enregistrer les annexes" }).click();
    await expect(page.getByText("Annexes enregistrées · version 1")).toBeVisible();
    await expect(page.getByText("137 · Valeur ajoutée produite")).toBeVisible();
    const urlAnnexes = await page.getByRole("link", { name: "Télécharger le dossier avec les annexes (CSV)" }).getAttribute("href");
    const exportAnnexes = await page.request.get(urlAnnexes!);
    expect(exportAnnexes.ok()).toBe(true);
    expect(await exportAnnexes.text()).toContain('"137";"Valeur ajoutée produite";720,00');
    await page.reload();
    await expect(page.getByText("Annexes enregistrées · version 1")).toBeVisible();
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`annexes-${largeur}.png`), fullPage: true });
    }

    await db.query("begin");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: owner, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
    await db.query("select public.enregistrer_convention_jours_lmnp($1,'jours_exacts')", [loueur]);
    await db.query("select public.enregistrer_immobilisation_lmnp($1,$2,$3,'structure','Structure fictive',1200000,'2025-01-01','2025-01-01',20,null)", [randomUUID(), loueur, lot]);
    await db.query("select public.enregistrer_immobilisation_lmnp($1,$2,$3,'mobilier','Table conservée pendant tout l’exercice',20000,'2025-01-01','2025-01-01',5,null)", [randomUUID(), loueur, lot]);
    const bic = (await db.query("select public.ouvrir_exercice_comptable($1,$2,$3,'bic_reel','2025-01-01','2025-12-31',true) id", [patrimoine, loueur, "987654324"])).rows[0].id;
    await db.query("select public.valider_ecriture_comptable($1,$2,$3,'AN','2025-01-01','2025-01-01','OUVERTURE-LMNP',null,'Solde fictif de reprise',$4)",
      [patrimoine, bic, randomUUID(), JSON.stringify([{ compte: "213", intitule: "Constructions", debit: 1200000, credit: 0 }, { compte: "101", intitule: "Capital", debit: 0, credit: 1200000 }])]);
    await db.query("select public.valider_ecriture_comptable($1,$2,$3,'AC','2025-01-01','2025-01-01','TABLE-TEST',null,'Table fictive conservée',$4)",
      [patrimoine, bic, randomUUID(), JSON.stringify([{ compte: "2184", intitule: "Mobilier", debit: 20000, credit: 0 }, { compte: "404", intitule: "Fournisseurs d’immobilisations", debit: 0, credit: 20000 }])]);
    await db.query("select public.valider_ecriture_comptable($1,$2,$3,'AC','2025-02-01','2025-02-01','ACQUISITION-TEST',null,'Mobilier de test',$4)",
      [patrimoine, bic, randomUUID(), JSON.stringify([{ compte: "2184", intitule: "Mobilier", debit: 40000, credit: 0 }, { compte: "404", intitule: "Fournisseurs d’immobilisations", debit: 0, credit: 40000 }])]);
    await db.query("commit");
    await page.goto(`/espace/${patrimoine}/comptabilite/generale/${bic}`);
    await page.getByRole("link", { name: "Préparer l’écriture d’amortissement" }).click();
    await expect(page.getByText(/Dotation calculée.*640,00/)).toBeVisible();
    await expect(page.getByLabel("Compte, intitulé, débit, crédit")).toHaveValue(/2813;Amortissement des constructions;;600,00/);
    await expect(page.getByLabel("Compte, intitulé, débit, crédit")).toHaveValue(/28184;Amortissement du mobilier;;40,00/);
    await expect(page.getByLabel("Référence de la pièce")).toHaveValue("AMORT-LMNP-2025");
    await page.getByLabel(/J’ai vérifié la pièce et le détail/).check();
    await page.getByRole("button", { name: "Valider l’écriture", exact: true }).click();
    await expect(page.getByText(/4 · .*Dotation du registre LMNP/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Préparer l’écriture d’amortissement" })).toHaveCount(0);
    await page.getByText("Enregistrer une sortie d’immobilisation", { exact: true }).click();
    await page.getByLabel("Référence d’inventaire").fill("MOB-TEST");
    await page.getByLabel("Description du bien sorti").fill("Mobilier vendu pour la recette");
    await page.getByLabel("Date de sortie", { exact: true }).fill("2025-11-15");
    await page.getByLabel("Date du justificatif", { exact: true }).fill("2025-11-15");
    await page.getByLabel("Référence du justificatif", { exact: true }).fill("VENTE-MOB-TEST");
    await page.getByLabel("Compte de l’immobilisation").fill("2184");
    await page.getByLabel("Valeur brute (€)").fill("400,00");
    await page.getByLabel("Prix de cession hors TVA (€)").fill("300");
    await page.getByLabel(/J’ai vérifié le justificatif/).check();
    await page.getByRole("button", { name: "Valider la sortie au grand livre" }).click();
    await expect(page.getByText("Sortie comptabilisée.")).toBeVisible();
    await expect(page.getByText(/5 · .*Mobilier vendu pour la recette/)).toBeVisible();
    await page.getByText("Clôturer l’exercice", { exact: true }).click();
    await page.getByLabel(/J’ai vérifié l’inventaire et le journal complet/).check();
    await page.getByRole("button", { name: "Confirmer la clôture définitive" }).click();
    const lienFecLmnp = await page.getByRole("link", { name: "Télécharger le fichier des écritures (FEC)" }).getAttribute("href");
    const fecLmnp = await page.request.get(lienFecLmnp!);
    expect(fecLmnp.ok()).toBe(true);
    const nomFecLmnp = "987654324FEC20251231.txt";
    expect(fecLmnp.headers()["content-disposition"]).toContain(nomFecLmnp);
    const fichierFecLmnp = await fecLmnp.body();
    const lignesFecLmnp = fichierFecLmnp.toString("utf8").trimEnd().split("\r\n").map(ligne => ligne.split("|"));
    expect(lignesFecLmnp.every(champs => champs.length === 18)).toBe(true);
    expect(lignesFecLmnp.some(champs => champs[4] === "2184" && champs[8] === "TABLE-TEST" && champs[11] === "200,00")).toBe(true);
    expect(lignesFecLmnp.some(champs => champs[4] === "28184" && champs[8] === "AMORT-LMNP-2025" && champs[12] === "40,00")).toBe(true);
    await writeFile(info.outputPath(nomFecLmnp), fichierFecLmnp);
    await page.getByText("Consigner les retraitements fiscaux", { exact: true }).click();
    await expect(page.getByLabel("Déficits antérieurs imputés (€)", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Les déficits antérieurs se traitent dans la déclaration personnelle/)).toBeVisible();
    await page.getByLabel("Pièces et explication des ajustements").fill("Dossier fictif sans autre retraitement");
    await page.getByLabel(/J’ai vérifié que l’exercice relève de la liasse simplifiée/).check();
    await page.getByRole("button", { name: "Enregistrer les retraitements" }).click();
    await expect(page.getByText("2031-SD C1 · Déficit, colonne 2")).toBeVisible();
    await page.getByText("Détail du bilan simplifié 2033-A", { exact: true }).click();
    await expect(page.getByRole("region", { name: "Actif de la 2033-A" }).getByText("Case 030", { exact: true })).toBeVisible();
    await page.getByText("Détail du compte de résultat 2033-B", { exact: true }).click();
    await expect(page.getByText("254 · Dotations aux amortissements", { exact: true })).toBeVisible();
    await page.getByText("Provisions et déficits · 2033-D", { exact: true }).click();
    await expect(page.getByRole("region", { name: "Mouvements des provisions" }).getByText("Case 686", { exact: true })).toBeVisible();
    await page.getByText("Immobilisations et amortissements · 2033-C", { exact: true }).click();
    await expect(page.getByText("Case 474", { exact: true })).toBeVisible();
    await expect(page.locator("#immobilisations").getByText(/Mobilier vendu pour la recette · MOB-TEST/)).toBeVisible();
    const fiscal = page.getByRole("region", { name: "Ventilation fiscale des cessions professionnelles" });
    await fiscal.getByText(/Mobilier vendu pour la recette · MOB-TEST/).click();
    await fiscal.getByLabel("Valeur d’actif fiscale avant amortissements (€)").fill("400");
    await fiscal.getByRole("combobox", { name: "Bien amortissable" }).selectOption("oui");
    await fiscal.getByRole("combobox", { name: "Durée de détention à la sortie" }).selectOption("courte");
    await fiscal.getByLabel("Références des justificatifs fiscaux").fill("Inventaire fictif et facture");
    await fiscal.getByLabel(/J’ai vérifié le régime professionnel/).check();
    await fiscal.getByRole("button", { name: "Calculer la ventilation" }).click();
    await expect(fiscal.getByText(/-100,00/)).toBeVisible();
    const lienFiscal = await fiscal.getByRole("link", { name: "Télécharger la ventilation 2033-C (CSV)" }).getAttribute("href");
    expect(decodeURIComponent(lienFiscal!)).toContain('"MOB-TEST";"Inventaire fictif et facture"');
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.locator("#immobilisations").screenshot({ path: info.outputPath(`immobilisations-${largeur}.png`) });
    }

    await page.goto(`/agence/${org}/comptabilite`);
    await page.getByRole("link", { name: "Fonds mandants", exact: true }).click();
    await page.getByText("Ajouter un compte bancaire de fonds mandants", { exact: true }).click();
    await page.getByLabel("Nom du compte", { exact: true }).fill("Compte dédié fictif");
    await page.getByLabel("Premier jour du suivi").fill("2025-07-01");
    await page.getByRole("button", { name: "Ajouter le compte", exact: true }).click();
    await expect(page.getByRole("heading", { name: /Compte dédié fictif/ })).toBeVisible();
    await page.getByText("Enregistrer un mouvement", { exact: true }).click();
    const typeMouvement = page.getByRole("combobox", { name: "Type de mouvement", exact: true });
    const choisirMandat = page.getByRole("combobox", { name: "Mandat", exact: true });
    await typeMouvement.selectOption("solde_ouverture");
    await choisirMandat.selectOption(mandat);
    await page.getByLabel("Montant en euros", { exact: true }).fill("1000");
    await page.getByLabel("Référence de la pièce", { exact: true }).fill("OUVERTURE-FONDS");
    await page.getByRole("button", { name: "Ajouter le mouvement", exact: true }).click();
    await expect(page.getByText(/OUVERTURE-FONDS/)).toBeVisible();
    await typeMouvement.selectOption("encaissement_loyer");
    await choisirMandat.selectOption(mandat);
    await page.getByLabel("Date du mouvement", { exact: true }).fill("2025-07-03");
    await page.getByLabel("Montant en euros", { exact: true }).fill("800");
    await page.getByLabel("Référence de la pièce", { exact: true }).fill("LOYER-FONDS");
    await page.getByRole("button", { name: "Ajouter le mouvement", exact: true }).click();
    await expect(page.getByText(/LOYER-FONDS/)).toBeVisible();
    const fichier = await page.getByRole("link", { name: "Télécharger le journal CSV" }).getAttribute("href");
    const csvFonds = await page.request.get(fichier!);
    expect(csvFonds.ok()).toBe(true);
    expect(await csvFonds.text()).toContain('"LOYER-FONDS";800,00');
    await page.getByLabel("Relevé bancaire du mois (CSV ou OFX)").setInputFiles({
      name: "releve-fonds.csv", mimeType: "text/csv", buffer: Buffer.from("Date;Libellé;Montant\n03/07/2025;LOYER-FONDS;800,00\n"),
    });
    await page.getByLabel("Solde de début sur le relevé (€)").fill("1000");
    await page.getByLabel("Solde de fin sur le relevé (€)").fill("1800");
    await page.getByLabel(/J’ai vérifié le relevé complet et le rapprochement/).check();
    await page.getByRole("button", { name: "Enregistrer le contrôle" }).click();
    await expect(page.getByText("Contrôle enregistré · version 1")).toBeVisible();
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`fonds-mandants-${largeur}.png`), fullPage: true });
    }
  } finally {
    await db.query("rollback");
    await db.query("begin");
    try {
      for (const table of ["rapprochements_fonds_mandants", "mouvements_mandants", "comptes_fonds_mandants", "mandats",
        "compta_annexes_simplifiees", "compta_dossiers_fiscaux", "compta_ecritures_validees", "compta_exercices",
        "lmnp_immobilisations", "lmnp_conventions_jours", "fiscal_profils_detenteurs", "detentions", "lots", "biens", "persons", "memberships", "audit_log", "alerts"]) {
        await db.query(`delete from ${table} where organization_id in ($1,$2)`, [org, patrimoine]);
      }
      await db.query("delete from organizations where id in ($1,$2)", [org, patrimoine]);
      await db.query("delete from auth.users where id=$1", [owner]);
      await db.query("commit");
    } finally { await db.end(); }
  }
});
