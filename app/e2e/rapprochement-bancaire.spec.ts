import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { connecterVers, debordementHorizontal } from "./aides";

test.use({ storageState: { cookies: [], origins: [] } });

test("un relevé du propriétaire est rapproché et le dossier annuel exige les autres mois", async ({ page }, info) => {
  const url = process.env.SUPALOCAL_DB;
  test.skip(!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/gerimmo_ci_[a-z_]+_api$/.test(url), "Base API locale fictive requise");
  expect(["localhost", "127.0.0.1"]).toContain(new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").hostname);
  const db = new Client({ connectionString: url });
  const [org, owner, bailleur, bien, lot, document] = Array.from({ length: 6 }, () => randomUUID());
  const secretFictif = randomUUID();
  const email = `comptabilite-${owner}@example.invalid`;
  const mois = "2025-11";
  await db.connect();
  try {
    await db.query("begin");
    await db.query("insert into organizations(id,name,type,status,essai_fin) values($1,'TEST rapprochement','proprietaire_direct','essai',current_date+14)", [org]);
    await db.query("insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values($1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}')", [owner, email, secretFictif]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [org, owner]);
    await db.query("insert into persons(id,organization_id,nom,prenom,qualite,address_line1,postal_code,city) values($1,$2,'Exemple','Jo','Personne physique','2 rue de recette','75001','Paris')", [bailleur, org]);
    await db.query("insert into biens(id,organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'TEST immeuble','appartement','2 rue de recette','75001','Paris')", [bien, org]);
    await db.query("insert into lots(id,organization_id,bien_id,nom) values($1,$2,$3,'Studio fictif')", [lot, org, bien]);
    await db.query("insert into detentions(lot_id,organization_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2025-01-01')", [lot, org, bailleur]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,1,'Personne physique','ir','reel','non_concerne','Données fictives',$3)`, [org, bailleur, owner]);
    await db.query(`insert into fiscal_exercices_lots(organization_id,lot_id,annee,version,periodes,justification,regularisation230,quote_part230,justification230,auteur)
      values($1,$2,2025,1,'[{"debut":"2025-01-01","fin":"2025-12-31","regime":"nu","quote_part":100}]','Données fictives',0,100,'Sans copropriété en recette',$3)`, [org, lot, owner]);
    await db.query(`insert into documents(id,organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte)
      values($1,$2,'autre','Justificatif bancaire fictif',$3,'application/pdf',10,$4)`, [document, org, `${org}/document-de-test.pdf`, document]);
    await db.query("insert into document_liens(document_id,organization_id,entite,entite_id) values($1,$2,'lot',$3)", [document, org, lot]);
    await db.query(`insert into ecritures(organization_id,date_piece,date_imputation,categorie,sens,montant) values
      ($1,'2025-11-05','2025-11-05','Recette fictive','recette',800),($1,'2025-11-06','2025-11-06','Dépense fictive','depense',150)`, [org]);
    await db.query(`insert into fiscal_qualifications_ecritures(organization_id,ecriture_id,lot_id,version,nature,rubrique,justification,auteur)
      select organization_id,id,$2,1,case when sens='recette' then 'recette' else 'deductible' end,
        case when sens='recette' then '213' else '224' end,'Données fictives',$3 from ecritures where organization_id=$1`, [org, lot, owner]);
    await db.query("commit");

    await connecterVers(page, email, secretFictif, `/espace/${org}/comptabilite`);
    await page.getByRole("link", { name: "Rapprocher un relevé bancaire" }).click();
    await page.getByLabel("Mois à rapprocher").fill(mois);
    await page.getByRole("button", { name: "Afficher le mois" }).click();
    await expect(page.getByRole("heading", { name: "novembre 2025", exact: true })).toBeVisible();
    const corps: string[] = [];
    page.on("request", r => { if (r.method() === "POST") corps.push(r.postData() ?? ""); });
    await page.getByLabel("Relevé bancaire du mois").setInputFiles({
      name: "releve-fictif.csv", mimeType: "text/csv",
      buffer: Buffer.from("Date;Libellé;Montant\n05/11/2025;VIREMENT FICTIF;800\n06/11/2025;LIBELLE PRIVE FICTIF;-150"),
    });
    await page.getByLabel("Solde de début sur le relevé").fill("1000");
    await page.getByLabel("Solde de fin sur le relevé").fill("1600");
    await expect(page.getByText("Écart à résoudre", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enregistrer le contrôle" })).toBeDisabled();
    await page.getByLabel("Solde de fin sur le relevé").fill("1650");
    await expect(page.getByText("Les soldes concordent.")).toBeVisible();
    for (const largeur of [390, 768, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      const ordonnance = await page.getByLabel("Relevé bancaire du mois").evaluate(input => ({
        droite: input.getBoundingClientRect().right,
        carte: input.closest("form")!.getBoundingClientRect().right,
      }));
      expect(ordonnance.droite).toBeLessThan(ordonnance.carte);
      await page.screenshot({ path: info.outputPath(`releve-${largeur}.png`), fullPage: true });
    }
    await page.getByLabel("J’ai vérifié le relevé complet", { exact: false }).check();
    await page.getByRole("button", { name: "Enregistrer le contrôle" }).click();
    await expect(page.getByText("Contrôle enregistré · version 1")).toBeVisible();
    expect(corps.join("\n")).not.toContain("LIBELLE PRIVE FICTIF");
    await page.reload();
    await expect(page.getByText("Contrôle enregistré · version 1")).toBeVisible();
    await page.goto(`/espace/${org}/comptabilite/fiscal/dossier-2044?annee=2025&operations=oui&situation=oui`);
    await expect(page.getByRole("link", { name: /novembre 2025 · contrôlé/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /décembre 2025 · à contrôler/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Reporter sur impots.gouv.fr" })).toHaveCount(0);
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`dossier-${largeur}.png`), fullPage: true });
    }
    await page.goto(`/espace/${org}/comptabilite/emprunt?mois=${mois}`);
    await page.getByRole("combobox", { name: /^Logement loué nu/ }).selectOption(lot);
    await page.getByLabel("Justificatif bancaire rattaché au logement").selectOption(document);
    await page.getByLabel("Référence du prêt ou de l’échéance").fill("Échéance fictive du 7 novembre");
    await page.getByLabel("Date du prélèvement").fill("2025-11-07");
    await page.getByLabel("Montant prélevé (€)").fill("100");
    await page.getByLabel("Capital remboursé (€)").fill("70");
    await page.getByLabel("Intérêts payés (€)").fill("20");
    await page.getByLabel("Assurance de prêt (€)").fill("10");
    await page.getByLabel(/J’ai vérifié l’affectation du prêt/).check();
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`emprunt-${largeur}.png`), fullPage: true });
    }
    await page.getByRole("button", { name: "Enregistrer l’échéance" }).click();
    await expect(page.getByText("L’échéance et ses qualifications fiscales sont enregistrées.")).toBeVisible();
    expect((await db.query(`select e.montant::int montant,q.nature,q.rubrique
      from ecritures e join fiscal_qualifications_ecritures q on q.ecriture_id=e.id
      where e.organization_id=$1 and e.echeance_emprunt_id is not null order by e.montant`, [org])).rows)
      .toEqual([{ montant: 10, nature: "non_deductible", rubrique: null }, { montant: 20, nature: "deductible", rubrique: "250" }, { montant: 70, nature: "non_deductible", rubrique: null }]);
    await page.goto(`/espace/${org}/comptabilite/fiscal/dossier-2044?annee=2025`);
    await expect(page.getByRole("link", { name: /novembre 2025 · journal modifié/i })).toBeVisible();
    // Prépare les autres mois fictifs et la nouvelle version du pointage de novembre, via les mêmes validations SQL.
    const journal = (await db.query("select id,date_piece::text,sens,montant::float8 from ecritures where organization_id=$1", [org])).rows;
    await db.query("begin");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: owner, role: "authenticated", aal: "aal1" })]);
    await db.query("set local role authenticated");
    for (let i = 1; i <= 12; i++) {
      const m = `2025-${String(i).padStart(2, "0")}-01`;
      const mouvements = i === 11 ? ["2025-11-05", "2025-11-06", "2025-11-07"].map(jour => {
        const ecritures = journal.filter(e => e.date_piece === jour);
        const centimes = ecritures.reduce((s, e) => s + Math.round(e.montant * 100) * (e.sens === "recette" ? 1 : -1), 0);
        return { jour, centimes, ecritures: ecritures.map(e => e.id), motif: null };
      }) : [];
      await db.query("select public.enregistrer_rapprochement_bancaire($1,$2,$3,$4,$5,$6,$7)",
        [org, m, i === 11 ? 1 : 0, i < 12 ? 100000 : 155000, i < 11 ? 100000 : 155000, JSON.stringify(mouvements), []]);
    }
    await db.query("commit");
    await page.reload();
    await expect(page.getByText("Les douze mois ont été contrôlés et les soldes se suivent.")).toBeVisible();
    await page.getByLabel(/J’ai vérifié tous les loyers encaissés/).check();
    await page.getByLabel(/Le dossier couvre tous mes revenus fonciers/).check();
    await page.getByRole("button", { name: "Afficher les montants à reporter" }).click();
    const report = page.getByRole("region", { name: "Reporter sur impots.gouv.fr" });
    await expect(report.getByText(/4BA/)).toBeVisible();
    // 800 € de recettes, 150 € de travaux, 20 € d’intérêts et le forfait de 20 € pour le local.
    await expect(report.getByText(/610\s*€/)).toBeVisible();
    const urlPdf = await report.getByRole("link", { name: /Télécharger le détail/ }).getAttribute("href");
    const pdf = await page.request.get(urlPdf!);
    expect(pdf.ok()).toBe(true);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    const reports = page.getByRole("region", { name: "Calculer mes déficits fonciers à reporter" });
    await reports.getByText("Calculer mes déficits fonciers à reporter").click();
    await reports.getByLabel("Déficit de 2015 (€)").fill("400");
    await reports.getByLabel("Déficit de 2024 (€)").fill("700");
    await reports.getByLabel(/J’ai vérifié ces montants pour mon foyer/).check();
    await reports.getByRole("button", { name: "Calculer le tableau 450" }).click();
    await expect(reports.getByText(/case 4BD à reporter\s+1\s?100\s*€/)).toBeVisible();
    await expect(reports.getByRole("row", { name: /2024/ })).toContainText(/490\s*€/);
    const [reportsCsv] = await Promise.all([
      page.waitForEvent("download"),
      reports.getByRole("link", { name: "Télécharger le tableau 450 (CSV)" }).click(),
    ]);
    expect(reportsCsv.suggestedFilename()).toBe("2044-deficits-2025.csv");
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await reports.screenshot({ path: info.outputPath(`reports-2044-${largeur}.png`) });
    }

    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,2,'Personne physique','ir','micro','non_concerne','Données fictives micro-foncier',$3)`, [org, bailleur, owner]);
    await page.goto(`/espace/${org}/comptabilite/fiscal?annee=2025`);
    await expect(page.getByRole("heading", { name: "Qualifier les recettes" })).toBeVisible();
    await page.getByRole("link", { name: "Préparer ma déclaration micro-foncier" }).click();
    await expect(page.getByRole("heading", { name: "Dossier micro-foncier" })).toBeVisible();
    await page.getByLabel(/J’ai vérifié tous les revenus fonciers bruts/).check();
    await page.getByLabel(/La notice confirme mon éligibilité au micro-foncier/).check();
    await page.getByRole("button", { name: "Afficher les montants à reporter" }).click();
    await expect(report.getByText("4BE — Recettes brutes")).toBeVisible();
    await expect(report.getByText(/800\s*€/)).toBeVisible();
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`micro-foncier-${largeur}.png`), fullPage: true });
    }

    // Réutilise ensuite les montants de la recette pour un dossier fictif de SCI à l'IR.
    await db.query("update persons set qualite='SCI',nom='SCI de recette',prenom=null where id=$1", [bailleur]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,3,'SCI','ir','reel','non_concerne','Données fictives SCI',$3)`, [org, bailleur, owner]);
    await page.goto(`/espace/${org}/comptabilite/fiscal?annee=2025&entite=${bailleur}`);
    // Sans registre, garder le parcours de saisie libre et son calcul complet.
    await page.getByRole("link", { name: "Préparer la déclaration SCI 2072-C" }).click();
    await expect(page.getByRole("heading", { name: "Déclaration SCI 2072-C" })).toBeVisible();
    expect(await page.getByLabel("Nom de l’immeuble 1").inputValue()).toBeTruthy();
    await expect(page.getByText(/Aucune répartition enregistrée pour cette année/)).toBeVisible();
    await page.getByLabel("Nombre total de parts du capital").fill("100");
    await page.getByLabel("Nom ou dénomination 1").fill("Associée fictive");
    await page.getByLabel("Parts en pleine propriété 1").fill("60");
    await page.getByRole("button", { name: "Ajouter un associé ou usufruitier" }).click();
    await page.getByLabel("Nom ou dénomination 2").fill("Entreprise fictive");
    await page.getByRole("combobox", { name: "Régime 2", exact: true }).selectOption("is");
    await page.getByLabel("SIREN 2").fill("123456782");
    await page.getByLabel("Parts en pleine propriété 2").fill("40");
    await page.getByText("Résultat professionnel · BIC et IS").click();
    await page.getByLabel(/RE01 · Revenus des immeubles/).first().fill("1000");
    await page.getByLabel("Références des statuts, actes et justificatifs").fill("Statuts fictifs et arrêté de comptes");
    await page.getByLabel(/J’ai vérifié le régime de la SCI/).check();
    await page.getByRole("button", { name: "Calculer la 2072-C" }).click();
    await expect(page.getByText(/Entreprise fictive · IS · 400,00/)).toBeVisible();
    const [ficheComplete] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Télécharger le dossier 2072-C (PDF)" }).click(),
    ]);
    expect(ficheComplete.suggestedFilename()).toBe("fiche-sci-2072c-revenus-2025.pdf");
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.getByRole("region", { name: "Résultats fiscaux et répartition" }).screenshot({ path: info.outputPath(`sci-complete-${largeur}.png`) });
    }

    await page.getByRole("link", { name: /Récapitulatif fiscal/ }).click();

    const societe = page.locator("#fiche-sci");
    await expect(societe.getByRole("heading", { name: /Fiche SCI préremplie/ })).toBeVisible();
    await societe.getByLabel("Associé 1", { exact: false }).fill("Jo Exemple");
    await societe.getByLabel("Nombre de parts", { exact: true }).first().fill("100");
    await societe.locator("form").first().getByLabel("Nombre total de parts de la société").fill("100");
    await societe.getByLabel(/Tous les associés sont des personnes physiques/).check();
    await societe.getByLabel(/Aucun associé n’est entré ni sorti/).check();
    await societe.getByRole("button", { name: "Enregistrer la répartition" }).click();
    await expect(societe.getByText("Répartition enregistrée pour 2025 · version 1.")).toBeVisible();
    await page.reload();
    await expect(societe.getByLabel("Associé 1", { exact: false })).toHaveValue("Jo Exemple");
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      await societe.screenshot({ path: info.outputPath(`associes-${largeur}.png`) });
    }
    await societe.getByText("Cessions de parts et démembrement", { exact: true }).click();
    const droits = societe.locator('form:has(input[name="mode_droits"])');
    await droits.getByRole("button", { name: "Ajouter une personne" }).click();
    await droits.getByLabel("Personne n° 2").fill("Kim Exemple");
    await droits.getByLabel("Personne n° 3").fill("Lee Exemple");
    const parts = droits.getByLabel("Parts en pleine propriété", { exact: true });
    await parts.nth(0).fill("60");
    await parts.nth(1).fill("20");
    await droits.getByRole("button", { name: "Ajouter un démembrement" }).click();
    await droits.getByLabel("Nu-propriétaire").selectOption("1");
    await droits.getByRole("combobox", { name: "Usufruitier", exact: true }).selectOption("3");
    await droits.getByLabel("Parts démembrées", { exact: true }).fill("20");
    await droits.getByRole("button", { name: "Ajouter une cession" }).click();
    await droits.getByLabel("Date de cession").fill("2025-06-10");
    await droits.getByRole("combobox", { name: "Cédant", exact: true }).selectOption("1");
    await droits.getByRole("combobox", { name: "Acquéreur", exact: true }).selectOption("2");
    await droits.getByLabel("Parts cédées").fill("10");
    await droits.getByLabel("Référence de l’acte", { exact: true }).fill("ACTE-FICTIF-1");
    await droits.getByLabel("Références des statuts et des actes").fill("Statuts et répartition de recette");
    await droits.getByLabel(/J’ai vérifié que la SCI relève de la 2072-S/).check();
    await droits.getByRole("button", { name: "Enregistrer les cessions et droits" }).click();
    await expect(societe.getByText("Droits enregistrés pour 2025 · version 1.")).toBeVisible();
    await page.reload();
    await expect(droits.getByLabel("Personne n° 3")).toHaveValue("Lee Exemple");
    await expect(droits.getByLabel("Parts démembrées", { exact: true })).toHaveValue("20");
    expect((await db.query("select total_parts::int,cession.jour from sci_droits_exercices, jsonb_to_recordset(cessions) cession(jour text) where organization_id=$1", [org])).rows)
      .toEqual([{ total_parts: 100, jour: "2025-06-10" }]);
    await droits.getByLabel(/J’ai vérifié que la SCI relève de la 2072-S/).check();
    const [ficheDroits] = await Promise.all([
      page.waitForEvent("download"),
      droits.getByRole("button", { name: "Télécharger la fiche avec les cessions et droits" }).click(),
    ]);
    expect(ficheDroits.suggestedFilename()).toBe("fiche-sci-2072-revenus-2025.pdf");
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await droits.screenshot({ path: info.outputPath(`droits-sci-${largeur}.png`) });
    }

    // La fiche détaillée reprend les droits confirmés, sans rejouer la cession.
    await page.getByRole("link", { name: "Préparer la déclaration SCI 2072-C" }).click();
    await expect(page.getByText(/Parts reprises de la répartition/)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Nombre total de parts du capital")).toHaveValue("100");
    await expect(page.getByLabel("Nom ou dénomination 1")).toHaveValue("Jo Exemple");
    await expect(page.getByLabel("Nom ou dénomination 2")).toHaveValue("Kim Exemple");
    await expect(page.getByLabel("Nom ou dénomination 3")).toHaveValue("Lee Exemple");
    await expect(page.getByLabel("Parts en pleine propriété 2")).toHaveValue("20");
    await expect(page.getByLabel("Parts en nue-propriété 1")).toHaveValue("20");
    await expect(page.getByLabel("Parts en usufruit 3")).toHaveValue("20");
    await expect(page.getByLabel("Parts en pleine propriété 2")).not.toBeEditable();
    await expect(page.getByRole("button", { name: "Ajouter un associé ou usufruitier" })).toHaveCount(0);
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.locator("section").filter({ has: page.getByRole("heading", { name: "Associés et usufruitiers" }) })
        .last().screenshot({ path: info.outputPath(`registre-sci-${largeur}.png`) });
    }
    await page.getByLabel("Références des statuts, actes et justificatifs").fill("Actes fictifs contrôlés");
    await page.getByLabel(/J’ai vérifié le régime de la SCI/).check();
    const [ficheRegistre] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Télécharger le dossier 2072-C (PDF)" }).click(),
    ]);
    expect(ficheRegistre.suggestedFilename()).toBe("fiche-sci-2072c-revenus-2025.pdf");
    await page.getByRole("link", { name: /Récapitulatif fiscal/ }).click();
    await page.getByRole("link", { name: "Calculer une plus-value immobilière" }).click();
    await page.getByLabel("Date d’acquisition").fill("2020-06-02");
    await page.getByLabel("Date de cession").fill("2026-06-02");
    await page.getByLabel("Prix d’acquisition (€)", { exact: true }).fill("200000");
    await page.getByLabel("Prix de cession (€)", { exact: true }).fill("250000");
    await page.getByRole("combobox", { name: "Situation du bien vendu" }).selectOption("lmnp");
    await page.getByLabel("Amortissements de l’acquisition admis en déduction à réintégrer (€)").fill("10000");
    await page.getByLabel("Référence du bien et des justificatifs").fill("ACTE FICTIF CESSION");
    await page.getByLabel(/Je vends seul un logement/).check();
    await page.getByRole("button", { name: "Calculer la plus-value" }).click();
    const chiffrage = page.getByRole("region", { name: "Chiffrage de la cession" });
    await expect(chiffrage.getByText("Plus ou moins-value brute")).toBeVisible();
    await expect(chiffrage.getByText(/60\s?000,00/)).toBeVisible();
    const [ficheCession] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Télécharger la fiche PDF" }).click(),
    ]);
    expect(ficheCession.suggestedFilename()).toBe("fiche-plus-value-2026.pdf");
    for (const largeur of [390, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await chiffrage.screenshot({ path: info.outputPath(`plus-value-${largeur}.png`) });
    }
  } finally {
    await db.query("rollback");
    await db.query("begin");
    try {
      for (const table of ["fiscal_qualifications_ecritures", "fiscal_exercices_lots", "fiscal_profils_detenteurs", "ecritures",
        "rapprochements_bancaires", "echeances_emprunt", "sci_associes_exercices", "sci_droits_exercices", "document_liens", "documents", "detentions", "lots", "biens", "persons",
        "memberships", "audit_log", "alerts"]) {
        await db.query(`delete from ${table} where organization_id=$1`, [org]);
      }
      await db.query("delete from organizations where id=$1", [org]);
      await db.query("delete from auth.users where id=$1", [owner]);
      await db.query("commit");
    } finally { await db.end(); }
  }
});
