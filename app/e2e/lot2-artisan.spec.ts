import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import { debordementHorizontal, sansSyntheseAlertes } from "./aides";
import { siretFictif } from "./local/siret-fictif";
async function terminerInscriptionLocale(page: Page, email: string, motDePasse: string) {
  await expect(page.getByText(/Vérifiez votre boîte mail/)).toBeVisible();
  const messages=await (await page.request.get('http://127.0.0.1:25520/messages')).json();
  const dernier=messages.filter((m:{to:string[]})=>m.to.includes(email)).at(-1);
  expect(dernier).toBeTruthy();
  const lien=dernier.html.match(/href="([^"]*\/auth\/confirm[^"]*)"/)[1].replaceAll('&amp;','&');
  await page.context().setExtraHTTPHeaders({});
  page = await page.context().newPage();
  await page.goto(lien);
  await page.getByRole('button',{name:/Confirmer mon adresse|Choisir mon mot de passe|Continuer/}).click();
  await page.getByLabel('Nouveau mot de passe',{exact:true}).fill(motDePasse);
  await page.getByLabel('Confirmation',{exact:true}).fill(motDePasse);
  await page.getByRole('checkbox',{name:/accepte les conditions/}).check();
  await page.getByRole('button',{name:'Choisir mon mot de passe',exact:true}).click();
  return page;
}

/**
 * Invitation d'un artisan par un propriétaire direct (décision du dirigeant du 15/10/2026), de bout en bout, au
 * navigateur, sur le banc local (aucun envoi réel : sans RESEND_API_KEY, l'écran dit « n'a pas été envoyé ») :
 *   le propriétaire invite → l'artisan ouvre le lien, crée son compte, inscrit son entreprise, accepte, dépose RC pro
 *   et décennale → AVANT la validation de Gerimmo il n'est PAS sollicitable (voie de sortie « Inviter un artisan ») →
 *   le super administrateur le valide (la fiche dit « Invité par … ») → le propriétaire le sollicite pour un incident
 *   de son bien, depuis son carnet (origine « carnet ») : l'invité reste privé, le réseau ne le propose à personne
 *   d'autre (décision du 23/10/2026 : le réseau suit la zone et les métiers choisis par l'artisan).
 * Base API fictive locale seulement (SUPALOCAL_DB = …/gerimmo_ci_…_api) : les données du parcours y restent.
 */

const MOT_DE_PASSE_DEMO = "Gerimmo-Demo-2026";
const API_LOCALE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";

async function connecter(page: Page, email: string) {
  await sansSyntheseAlertes(page);
  await page.goto("/connexion");
  await page.locator("#email").fill(email);
  await page.locator("#mot-de-passe").fill(MOT_DE_PASSE_DEMO);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
}

/** Le sas du second facteur, franchi comme dans e2e/auth.setup.ts (facteurs de l'émulateur, en mémoire). */
async function franchirLeSasMfa(page: Page) {
  await page.waitForURL(/\/securite/, { timeout: 15_000 });
  const { totp } = await import("./local/mfa-local.mjs");
  await fetch(`${API_LOCALE}/__banc/oublier-facteurs`, { method: "POST" }).catch(() => {});
  await page.reload();
  await page.getByRole("button", { name: "Configurer mon application" }).click();
  await page.getByText("Saisir une clé à la place du QR code").click();
  const secret = (await page.locator("details p").first().innerText()).trim();
  await page.getByLabel("Code à six chiffres").fill(totp(secret));
  await page.getByRole("button", { name: "Activer et continuer" }).click();
  await page.waitForURL(/\/(admin|espaces)/, { timeout: 20_000 });
}

test.use({ actionTimeout: 30000 });

test("invitation d'un artisan : inviter, s'inscrire, attendre Thira, solliciter par le carnet (resté privé, hors réseau)", async ({ browser }, info) => {
  test.setTimeout(300_000);
  const url = process.env.SUPALOCAL_DB;
  test.skip(!url || !/^postgres(?:ql)?:\/\/[^@]*@127\.0\.0\.1:[0-9]{1,5}\/gerimmo_ci_[a-z_]+_api$/.test(url), "Base API fictive locale seulement");
  const db = new Client({ connectionString: url });
  await db.connect();
  // Chaque passage représente un nouveau propriétaire fictif : aucun compteur anti-abus n'est réinitialisé.
  const ORG=randomUUID(),ownerId=randomUUID(),ownerEmail=`proprietaire-${randomUUID()}@example.invalid`;
  await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',$1,'authenticated','authenticated',$2,extensions.crypt('Gerimmo-Demo-2026',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','','')`,[ownerId,ownerEmail]);
  await db.query("insert into organizations(id,name,type,status) values($1,'Parc de Claire Moreau','proprietaire_direct','essai')",[ORG]);
  await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')",[ownerId,ORG]);
  const marque = randomUUID().slice(0, 8);
  // Une boîte distincte par passage : les alias « + » partagent volontairement le plafond anti-abus.
  const email = `artisan-invite-${marque}@example.invalid`;
  const raisonSociale = `Plomberie Invitée ${marque}`;
  const siret = siretFictif();

  // Un bien à Bordeaux (commune confirmée, aucun artisan du réseau pour la plomberie) et un incident de plomberie qualifié.
  const { rows: [{ id: incident }] } = await db.query(
    `with b as (insert into public.biens(organization_id,nom,type,address_line1,postal_code,city,commune_insee)
                values($1,$2,'appartement','1 cours de l’Intendance','33000','Bordeaux','33063') returning id),
          l as (insert into public.lots(organization_id,bien_id,nom,etat) select $1,id,'Lot E2E invitation','loue' from b returning id),
          p as (insert into public.persons(organization_id,nom) values($1,'Locataire E2E invitation') returning id),
          ba as (insert into public.baux(organization_id,lot_id,locataire_principal,etat,date_debut,loyer_hc,charges)
                 select $1,l.id,p.id,'actif',current_date-100,600,40 from l,p returning id,lot_id,locataire_principal)
     insert into public.incidents(organization_id,numero,lot_id,bail_id,declarant_person_id,canal,categorie,description,etat,imputation,imputation_justification)
     select $1,'E2E-'||$3,ba.lot_id,ba.id,ba.locataire_principal,'espace_locataire','plomberie_canalisation','Fuite sous l’évier','qualifie','proprietaire','Usure'
     from ba returning id`,
    [ORG, `Bien E2E invitation ${marque}`, marque]
  );
  // Rejouable sur la même base : les artisans invités par un passage précédent sortent du carnet (désactivés), sans
  // quoi le carnet compterait déjà un contact pour Bordeaux et la voie de sortie ne s'afficherait pas.
  await db.query(
    `update public.artisan_agences set statut='desactive' where organization_id=$1 and statut='actif'
       and artisan_id in (select id from public.artisans where raison_sociale like 'Plomberie Invitée %')`,
    [ORG]
  );
  // Décision du 23/10/2026 (20261023180000) : plus d'ouverture par commune. Aucun artisan du réseau (validé, public, avec
  // compte, zone couvrant Bordeaux) n'y propose la plomberie au départ ; l'invité restera privé, donc hors réseau.
  expect((await db.query("select count(*)::int n from public.artisans a where public.reseau_artisan_eligible(a.id,'33063','plomberie')")).rows[0].n).toBe(0);

  const proprietaire = await browser.newContext({ ...info.project.use });
  const artisan = await browser.newContext({ ...info.project.use, extraHTTPHeaders:{"x-forwarded-for":`2001:db8::${randomUUID().slice(0,4)}:${randomUUID().slice(0,4)}`} });
  const supervision = await browser.newContext({ ...info.project.use });
  const p = await proprietaire.newPage();
  let a = await artisan.newPage();
  const s = await supervision.newPage();
  try {
    // 1. Le propriétaire invite, depuis son carnet.
    await connecter(p, ownerEmail);
    await p.waitForURL(/\/(espaces|agence|espace)/);
    await p.goto(`/espace/${ORG}/artisans`);
    await p.waitForLoadState("networkidle");
    await expect(p.getByRole("heading", { name: "Mes artisans" })).toBeVisible();
    await p.getByLabel(/Adresse e-mail de l’artisan/).fill(email);
    await p.locator("summary").filter({hasText:"Nom et métier (facultatif)"}).click();
    await p.getByLabel("Nom dans votre carnet").fill("M. Invité");
    await p.getByLabel("Métier", {exact:true}).selectOption("plomberie");
    await p.getByRole("button", { name: "Envoyer l’invitation", exact: true }).click();
    await expect.poll(async () => (await db.query("select envoye_le from invitations_artisans where email=$1 and etat='en_attente'", [email])).rows[0]?.envoye_le).toBeTruthy();
    await p.reload();
    const ligneInvitation = p.locator("li").filter({ hasText: email });
    await expect(ligneInvitation).not.toContainText("e-mail non envoyé");
    await expect(ligneInvitation.getByRole("button", { name: "Renvoyer" })).toBeVisible();
    await expect(ligneInvitation.getByRole("button", { name: "Annuler l’invitation" })).toBeVisible();
    expect(await debordementHorizontal(p)).toBeLessThanOrEqual(1);
    await p.screenshot({ path: info.outputPath("1-carnet-invitation-envoyee.png"), fullPage: true });

    // 1 bis. Annuler, puis inviter de nouveau (relecture du 15/10) : la ligne change sous le bouton (ses gestes
    // disparaissent, puis la nouvelle invitation remplace l'ancienne), mais l'issue de chaque geste reste annoncée et
    // reçoit le focus : un lecteur d'écran l'entend, le clavier ne se perd pas en haut de la page.
    await ligneInvitation.getByRole("button", { name: "Annuler l’invitation" }).click();
    const annulee = p.getByRole("status").filter({ hasText: `Invitation à ${email} annulée` });
    await expect(annulee).toBeVisible();
    await expect(annulee).toBeFocused();
    await expect(ligneInvitation).toContainText("Annulée");
    await ligneInvitation.getByRole("button", { name: "Inviter de nouveau" }).click();
    const reinvitee = p.getByRole("status").filter({ hasText: /Invitation/ });
    await expect(reinvitee).toBeVisible();
    await expect(reinvitee).toBeFocused();
    await expect(ligneInvitation).not.toContainText("e-mail non envoyé");
    await expect(ligneInvitation.getByRole("button", { name: "Annuler l’invitation" })).toBeVisible();
    await p.screenshot({ path: info.outputPath("1b-carnet-reinvitation.png"), fullPage: true });
    const { rows: [{ id: invitation }] } = await db.query("select id from public.invitations_artisans where email=$1 and etat='en_attente'", [email]);

    // 2. L'artisan ouvre le lien de l'e-mail : sans compte, l'adresse invitée est pré-remplie (ancre du lien).
    await a.goto(`/artisan/invitation/${invitation}#adresse=${encodeURIComponent(email)}`);
    await expect(a.getByRole("heading", { name: "Vérifier votre invitation artisan" })).toBeVisible();
    await expect(a.getByText("Parc de Claire Moreau")).toHaveCount(0); // rien de l'invitation sans session
    await a.waitForLoadState("networkidle");
    await a.locator("summary").filter({hasText:"Première visite ? Créer mon compte artisan"}).click();
    await expect(a.getByLabel("Adresse e-mail", { exact: true })).toHaveValue(email);
    await expect(a.locator('input[type="password"]')).toHaveCount(0);
    await a.screenshot({ path: info.outputPath("2-artisan-creation-compte.png"), fullPage: true });
    await a.getByRole("button", { name: "Créer mon compte" }).click();
    a = await terminerInscriptionLocale(a, email, "Artisan-Invite-2026!");
    await a.waitForURL(new RegExp(`/artisan/invitation/${invitation}$`));
    await expect(a.getByText("Proposée par Parc de Claire Moreau")).toBeVisible();

    // 3. Il inscrit son entreprise, revient, et accepte explicitement.
    await a.getByRole("link", { name: "Inscrire mon entreprise" }).click();
    await a.waitForURL(new RegExp(`/artisan/inscription\\?invitation=${invitation}$`));
    await a.locator('[name="raison_sociale"]').fill(raisonSociale);
    await a.locator('[name="siret"]').fill(siret);
    await a.locator('[name="telephone"]').fill("0611223344");
    await a.getByRole("checkbox", { name: "Plomberie" }).check();
    await a.locator('[name="codes_postaux"]').fill("33000");
    await a.getByRole("button", { name: "Inscrire mon entreprise" }).click();
    await a.waitForURL(new RegExp(`/artisan/invitation/${invitation}$`));
    await expect(a.getByRole("button", { name: "Accepter l’invitation" })).toBeVisible();
    expect(await debordementHorizontal(a)).toBeLessThanOrEqual(1);
    await a.screenshot({ path: info.outputPath("3-artisan-accepter.png"), fullPage: true });
    await a.getByRole("button", { name: "Accepter l’invitation" }).click();
    await expect(a.getByRole("heading", { name: "Vous êtes dans le carnet d’artisans de Parc de Claire Moreau" })).toBeVisible();

    // 4. Il dépose les quatre pièces demandées.
    const dans300Jours = new Date(Date.now() + 300 * 86_400_000).toISOString().slice(0, 10);
    for (const type of ["rc_pro", "decennale", "kbis", "urssaf"]) {
      await a.goto(`/artisan/attestations?type=${type}#deposer`);
      const formulaire = a.locator("form").filter({ has: a.getByRole("button", { name: "Déposer l’attestation", exact: true }) });
      await formulaire.locator('[name="expire_le"]').fill(dans300Jours);
      await formulaire.locator('input[type="file"]').setInputFiles({
        name: `${type}.pdf`,
        mimeType: "application/pdf",
        buffer: Buffer.from(`%PDF-1.7\n% ATTESTATION FICTIVE ${type} ${marque}\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF`),
      });
      await formulaire.getByRole("button", { name: "Déposer l’attestation", exact: true }).click();
      await expect(formulaire.getByRole("status").filter({ hasText: type === "decennale" ? "Décennale enregistrée" : "Attestation enregistrée" })).toBeVisible();
      await expect(formulaire.getByRole("status", { name: "Transfert du fichier" })).toHaveCount(0);
    }
    const { rows: [fiche] } = await db.query("select id, statut_plateforme from public.artisans where siret=$1", [siret]);
    expect(fiche.statut_plateforme).toBe("en_attente");
    expect((await db.query("select count(*)::int n from public.artisan_pieces where artisan_id=$1 and retiree_le is null", [fiche.id])).rows[0].n).toBe(4);

    // 5. AVANT la validation de Gerimmo : dans le carnet, mais PAS sollicitable ; la voie de sortie propose d'inviter.
    await p.goto(`/espace/${ORG}/artisans`);
    await p.waitForLoadState("networkidle");
    const ligneArtisan = p.locator("li").filter({ hasText: raisonSociale });
    await expect(ligneArtisan).toContainText("Inscrit, en attente de validation par Thira");
    await expect(ligneArtisan).toContainText("0611223344");
    await p.goto(`/espace/${ORG}/incidents?sel=${incident}`);
    await p.getByLabel("Quel artisan ? *").selectOption("plomberie");
    await p.getByLabel("Pour quels travaux ? *").selectOption("entretien_courant");
    await expect(p.getByText(/^Aucun artisan du réseau n’est actuellement disponible pour ce métier et ces travaux dans cette zone\./)).toBeVisible();
    await expect(p.getByRole("link", { name: "Inviter un artisan" })).toHaveAttribute("href", `/espace/${ORG}/artisans#inviter-un-artisan`);
    await expect(p.getByRole("button", { name: "Chercher un artisan" })).toBeDisabled();
    // Seconde relecture du 15/10 : la fiche dit pourquoi l'artisan du carnet n'est pas proposé pour ce bien.
    const pourquoi = p.locator("li").filter({ hasText: raisonSociale }).filter({ hasText: "inscription pas validée par Thira" });
    await expect(p.getByText("Dans votre carnet, ne peuvent pas être sollicités pour ce bien :")).toBeVisible();
    await expect(pourquoi).toBeVisible();
    await p.screenshot({ path: info.outputPath("4-proprietaire-avant-validation.png"), fullPage: true });

    // 6. Le super administrateur valide : la fiche dit d'où vient l'artisan.
    await connecter(s, "superadmin@example.com");
    await franchirLeSasMfa(s);
    // Après « Activer et continuer », la redirection vers l'espace peut encore courir : une navigation lancée trop tôt
    // est interrompue par elle (ERR_ABORTED). On attend le calme du réseau, puis on réessaie une fois au besoin.
    await s.waitForLoadState("networkidle");
    await s.goto("/admin/artisans").catch(() => s.goto("/admin/artisans"));
    const examen = s.getByRole("article").filter({ has: s.getByRole("heading", { name: raisonSociale, exact: true }) });
    await expect(examen).toContainText("Invité par Parc de Claire Moreau");
    await s.screenshot({ path: info.outputPath("5-supervision-invite-par.png"), fullPage: true });
    await expect(examen.getByRole("button", { name: "Vérifier le SIRET dans l’Annuaire" })).toBeVisible();
    await expect(examen.getByRole("button", { name: "Valider l’inscription" })).toBeDisabled();
    // Le registre est testé avec réponses simulées en unitaire. Ici la preuve
    // fictive permet de tester le parcours local sans appeler l’Annuaire.
    await db.query("select public.consigner_siret_registre_artisan($1,$2,'en_attente')", [fiche.id, siret]);
    await db.query("update public.artisans set siret_etat='verifie' where id=$1", [fiche.id]);
    await s.reload();
    const examen2 = s.getByRole("article").filter({ has: s.getByRole("heading", { name: raisonSociale, exact: true }) });
    await examen2.getByRole("checkbox", { name: /J’ai relu les justificatifs/ }).check();
    await examen2.getByRole("button", { name: "Valider l’inscription" }).click();
    await expect.poll(async () => (await db.query("select statut_plateforme from public.artisans where id=$1", [fiche.id])).rows[0].statut_plateforme).toBe("valide");

    // 7. Le propriétaire le sollicite depuis son carnet : l'invité, resté privé, n'est pas proposé par le réseau.
    await p.goto(`/espace/${ORG}/artisans`);
    await p.waitForLoadState("networkidle");
    // « Validé », sans promesse : la zone et la décennale se jugent bien par bien (seconde relecture du 15/10).
    const ligneValidee = p.locator("li").filter({ hasText: raisonSociale });
    await expect(ligneValidee.getByText("Validé", { exact: true })).toBeVisible();
    await expect(ligneValidee).not.toContainText("peut être sollicité");
    await p.goto(`/espace/${ORG}/incidents?sel=${incident}`);
    await p.getByLabel("Quel artisan ? *").selectOption("plomberie");
    await p.getByLabel("Pour quels travaux ? *").selectOption("entretien_courant");
    await expect(p.getByText(/Vous pouvez continuer avec 1 artisan de votre carnet personnel/)).toBeVisible();
    await p.locator("summary").filter({hasText:"Options du devis"}).click();
    await p.getByRole("checkbox", { name: /Demander un seul devis/ }).check();
    await p.getByRole("button", { name: "Ouvrir avec mon carnet" }).click();
    await expect(p.getByRole("link", { name: /^Suivre les demandes de devis/ })).toBeVisible();
    await p.getByRole("link", { name: "Devis et facture", exact: true }).click();
    await p.getByRole("button", { name: `Demander un devis à ${raisonSociale}` }).click();
    await expect.poll(async () => (await db.query(
      "select origine_reseau from public.incident_sollicitations where incident_id=$1 and artisan_id=$2", [incident, fiche.id]
    )).rows.map((r) => r.origine_reseau)).toEqual(["carnet"]);
    await p.screenshot({ path: info.outputPath("6-proprietaire-sollicitation.png"), fullPage: true });
    // Une mission fictive sans devis prépare le scénario de réponse, sans simuler un accord financier.
    const mission=(await db.query("insert into incident_interventions(organization_id,incident_id,artisan_id,nature_travaux,statut) values($1,$2,$3,'entretien_courant','proposee') returning id",[ORG,incident,fiche.id])).rows[0].id;
    await db.query("update incidents set etat='affecte' where id=$1",[incident]);
    await a.goto(`/artisan/missions/${mission}`);
    await a.getByRole('button',{name:'Accepter la mission',exact:true}).click();
    await expect.poll(async()=>(await db.query('select statut from incident_interventions where id=$1',[mission])).rows[0].statut).toBe('acceptee');
    await expect.poll(async()=>(await db.query("select etat from courriels_durables where contexte_metier->>'id'=$1 and contexte_metier->>'evenement'='mission_acceptee'",[mission])).rows[0]?.etat).toBe('accepte');
    await expect(a).toHaveURL(new RegExp(`/artisan/missions/${mission}/creneaux`));
    await a.goto(`/artisan/missions/${mission}`);
    await a.getByRole('button',{name:"Je démarre l’intervention",exact:true}).click();
    await expect.poll(async()=>(await db.query('select statut from incident_interventions where id=$1',[mission])).rows[0].statut).toBe('en_cours');
    await a.screenshot({path:info.outputPath('7-mission-en-cours.png'),fullPage:true});

  } finally {
    await proprietaire.close();
    await artisan.close();
    await supervision.close();
    await db.end();
  }
});
