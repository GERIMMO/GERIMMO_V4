import { readFileSync } from "node:fs";
import sharp from "sharp";
import versions from "@/lib/conditions-versions.json";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { chromium, type Locator } from "@playwright/test";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { entreprise } from "../../socle/banc-artisans";
import { ecranDomaine } from "../../socle/navigateur";
import { jourFutur } from "../../socle/banc-planning";
import type { PhotoBot } from "@/domaines/07-incidents/bot";
import type { Espace } from "@/socle/interventions/acces";
import { adresseDuBanc } from "@/socle/interventions/banc";
import { lireEspace } from "@/socle/interventions/lecture";
import { executer, type Commande } from "@/socle/interventions/commandes";
import { distribuer } from "@/socle/interventions/distribution";
import { traiterUneLivraison } from "@/socle/evenements";
import { consulterPlanning } from "@/socle/reservations";

test("R4 • le banc refuse Vercel, toute adresse distante et toute autre base", () => {
  const local = { NODE_ENV: "test" as const, GERIMMO_PARCOURS_LOCAL: "1",
    SUPALOCAL_DB: "postgresql://postgres@127.0.0.1:55487/gerimmo_ci_socle",
    SOCLE_TEST_DB: "postgresql://postgres@127.0.0.1:55487/gerimmo_ci_socle",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" };
  expect(adresseDuBanc(local)).toBe(local.SOCLE_TEST_DB);
  for (const erreur of [{ SUPALOCAL_DB: "" },{ VERCEL: "1" },{ VERCEL_ENV: "preview" },{ VERCEL_TARGET_ENV: "recette" },
    { GERIMMO_MODE: "commercial" },{ GERIMMO_PARCOURS_LOCAL: "" },{ NEXT_PUBLIC_SITE_URL: "https://exemple.invalid" },
    { NEXT_PUBLIC_SUPABASE_URL: "https://exemple.invalid" },{ SOCLE_TEST_DB: local.SOCLE_TEST_DB + "?host=exemple.invalid" },
    { SOCLE_TEST_DB: local.SOCLE_TEST_DB.replace("127.0.0.1","exemple.invalid") },
    { SOCLE_TEST_DB: local.SOCLE_TEST_DB.replace("gerimmo_ci_socle","autre") }]) {
    expect(adresseDuBanc({ ...local, ...erreur })).toBeNull();
  }
});

test.skipIf(!url)("R4 • le coffre efface les métadonnées et refuse un remplacement sous la même clé", () =>
  avecBase(async pool => {
    const b = await logement(pool);
    const { organisationId, lotId, bailId } = b;
    session.compte = b.locataire;
    const origine = await sharp(b.piece.contenu).withExif({ IFD0: { Artist: "Donnée fictive à retirer" } }).jpeg().toBuffer();
    expect((await sharp(origine).metadata()).exif).toBeDefined();
    const photo = (contenu: Uint8Array) => executer(pool,{
      action: "photo", logement: { organisationId, lotId, bailId }, cle: b.saisie.cle,
      fichier: new File([new Uint8Array(contenu)],"avant.jpg"),
    });
    await expect(photo(new Uint8Array(4_194_305))).rejects.toThrow("4 Mo");
    const { photoId: id } = await photo(origine) as PhotoBot;
    const autreImage = await sharp(b.piece.contenu).resize(2,2).jpeg().toBuffer();
    await expect(photo(autreImage)).rejects.toThrow("Dépôt déjà utilisé");
    const { rows } = await pool.query(
      "select id,contenu from socle.pieces_interventions where organization_id=$1 and cle=$2",[organisationId,b.saisie.cle]);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(id);
    const image = await sharp(rows[0].contenu).metadata();
    expect(image.width).toBe(1);
    expect(image.exif).toBeUndefined();
  }));

test.skipIf(!url)("R4 • comptes et pièces, refus d’un fichier invalide, d’un autre bail, d’une autre organisation et des lectures directes", () =>
  avecBase(async pool => {
    const b = await logement(pool), autre = await logement(pool);
    const fichier = new File([new Uint8Array(b.piece.contenu)],"avant.png");
    const { organisationId, lotId, bailId } = b;
    const c = { action: "photo" as const, logement: { organisationId, lotId, bailId }, cle: b.saisie.cle, fichier };
    session.compte = "";
    await expect(executer(pool,c)).rejects.toThrow("refusé");
    session.compte = b.locataire;
    await expect(executer(pool,{ ...c, fichier: new File(["faux"],"avant.png") })).rejects.toThrow();
    await expect(executer(pool,{ ...c, logement: { organisationId, lotId, bailId: autre.bailId } })).rejects.toThrow("refusé");
    const premiere = await executer(pool,c) as PhotoBot;
    const { photoId } = premiere;
    expect(await executer(pool,c)).toEqual(premiere);
    const { rows: [piece] } = await pool.query("select contenu from socle.pieces_interventions where organization_id=$1 and id=$2",
      [organisationId,photoId]);
    expect(piece.contenu.subarray(0,3)).toEqual(Buffer.from([0xff,0xd8,0xff]));
    await expect(pool.query("update socle.pieces_interventions set bail_id=$3 where organization_id=$1 and id=$2",
      [organisationId,photoId,autre.bailId])).rejects.toMatchObject({ code: "23503" });
    session.compte = autre.locataire;
    await expect(executer(pool,c)).rejects.toThrow("refusé");
    await expect(executer(pool,{ action: "signaler", saisie: { ...autre.saisie, photoId } })).rejects.toThrow();
    expect((await lireEspace(pool,{ role: "locataire", organisationId }))).toMatchObject({ dossiers: [], logements: [] });
    const { rows: droits } = await pool.query(
      `select relrowsecurity and not has_table_privilege('anon',oid,'select, insert, update, delete')
          and not has_table_privilege('authenticated',oid,'select, insert, update, delete')
          and not has_table_privilege('service_role',oid,'select, insert, update, delete') protegee
       from pg_class where oid='socle.pieces_interventions'::regclass`);
    expect(droits).toEqual([{ protegee: true }]);
    const db = await pool.connect();
    try {
      const retour = readFileSync("supabase/retours-arriere/20261222092022_socle_pieces_interventions.retour.sql","utf8");
      await expect(db.query(retour)).rejects.toThrow("Retour refusé");
      await db.query("begin");
      await db.query("set local role authenticated");
      await expect(db.query("select contenu from socle.pieces_interventions")).rejects.toMatchObject({ code: "42501" });
    } finally { await db.query("rollback"); db.release(); }
  }));

export const parcoursTroisEspaces = () =>
  avecBase(async pool => {
    const application = adresseDuBanc() ? process.env.NEXT_PUBLIC_SITE_URL : null;
    const b = await logement(pool), autre = await logement(pool);
    const organisationId = b.organisationId;
    const artisan = await entreprise(pool,"Atelier " + randomUUID().slice(0,8));
    const nomAbsent = "Atelier indisponible "+randomUUID().slice(0,8);
    const absent = await entreprise(pool,nomAbsent);
    const { rows:[absence] } = await pool.query(
      `insert into public.artisan_absences(artisan_id,du,au)
       values ($1,public.aujourdhui_paris(),public.aujourdhui_paris()+2)
       returning to_char(au,'DD/MM/YYYY') fin`,[absent.artisanId]);
    const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
    const erreurs: string[] = [];
    // Le banc simule uniquement la session authentifiée. Les pages ont chacune
    // un compte fixe. Sérialiser les appels au double de getUser utilisé par 01.
    let attente = Promise.resolve();
    function avecSession<T>(compte: string, operation: () => Promise<T>) {
      const suite = attente.then(async () => {
        session.compte = compte;
        try { return await operation(); }
        finally { session.compte = ""; }
      });
      attente = suite.then(() => undefined, () => undefined);
      return suite;
    }
    const ecran = async (compte: string, espace: Espace, chemin: string) => {
      const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(application ? 15000 : 6500);
      page.on("pageerror", e => erreurs.push(e.message));
      // Second passage possible sur le build local avec trois vraies connexions.
      // L’émulateur Auth et Next emploient alors la même base de test jetable.
      const region = page.getByRole("region",{ name: "Interventions d’essai" });
      if (application) {
        const mot = randomUUID() + "!aA1";
        await pool.query("update auth.users set encrypted_password=extensions.crypt($2,extensions.gen_salt('bf')) where id=$1",[compte,mot]);
        // Même prérequis que la fixture de l’espace artisan dans seed-parcours.mjs.
        const version = Object.keys(versions.conditions_artisans).sort().at(-1);
        if (espace.role === "artisan" && version) {
          const db = await pool.connect();
          try {
            await db.query("begin");
            await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
              [compte, JSON.stringify({ sub: compte,role: "authenticated" })]);
            await db.query("set local role authenticated");
            await db.query("select public.accepter_cgu(p_version=>$1,p_source=>'compte',p_document=>'conditions_artisans')",[version]);
            await db.query("commit");
          } catch (e) { await db.query("rollback"); throw e; }
          finally { db.release(); }
        }
        await page.route("**/*",route => {
          const origine = new URL(route.request().url()).origin;
          return origine === application || origine === "http://127.0.0.1:54321" ? route.continue() : route.abort();
        });
        await page.goto(application+"/connexion");
        await page.locator("#email").fill(compte+"@test.invalid");
        await page.locator("#mot-de-passe").fill(mot);
        await page.getByRole("button",{ name: "Se connecter" }).click();
        await page.waitForURL(/\/(espaces?|agence|locataire|proprietaire|artisan)/);
        await page.goto(application+chemin);
        await region.waitFor({ timeout: 5000 }).catch(async () => {
          throw new Error(espace.role+" · "+new URL(page.url()).pathname+" · "+(await page.title()));
        });
        return region;
      }
      await page.exposeFunction("espace", () => avecSession(compte,() => lireEspace(pool,espace)));
      await page.exposeFunction("transmettre", (c: Commande) => avecSession(compte,async () => {
        if (c.action === "garantie" && "fichier" in c.depot) {
          c.depot.fichier = new File([Uint8Array.from(c.depot.fichier as unknown as number[])],"preuve.png");
        }
        if ("fichier" in c) c.fichier = new File([Uint8Array.from(c.fichier as unknown as number[])],"photo.png");
        if (c.action !== "decider") return executer(pool,c);
        return executer(pool,c,async (p,org) => {
          expect(await traiterUneLivraison(p,org,"07","facture.validee",async () => {
            throw new Error("Panne d’essai");
          })).toBe("echec");
          await distribuer(p,org);
        });
      }));
      await (await ecranDomaine("09-rendez-vous","banc-parcours.tsx",chemin))(page);
      await page.getByText("Interventions d’essai").waitFor();
      return region;
    };
    try {
      const loc = await ecran(b.locataire,{ role: "locataire", organisationId },"/locataire/"+organisationId+"/demandes");
      const prop = await ecran(b.bailleur,{ role: "bailleur", organisationId },"/espace/"+organisationId+"/incidents");
      const pro = await ecran(artisan.compte,{ role: "artisan" },"/artisan/devis");
      // Mesures sur téléphone simulé, tablette et ordinateur.
      const verifierLargeurs = async (ecran: Locator, nom: string) => {
        for (const width of [1366,768,390]) {
          const page = ecran.page();
          await page.setViewportSize({ width, height: width === 768 ? 1024 : 844 });
          expect(await ecran.evaluate(section => section.scrollWidth <= section.clientWidth + 1),nom+" · "+width).toBe(true);
          expect(await page.evaluate(() => document.documentElement.scrollWidth),nom+" · "+width).toBeLessThanOrEqual(width);
        }
      };
      await verifierLargeurs(loc,"signalement");
      await loc.locator('input[type="file"]').setInputFiles({
        name: "avant.png", mimeType: "image/png", buffer: b.piece.contenu,
      });
      await loc.getByText(/Photo enregistrée/).waitFor();
      await loc.page().reload();
      await loc.getByText(/J’ai retrouvé la photo/).waitFor();
      await loc.getByAltText("Votre photo avant envoi").waitFor();
      await verifierLargeurs(loc,"reprise");
      if (application) {
        await loc.page().goto(application+"/locataire/"+organisationId+"/incident");
        await loc.getByText(/J’ai retrouvé la photo/).waitFor();
        expect(await loc.page().getByRole("region",{ name: "Assistant de signalement" }).count()).toBe(1);
      }
      await loc.getByLabel("Pièce (facultatif)").fill("Cuisine");
      await loc.getByLabel("Élément (facultatif)").fill("Robinet");
      await loc.getByRole("button",{ name: "Envoyer le signalement" }).click();
      await loc.getByText("En attente de qualification").first().waitFor();
      if (application) await loc.page().goto(application+"/locataire/"+organisationId+"/demandes");
      await loc.page().reload();
      await loc.getByText("En attente de qualification").first().waitFor();
      expect(await avecSession(autre.bailleur,() => lireEspace(pool,{ role: "bailleur", organisationId })))
        .toMatchObject({ logements: [], dossiers: [] });
      const { rows: [incident] } = await pool.query("select id from socle.signalements where organization_id=$1",[organisationId]);
      await expect(avecSession(autre.bailleur,() => executer(pool,{ action: "qualifier",
        dossier: { organisationId, incidentId: incident.id }, decision: { imputation: "bailleur", justification: "Essai" },
      }))).rejects.toThrow("refusé");
      await prop.page().reload();
      await prop.getByAltText("Photo privée du signalement").waitFor();
      await verifierLargeurs(prop,"qualification");
      await prop.getByText("Qui pourrait prendre en charge la réparation ?").click();
      expect(await prop.getByLabel("Imputation").inputValue()).toBe("");
      expect(await prop.getByRole("link",{ name: /Entretien courant/ }).getAttribute("href")).toContain("service-public.gouv.fr/");
      await prop.getByLabel("Imputation").selectOption("bailleur");
      await prop.getByLabel("Justification").fill("Joint usé");
      await prop.getByRole("button",{ name: "Confirmer l’imputation" }).click();
      await prop.getByText("Décision initiale · Bailleur").waitFor();
      await loc.page().reload();
      await loc.getByText("Joint usé",{ exact: true }).waitFor();
      await loc.getByText("Contester cette décision").click();
      await loc.getByLabel("Motif de la contestation").fill("Motif confidentiel de test");
      await loc.getByRole("button",{ name: "Envoyer la contestation" }).click();
      await loc.getByText(/Contestation enregistrée/).waitFor();
      await prop.page().reload();
      await prop.getByText(/Contestation enregistrée · Motif confidentiel de test/).waitFor();
      await prop.getByLabel("Métier").selectOption("plomberie");
      await prop.getByLabel("Nature des travaux").selectOption("entretien_courant");
      await prop.getByRole("button",{ name: "Trouver un artisan" }).click();
      await prop.getByText(nomAbsent+" · Absent jusqu’au "+absence.fin+" inclus",{ exact:true }).waitFor();
      expect(await prop.getByRole("combobox",{ name:"Entreprise" }).locator('option[value="'+absent.artisanId+'"]').count()).toBe(0);
      await verifierLargeurs(prop,"absence temporaire");
      await prop.getByRole("combobox",{ name:"Entreprise" }).selectOption(artisan.artisanId);
      await prop.getByRole("button",{ name: "Demander un devis" }).click();
      await prop.getByText(/1 en attente de réponse/).waitFor();
      await pro.page().reload();
      await pro.getByLabel("Montant du devis TTC en euros").waitFor();
      await verifierLargeurs(pro,"devis");
      expect(await pro.textContent()).not.toContain("Motif confidentiel de test");
      await pro.getByLabel("Montant du devis TTC en euros").fill("110,00");
      await pro.getByLabel("Valable jusqu’au").fill(jourFutur(15));
      await pro.getByRole("button",{ name: "Envoyer mon devis" }).click();
      await pro.getByText("Devis envoyé.").waitFor();
      await prop.page().reload();
      await prop.getByRole("radio",{ name: /Atelier/ }).check();
      await prop.getByRole("checkbox").check();
      await prop.getByRole("button",{ name: "Confirmer le choix" }).click();
      await prop.getByText("En attente de la réponse de l’artisan",{ exact: true }).first().waitFor();
      await pro.page().reload();
      await pro.getByLabel("Accepter la mission").check();
      await pro.getByRole("button",{ name: "Confirmer la réponse" }).click();
      const proposer = async (page: Locator, debut: string) => {
        await page.getByLabel("Date",{ exact: true }).first().fill(jourFutur(15));
        await page.getByLabel("Début").first().fill(debut);
        await page.getByLabel("Fin").first().fill("11:00");
        await page.getByRole("button",{ name: "Enregistrer mes disponibilités" }).click();
      };
      await proposer(pro,"10:00");
      await pro.getByText(/Disponibilités enregistrées/).waitFor();
      await loc.page().reload();
      await proposer(loc,"09:00");
      await loc.getByRole("heading",{ name: "Rendez-vous confirmé" }).waitFor();
      const { rows: [m] } = await pool.query("select id from socle.missions_artisans where organization_id=$1",[organisationId]);
      const mission = { organisationId, interventionId: m.id };
      const date = await avecSession(b.locataire,() => consulterPlanning(pool,mission,"locataire"));
      expect(date.confirme?.id).toBeTruthy();
      for (const page of [loc,prop,pro]) {
        await page.page().reload();
        await page.getByText(/10:00|10 h 00|10 h 0/).first().waitFor();
        await verifierLargeurs(page,page === loc ? "occupant" : page === pro ? "atelier" : "bailleur");
      }
      expect(await avecSession(artisan.compte,() => consulterPlanning(pool,mission,"artisan"))).toEqual(date);
      await expect(avecSession(autre.locataire,() => consulterPlanning(pool,mission,"locataire"))).rejects.toThrow("refusé");
      await pro.getByRole("button",{ name: "Commencer les travaux" }).click();
      await pro.getByLabel("Travaux réalisés").fill("Remplacement du joint");
      if (!application) await pro.page().locator('body[data-demarrage="actualise"]').waitFor();
      await pro.getByLabel("Cause constatée").fill("Usure");
      await pro.getByRole("combobox").selectOption("oui");
      await pro.getByLabel("Montant final TTC en euros").fill("110,00");
      await pro.getByLabel("Photo après travaux").setInputFiles({
        name: "apres.png", mimeType: "image/png", buffer: await pro.page().screenshot(),
      });
      // Le retour du serveur sur le démarrage ne doit pas effacer une saisie rapide.
      expect(await pro.getByLabel("Travaux réalisés").inputValue()).toBe("Remplacement du joint");
      expect(await pro.getByLabel("Cause constatée").inputValue()).toBe("Usure");
      expect(await pro.getByRole("combobox").inputValue()).toBe("oui");
      expect(await pro.getByLabel("Montant final TTC en euros").inputValue()).toBe("110,00");
      await pro.getByRole("button",{ name: "Enregistrer le compte rendu" }).click();
      await pro.getByRole("button",{ name: "Déposer la facture fictive" }).click();
      await pro.getByText(/Facture déposée/).waitFor();
      await prop.page().reload();
      // Le diagnostic traverse le contrat sans imposer de révision.
      await prop.getByText("Réexaminer après diagnostic").click();
      const prise = prop.getByLabel("Prise en charge après diagnostic");
      expect(await prise.inputValue()).toBe("");
      await prise.selectOption("bailleur");
      await prop.getByLabel("Motif de la nouvelle décision").fill("Confirmation après examen");
      await prop.getByRole("button",{ name: "Enregistrer la nouvelle décision" }).click();
      await prop.getByText("Confirmation après examen").waitFor();
      await loc.page().reload();
      await loc.getByText("Confirmation après examen").waitFor();
      expect(await loc.textContent()).not.toContain("Remplacement du joint");
      await prop.getByLabel("Valider la facture").waitFor();
      await verifierLargeurs(prop,"facture");
      await prop.getByLabel("Valider la facture").check();
      await prop.getByLabel(/Je confirme la version/).check();
      await prop.getByRole("button",{ name: "Enregistrer la décision" }).click();
      await prop.getByText(/Facture validée. Aucun paiement/).waitFor();
      const facture = await avecSession(b.bailleur,() => executer(pool,{ action: "relire", mission }));
      await expect(avecSession(autre.bailleur,() => executer(pool,{ action: "relire", mission }))).rejects.toThrow("refusé");
      const { rows } = await pool.query("select id,donnees from socle.evenements where organization_id=$1 and type='facture.validee'",[organisationId]);
      expect(rows).toHaveLength(1);
      const { id,donnees } = rows[0];
      expect(facture).toMatchObject({ factureId: donnees.facture_id, centimes: 11000, statut: "validee" });
      if (!application) await pool.query("select socle.reprendre($1,$2,'07','R4-ESPACES')",[organisationId,id]);
      await distribuer(pool,organisationId);
      await distribuer(pool,organisationId);
      for (const page of [loc,prop,pro]) {
        await page.page().reload();
        await page.getByText(/Facture validée/).first().waitFor();
      }
      expect(await avecSession(b.bailleur,() => executer(pool,{ action: "relire", mission }))).toEqual(facture);
      expect(await avecSession(b.locataire,() => consulterPlanning(pool,mission,"locataire"))).toEqual(date);
      expect(await loc.textContent()).not.toContain("110,00");
      expect(await loc.textContent()).not.toContain(donnees.facture_id);
      expect((await pool.query("select etat,ticket from socle.journal where organization_id=$1 and evenement_id=$2 and domaine='07' order by numero",
        [organisationId,id])).rows).toEqual([
        { etat: "attente",ticket: null },
        ...(application ? [] : [{ etat: "echec",ticket: null },{ etat: "reprise",ticket: "R4-ESPACES" }]),
        { etat: "succes",ticket: null }]);
      for (const requete of ["select reference_id id from socle.suivi_incidents where organization_id=$1 and nature='facture.validee'",
        "select facture_id id from socle.references_facture where organization_id=$1"]) {
        expect((await pool.query(requete,[organisationId])).rows).toEqual([{ id: donnees.facture_id }]);
      }
      // La facture validée ne clôture pas à la place du bailleur. Un nouveau
      // dossier localisé peut aussi être classé sans consultation d’artisan.
      await prop.getByRole("button",{ name: "Clore comme résolu" }).click();
      await prop.getByText("Dossier clos",{ exact: true }).waitFor();
      // Sans réponse du locataire, ni le dépôt, ni la facture, ni la clôture
      // ne doivent produire une validation dans le domaine des artisans.
      const retours = await pool.query(
        `select e.type,l.etat from socle.evenements e join socle.livraisons l
           on l.organization_id=e.organization_id and l.evenement_id=e.id
          where e.organization_id=$1 and e.type in
            ('devis.envoye','compte_rendu.depose','compte_rendu.a_reexaminer','intervention.terminee')
          order by e.type`,[organisationId]);
      expect(retours.rows).toEqual([
        { type: "compte_rendu.a_reexaminer", etat: "succes" },
        { type: "devis.envoye", etat: "succes" },
      ]);
      // Le bailleur n’a pas répondu à la place du locataire. Ce dernier
      // conserve sa propre invitation, indépendamment de la facture.
      await loc.page().reload();
      const avis = loc.getByRole("region",{ name: "Retour sur les travaux" });
      await avis.getByText(/Le délai de sept jours/).waitFor();
      await avis.getByLabel("J’ai des réserves").check();
      await avis.getByLabel("Ce qui reste à corriger").waitFor();
      await avis.getByLabel("Les travaux sont terminés").check();
      await verifierLargeurs(loc,"avis sur les travaux");
      await avis.getByRole("button",{ name: "Envoyer mon constat" }).click();
      await avis.getByText("Travaux confirmés par les occupants").waitFor();
      await prop.page().reload();
      await prop.getByText("Travaux confirmés par les occupants").waitFor();
      expect((await pool.query("select intervention_id from socle.validations_missions where organization_id=$1",
        [organisationId])).rows).toEqual([{ intervention_id: m.id }]);
      expect(await avecSession(b.bailleur,() => executer(pool,{ action: "relire", mission }))).toEqual(facture);
      // Les dates viennent de la pièce du bailleur, jamais du constat.
      await prop.getByText("Renseigner les garanties").click();
      await prop.getByLabel("Garantie à suivre").selectOption("biennale");
      await prop.getByLabel("Date de réception sur le justificatif").fill("2025-01-02");
      const fin = prop.getByLabel("Échéance à vérifier et corriger");
      expect(await fin.inputValue()).toBe("2027-01-02");
      await fin.fill("2031-02-28");
      await prop.getByLabel(/Justificatif privé/).setInputFiles({
        name: "preuve.png", mimeType: "image/png", buffer: await prop.page().screenshot(),
      });
      await prop.getByRole("button",{ name: "Enregistrer le suivi" }).click();
      await prop.getByText(/repère au 2031-02-28/).waitFor();
      await prop.page().reload();
      await prop.getByRole("button",{ name: "Voir le justificatif" }).click();
      await prop.getByAltText(/Justificatif · Bon fonctionnement/).waitFor();
      await verifierLargeurs(prop,"justificatif privé");
      await loc.page().reload();
      expect(await loc.textContent()).not.toContain("2031-02-28");
      expect(await loc.getByText("Garanties des travaux").count()).toBe(0);
      const signaler = async () => {
        await loc.getByText(/Nouveau signalement ·/).click();
        await loc.locator('input[type="file"]').setInputFiles({
          name: "fuite.png", mimeType: "image/png", buffer: b.piece.contenu,
        });
        await loc.getByLabel("Pièce (facultatif)").fill("Cuisine");
        const bouton = loc.getByRole("button",{ name: "Envoyer le signalement" });
        await bouton.click();
        await loc.getByText(/Indiquez la pièce et l’élément/).waitFor();
        await loc.getByLabel("Élément (facultatif)").fill("Robinet");
        await bouton.click();
        await loc.getByText("En attente de qualification",{ exact: true }).waitFor();
      };
      await loc.page().reload();
      await signaler();
      await prop.page().reload();
      await prop.getByText("À la date de cette nouvelle panne").waitFor();
      await prop.getByText(/Bon fonctionnement · 2 ans minimum · avant le repère \(2031-02-28\)/).waitFor();
      await prop.getByRole("button",{ name: "Classer sans suite" }).click();
      await prop.getByText("Dossier clos",{ exact: true }).nth(1).waitFor();
      await loc.page().reload();
      await signaler();
      for (const session of [loc,prop]) {
        await session.page().reload();
        await session.getByText("Récidive possible après clôture").nth(1).waitFor();
        const liens = session.getByRole("link",{ name: /Voir le dossier précédent/ });
        expect(await liens.count()).toBe(2);
        const cibles = await liens.evaluateAll(liste => liste.map(l => l.getAttribute("href")));
        expect(new Set(cibles).size).toBe(2);
        expect(cibles).toContain("#incident-"+incident.id);
        for (const cible of cibles) {
          expect(cible).toMatch(/^#incident-[0-9a-f-]{36}$/);
          expect(await session.locator(cible!).getByText("Dossier clos",{ exact: true }).count()).toBe(1);
        }
        await verifierLargeurs(session,"récidive");
      }
      expect(erreurs).toEqual([]);
    } catch (e) {
      if (erreurs.length) throw new Error(erreurs.join(", "),{ cause: e });
      throw e;
    } finally { await navigateur.close(); }
  });
