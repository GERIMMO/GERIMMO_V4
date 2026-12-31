import { test, expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { Client } from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { sansSyntheseAlertes, debordementHorizontal } from './aides';
const org='3c1d1e95-3570-400b-8012-44530be145b1';
async function login(p:Page,email:string){await sansSyntheseAlertes(p);await p.goto('/connexion');await p.locator('#email').fill(email);await p.locator('#mot-de-passe').fill('Gerimmo-Demo-2026');await p.getByRole('button',{name:'Se connecter',exact:true}).click();await p.waitForURL(/\/(espaces|espace|agence|locataire)(\/|$)/);}
async function captures(page: Page, nom: string, fichier: (nom: string) => string) {
 const formatInitial = page.viewportSize();
 for (const width of [390, 768, 1440]) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
  expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: fichier(`${nom}-${width}.png`), fullPage: true, animations: 'disabled' });
 }
 if (formatInitial) await page.setViewportSize(formatInitial);
}
test('invitation locale : refus, expiration, attente du bail, occupation et départ',async({browser},info)=>{
 const url=process.env.SUPALOCAL_DB;test.skip(!url||!/^postgres(?:ql)?:\/\/[^@]*@127\.0\.0\.1:[0-9]{1,5}\/gerimmo_ci_[a-z_]+_api$/.test(url),'Base API fictive locale seulement');
 const db=new Client({connectionString:url});await db.connect();
 const target=randomUUID(),person=randomUUID(),email=`test-invitation-${target}@example.invalid`;
 const owner=await browser.newContext({...info.project.use});const tenant=await browser.newContext({...info.project.use});owner.setDefaultTimeout(15000);tenant.setDefaultTimeout(15000);let p=await owner.newPage();let t=await tenant.newPage();
 try{
  await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',$1,'authenticated','authenticated',$2,extensions.crypt('Gerimmo-Demo-2026',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','','')`,[target,email]);
  await db.query("insert into persons(id,organization_id,nom,prenom,email) values($1,$2,'TEST Invitation','Camille',$3)",[person,org,email]);
  await login(p,'proprietaire@example.com');await p.goto(`/espace/${org}/personnes/${person}#acces-locataire`);
  let card=p.locator('#acces-locataire');await card.getByRole('button',{name:'Inviter comme locataire',exact:true}).click();
  await expect.poll(async()=>(await db.query("select envoye_le from invitations_locataires where person_id=$1 and etat='en_attente' and expire_le>now()",[person])).rows[0]?.envoye_le).toBeTruthy();
  await expect(card.getByText(/^En attente de Camille TEST Invitation depuis le /)).toBeVisible();
  await expect(card.getByRole('button',{name:'Renvoyer l’invitation'})).toBeVisible();
  expect((await db.query('select account_id from persons where id=$1',[person])).rows[0].account_id).toBeNull();
  expect((await db.query('select * from memberships where account_id=$1 and organization_id=$2',[target,org])).rows).toHaveLength(0);
  const latest=async()=>(await db.query("select id from invitations_locataires where person_id=$1 and etat='en_attente' and expire_le>now()",[person])).rows[0].id as string;
  let id=await latest();
  await captures(p, 'invitation-proprietaire', (nom) => info.outputPath(nom));
  const boite = 'http://127.0.0.1:25520';
  const courriels = await (await p.request.get(`${boite}/messages`)).json() as {to:string[];html:string}[];
  expect(courriels.find((message) => message.to.includes(email))?.html).toContain(id);
  console.log('ETAPE connexion locataire');await login(t,email);await expect(t.getByRole('heading',{name:'Vos invitations'})).toBeVisible();await t.getByRole('link').filter({hasText:'Invitation locataire à accepter ou refuser'}).click();
  await expect(t.getByRole('button',{name:'Accepter l’invitation',exact:true})).toBeVisible();expect(await debordementHorizontal(t)).toBeLessThanOrEqual(1);
  await t.screenshot({path:info.outputPath('invitation-locataire.png'),fullPage:true});
  await t.getByRole('button',{name:'Refuser',exact:true}).click();await expect.poll(async()=>(await db.query('select etat from invitations_locataires where id=$1',[id])).rows[0].etat).toBe('refusee');await expect(t.getByRole('button',{name:'Accepter l’invitation'})).toHaveCount(0);
  console.log('ETAPE refus confirmé');t=await tenant.newPage();await t.goto(`/invitations/${id}`);await expect(t.getByRole('button',{name:'Accepter l’invitation'})).toHaveCount(0);
  console.log('ETAPE relecture propriétaire');p=await owner.newPage();await sansSyntheseAlertes(p);await p.goto(`/espace/${org}/personnes/${person}#acces-locataire`);card=p.locator("#acces-locataire");await card.getByRole('button',{name:'Envoyer une nouvelle invitation'}).click();await expect.poll(async()=>(await db.query("select envoye_le from invitations_locataires where person_id=$1 and etat='en_attente' and expire_le>now()",[person])).rows[0]?.envoye_le).toBeTruthy();id=await latest();
  await db.query("update invitations_locataires set expire_le=now()-interval '1 second' where id=$1",[id]);
  await t.goto(`/invitations/${id}`);await expect(t.getByText('Expirée',{exact:true})).toBeVisible();await expect(t.getByRole('button',{name:'Accepter l’invitation'})).toHaveCount(0);
  console.log('ETAPE relecture propriétaire');p=await owner.newPage();await sansSyntheseAlertes(p);await p.goto(`/espace/${org}/personnes/${person}#acces-locataire`);card=p.locator("#acces-locataire");await expect(card.getByText('Expirée',{exact:true})).toBeVisible();await card.getByRole('button',{name:'Envoyer une nouvelle invitation'}).click();await expect.poll(async()=>(await db.query("select envoye_le from invitations_locataires where person_id=$1 and etat='en_attente' and expire_le>now()",[person])).rows[0]?.envoye_le).toBeTruthy();id=await latest();
  await t.goto(`/invitations/${id}`);await t.getByRole('button',{name:'Accepter l’invitation',exact:true}).click();await t.waitForURL(`/locataire/${org}`);
  await expect(t.getByRole('heading',{name:'Votre bail n’est pas encore actif',level:1})).toBeVisible();
  await expect(t.getByText('Vérification du dossier.', { exact: true })).toBeVisible();
  await expect(t.getByText('Activation de votre espace.', { exact: true })).toBeVisible();
  expect((await db.query('select account_id from persons where id=$1',[person])).rows[0].account_id).toBe(target);
  console.log('ETAPE relecture propriétaire');p=await owner.newPage();await sansSyntheseAlertes(p);await p.goto(`/espace/${org}/personnes/${person}#acces-locataire`);card=p.locator("#acces-locataire");await expect(card.getByText(/Compte locataire actif/)).toBeVisible();await card.getByText('Historique des invitations',{exact:true}).click();await expect(card.locator('li')).toHaveCount(3);
  await p.screenshot({path:info.outputPath('invitation-acceptee-historique.png'),fullPage:true});
  await captures(t, 'attente-bail', (nom) => info.outputPath(nom));

  // Le bail, le terme et l'état des lieux sont des données fictives du même dossier.
  const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'Immeuble Invitation','immeuble','12 rue fictive','45000','Orléans',false) returning id", [org])).rows[0].id;
  await db.query("begin");
  const titulaire = (await db.query("insert into persons(organization_id,nom) values($1,'Locataire principal fictif') returning id", [org])).rows[0].id;
  const lot = (await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Appartement fictif','loue') returning id", [org,bien])).rows[0].id;
  const bail = (await db.query("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges) values($1,$2,$3,'colocation','actif',current_date-90,600,40) returning id", [org,lot,titulaire])).rows[0].id;
  await db.query("insert into bail_personnes(organization_id,bail_id,person_id,role) values($1,$2,$3,'colocataire')", [org,bail,person]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    select $1,$2,(date_trunc('month',aujourdhui_paris()) - v.mois * interval '1 month')::date,
           aujourdhui_paris()-v.jours,600,40,640
    from (values (2,60),(1,20)) as v(mois,jours) on conflict do nothing`, [org,bail]);
  await db.query("insert into pieces_demandees(organization_id,person_id,type,libelle) values($1,$2,'justificatif','Justificatif fictif')", [org,person]);
  await db.query("commit");
  await t.reload();
  await expect(t.getByRole('heading',{name:'À faire en priorité'})).toHaveCount(1);
  await expect(t.getByRole('link',{name:'Urgence',exact:true})).toBeVisible();
  await captures(t, 'accueil-actif', (nom) => info.outputPath(nom));
  await t.goto(`/locataire/${org}/contact`);
  await expect(t.getByRole('button',{name:'Envoyer le message'})).toBeVisible();
  await captures(t, 'contact-actif', (nom) => info.outputPath(nom));

  await db.query(`update bail_personnes set date_depart=aujourdhui_paris()-70,
    date_solidarite_fin=(date_trunc('month',aujourdhui_paris()) - interval '1 month 1 day')::date
    where bail_id=$1 and person_id=$2`, [bail,person]);
  await t.goto(`/locataire/${org}`);
  await expect(t.getByRole('heading',{name:'Vous avez quitté ce logement'})).toBeVisible();
  await expect.soft(t.getByText('Loyers et charges restant dus (montant indicatif)',{exact:true})).toBeVisible({timeout:3000});
  await expect.soft(t.getByText(/640,00\s*€/)).toBeVisible({timeout:3000});
  await expect.soft(t.getByText(/1\s*280,00\s*€/)).toHaveCount(0,{timeout:3000});
  await expect.soft(t.getByRole('link',{name:'Urgence',exact:true})).toHaveCount(0,{timeout:3000});
  await expect.soft(t.locator('nav a[href$="/documents"] .loc-badge')).toHaveCount(0,{timeout:3000});
  await expect(t.getByRole('link',{name:'Mes paiements',exact:true})).toHaveAttribute('href', `/locataire/${org}/loyers`);
  await captures(t, 'accueil-colocataire-parti', (nom) => info.outputPath(nom));
  await t.getByRole('link',{name:'Mes paiements',exact:true}).click();
  await expect(t.getByText('Échéance postérieure à la fin de solidarité enregistrée — à vérifier',{exact:true})).toBeVisible();
  const carteSolde = t.locator('.loc-carte').filter({has:t.getByRole('heading',{name:'Loyer restant à régler'})});
  await expect(carteSolde).toContainText(/640,00\s*€/);
  await expect(t.getByText(/votre échéancier apparaîtra ici/)).toHaveCount(0);
  await expect(t.getByRole('button',{name:'Demander un plan de paiement'})).toHaveCount(0);
  await captures(t, 'paiements-colocataire-parti', (nom) => info.outputPath(nom));
  await t.goto(`/locataire/${org}/contact`);
  await expect(t.getByRole('button',{name:'Envoyer le message'})).toHaveCount(0);

  await captures(t, 'contact-colocataire-parti', (nom) => info.outputPath(nom));
  await t.goto(`/locataire/${org}/documents`);
  await expect(t.getByRole('tab',{name:'À transmettre'})).toHaveCount(0);

  const urlStockage = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  expect(urlStockage).toMatch(/^http:\/\/(127\.0\.0\.1|localhost):[0-9]{1,5}$/);
  const stockage = createClient(urlStockage, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const pagePdf = await owner.newPage();
  await pagePdf.setContent('<h1>État des lieux de sortie fictif</h1><p>Appartement du dossier de test.</p>');
  const pdf = await pagePdf.pdf();
  await pagePdf.close();
  const cheminPdf = `${org}/edl-${bail}.pdf`;
  expect((await stockage.storage.from('documents').upload(cheminPdf,pdf,{contentType:'application/pdf'})).error).toBeNull();

  const gestionnaire = (await db.query("select account_id from memberships where organization_id=$1 and role='proprietaire_direct' and status='active' limit 1", [org])).rows[0].account_id;
  await db.query('begin');
  try {
   await db.query("update baux set etat='preavis', date_fin=aujourdhui_paris() where id=$1", [bail]);
   await db.query("update lots set etat=etat_location_du_lot(id) where id=$1", [lot]);
   const edl = (await db.query("insert into etats_des_lieux(organization_id,bail_id,type) values($1,$2,'sortie') returning id", [org,bail])).rows[0].id;
   await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({sub:gestionnaire,role:'authenticated',aal:'aal2'})]);
   await db.query('set local role authenticated');
   await db.query("select generer_grille_edl($1)", [edl]);
   await db.query("update edl_lignes set etat='bon' where edl_id=$1", [edl]);
   await db.query("select signer_edl_avec_preuve($1,'pdf_signe',$2,'application/pdf',$3,$4)", [edl,cheminPdf,pdf.length,createHash('sha256').update(pdf).digest('hex')]);
   await db.query('reset role');
   const quittance = (await db.query("insert into documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte,partage_le) values($1,'quittance','Quittance fictive archivée',$2,'application/pdf',1000,gen_random_uuid()::text,now()) returning id", [org,`${org}/quittance-${bail}.pdf`])).rows[0].id;
   await db.query("insert into document_liens(document_id,organization_id,entite,entite_id) values($1,$2,'personne',$3)", [quittance,org,person]);
   await db.query("insert into restitutions(organization_id,bail_id,date_remise_cles,delai_mois,depot,statut,solde,date_emission) values($1,$2,current_date,1,250,'finalise',250,current_date)", [org,bail]);
   await db.query('commit');
  } catch (erreur) {
   await db.query('rollback');
   throw erreur;
  }

  await t.goto(`/locataire/${org}/logement#etats-des-lieux`);
  await expect(t.getByText(/Vous avez quitté ce logement./)).toBeVisible();
  await t.getByRole('button',{name:'Consulter le PDF signé'}).click();
  const lecteur = t.getByRole('dialog',{name:'État des lieux de sortie'});
  await expect(lecteur.getByRole('status').filter({hasText:'1 page'})).toBeVisible();
  const telecharger = lecteur.getByRole('button',{name:'Télécharger',exact:true});
  await expect(telecharger).toBeEnabled();
  const telechargement = t.waitForEvent('download');
  await telecharger.click();
  const fichier = await (await telechargement).path();
  expect(fichier).not.toBeNull();
  expect(await readFile(fichier!)).toEqual(pdf);
  await t.keyboard.press('Escape');
  await expect(lecteur).toHaveCount(0);
  await captures(t, 'etat-des-lieux-colocataire-parti', (nom) => info.outputPath(nom));

  await db.query('begin');
  await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({sub:gestionnaire,role:'authenticated',aal:'aal2'})]);
  await db.query('set local role authenticated');
  await db.query('select terminer_bail($1)', [bail]);
  await db.query('commit');
  // Le départ individuel a priorité sur la fin du bail. On vérifie aussi la
  // présentation d’une fin de bail sans date de départ individuelle.
  await db.query("update bail_personnes set date_depart=null where bail_id=$1 and person_id=$2", [bail,person]);
  await t.goto(`/locataire/${org}`);
  await expect(t.getByRole('heading',{name:'Votre bail est terminé'})).toBeVisible();
  await expect(t.getByText('Loyers et charges restant dus (montant indicatif)',{exact:true})).toHaveCount(0);
  await expect(t.getByRole('heading',{name:'À faire en priorité'})).toHaveCount(0);
  await expect(t.getByRole('link',{name:/Voir le décompte/})).toBeVisible();
  await captures(t, 'accueil-apres-depart', (nom) => info.outputPath(nom));
  await t.getByRole('link',{name:'Mes états des lieux',exact:true}).click();
  await expect(t.getByText('État des lieux de sortie',{exact:true})).toBeVisible();
  await expect(t.getByText('Vous quittez le logement ?', {exact:true})).toHaveCount(0);
  await captures(t, 'logement-apres-depart', (nom) => info.outputPath(nom));
  await t.goto(`/locataire/${org}/documents`);
  await expect(t.getByRole('heading',{name:'Documents disponibles'})).toBeVisible();
  await expect(t.getByText('État des lieux signé par les parties',{exact:true})).toBeVisible();
  await expect(t.getByText('Quittance fictive archivée',{exact:true})).toBeVisible();
  await expect(t.getByRole('tab',{name:'À transmettre'})).toHaveCount(0);
  await captures(t, 'documents-apres-depart', (nom) => info.outputPath(nom));
  await t.goto(`/locataire/${org}/contact`);
  await expect(t.getByRole('button',{name:'Envoyer le message'})).toHaveCount(0);

  // Le même compte prépare un nouveau bail dans l'espace du même bailleur.
  await db.query("update bail_personnes set date_depart=aujourdhui_paris()-70 where bail_id=$1 and person_id=$2", [bail,person]);
  await db.query("update memberships set status='active' where account_id=$1 and organization_id=$2 and role='locataire'", [target,org]);
  const lotSuivant = (await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Logement suivant fictif','disponible') returning id", [org,bien])).rows[0].id;
  const bailSuivant = (await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges)
    values($1,$2,$3,'nu','brouillon',aujourdhui_paris()+15,450,50) returning id`, [org,lotSuivant,person])).rows[0].id;
  await t.goto(`/locataire/${org}`);
  await expect(t.getByRole('heading',{name:'Votre bail n’est pas encore actif'})).toBeVisible();
  await captures(t, 'attente-nouveau-bail-apres-depart', (nom) => info.outputPath(nom));
  await t.goto(`/locataire/${org}/documents`);
  await expect(t.getByRole('tab',{name:'À transmettre'})).toBeVisible();
  await t.goto(`/locataire/${org}/contact`);
  await expect(t.getByRole('button',{name:'Envoyer le message'})).toBeVisible();
  await t.goto(`/locataire/${org}/logement#etats-des-lieux`);
  await expect(t.getByRole('button',{name:'Consulter le PDF signé'})).toBeVisible();
  await t.goto(`/locataire/${org}/loyers`);
  await expect(t.getByRole('heading',{name:/dépôt de garantie/i})).toBeVisible();

  // Un dossier sorti et un bail actif coexistent. Les trois écrans doivent
  // exclure les 640 € postérieurs à la solidarité et les lignes au décompte.
  await db.query('begin');
  const ancienLot = (await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Ancien logement fictif','loue') returning id", [org,bien])).rows[0].id;
  const ancienBail = (await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges)
    values($1,$2,$3,'colocation','actif',aujourdhui_paris()-180,600,40) returning id`, [org,ancienLot,titulaire])).rows[0].id;
  await db.query(`insert into bail_personnes(organization_id,bail_id,person_id,role,date_depart,date_solidarite_fin)
    values($1,$2,$3,'colocataire',aujourdhui_paris()-100,(date_trunc('month',aujourdhui_paris())-interval '1 month 1 day')::date)`, [org,ancienBail,person]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    select $1,$2,(date_trunc('month',aujourdhui_paris())-n*interval '1 month')::date,aujourdhui_paris()-n,600,40,640
    from generate_series(1,3) n`, [org,ancienBail]);
  await db.query("update baux set etat='actif',date_debut=aujourdhui_paris()-30 where id=$1", [bailSuivant]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    values($1,$2,date_trunc('month',aujourdhui_paris())::date,aujourdhui_paris()-1,450,50,500),
          ($1,$2,(date_trunc('month',aujourdhui_paris())+interval '1 month')::date,aujourdhui_paris()+15,600,40,640)`, [org,bailSuivant]);
  await db.query("update lots set etat=etat_location_du_lot(id) where id=$1", [lotSuivant]);
  await db.query('commit');
  const total = /1\s*780,00\s*€/;
  const montantNonBorne = /2\s*420,00\s*€/;
  await t.goto(`/locataire/${org}`);
  await expect(t.getByText(total).first()).toBeVisible();
  await expect(t.getByText(montantNonBorne)).toHaveCount(0);
  await captures(t, 'solde-accueil-deux-baux', (nom) => info.outputPath(nom));
  await t.goto(`/locataire/${org}/loyers`);
  await expect(t.getByText(total).first()).toBeVisible();
  await expect(t.getByText(montantNonBorne)).toHaveCount(0);
  const planActuel = t.locator('#plan-apurement');
  await expect(planActuel).toContainText(/Il reste 500,00\s*€ à régler/);
  await expect(planActuel).not.toContainText(total);
  await planActuel.getByRole('button',{name:'Demander un plan de paiement'}).click();
  await expect(planActuel.getByRole('button',{name:'Envoyer la demande'})).toBeVisible();
  await captures(t, 'solde-paiements-deux-baux', (nom) => info.outputPath(nom));
  await t.goto(`/locataire/${org}/logement`);
  await t.getByRole('button',{name:/Tout mon logement/}).click();
  const loyers = t.getByRole('dialog');
  await expect.soft(loyers.getByRole('heading',{name:'Logement suivant fictif',exact:true})).toBeVisible({timeout:3000});
  await t.getByRole('tab',{name:'Mes loyers'}).click();
  await expect(loyers.getByText(/1\s*780,00\s*€\s+restent dus sur 3 termes/)).toBeVisible();
  await expect(loyers.getByRole('region',{name:'Impayé à traiter'})).toContainText(total);
  await expect(loyers.getByText(/1\s*920,00\s*€/)).toHaveCount(0);
  await expect(loyers.getByText(montantNonBorne)).toHaveCount(0);
  await captures(t, 'solde-logement-deux-baux', (nom) => info.outputPath(nom));

  // Deux anciens loyers réglés, puis un troisième qui chevauche la fin.
  // Le bail occupé est soldé pour toutes ses échéances déjà arrivées.
  await db.query(`update bail_personnes set date_solidarite_fin=(date_trunc('month',aujourdhui_paris())-interval '1 month')::date+14
    where bail_id=$1 and person_id=$2`, [ancienBail,person]);
  await db.query(`insert into encaissements(organization_id,bail_id,montant,date_paiement)
    values($1,$2,1280,aujourdhui_paris()),($1,$3,500,aujourdhui_paris())`, [org,ancienBail,bailSuivant]);
  await t.goto(`/locataire/${org}/loyers`);
  await expect(t.getByText(/640,00\s*€ à vérifier pour les périodes/)).toBeVisible();
  await expect(t.getByText(/Tous vos loyers sont à jour/)).toHaveCount(0);
  await expect(t.getByRole('link',{name:'Attestation de bon paiement'})).toHaveCount(0);
  await expect(t.getByRole('button',{name:'Demander un plan de paiement'})).toHaveCount(0);
  await captures(t, 'paiements-solidarite-a-verifier', (nom) => info.outputPath(nom));
  await t.goto(`/attestation-loyer/${org}`);
  await expect(t.getByText(/Attestation indisponible/)).toBeVisible();
  await expect(t.getByText(/est à jour du paiement/)).toHaveCount(0);
  await captures(t, 'attestation-solidarite-a-verifier', (nom) => info.outputPath(nom));

  await db.query(`update bail_personnes set date_solidarite_fin=(date_trunc('month',aujourdhui_paris())-interval '1 month 1 day')::date
    where bail_id=$1 and person_id=$2`, [ancienBail,person]);
  await t.goto(`/locataire/${org}/loyers`);
  await expect(t.getByRole('link',{name:'Attestation de bon paiement'})).toBeVisible();
  await db.query(`insert into encaissements(organization_id,bail_id,montant,date_paiement)
    values($1,$2,300,aujourdhui_paris())`, [org,bailSuivant]);
  await t.goto(`/locataire/${org}/logement`);
  await t.getByRole('button',{name:/Tout mon logement/}).click();
  await expect(loyers.getByText('Aucun impayé échu')).toBeVisible();
  await t.getByRole('tab',{name:'Mes loyers'}).click();
  await expect(loyers.getByText(/340,00\s*€ restent dus sur 1 terme/)).toBeVisible();
  await expect(loyers.getByRole('region',{name:'Impayé à traiter'})).toHaveCount(0);
  await captures(t, 'logement-terme-partiel-a-echoir', (nom) => info.outputPath(nom));
 }finally{
  await owner.close();await tenant.close();
  await db.end();
 }
});
