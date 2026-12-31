import { connecterSupervision } from "./session-supervision";
import {test,expect} from '@playwright/test';
import {sansSyntheseAlertes,entrerDansEspace} from './aides';

test.describe('Tour du matin de la supervision',()=>{
 test.beforeEach(async ({ page }) => { await connecterSupervision(page); });
 test.use({storageState:'e2e/.auth/superadmin.json'});
 test.beforeEach(async({page})=>{await sansSyntheseAlertes(page);});
 test('arrive sur le bureau de direction et retrouve les destinations dans le menu mobile',async({page})=>{
  await page.goto('/espaces');await expect(page).toHaveURL(/\/admin\/brief/);
  await expect(page.getByRole('heading',{name:'Aujourd’hui',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Menu supervision',exact:true}).click();
  // Chaque rubrique est directement accessible ; ses pages secondaires restent à portée de main.
  const menu=page.getByRole('navigation',{name:'Navigation de la supervision'});
  await menu.locator('summary').filter({hasText:'Croissance'}).click();
  await menu.getByRole('link',{name:/^Développement commercial/}).click();
  await expect(page.getByRole('button',{name:'Menu supervision',exact:true})).toHaveAttribute('aria-expanded','false');
  const onglets=page.getByRole('navigation',{name:'Pages de la rubrique Développement commercial'});
  await onglets.getByRole('link',{name:'Demandes de contact',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Demandes de contact',exact:true})).toBeVisible();
  await expect(onglets.getByRole('link',{name:'Demandes de contact',exact:true})).toHaveAttribute('aria-current','page');
  await page.getByRole('button',{name:'Menu supervision',exact:true}).click();
  await expect(menu.getByRole('link',{name:/^Développement commercial/})).toHaveAttribute('aria-current','page');
 });
 test('le menu complet est accessible sur ordinateur sans ouvrir le bouton mobile',async({page})=>{
  await page.setViewportSize({width:1440,height:960});await page.goto('/admin/brief');
  // Les cinq catégories conservent les dix-huit destinations (dont « Activité », mission Thira, phase 4, 07/12),
  // accessibles en dépliant chaque groupe.
  const menu=page.getByRole('navigation',{name:'Navigation de la supervision'});
  await expect(menu.locator('summary')).toHaveCount(5);
  for (const groupe of await menu.locator('details').all()) {
    if (await groupe.getAttribute('open') === null) await groupe.locator(':scope > summary').click();
  }
  for(const r of ['Vue d’ensemble','Décisions à prendre','Équipes et comptes rendus','Utilisateurs','Activité et dossiers','Réseau d’artisans','Assistance clients','Abonnements et finances','Marketing et contenus','Développement commercial','Automatismes et consignes','Vacances et relais','Améliorations du produit','Santé et connexions','Sécurité et conformité','Historique et sauvegardes','Paramètres généraux'])
   await expect(menu.getByRole('link',{name:new RegExp('^'+r)})).toBeVisible();
  await expect(menu.getByRole('link',{name:'Vue d’ensemble',exact:true})).toHaveAttribute('aria-current','page');
  await expect(menu.getByRole('link',{name:'Activité',exact:true})).toHaveAttribute('href','/admin/activite');
  await expect(menu.getByRole('link')).toHaveCount(18);
 });
 test('la santé conduit directement au résultat des traitements',async({page})=>{
  await page.goto('/admin/sante#taches');
  const contenu=page.getByRole('main').filter({has:page.getByRole('heading',{name:'Santé et connexions',exact:true})});
  await expect(contenu).toBeVisible();
  await expect(contenu).not.toContainText('lib/editeur.ts');
  await page.getByRole('link',{name:'Voir l’historique →'}).or(page.getByRole('link',{name:"Voir l’historique →"})).click();
  await expect(page).toHaveURL(/\/admin\/journaux#historique-service$/);
  await expect(page.locator('#historique-service')).toBeInViewport();
  await expect(page.locator('#historique-service')).toContainText('Travail automatique et incidents');
 });
 test('filtre l’historique avec des choix compréhensibles et conserve les dates',async({page})=>{
  await page.goto('/admin/journaux?type=tache_&p_technique=2');
  const formulaire=page.getByRole('form',{name:'Filtrer les journaux'});
  const type=formulaire.getByRole('combobox',{name:'Type d’événement'}).or(formulaire.getByRole('combobox',{name:"Type d’événement"}));
  await expect(type).toHaveValue('tache_');
  // Les noms des missions sont les mêmes que dans Santé et Équipes.
  await type.selectOption({label:'Sauvegarde quotidienne'});
  await formulaire.getByLabel('Depuis le',{exact:true}).fill('2026-09-01');
  await formulaire.getByRole('button',{name:'Filtrer',exact:true}).click();
  await expect(page).toHaveURL(/type=tache_sauvegarde/);
  await expect(type).toHaveValue('tache_sauvegarde');
  await expect(formulaire.getByLabel('Depuis le',{exact:true})).toHaveValue('2026-09-01');
  expect(new URL(page.url()).searchParams.has('p_technique')).toBe(false);
  await expect(page.locator('#historique-service')).toBeVisible();
  await formulaire.getByRole('link',{name:'Effacer',exact:true}).click();
  await expect(page).toHaveURL(/\/admin\/journaux$/);
  await expect(type).toHaveValue('');
  await expect(formulaire.getByLabel('Depuis le',{exact:true})).toHaveValue('');
 });
 test('préserve un ancien filtre partagé sans afficher son code interne',async({page})=>{
  await page.goto('/admin/journaux?type=evenement_ancien_test');
  const formulaire=page.getByRole('form',{name:'Filtrer les journaux'});
  const type=formulaire.locator('select[name="type"]');
  await expect(type).toHaveValue('evenement_ancien_test');
  await expect(type.locator('option:checked')).toHaveText('Recherche conservée depuis le lien');
  await expect(formulaire).not.toContainText('evenement_ancien_test');
  await formulaire.getByLabel('Depuis le',{exact:true}).fill('2026-09-01');
  await formulaire.getByRole('button',{name:'Filtrer',exact:true}).click();
  await expect(page).toHaveURL(/depuis=2026-09-01/);
  await expect(type).toHaveValue('evenement_ancien_test');
 });
});
test.describe('Actualisation marketing depuis un autre fuseau horaire',()=>{
 test.beforeEach(async ({ page }) => { await connecterSupervision(page); });
 test.use({storageState:'e2e/.auth/superadmin.json',timezoneId:'America/New_York'});
 test('affiche l’heure serveur sans erreur et actualise réellement les informations',async({page})=>{
  await sansSyntheseAlertes(page);
  const erreurs:string[]=[];
  page.on('pageerror',erreur=>erreurs.push(erreur.message));
  await page.goto('/admin/marketing');
  const heure=page.locator('time[datetime]');
  await expect(heure).toBeVisible();
  const premiere=await heure.getAttribute('datetime');
  expect(premiere).toBeTruthy();
  await expect(heure).toHaveText(new Date(premiere!).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'}));
  await page.getByRole('button',{name:'Actualiser',exact:true}).click();
  await expect(heure).not.toHaveAttribute('datetime',premiere!);
  await expect(page.getByRole('button',{name:'Actualiser',exact:true})).toBeEnabled();
  expect(erreurs).toEqual([]);
 });
});
for (const profil of ['admin','agent','proprietaire','locataire'] as const) {
 test.describe(`Retour de veille — ${profil}`,()=>{
  test.use({storageState:`e2e/.auth/${profil}.json`});
  test('revient directement à son espace et garde le retour après un filtre',async({page})=>{
   await sansSyntheseAlertes(page);
   // Décision D27 : le propriétaire direct revient sur /espace/<id>, les agences sur /agence/<id>.
   const prefixe=profil==='locataire'?'locataire':profil==='proprietaire'?'espace':'agence';
   const org=await entrerDansEspace(page,prefixe);
   const retour=`/${prefixe}/${org}`;
   await page.goto(`/veille?public=${profil==='locataire'?'locataire':'agence'}&retour=${encodeURIComponent(retour)}`);
   // Phase 3, lot 61 (E138) : le locataire ne lit plus ses règles sur /veille, hors de son espace et sans menu ; l'ancienne
   // adresse le ramène DANS son espace (/locataire/<id>/regles), où le menu fait le retour. Le filtre l'y garde.
   if(profil==='locataire'){
    await expect(page).toHaveURL(new RegExp(`${retour}/regles$`));
    // Lot C du 30/12/2026 : dans son espace, chacun lit les règles de son rôle ; le filtre par public n'existe plus.
    await expect(page.getByRole('link',{name:'Tout voir',exact:true})).toHaveCount(0);
    await expect(page.getByRole('heading',{level:1,name:'Les règles à connaître'})).toBeVisible();
    await expect(page.getByRole('link',{name:'← Revenir à mon espace',exact:true})).toHaveCount(0);
    return;
   }
   await page.getByRole('link',{name:'Tout voir',exact:true}).click();
   await expect(page.getByRole('link',{name:'← Revenir à mon espace',exact:true})).toHaveAttribute('href',retour);
   await page.getByRole('link',{name:'← Revenir à mon espace',exact:true}).click();
   await expect(page).toHaveURL(new RegExp(`${retour}$`));
  });
 });
}
