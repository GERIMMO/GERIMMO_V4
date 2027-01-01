// Complément des fixtures E2E. Les contrats sont des brouillons de démonstration.
import { createHash, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { pdfFictif } from "../pdf-fictif.ts";

const url = new URL(process.env.SUPALOCAL_DB ?? "invalid:");
if (!/^postgres(?:ql)?:$/.test(url.protocol) || !["127.0.0.1", "localhost"].includes(url.hostname)
    || !/^\/gerimmo_ci_[a-z_]+_api$/.test(url.pathname)) throw new Error("Base API fictive du lot D requise.");
const sortie = process.argv[2];
if (!sortie) throw new Error("Indiquez le fichier de scénarios à produire.");
const api = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
if (api && (api.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(api.hostname))) {
  throw new Error("Le stockage de démonstration exige l’émulateur local.");
}

const db = new Client({ connectionString: url.href });
await db.connect();
const ligne = async (sql, parametres) => (await db.query(sql, parametres)).rows[0];
const PREFIXE = "Démonstration D";
const creerBail = async ({ org, lot, chambre, locataire, type, loyer, charges }) => {
  return (await ligne(`select id from baux where lot_id=$1 and chambre_id is not distinct from $2 and locataire_principal=$3`, [lot, chambre, locataire]))
    ?? ligne(`insert into baux(organization_id,lot_id,chambre_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,charges_mode,depot_garantie,jour_echeance)
      values($1,$2,$3,$4,$5,'brouillon',(date_trunc('month',current_date)+interval '1 month')::date,$6,$7,'provision',$6,1) returning id`,
    [org, lot, chambre, locataire, type, loyer, charges]);
};

const scenarios = [];
let effacerDepot;
try {
  await db.query("begin");
  const agence = await ligne("select id from organizations where type='agence' and name='Agence Alpha'");
  const agenceVide = await ligne("select o.id from organizations o join memberships m on m.organization_id=o.id join accounts a on a.id=m.account_id where o.name='Agence Beta' and a.email='admin.beta@example.com' and not exists(select 1 from biens b where b.organization_id=o.id)");
  if (!agence) throw new Error("Chargez les données de démonstration de base avant les dossiers du lot D.");
  const org = agence.id;
  const adresse = await ligne("select address_line1, postal_code, city, commune_insee from biens where organization_id=$1 and nom='E2E Résidence des Tests'", [org]);
  if (!adresse) throw new Error("Exécutez d’abord e2e/local/seed-parcours.mjs.");
  const bien = (await ligne("select id from biens where organization_id=$1 and nom=$2", [org, `${PREFIXE} · Immeuble des Aulnes`]))
    ?? await ligne(`insert into biens(organization_id,nom,type,address_line1,postal_code,city,commune_insee,annee_construction,copropriete)
      values($1,$2,'immeuble',$3,$4,$5,$6,1996,true) returning id`,
    [org, `${PREFIXE} · Immeuble des Aulnes`, adresse.address_line1, adresse.postal_code, adresse.city, adresse.commune_insee]);
  const contacts = [];
  for (const [indice, prenom] of ["Alice", "Basile", "Clara", "David"].entries()) {
    const email = `audit-d-${indice + 1}@example.invalid`;
    const personne = (await ligne("select id from persons where organization_id=$1 and email=$2", [org, email]))
      ?? await ligne("insert into persons(organization_id,prenom,nom,email) values($1,$2,'Démo Aulnes',$3) returning id", [org, prenom, email]);
    contacts.push(personne.id);
  }
  const lots = {};
  for (const [cle, nom, meuble, annexes] of [
    ["meuble", "Studio meublé", true, "Cave C01"],
    ["commun", "T3 colocation commune", false, "Stationnement P02"],
    ["individuel", "T3 colocation individuelle", false, "Cave C03 et garage G03"],
  ]) {
    lots[cle] = (await ligne("select id from lots where organization_id=$1 and bien_id=$2 and nom=$3", [org, bien.id, nom]))
      ?? await ligne(`insert into lots(organization_id,bien_id,nom,etat,surface_m2,pieces,meuble,locaux_privatifs,colocation_loyer_reference)
        values($1,$2,$3,'disponible',$4,$5,$6,$7,$8) returning id`,
      [org, bien.id, nom, meuble ? 28 : 64, meuble ? 1 : 3, meuble, annexes, cle === "individuel" ? 950 : null]);
  }
  const meuble = await creerBail({ org, lot: lots.meuble.id, chambre: null, locataire: contacts[0], type: "meuble", loyer: 640, charges: 40 });
  const commun = await creerBail({ org, lot: lots.commun.id, chambre: null, locataire: contacts[0], type: "colocation", loyer: 920, charges: 90 });
  await db.query("insert into bail_personnes(organization_id,bail_id,person_id,role) values($1,$2,$3,'colocataire') on conflict do nothing", [org, commun.id, contacts[1]]);
  const baux = [
    [meuble.id, "Bail meublé du studio", "Studio meublé"],
    [commun.id, "Bail commun de colocation", "T3 colocation commune"],
  ];
  for (const [indice, nom] of ["Chambre sur cour", "Chambre côté jardin"].entries()) {
    const lot = lots.individuel.id;
    const chambre = (await ligne("select id from lot_chambres where organization_id=$1 and lot_id=$2 and nom=$3", [org, lot, nom]))
      ?? await ligne(`insert into lot_chambres(organization_id,lot_id,nom,surface_m2,volume_m3,description,espaces_partages)
        values($1,$2,$3,12,30,'Chambre et rangement privatifs','Séjour, cuisine et salle de bains') returning id`, [org, lot, nom]);
    const individuel = await creerBail({ org, lot, chambre: chambre.id, locataire: contacts[indice + 2], type: "colocation", loyer: 445, charges: 38 });
    baux.push([individuel.id, `Contrat individuel · ${nom}`, nom]);
  }
  for (const [bail, libelle, attendu] of baux) {
    scenarios.push({ route: "/agence/[orgId]/baux/[bailId]", profil: "admin", chemin: `/agence/${org}/baux/${bail}`, libelle, attendu, etat: "rempli" });
  }
  scenarios.push({ route: "/agence/[orgId]/parc/[bienId]", profil: "admin", chemin: `/agence/${org}/parc/${bien.id}`, libelle: "Immeuble fictif avec annexes décrites", attendu: "Immeuble des Aulnes", etat: "rempli" });
  if (agenceVide) {
    for (const [page, attendu] of [
      ["parc", "Votre parc est vide"],
      ["incidents", "Aucun incident déclaré"],
      ["statistiques", "Aucun incident à mesurer"],
      ["documents", "Aucun document pour l’instant"],
      ["messages", "Aucune conversation pour l’instant"],
      ["mandats", "Aucun mandat en cours"],
    ]) {
      scenarios.push({ route: `/agence/[orgId]/${page}`, profil: "admin-beta", chemin: `/agence/${agenceVide.id}/${page}`, libelle: "Agence fictive sans biens", attendu, etat: "vide" });
    }
  }
  const artisan = await ligne("select a.id from artisans a join accounts c on c.id=a.account_id where c.email='artisan.alpha@example.com'");
  if (artisan) {
    const nom = `${PREFIXE} · Client artisan`;
    const client = (await ligne("select id from artisan_clients where artisan_id=$1 and nom=$2", [artisan.id, nom]))
      ?? await ligne("insert into artisan_clients(artisan_id,nom,type,email,adresse) values($1,$2,'particulier','audit-d-artisan@example.invalid','1 rue Exemple, Adresse fictive') returning id", [artisan.id, nom]);
    const titre = `${PREFIXE} · Pose d’un robinet`;
    const chantier = (await ligne("select id from artisan_chantiers where artisan_id=$1 and client_id=$2 and titre=$3", [artisan.id, client.id, titre]))
      ?? await ligne(`insert into artisan_chantiers(artisan_id,client_id,titre,adresse,description)
        values($1,$2,$3,'1 rue Exemple, Adresse fictive','Préparer le remplacement d’un robinet fictif.') returning id`, [artisan.id, client.id, titre]);
    scenarios.push({ route: "/artisan/clients/[clientId]", profil: "artisan", chemin: `/artisan/clients/${client.id}`, libelle: "Client fictif de l’artisan", attendu: nom, etat: "rempli" });
    scenarios.push({ route: "/artisan/chantiers/[chantierId]", profil: "artisan", chemin: `/artisan/chantiers/${chantier.id}`, libelle: "Chantier fictif de l’artisan", attendu: titre, etat: "rempli" });
    let facture = await ligne("select id from artisan_factures_externes where artisan_id=$1 and numero='DEMO-D-01'", [artisan.id]);
    if (!facture && api) {
      const session = createClient(api.href, "cle-locale", { auth: { persistSession: false, autoRefreshToken: false } });
      const connexion = await session.auth.signInWithPassword({ email: "artisan.alpha@example.com", password: process.env.E2E_MOT_DE_PASSE ?? "Gerimmo-Demo-2026" });
      if (connexion.error) throw new Error("Le compte artisan fictif doit être prêt avant le dépôt de sa facture.");
      const fichier = pdfFictif();
      const chemin = `${artisan.id}/${randomUUID()}.pdf`;
      const stockage = session.storage.from("artisan-prive");
      const depot = await stockage.upload(chemin, fichier, { contentType: "application/pdf" });
      if (depot.error) throw new Error(`Dépôt de la facture fictive impossible : ${depot.error.message}`);
      effacerDepot = async () => stockage.remove([chemin]);
      const piece = await ligne(`insert into artisan_pieces_privees(artisan_id,storage_path,nom,mime,taille,sha256,created_by)
        values($1,$2,'Facture fictive DEMO-D-01.pdf','application/pdf',$3,$4,$5) returning id`,
      [artisan.id, chemin, fichier.length, createHash("sha256").update(fichier).digest("hex"), connexion.data.user.id]);
      const devis = await ligne(`insert into artisan_devis_externes(artisan_id,chantier_id,version,statut,description,lignes,montant_ht_cents,montant_tva_cents,montant_ttc_cents,entreprise,client,valide_jusqu_au,accepte_le)
        values($1,$2,1,'accepte','Remplacement fictif du robinet','[]',10000,2000,12000,'{}','{}',current_date+30,current_date) returning id`, [artisan.id, chantier.id]);
      facture = await ligne(`insert into artisan_factures_externes(artisan_id,chantier_id,devis_id,numero,montant_ttc_cents,piece_id)
        values($1,$2,$3,'DEMO-D-01',12000,$4) returning id`, [artisan.id, chantier.id, devis.id, piece.id]);
    }
    if (facture) scenarios.push({ route: "/artisan/facturation/[factureId]", profil: "artisan", chemin: `/artisan/facturation/${facture.id}`, libelle: "Facture externe de démonstration", attendu: "DEMO-D-01", etat: "rempli" });
  }
  const invitation = await ligne(`select p.id personne, p.account_id compte, p.email, a.id gestionnaire
    from persons p cross join accounts a where p.organization_id=$1 and p.email='locataire.alpha@example.com'
    and p.account_id is not null and a.email='admin.alpha@example.com' limit 1`, [org]);
  if (invitation) {
    const lien = (await ligne("select id from invitations_locataires where organization_id=$1 and person_id=$2 and etat='en_attente'", [org, invitation.personne]))
      ?? await ligne(`insert into invitations_locataires(organization_id,person_id,account_id,email,cree_par,expire_le)
        values($1,$2,$3,$4,$5,now()+interval '10 days') returning id`, [org, invitation.personne, invitation.compte, invitation.email, invitation.gestionnaire]);
    scenarios.push({ route: "/invitations/[invitationId]", profil: "locataire", chemin: `/invitations/${lien.id}`, libelle: "Invitation fictive en attente, sans envoi", attendu: "Acceptez pour retrouver", etat: "rempli" });
  }
  const titreArchive = "Conditions archivées de démonstration";
  const archiveHtml = `<h1>${titreArchive}</h1><p>Document fictif de recette visuelle sans portée contractuelle.</p>`;
  await db.query(`insert into versions_conditions (document,version,date_effet,nature,texte_html,identite_editeur,empreinte_sha256,resume_modifications)
    values('conditions_clients','2025-01-01','2025-01-01','technique',$1,'{}',$2,'Archive fictive créée pour le lot D')
    on conflict do nothing`, [archiveHtml, createHash("sha256").update(archiveHtml).digest("hex")]);
  scenarios.push({ route: "/conditions/versions/[document]/[version]", profil: "public", chemin: "/conditions/versions/conditions_clients/2025-01-01", libelle: "Conditions archivées de recette", attendu: titreArchive, etat: "rempli" });

  const exerciceNom = "Exercice fictif Agence Alpha";
  const exercice = (await ligne("select id from compta_exercices where organization_id=$1 and denomination=$2", [org, exerciceNom]))
    ?? await ligne(`insert into compta_exercices(organization_id,siren,denomination,regime,debut,fin,demarrage)
      values($1,'123456782',$2,'agence','2025-01-01','2025-12-31','creation') returning id`, [org, exerciceNom]);
  const compta = `/agence/${org}/comptabilite/generale/${exercice.id}`;
  scenarios.push({ route: "/agence/[orgId]/comptabilite/generale/[exerciceId]", profil: "admin", chemin: compta, libelle: "Exercice comptable fictif ouvert", attendu: exerciceNom, etat: "rempli" });
  scenarios.push({ route: "/agence/[orgId]/comptabilite/generale/[exerciceId]/annexes", profil: "admin", chemin: `${compta}/annexes`, libelle: "Annexes avant constitution du dossier fiscal", attendu: "Enregistrez d’abord le dossier fiscal simplifié", etat: "vide" });

  const emailSci = "audit-d-proprietaire-sci@example.invalid";
  const proprietaire = (await ligne("select id compte from accounts where email=$1", [emailSci]))
    ?? await ligne(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
      values(gen_random_uuid(),'authenticated','authenticated',$1,extensions.crypt($2,extensions.gen_salt('bf')),now(),'{}','{}') returning id compte`,
    [emailSci, process.env.E2E_MOT_DE_PASSE ?? "Gerimmo-Demo-2026"]);
  if (proprietaire) {
    const orgSci = (await ligne("select id from organizations where type='proprietaire_direct' and name=$1", [`${PREFIXE} · Parc SCI`]))
      ?? await ligne("insert into organizations(name,type,status,essai_fin) values($1,'proprietaire_direct','essai',current_date+14) returning id", [`${PREFIXE} · Parc SCI`]);
    await db.query(`insert into memberships(organization_id,account_id,role)
      select $1,$2,'proprietaire_direct' where not exists(select 1 from memberships where organization_id=$1 and account_id=$2 and role='proprietaire_direct')`, [orgSci.id, proprietaire.compte]);
    const nomSCI = "SCI fictive des Aulnes";
    const sci = (await ligne("select id from persons where organization_id=$1 and nom=$2", [orgSci.id, nomSCI]))
      ?? await ligne("insert into persons(organization_id,nom,qualite) values($1,$2,'SCI') returning id", [orgSci.id, nomSCI]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,1,'SCI','ir','reel','non_concerne','Données fictives du lot D',$3) on conflict do nothing`, [orgSci.id, sci.id, proprietaire.compte]);
    const nomBien = `${PREFIXE} · Bien de la SCI`;
    const bienSci = (await ligne("select id from biens where organization_id=$1 and nom=$2", [orgSci.id, nomBien]))
      ?? await ligne(`insert into biens(organization_id,nom,type,address_line1,postal_code,city,copropriete)
        values($1,$2,'appartement',$3,$4,$5,false) returning id`, [orgSci.id, nomBien, adresse.address_line1, adresse.postal_code, adresse.city]);
    const lotSci = (await ligne("select id from lots where organization_id=$1 and bien_id=$2 limit 1", [orgSci.id, bienSci.id]))
      ?? await ligne("insert into lots(organization_id,bien_id,nom) values($1,$2,'Appartement fictif de la SCI') returning id", [orgSci.id, bienSci.id]);
    await db.query(`insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut)
      select $1,$2,$3,100,'2025-01-01' where not exists(select 1 from detentions where organization_id=$1 and lot_id=$2 and person_id=$3)`, [orgSci.id, lotSci.id, sci.id]);
    scenarios.push({ route: "/agence/[orgId]/comptabilite/fiscal/fiche-sci-complete", profil: "proprietaire-sci", chemin: `/espace/${orgSci.id}/comptabilite/fiscal/fiche-sci-complete?entite=${sci.id}`, libelle: "Dossier 2072-C de la SCI fictive", attendu: nomSCI, etat: "rempli" });
  }
  scenarios.push({ route: "/relais", profil: "admin", chemin: "/relais", libelle: "Relais sans délégation", attendu: "Aucun relais actif", etat: "vide" });
  scenarios.push({ route: "/securite", profil: "superadmin", chemin: "/securite", libelle: "Accueil de la double authentification", attendu: "Sécurité du compte" });
  await db.query("commit");
} catch (cause) {
  await db.query("rollback");
  if (effacerDepot) await effacerDepot();
  throw cause;
} finally {
  await db.end();
}
await writeFile(sortie, JSON.stringify(scenarios, null, 2) + "\n");
console.log(`${scenarios.length} scénarios fictifs documentés.`);
