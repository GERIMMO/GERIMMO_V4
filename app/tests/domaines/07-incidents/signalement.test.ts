import "./recidives";
import "./bot";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, logement, nouveauCompte, session, url } from "../../socle/banc-intervention";
import { preparerQualification, preparerSignalement, type Qualification, type Signalement } from "@/domaines/07-incidents/signalement";
import { apercuBailleur, declarerIncident, lireIncident, qualifierIncident, type Dossier } from "@/socle/signalements";
import { ecranDomaine } from "../../socle/navigateur";
import { dansTransaction } from "@/socle/transaction";

const choix: Qualification = { imputation: "bailleur", justification: "Vétusté constatée" };
const saisie: Signalement = {
  organisationId: randomUUID(), lotId: randomUUID(), bailId: randomUUID(), cle: randomUUID(),
  photoId: randomUUID(), auteur: "locataire", titre: "", urgent: false, description: "",
};

test("une photo seule suffit au locataire, un titre suffit au bailleur", () => {
  expect(preparerSignalement(saisie)).toEqual(saisie);
  expect(preparerSignalement({ ...saisie, titre: " Fuite ", auteur: "bailleur", bailId: null, photoId: null }).titre).toBe("Fuite");
  expect(() => preparerSignalement({ ...saisie, auteur: "bailleur", titre: " " })).toThrow("Titre");
  expect(() => preparerQualification({ ...choix, justification: " " })).toThrow("justifiez");
  expect(() => preparerQualification({ ...choix, imputation: "inconnue" as "tiers" })).toThrow("justifiez");
});

test.each([{ photoId: null }, { bailId: null }, { cle: "test" }, { description: "x".repeat(2001) }])(
  "un dossier locatif incomplet ou invalide est refusé %#", changement => {
    expect(() => preparerSignalement({ ...saisie, ...changement })).toThrow();
  });

test.skipIf(!url)("incident SQL, double envoi, alerte unique, qualification motivée et retour protégé", () => avecBase(async pool => {
  const b = await logement(pool);
  session.compte = b.locataire;
  const signaler = (s = b.saisie) => declarerIncident(pool, s, b.depot);
  const [d, reprise] = await Promise.all([signaler(), signaler()]);
  expect(d).toEqual(reprise);
  await expect(signaler({ ...b.saisie, urgent: false })).rejects.toThrow("différent");
  const consulter = () => lireIncident(pool, d, "locataire");
  expect(await consulter()).toEqual({ titre: "", description: "", photo: true, urgent: true, qualifie: false });
  await expect(qualifierIncident(pool, d, choix)).rejects.toThrow("refusé");
  session.compte = b.bailleur;
  await expect(qualifierIncident(pool, d, { ...choix, justification: " " })).rejects.toThrow("justifiez");
  const [id, second] = await Promise.all([qualifierIncident(pool, d, choix), qualifierIncident(pool, d, choix)]);
  expect(id).toBe(second);
  await expect(qualifierIncident(pool, d, { ...choix, imputation: "tiers" })).rejects.toThrow("déjà");
  const { rows } = await pool.query("select type,donnees from socle.evenements where organization_id=$1 order by type", [b.organisationId]);
  expect(rows).toEqual([
    { type: "incident.qualifie", donnees: { incident_id: d.incidentId, qualification_id: id } },
    { type: "incident.rattache", donnees: { incident_id: d.incidentId, bail_id: b.bailId } },
    { type: "incident.signale", donnees: { incident_id: d.incidentId, lot_id: b.lotId } },
  ]);
  const alertes = await pool.query("select id from socle.signalements where organization_id=$1 and alerte_prete", [b.organisationId]);
  expect(alertes.rows).toEqual([{ id: d.incidentId }]);
  const rls = await pool.query("select relrowsecurity from pg_class where oid='socle.signalements'::regclass");
  expect(rls.rows[0].relrowsecurity).toBe(true);
  for (const role of ["anon", "authenticated", "service_role"]) {
    const droits = await pool.query("select has_table_privilege($1,'socle.signalements','select,insert,update,delete') as acces", [role]);
    expect(droits.rows[0].acces).toBe(false);
  }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221152003_socle_signalements.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("I1, refuser une pièce étrangère, un autre logement, un bail terminé ou un compte révoqué", () => avecBase(async pool => {
  const a = await logement(pool), b = await logement(pool);
  session.compte = a.locataire;
  for (const erreur of [
    { organisationId: b.organisationId }, { auteurId: b.locataire }, { lotId: b.lotId },
    { bailId: b.bailId }, { photoId: randomUUID() }, { prive: false }, { imageVerifiee: false },
  ]) {
    await expect(declarerIncident(pool, a.saisie, async () => ({ ...a.piece, ...erreur }))).rejects.toThrow("Photo");
  }
  for (const erreur of [{ lotId: b.lotId }, { bailId: b.bailId }, { organisationId: b.organisationId }, b.saisie]) {
    await expect(declarerIncident(pool, { ...a.saisie, ...erreur }, a.depot)).rejects.toThrow("refusé");
  }
  expect((await pool.query("select id from socle.signalements where organization_id=$1", [a.organisationId])).rows).toEqual([]);
  const d = await declarerIncident(pool, a.saisie, a.depot);
  // Même une erreur du serveur ne peut mélanger les références en base.
  await expect(pool.query("update socle.signalements set bail_id=$1 where id=$2", [b.bailId, d.incidentId]))
    .rejects.toMatchObject({ code: "23503" });
  session.compte = b.bailleur;
  await expect(lireIncident(pool, d, "bailleur")).rejects.toThrow("refusé");
  await expect(qualifierIncident(pool, d, choix)).rejects.toThrow("refusé");
  session.compte = a.locataire;
  await dansTransaction(pool, async db => {
    await db.query("update public.baux set etat='termine',date_sortie_reelle='2025-12-01' where id=$1", [a.bailId]);
    await db.query("update public.lots set etat='disponible' where id=$1", [a.lotId]);
  });
  await expect(lireIncident(pool, d, "locataire")).rejects.toThrow("refusé");
  await expect(declarerIncident(pool, a.saisie, a.depot)).rejects.toThrow("refusé");
  session.compte = "";
  await expect(lireIncident(pool, d, "locataire")).rejects.toThrow("refusé");
}));

test.skipIf(!url)("la consultation revérifie la photo et la détention au moment de l’ouverture", () => avecBase(async pool => {
  const b = await logement(pool);
  session.compte = b.locataire;
  const d = await declarerIncident(pool, b.saisie, b.depot);
  await expect(apercuBailleur(pool, d, b.depot)).rejects.toThrow("refusé");
  session.compte = b.bailleur;
  expect((await apercuBailleur(pool, d, b.depot)).photoPrivee).toBe("data:image/png;base64," + b.piece.contenu.toString("base64"));
  await expect(apercuBailleur(pool, d, async () => ({ ...b.piece, contenu: Buffer.from("%PDF-1.7") }))).rejects.toThrow("Photo");
  await expect(apercuBailleur(pool, d, async () => null)).rejects.toThrow("Photo");
  await pool.query("update public.detentions set date_fin='2024-12-01' where lot_id=$1", [b.lotId]);
  let lectures = 0;
  await expect(apercuBailleur(pool, d, async () => { lectures++; return b.piece; })).rejects.toThrow("refusé");
  expect(lectures).toBe(0);
  await expect(qualifierIncident(pool, d, choix)).rejects.toThrow("refusé");
}));

test.skipIf(!url)("un colocataire en préavis peut déclarer jusqu’à son départ", () => avecBase(async pool => {
  const b = await logement(pool);
  const compte = await nouveauCompte(pool, b.organisationId, "locataire");
  const personne = randomUUID();
  await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Test','Colocataire')",
    [personne, b.organisationId, compte]);
  await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
    [b.organisationId, b.bailId, personne]);
  await dansTransaction(pool, async db => {
    await db.query("update public.baux set etat='preavis' where id=$1", [b.bailId]);
    await db.query("update public.lots set etat='preavis' where id=$1", [b.lotId]);
  });
  session.compte = compte;
  const d = await declarerIncident(pool, b.saisie, async () => ({ ...b.piece, auteurId: compte }));
  await pool.query("update public.bail_personnes set date_depart=public.aujourdhui_paris() where person_id=$1", [personne]);
  await expect(lireIncident(pool, d, "locataire")).rejects.toThrow("refusé");
  session.compte = b.locataire;
  expect((await lireIncident(pool, d, "locataire")).photo).toBe(true);
}));

test.skipIf(!url)("I2, seul le bail certain donne accès au locataire", () => avecBase(async pool => {
  const b = await logement(pool);
  session.compte = b.bailleur;
  const unique = await declarerIncident(pool, b.proprietaire, b.depot);
  const { organisationId } = b;
  const lotId = randomUUID();
  const db = await pool.connect();
  const contrats = ["Cour", "Rue"].map(nom => ({ nom, personne: randomUUID(), bailId: randomUUID() }));
  try {
    await db.query("begin");
    await db.query(`insert into public.lots(id,organization_id,bien_id,nom,etat,surface_m2,colocation_loyer_reference)
      select $1,organization_id,bien_id,'Deux chambres','loue',60,900 from public.lots where id=$2`, [lotId, b.lotId]);
    await db.query(`insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut)
      select organization_id,$1,person_id,100,'2024-01-01' from public.detentions where lot_id=$2`, [lotId, b.lotId]);
    for (const c of contrats) {
      const { rows: [chambre] } = await db.query(
        `insert into public.lot_chambres(organization_id,lot_id,nom,surface_m2,volume_m3,description,espaces_partages)
         values($1,$2,$3,12,30,'Porte','Cuisine') returning id`, [organisationId, lotId, c.nom]);
      await db.query("insert into public.persons(id,organization_id,nom,prenom) values ($1,$2,'Test',$3)",
        [c.personne, organisationId, c.nom]);
      await db.query(`insert into public.baux(id,organization_id,lot_id,type,etat,loyer_hc,charges,date_debut,locataire_principal,chambre_id)
        values ($1,$2,$3,'colocation','actif',450,50,'2024-04-01',$4,$5)`, [c.bailId, organisationId, lotId, c.personne, chambre.id]);
    }
    await db.query("commit");
  } catch (erreur) {
    await db.query("rollback");
    throw erreur;
  } finally { db.release(); }
  const chambre = await nouveauCompte(pool, organisationId, "locataire");
  await pool.query("update public.persons set account_id=$1 where id=$2", [chambre, contrats[0].personne]);
  const lot = await declarerIncident(pool, { ...b.proprietaire, lotId, cle: randomUUID() }, b.depot);
  const explicite = await declarerIncident(pool, { ...b.proprietaire, lotId, cle: randomUUID(), bailId: contrats[0].bailId }, b.depot);
  expect((await lireIncident(pool, lot, "bailleur")).titre).toBe("Fuite au lavabo");
  session.compte = b.locataire;
  expect((await lireIncident(pool, unique, "locataire")).photo).toBe(false);
  await expect(lireIncident(pool, explicite, "locataire")).rejects.toThrow("refusé");
  session.compte = chambre;
  expect((await lireIncident(pool, explicite, "locataire")).photo).toBe(false);
  await expect(lireIncident(pool, lot, "locataire")).rejects.toThrow("refusé");
  const liens = await pool.query("select donnees from socle.evenements where organization_id=$1 and type='incident.rattache'", [b.organisationId]);
  expect(liens.rows.map(r => r.donnees.incident_id).sort()).toEqual([unique.incidentId, explicite.incidentId].sort());
}));

test.skipIf(!url)("I1 et I2 sur téléphone et ordinateur, une photo et un envoi malgré la réponse perdue", () => avecBase(async pool => {
  const b = await logement(pool);
  const afficher = await ecranDomaine("07-incidents", "banc-signalement.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(4500);
    const erreurs: string[] = [];
    const saisieProtegee = () => page.evaluate(() =>
      !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
    page.on("pageerror", e => erreurs.push(e.message));
    let depots = 0, essais = 0;
    let dossier: Dossier | undefined;
    session.compte = b.locataire;
    await page.exposeFunction("initialiser", () => session.compte === b.locataire
      ? b.saisie : apercuBailleur(pool, dossier!, b.depot));
    await page.exposeFunction("image", (octets: number[], cle: string) => {
      b.piece.contenu = Buffer.from(octets);
      expect(cle).toBe(b.saisie.cle);
      depots++;
      return b.saisie.photoId;
    });
    await page.exposeFunction("envoyer", async (s: Signalement) => {
      expect(s).toEqual(b.saisie);
      const retour = await declarerIncident(pool, s, b.depot);
      if (dossier) expect(retour).toEqual(dossier);
      dossier = retour;
      if (++essais === 1) throw new Error("Réponse perdue sur le banc.");
    });
    await page.exposeFunction("confirmer", async (q: Qualification) => {
      expect(q).toEqual(choix);
      await qualifierIncident(pool, dossier!, q);
    });
    const largeur = async () => {
      for (const width of [390, 768, 1366]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
      await page.setViewportSize({ width: 390, height: 844 });
    };
    await afficher(page);
    const ajouter = page.getByText("Ajouter une photo", { exact: true });
    await ajouter.waitFor();
    await largeur();
    const [selecteur] = await Promise.all([page.waitForEvent("filechooser"), ajouter.click()]);
    await selecteur.setFiles({ name: "test.png", mimeType: "image/png", buffer: await page.screenshot() });
    await page.getByLabel("Incident urgent").check();
    await page.getByRole("button", { name: "Envoyer le signalement" }).click();
    await page.getByRole("alert").waitFor();
    expect(await page.getByLabel("Incident urgent").isDisabled()).toBe(true);
    expect(await saisieProtegee()).toBe(true);
    await page.getByRole("button", { name: "Réessayer" }).click();
    await page.getByText("Signalement enregistré", { exact: false }).waitFor();
    expect([depots, essais]).toEqual([1, 2]);
    expect(await saisieProtegee()).toBe(false);
    session.compte = b.bailleur;
    await afficher(page);
    const photo = page.getByRole("img", { name: "Photo privée du signalement" });
    await photo.waitFor();
    expect(await photo.evaluate(async (element: HTMLImageElement) => {
      await element.decode();
      return element.naturalWidth;
    })).toBe(390);
    await page.getByText("Incident urgent").waitFor();
    await page.getByRole("combobox", { name: "Imputation" }).selectOption("bailleur");
    await largeur();
    await page.getByLabel("Justification").fill("   ");
    await page.getByRole("button").click();
    await page.getByRole("alert").waitFor();
    await page.getByLabel("Justification").fill(choix.justification);
    expect(await saisieProtegee()).toBe(true);
    await page.getByRole("button").click();
    await page.getByText("Imputation enregistrée", { exact: false }).waitFor();
    expect((await lireIncident(pool, dossier!, "bailleur")).qualifie).toBe(true);
    expect(erreurs).toEqual([]);
    expect(await saisieProtegee()).toBe(false);
  } finally { await navigateur.close(); }
}));
