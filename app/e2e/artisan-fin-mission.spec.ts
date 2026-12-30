import { auditerDossierProprietaire } from "./local/audit-dossier-proprietaire";
import { repereFictif } from "./local/repere-fictif";
import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { Client } from 'pg';
import { randomInt, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { sansSyntheseAlertes, debordementHorizontal } from './aides';
import { locationIntervention } from "./local/location-intervention";
import { preparerEtPlanifierFuite } from "./local/fuite-trois-acteurs";
import { pdfFictif } from './pdf-fictif';

async function capturer(page: Page, info: TestInfo, nom: string, dossier?: string) {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("Le parcours de recette doit définir un format d’écran.");
  try {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      await expect(page.getByText("Chargement de la page…", { exact: true }).filter({ visible: true })).toHaveCount(0);
      expect(await debordementHorizontal(page)).toBe(0);
      const fichier = `${nom}-${width}.png`;
      await page.screenshot({ animations: "disabled", path: dossier ? `${dossier}/${fichier}` : info.outputPath(fichier), fullPage: true });
    }
  } finally {
    await page.setViewportSize(viewport);
  }
}

test.use({ storageState: 'e2e/.auth/artisan.json' });
for (const mode of ['depot', 'creation', 'sci'] as const) test(`incident et intervention : facture (${mode}) et clôture par le propriétaire quand applicable`, async ({page,browser},info)=>{
 test.setTimeout(180000);
 const cible=process.env.SUPALOCAL_DB;
 test.skip(!cible||!/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):\d{1,5}\/gerimmo_ci_[a-z_]+_api$/.test(cible),'Base API fictive locale requise');
 const db=new Client({connectionString:cible});await db.connect();
 let sessionLocataire: Awaited<ReturnType<ReturnType<typeof page.context>['storageState']>> | undefined;
 let incident=randomUUID() as string,mission=randomUUID() as string;
 const montantFacture = mode === "sci" ? 150 : 100;
 const montantAffiche = `${montantFacture},00`;
 const annee = new Date().getFullYear(), rangFacture = randomInt(100000, 999999);
 const numero=`FA-${annee}-${rangFacture}`;
 const bilan="Joint du siphon remplacé. Essai d’écoulement effectué, aucune fuite constatée.";
 const preuve:Record<string,unknown>={mission,statut:'en cours',fixture:'Mission acceptée sans devis ; tous les gestes suivants sont faits dans le navigateur'};
 const gestion=await browser.newContext({storageState:mode==='depot'?'e2e/.auth/admin.json':'e2e/.auth/proprietaire.json'});
 try {
  const {rows:[a]}=await db.query("select a.id from artisans a join auth.users u on u.id=a.account_id where u.email='artisan.alpha@example.com'");
  const {rows:[existant]}=await db.query("select i.organization_id,i.lot_id from incidents i join organizations o on o.id=i.organization_id where o.name='Agence Alpha' and i.id in (select incident_id from incident_interventions where artisan_id=$1) order by i.id limit 1",[a.id]);
  const lot=mode==='depot'?existant:await locationIntervention(db,a.id,mode==='sci');
  if (mode !== 'depot') {
    const dossier = await preparerEtPlanifierFuite(db, browser, page, lot.organization_id, a.id, lot, async ({ evenement, destinataire }) => {
      if (evenement !== "devis_recu") return;
      await destinataire.reload();
      const action = destinataire.getByRole("region", { name: "Ce qu’il vous reste à faire" });
      const examiner = action.getByRole("link", { name: "Examiner les devis reçus", exact: true });
      await expect(examiner).toBeVisible();
      await expect(action).toContainText(/Devis reçu · 100,00\s*€ TTC/);
      await expect(action).toContainText("Responsable : Vous");
      await expect(action).toContainText("Valable jusqu’au");
      if (mode === "sci") await capturer(destinataire, info, "prochaine-action-devis-recu");
      await examiner.click();
      await expect(destinataire.getByRole("link", { name: "Devis et facture", exact: true })).toHaveAttribute("aria-current", "page");
      await expect(destinataire.locator("#devis-recus").getByRole("button", { name: "Retenir ce devis" })).toBeVisible();
    }, async ({ locataire, incident, mission }) => {
      const demande = locataire.locator("#demande-" + incident);
      await expect(demande).toContainText("À vous : répondre aux propositions de rendez-vous");
      await expect(demande.getByRole("button", { name: "Confirmer ce rendez-vous" })).toHaveCount(1);
      await capturer(locataire, info, "choix-rendez-vous-locataire");
      await page.goto("/artisan/agenda");
      await expect(page.locator(`section[id^="jour-"] a[href="/artisan/missions/${mission}"]`).filter({ hasText: "proposée au locataire, à garder libre" })).toHaveCount(3);
      await capturer(page, info, "agenda-artisan");
      await page.getByRole("link", { name: "À organiser", exact: true }).click();
      await expect(page.getByRole("link", { name: "À organiser", exact: true })).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("heading", { name: /Sans rendez-vous/ })).toBeVisible();
      if (mode === "sci") await capturer(page, info, "agenda-a-organiser");
    });
    incident=dossier.incidentId; mission=dossier.mission; sessionLocataire=dossier.sessionLocataire;
    Object.assign(preuve,{incident,mission,organisation:lot.organization_id,fiche:`/espace/${lot.organization_id}/incidents/${incident}`,
      fixture:'Déclaration avec photo et choix du créneau en navigateur ; accord sur le devis dans le portail de gestion ; qualification, préparation du devis et décision depuis les portails.'});
  } else {
  await db.query("insert into incidents(id,organization_id,lot_id,numero,canal,categorie,description,etat,imputation,imputation_justification) values($1,$2,$3,$4,'agence','plomberie_canalisation','ESSAI fin de mission fictive','affecte','proprietaire','ESSAI : réparation fictive à la charge du propriétaire')",[incident,lot.organization_id,lot.lot_id,numero]);
  await db.query("insert into incident_interventions(id,organization_id,incident_id,artisan_id,nature_travaux,statut,acceptee_le) values($1,$2,$3,$4,'entretien_courant','acceptee',now())",[mission,lot.organization_id,incident,a.id]);
  }
  await sansSyntheseAlertes(page);
  await page.goto(`/artisan/missions/${mission}/compte-rendu/bilan`);
  await expect(page).toHaveURL(url => url.pathname === `/artisan/missions/${mission}` && url.searchParams.get('raison') === 'demarrer');
  await expect(page.getByText("À vous :", { exact: true })).toBeVisible();
  if (mode === "sci") await capturer(page, info, "mission-artisan");
  await page.getByRole('button',{name:"Je démarre l’intervention",exact:true}).click();
  await expect.poll(async()=>(await db.query('select statut from incident_interventions where id=$1',[mission])).rows[0].statut).toBe('en_cours');
  await page.goto(`/artisan/missions/${mission}/compte-rendu/bilan`);
  await expect(page).toHaveURL(url => url.pathname === `/artisan/missions/${mission}/compte-rendu` && url.searchParams.get('raison') === 'photo');
  // Vraie image décodable, propre à cette mission (pas un PNG tronqué ou altéré).
  await page.waitForLoadState('networkidle'); // Les champs SSR précèdent leur gestionnaire onChange.
  const photo=Buffer.from(await page.evaluate(id=>{
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;
   const ctx=canvas.getContext('2d')!;ctx.fillStyle='#e3edf0';ctx.fillRect(0,0,320,180);
   ctx.fillStyle='#17324f';ctx.font='16px sans-serif';ctx.fillText('ESSAI — travail réalisé',16,50);ctx.font='10px sans-serif';ctx.fillText(id,16,90);
   return canvas.toDataURL('image/png').split(',')[1];
  },mission),'base64');
  await page.locator('form').filter({has:page.locator('[name="moment"][value="apres"]')}).locator('input[type=file]').setInputFiles({name:'travail-fictif.png',mimeType:'image/png',buffer:photo});
  await expect(page.getByText('Photo envoyée.',{exact:true})).toBeVisible({timeout:20000});
  await page.getByRole('link',{name:'Continuer — le bilan',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Le bilan',exact:true})).toBeVisible();
  if (mode === "sci") {
    const titreAvenant = "Remplacement du siphon en plus du joint";
    const volet = page.locator("details").filter({ has: page.locator("summary").filter({ hasText: "Le coût dépasse le devis accepté ?" }) });
    await volet.locator("summary").click();
    await volet.getByLabel("Ligne 1 : prestation").fill(titreAvenant);
    await volet.getByLabel("Ligne 1 : prix unitaire HT").fill("150");
    await volet.getByLabel("Pourquoi le montant change").fill("Le siphon fissuré doit aussi être remplacé.");
    await volet.getByRole("button", { name: "Demander l’accord" }).click();
    const lireAvenant = async () => (await db.query(
      "select statut from devis_avenants where intervention_id=$1 and nouveau_montant_cents=15000", [mission],
    )).rows[0]?.statut;
    await expect.poll(lireAvenant).toBe("a_decider");
    const decision = await gestion.newPage();
    try {
      await sansSyntheseAlertes(decision);
      await decision.goto(`/espace/${lot.organization_id}/incidents/${incident}`);
      await decision.getByRole("button", { name: /Accepter l.avenant/ }).click();
      await expect.poll(lireAvenant).toBe("accepte");
    } finally { await decision.close(); }
    await page.reload();
  }
  await page.getByLabel('Ce que vous avez fait',{exact:true}).fill(bilan);
  const confirmation = page.getByRole("group", { name: "L’intervention a eu lieu avant le créneau prévu ?" });
  if (mode === "depot") {
    await expect(confirmation).toHaveCount(0);
  } else {
    const oui = confirmation.getByRole("checkbox", { name: "Oui, je confirme" });
    await expect(oui).not.toBeChecked();
    await page.getByRole("button", { name: "Terminer l’intervention", exact: true }).click();
    await expect(oui).toBeFocused();
    await expect(page).toHaveURL(url => url.pathname.endsWith("/compte-rendu/bilan"));
    await oui.check();
  }
  await page.getByRole('button',{name:"Terminer l’intervention",exact:true}).click();
  await expect(page).toHaveURL(url => url.pathname === `/artisan/missions/${mission}` && url.searchParams.get('termine') === '1');
  await page.getByRole('link',{name:'Déposer ma facture',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Déposer ma facture',exact:true})).toBeVisible({timeout:60000});
  await page.getByLabel('Numéro de la facture',{exact:true}).fill(numero);
  if (mode === 'depot') {
    await page.getByLabel('Montant TTC (€)',{exact:true}).fill('100,00');
    await page.getByLabel('Votre facture',{exact:true}).setInputFiles({name:'facture-fictive.pdf',mimeType:'application/pdf',buffer:pdfFictif()});
  } else {
    await page.getByLabel(mode === 'sci' ? 'Créer une facture pour une SCI' : 'Créer une facture de travaux pour un particulier').check();
    await expect(page.getByLabel('Ligne 1 : prestation')).toHaveValue(mode === "sci" ? "Remplacement du siphon en plus du joint" : "Réparation du joint de l’évier");
    await expect(page.getByLabel('Ligne 1 : prix unitaire HT')).toHaveValue(montantAffiche);
    await expect(page.getByLabel('Ligne 1 : TVA')).toHaveValue('0');
    const prix = page.getByLabel('Ligne 1 : prix unitaire HT');
    if (mode === "sci") {
      await expect(page.getByText(/Écart avec l’avenant accepté : 0,00/)).toBeVisible();
      await prix.fill('100');
      await expect(page.getByText(/Écart avec l’avenant accepté : -50,00/)).toBeVisible();
    } else {
      await prix.fill('110');
      await expect(page.getByText(/Écart avec le devis retenu : \+10,00/)).toBeVisible();
      await prix.fill('95');
      await expect(page.getByText(/Écart avec le devis retenu : -5,00/)).toBeVisible();
      await prix.fill('100');
      await expect(page.getByText(/Écart avec le devis retenu : 0,00/)).toBeVisible();
    }
    await page.getByLabel('Adresse de votre entreprise').fill('8 rue des Tilleuls, 75012 Paris');
    if (mode === 'sci') {
      await page.getByLabel('SIREN de la SCI cliente').fill('123456789');
      await page.getByLabel('Conditions d’escompte pour paiement anticipé').fill('Aucun escompte.');
      await page.getByLabel('Pénalités de retard et indemnité de recouvrement applicables').fill('Conditions de règlement convenues dans le devis fictif.');
    } else {
      await page.getByLabel('Nom du propriétaire à facturer').fill('Camille Fictive');
      await page.getByLabel('Adresse de facturation du propriétaire').fill('4 rue du Test, 75012 Paris');
    }
    await page.getByLabel('Adresse des travaux').fill('1 rue du Test, 75012 Paris');
    await page.getByLabel('Date de réalisation des travaux').fill('2026-01-01');
    await page.getByLabel('Date limite de règlement').fill('2099-12-31');
    await page.getByLabel('Conditions de règlement').fill('Par virement fictif.');
    await page.getByLabel(/Mentions de votre entreprise et de TVA/).fill('Entreprise individuelle. TVA non applicable, art. 293 B du CGI.');
    if (mode === "creation") await page.getByLabel('Ligne 1 : prestation').fill('Remplacement du joint et contrôle');
    await page.getByLabel('Ligne 1 : prix unitaire HT').fill(String(montantFacture));
    await page.getByLabel('Ligne 1 : TVA').selectOption('0');
    await page.getByLabel('Je confirme le destinataire', {exact:false}).check();
  }
  await capturer(page, info, "facture-avant-depot");
  expect(await debordementHorizontal(page)).toBe(0);
  await page.getByRole('button',{name:mode === 'depot' ? 'Déposer ma facture' : 'Créer et transmettre ma facture',exact:true}).click();
  await expect(page).toHaveURL(/\/artisan\/facturation\?facture=[0-9a-f-]{36}/);
  const {rows:[f]}=await db.query('select id,document_id,montant_ttc_cents from intervention_factures where intervention_id=$1',[mission]);
  expect(f.montant_ttc_cents).toBe(String(montantFacture * 100));
  if (mode === "sci") {
    const totaux = page.getByRole("region", { name: "Suivi des factures Thira" });
    await expect(totaux).toContainText("À recevoir");
    await expect(totaux).toContainText("En attente de validation");
    await expect(totaux).toContainText("Annoncé réglé par vos clients, à vérifier");
    await expect(page.locator(`[data-facture="${f.id}"]`)).toContainText("En attente de validation");
    await capturer(page, info, "facturation-artisan");
  }
  expect((await db.query('select travaux_realises from intervention_comptes_rendus where intervention_id=$1',[mission])).rows[0].travaux_realises).toBe(bilan);
  const {rows:[p]}=await db.query("select document_id from intervention_photos where intervention_id=$1 and moment='apres'",[mission]);expect(p.document_id).toBeTruthy();
  if (mode === "creation") {
    const lecture = await gestion.newPage();
    await sansSyntheseAlertes(lecture);
    await auditerDossierProprietaire(db, lecture, lot.organization_id, incident);
    await lecture.close();
  }
  const gerant=await gestion.newPage();await sansSyntheseAlertes(gerant);
  const dossierIncident = `/${mode === "depot" ? "agence" : "espace"}/${lot.organization_id}/incidents?sel=${incident}`;
  await gerant.goto(dossierIncident);
  if (mode !== 'depot') await gerant.getByRole('link', {name:'Devis et facture',exact:true}).click();
  await expect(gerant.getByText("Prochaine action :", { exact: true })).toHaveCount(0);
  await expect(gerant.getByRole("region", { name: "Ce qu’il vous reste à faire" })).toHaveCount(mode === "depot" ? 0 : 1);
  await expect(gerant.getByRole('heading',{name:`Facture n° ${rangFacture} de ${annee} (série FA) — ${montantAffiche} € TTC`,exact:true})).toBeVisible();
  if (mode !== 'depot') await gerant.getByRole('link', {name:'Suivi',exact:true}).click();
  await expect(gerant.getByText(`« ${bilan} »`,{exact:true})).toBeVisible();
  if (mode !== 'depot') await gerant.getByRole('link', {name:'Devis et facture',exact:true}).click();
  const urlDossier = gerant.url();
  const consulter = gerant.getByRole('button', { name: 'Consulter la facture avant de décider', exact: true });
  await consulter.click();
  const lecteur = gerant.getByRole('dialog', { name: `Facture n° ${rangFacture} de ${annee} (série FA)`, exact: true });
  const pageFacture = lecteur.getByRole('document', { name: /^Page 1 sur / });
  await expect(pageFacture.locator('canvas')).toBeVisible();
  if (mode === 'depot') {
    await expect(pageFacture).toContainText('ESSAI FICTIF SANS ENGAGEMENT');
  } else {
    // PDF.js peut séparer chaque lettre et chaque chiffre du titre espacé.
    await expect.poll(async () => (await pageFacture.textContent())?.replace(/\s/g, '')).toContain(`FACTUREDETRAVAUX${numero}`);
  }
  await expect(lecteur.getByRole('alert')).toHaveCount(0);
  await expect(gerant).toHaveURL(urlDossier);
  await lecteur.getByRole('button', { name: 'Fermer', exact: true }).click();
  expect(await debordementHorizontal(gerant)).toBe(0);
  await capturer(gerant, info, "reception-gestionnaire");
  if (mode !== 'depot') {
    await gerant.getByLabel('Résultat du contrôle de la facture').fill('Intervention réalisée, facture et justificatif vérifiés.');
    await gerant.getByRole('button',{name:'Valider cette facture'}).click();
    await expect.poll(async()=>(await db.query('select validee_le is not null and reglee_le is null ok from intervention_factures where intervention_id=$1',[mission])).rows[0].ok).toBe(true);
    await gerant.getByRole('link', {name:'Suivi',exact:true}).click();
    const cloture=gerant.locator('#cloture');
    await expect(cloture.locator('summary')).toBeVisible();
    if (await cloture.getAttribute('open') === null) await cloture.locator('summary').click();
    await cloture.locator('select[name=motif]').selectOption('resolu');
    await cloture.getByLabel('Ce qui a été fait').fill('Fuite réparée et justificatifs vérifiés.');
    await cloture.getByRole('button',{name:"Clôturer l’incident"}).click();
    await expect.poll(async()=>(await db.query('select etat from incidents where id=$1',[incident])).rows[0].etat).toBe('clos');
    if (mode === "sci") {
      await gerant.goto(`/espace/${lot.organization_id}/incidents`);
      const notes = gerant.locator("details").filter({ has: gerant.locator("summary").filter({ hasText: /interventions? à noter/ }) });
      await expect(notes).toHaveCount(1);
      await expect(notes).not.toHaveAttribute("open", "");
      await notes.locator("summary").click();
      await expect(notes.getByRole("link").first()).toBeVisible();
      await capturer(gerant, info, "m12-interventions-a-noter", "e2e/.audit");
    }
    const locataire=await browser.newContext({storageState:sessionLocataire,viewport:page.viewportSize()});
    try {
      const suivi=await locataire.newPage();
      await sansSyntheseAlertes(suivi);
      await suivi.goto(`/locataire/${lot.organization_id}/demandes`);
      const demande = suivi.locator('#demande-' + incident);
      await expect(demande).toContainText('Prochaine action : Dossier clos');
      await expect(demande.getByRole('button',{name:'Le problème persiste'})).toBeVisible();
      const avis = demande.getByRole("group", {name: "Votre avis sur l’intervention"});
      await avis.locator("label").filter({hasText:/^5$/}).click();
      await avis.getByLabel(/Un mot sur l.intervention/).fill("L’évier ne fuit plus depuis le remplacement du joint.");
      await demande.getByRole("button", {name: "Envoyer mon avis"}).click();
      await expect(demande).toContainText(/votre avis.*enregistré/i);
      if (mode === "sci") await capturer(suivi, info, "avis-locataire-apres-cloture");
    } finally { await locataire.close(); }
    Object.assign(preuve,{incidentClos:true,resolutionConfirmeeParLocataire:true,factureValideeSansReglement:true,locatairePeutSignalerUnePersistance:true});
  }
  preuve.statut='réussi';preuve.demarrage=true;preuve.photoDeposee=true;preuve.compteRenduTransmis=true;preuve.factureDeposee=true;preuve.factureLueParGerant=true;
 } finally {writeFileSync(info.outputPath('preuve-fin-mission.json'),JSON.stringify(preuve,null,2)+'\n');await gestion.close();await db.end();}
 // Données uniquement dans la base CI éphémère, supprimée avec le conteneur.
});

test('devis privé : compléter son identité puis reprendre sans ressaisir ni altérer la version validée',async({page},info)=>{
 test.setTimeout(120000);
 const cible=process.env.SUPALOCAL_DB;
 test.skip(!cible||!/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):\d{1,5}\/gerimmo_ci_[a-z_]+_api$/.test(cible),'Base API fictive locale requise');
 const db=new Client({connectionString:cible});await db.connect();
 try {
  await sansSyntheseAlertes(page);
  const nom=`Atelier fictif ${repereFictif()}`;
  await page.goto('/artisan/clients');
  await page.getByLabel('Nom ou raison sociale',{exact:true}).fill(nom);
  await page.getByLabel('Adresse',{exact:true}).fill('1 rue des Essais, 75012 Paris');
  await page.getByRole('button',{name:'Créer le client',exact:true}).click();await page.waitForURL(/\/artisan\/clients\/[a-f\d-]+$/);
  await page.getByRole('link',{name:'Créer un chantier et son devis',exact:true}).click();
  await page.getByLabel('Titre du chantier',{exact:true}).fill(nom);
  await page.getByLabel('Demande du client',{exact:true}).fill('Joint fictif à remplacer');
  await page.getByRole('button',{name:'Créer le chantier et préparer le devis',exact:true}).click();await page.waitForURL(/\/artisan\/chantiers\/[a-f\d-]+$/);
  const href=new URL(page.url()).pathname,chantier=href.split('/').at(-1)!;
  await page.getByLabel('Libellé',{exact:true}).fill('Joint conservé dans toutes les versions');
  await page.getByLabel('Prix unitaire HT (€)',{exact:true}).fill('85');
  await page.getByRole('button',{name:'Enregistrer le brouillon',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Devis — version 1 · Brouillon',exact:true})).toBeVisible();
  // Reproduit le brouillon historique incomplet sans toucher au profil partagé du seed.
  await db.query("update artisan_devis_externes set entreprise=jsonb_set(entreprise,'{adresse}','\"\"') where chantier_id=$1 and version=1 and statut='brouillon'",[chantier]);
  const {rows:[ancien]}=await db.query('select * from artisan_devis_externes where chantier_id=$1',[chantier]);
  await page.reload();await expect(page.getByText('Adresse absente de cette version',{exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Compléter mes coordonnées',exact:true}).click();
  const adresse=page.getByRole('textbox',{name:'Adresse complète de l’entreprise',exact:true});await expect(adresse).toBeVisible();
  await adresse.fill('25 rue de l’Essai, 75012 Paris');
  await page.getByRole('button',{name:'Enregistrer mes informations de devis',exact:true}).click();
  await expect(page.getByText(/Informations enregistrées pour vos nouveaux devis/)).toBeVisible();
  await page.goto(href);await expect(page.getByText('Adresse absente de cette version',{exact:true})).toBeVisible();
  await page.getByText('Autres actions',{exact:true}).click();
  await page.getByRole('button',{name:'Actualiser mes coordonnées sur le devis',exact:true}).click();
  await page.getByRole('button',{name:'Reprendre avec mes coordonnées à jour',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Devis — version 2 · Brouillon',exact:true})).toBeVisible();
  await expect(page.getByText('25 rue de l’Essai, 75012 Paris',{exact:true})).toBeVisible();
  const {rows:[nouveau]}=await db.query('select * from artisan_devis_externes where chantier_id=$1 and version=2',[chantier]);
  expect(nouveau.lignes).toEqual(ancien.lignes);expect(nouveau.montant_ttc_cents).toBe(ancien.montant_ttc_cents);expect(nouveau.description).toBe(ancien.description);expect(nouveau.valide_jusqu_au).toEqual(ancien.valide_jusqu_au);
  await page.getByRole('button',{name:'Valider cette version et générer le PDF',exact:true}).click();
  await page.locator('summary').filter({hasText:'Devis et justificatifs · version 2 · Validé'}).click();
  await expect(page.getByRole('heading',{name:'Devis — version 2 · Validé',exact:true})).toBeVisible({timeout:60000});
  await expect(page.getByRole('button',{name:'Reprendre avec mes coordonnées à jour',exact:true})).toHaveCount(0);
  const {rows:[valide]}=await db.query('select entreprise,pdf_id from artisan_devis_externes where id=$1',[nouveau.id]);
  expect(valide.entreprise.adresse).toBe('25 rue de l’Essai, 75012 Paris');expect(valide.pdf_id).toBeTruthy();
  const reponse=await page.request.get((await page.getByRole('link',{name:'Télécharger le PDF validé',exact:true}).getAttribute('href'))!);expect(reponse.status()).toBe(200);
  await page.reload();
  await page.locator('summary').filter({hasText:'Devis et justificatifs · version 2 · Validé'}).click();
  await expect(page.getByRole('heading',{name:'Devis — version 2 · Validé',exact:true})).toBeVisible({timeout:60000});
  expect((await db.query('select entreprise,pdf_id from artisan_devis_externes where id=$1',[nouveau.id])).rows[0]).toEqual(valide);
  expect((await db.query('select entreprise from artisan_devis_externes where id=$1',[ancien.id])).rows[0].entreprise.adresse).toBe('');
  expect(await debordementHorizontal(page)).toBe(0);await page.screenshot({path:info.outputPath('devis-repris-valide.png'),fullPage:true});
 } finally {await db.end();}
});
