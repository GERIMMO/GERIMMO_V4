import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { connecterVers, debordementHorizontal } from "./aides";

test.use({ storageState: { cookies: [], origins: [] } });

test("du premier loyer aux montants à reporter pour une année de location nue", async ({ page }, info) => {
  const url = process.env.SUPALOCAL_DB;
  test.skip(!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/gerimmo_ci_livre_dossier_annuel[a-z_]*_api$/.test(url), "Copie locale dédiée au dossier annuel requise");
  expect(["localhost", "127.0.0.1"]).toContain(new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").hostname);

  const db = new Client({ connectionString: url });
  const [org, compte, bailleur, occupant, bien, lot, bail, incident, artisan, intervention, photo, facturePdf, facture, decompte, eau] =
    Array.from({ length: 15 }, () => randomUUID());
  const email = `annee-fictive-${compte}@example.invalid`;
  const motDePasse = randomUUID();
  const claims = JSON.stringify({ sub: compte, role: "authenticated", aal: "aal1" });
  const base = `/espace/${org}`;
  const annee = 2025;
  await db.connect();
  try {
    await db.query("begin");
    await db.query("insert into organizations(id,name,type,status,essai_fin,address_line1,postal_code,city,email_contact) values($1,'Recette année locative','proprietaire_direct','essai',current_date+14,'2 rue de recette','75001','Paris',$2)", [org, email]);
    await db.query("insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values($1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}')", [compte, email, motDePasse]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [org, compte]);
    await db.query(`insert into persons(id,organization_id,nom,prenom,qualite,address_line1,postal_code,city)
      values($1,$3,'Bailleur fictif','Jo','Personne physique','2 rue de recette','75001','Paris'),
        ($2,$3,'Locataire fictif','Camille','Personne physique','5 rue de recette','75001','Paris')`, [bailleur, occupant, org]);
    await db.query("insert into biens(id,organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'Immeuble fictif','appartement','5 rue de recette','75001','Paris')", [bien, org]);
    await db.query("insert into lots(id,organization_id,bien_id,nom,etat) values($1,$2,$3,'Studio fictif','loue')", [lot, org, bien]);
    await db.query("insert into detentions(lot_id,organization_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2025-01-01')", [lot, org, bailleur]);
    await db.query(`insert into baux(id,organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,charges_mode,jour_echeance)
      values($1,$2,$3,$4,'nu','actif','2025-01-01',750,50,'provision',5)`, [bail, org, lot, occupant]);
    const appels = (await db.query<{ id: string; periode: string }>(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      select $1,$2,mois,mois + interval '4 days',750,50,800
      from generate_series(date '2025-01-01', date '2025-12-01', interval '1 month') mois returning id,periode::text`, [org, bail])).rows;
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,1,'Personne physique','ir','reel','non_concerne','Données fictives',$3)`, [org, bailleur, compte]);
    await db.query(`insert into fiscal_exercices_lots(organization_id,lot_id,annee,version,periodes,justification,regularisation230,quote_part230,justification230,auteur)
      values($1,$2,2025,1,'[{"debut":"2025-01-01","fin":"2025-12-31","regime":"nu","quote_part":100}]',
        'Location fictive toute l’année',0,100,'Sans copropriété dans ce scénario',$3)`, [org, lot, compte]);

    await db.query(`insert into incidents(id,organization_id,numero,lot_id,bail_id,declarant_person_id,canal,categorie,description,etat,imputation,imputation_justification)
      values($1,$2,'INC-ANNEE-FICTIVE',$3,$4,$5,'espace_locataire','plomberie_canalisation','Entretien et réparation fictifs','termine','locataire','La facture distingue entretien locatif et réparation à la charge du bailleur')`, [incident, org, lot, bail, occupant]);
    await db.query("insert into artisans(id,raison_sociale,siret,telephone,statut_plateforme,siret_etat,visibilite) values($1,'Artisan fictif',lpad(floor(random()*99999999999999)::text,14,'0'),'0600000000','valide','verifie','publique')", [artisan]);
    await db.query("insert into incident_interventions(id,organization_id,incident_id,artisan_id,nature_travaux,statut) values($1,$2,$3,$4,'entretien_courant','en_cours')", [intervention, org, incident, artisan]);
    await db.query("insert into intervention_comptes_rendus(organization_id,intervention_id,artisan_id,travaux_realises,montant_final_cents) values($1,$2,$3,'Intervention de recette',10000)", [org, intervention, artisan]);
    await db.query(`insert into documents(id,organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte) values
      ($1::uuid,$4::uuid,'photo_incident','Photo fictive',$4::uuid::text || '/recette/photo.png','image/png',10,$1::uuid::text),
      ($2::uuid,$4::uuid,'facture_artisan','Facture fictive',$4::uuid::text || '/recette/facture.pdf','application/pdf',10,$2::uuid::text),
      ($3::uuid,$4::uuid,'autre','Décompte annuel fictif',$4::uuid::text || '/recette/charges.pdf','application/pdf',10,$3::uuid::text)`, [photo, facturePdf, decompte, org]);
    await db.query("insert into intervention_photos(organization_id,intervention_id,document_id,moment) values($1,$2,$3,'apres')", [org, intervention, photo]);
    await db.query("update incident_interventions set statut='terminee',terminee_le=now() where id=$1", [intervention]);
    await db.query(`insert into intervention_factures(id,organization_id,intervention_id,artisan_id,numero,montant_ttc_cents,montant_reference_cents,document_id)
      values($1,$2,$3,$4,'FACTURE-ANNEE',10000,10000,$5)`, [facture, org, intervention, artisan, facturePdf]);
    await db.query(`insert into ecritures(id,organization_id,lot_id,date_piece,date_imputation,categorie,sens,montant,libelle)
      values($1,$2,$3,'2025-12-22','2025-12-22','Eau','depense',630,'Eau récupérable payée pour le locataire')`, [eau, org, lot]);
    await db.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await db.query("set local role authenticated");
    appels.sort((a, b) => a.periode.localeCompare(b.periode));
    const janvier = appels[0].id;
    const declarer = "select public.declarer_reception_loyer($1,$2,$3,$4,$5,'virement',$6,$7)";
    const premierVersement = [org, janvier, "partiel", 200, "2025-01-05", randomUUID(), 800];
    await db.query(declarer, premierVersement);
    await db.query(declarer, premierVersement);
    expect((await db.query("select est_quittance,montant::int from quittances where appel_id=$1", [janvier])).rows)
      .toEqual([{ est_quittance: false, montant: 200 }]);
    await db.query(declarer, [org, janvier, "recu", 600, "2025-01-08", randomUUID(), 600]);
    for (const appel of appels.slice(1)) {
      await db.query(declarer, [org, appel.id, "recu", 800, `${appel.periode.slice(0, 7)}-05`, randomUUID(), 800]);
    }
    const regularisation = await db.query("select public.regulariser_charges($1,$2,630,$3,'Décompte d’eau fictif',false)::int ecart", [bail, annee, decompte]);
    expect(regularisation.rows).toEqual([{ ecart: -30 }]);
    await db.query("select public.valider_facture_artisan($1,$2,'Facture validée en recette')", [org, facture]);
    const payer = "select public.enregistrer_reglement_facture($1,$2,$3,$4,'virement',$5,$6)";
    await db.query(payer, [org, facture, 4000, "2025-06-11", "Réparation à la charge du bailleur", randomUUID()]);
    await db.query(payer, [org, facture, 3000, "2025-06-11", "Entretien avancé pour le locataire", randomUUID()]);
    const suivre = "select public.suivre_part_locataire_facture($1,$2,$3,$4,$5,$6,$7,$8,$9)";
    await db.query(suivre, [org, facture, "part", 6000, "Décompte fictif signé", null, null, null, 0]);
    await db.query(suivre, [org, facture, "locataire", 3000, "Paiement direct fictif", "2025-06-12", "virement", randomUUID(), null]);
    await db.query(suivre, [org, facture, "remboursement", 3000, "Remboursement fictif", "2025-06-15", "virement", randomUUID(), null]);
    await db.query("commit");

    const quittances = (await db.query(`select id, est_quittance, montant::int, email_envoye_at from quittances
      where bail_id=$1`, [bail])).rows;
    expect(quittances).toHaveLength(12);
    for (const q of quittances) expect(q).toMatchObject({ est_quittance: true, montant: 800, email_envoye_at: null });
    expect((await db.query(`select nature, montant_cents::int, ecriture_id is not null as dans_le_livre
      from intervention_facture_reglements where facture_id=$1 order by nature,montant_cents`, [facture])).rows).toEqual([
      { nature: "bailleur", montant_cents: 3000, dans_le_livre: true },
      { nature: "bailleur", montant_cents: 4000, dans_le_livre: true },
      { nature: "locataire", montant_cents: 3000, dans_le_livre: false },
      { nature: "remboursement", montant_cents: 3000, dans_le_livre: true },
    ]);

    await connecterVers(page, email, motDePasse, `${base}/loyers?annee=2025`);
    const quittance = await page.request.get(`/quittance/${quittances[0].id}/document`);
    const document = await quittance.json();
    expect(quittance.status(), document.erreur).toBe(200);
    expect(document.html).toContain("Quittance de loyer");
    await page.getByRole("link", { name: "Mon dossier annuel", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Mon dossier annuel", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /0 \/ 12 mois terminés contrôlés/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /4 pièces à qualifier/ })).toBeVisible();
    await page.getByRole("link", { name: /Ouvrir les rubriques/ }).click();
    await expect(page.getByRole("heading", { name: "Qualifier les pièces", exact: true })).toBeVisible();
    await page.goBack();

    const journal = (await db.query<{ id: string; date_piece: string; sens: string; centimes: number }>(`select id,date_piece::text,sens,
      (montant*100)::int centimes from ecritures where organization_id=$1 order by date_piece,id`, [org])).rows;
    expect(journal).toHaveLength(17);
    await db.query("begin");
    await db.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await db.query("set local role authenticated");
    const qualifier = "select public.qualifier_ecriture_fiscale($1,$2,$3,$4)";
    const reparation = journal.find(e => e.sens === "depense" && e.centimes === 4000)!;
    const avance = journal.find(e => e.sens === "depense" && e.centimes === 3000)!;
    const remboursement = journal.find(e => e.sens === "recette" && e.centimes === 3000)!;
    await db.query(qualifier, [reparation.id, "deductible", "224", "Réparation de plomberie supportée par le bailleur dans ce scénario fictif"]);
    await db.query(qualifier, [avance.id, "non_deductible", null, "Entretien locatif avancé pour le locataire et remboursé"]);
    await db.query(qualifier, [remboursement.id, "hors_2044", null, "Remboursement de la dépense locative non déduite"]);
    await db.query(qualifier, [eau, "non_deductible", null, "Eau à la charge du locataire maintenu dans les lieux"]);
    let solde = 100000;
    for (const appel of appels) {
      const mois = appel.periode.slice(0, 7);
      const mouvements = journal.filter(e => e.date_piece.startsWith(mois)).map(e => ({
        jour: e.date_piece, centimes: e.sens === "recette" ? e.centimes : -e.centimes, ecritures: [e.id], motif: null,
      }));
      const fin = solde + mouvements.reduce((somme, m) => somme + m.centimes, 0);
      await db.query("select public.enregistrer_rapprochement_bancaire($1,$2,0,$3,$4,$5,$6)",
        [org, appel.periode, solde, fin, JSON.stringify(mouvements), []]);
      solde = fin;
    }
    expect(solde).toBe(993000);
    await db.query("commit");

    await page.reload();
    await expect(page.getByRole("link", { name: /12 \/ 12 mois terminés contrôlés/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Reporter sur impots.gouv.fr" })).toHaveCount(0);
    await page.getByLabel(/J’ai vérifié tous les loyers encaissés/).check();
    await page.getByLabel(/Le dossier couvre tous mes revenus fonciers/).check();
    await page.getByRole("button", { name: "Afficher les montants à reporter" }).click();
    const report = page.getByRole("region", { name: "Reporter sur impots.gouv.fr" });
    await expect(report.getByText(/4BA/)).toBeVisible();
    // 9 000 € hors charges, moins 40 € de réparation et 20 € de frais forfaitaires.
    await expect(report.getByText(/8\s?940\s*€/)).toBeVisible();
    const urlPdf = await report.getByRole("link", { name: /Télécharger le détail/ }).getAttribute("href");
    const pdf = await page.request.get(urlPdf!);
    expect(pdf.ok()).toBe(true);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    for (const largeur of [390, 768, 1440]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`annee-locative-${largeur}.png`), fullPage: true });
    }
  } finally {
    // Cette recette utilise exclusivement la copie locale jetable identifiée en tête du test.
    await db.end();
  }
});
