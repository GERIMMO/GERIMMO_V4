// La recette intégrale lance explicitement cette entrée de 07.
import "./entretien";
import "./echanges-travaux";
import "./garanties";
import "./reponse-travaux";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, logement, nouveauCompte, session, url } from "../../socle/banc-intervention";
import { missionTest } from "../../socle/banc-missions";
import { lireEspace } from "@/socle/interventions/lecture";
import { ecranDomaine } from "../../socle/navigateur";
import { suivreIncident, verifierSuite, type Etape, type FaitSuivi } from "@/domaines/07-incidents/suivi";
import { declarerIncident, qualifierIncident } from "@/socle/signalements";
import { factureTest } from "../../socle/banc-factures";
import { dansTransaction } from "@/socle/transaction";
import { contesterDecision, noterCauseDifferente, reviserDecision, voirImputation } from "@/socle/imputations";
import { consulterSuivi, livrerSuivi } from "@/socle/suivi-incidents";

const etape = (nature: FaitSuivi, reference = "1", intervention = "1"): Etape => ({ nature, reference, intervention });
const acceptee = [etape("artisan.choisi"), etape("intervention.acceptee")];

test("sans choix humain ni acceptation il n’y a pas de rendez-vous", () => {
  expect(suivreIncident(false, []).situation).toBe("En attente de qualification");
  expect(suivreIncident(true, []).situation).toBe("Artisan à choisir");
  expect(() => verifierSuite([], etape("intervention.acceptee"))).toThrow("Choix");
  expect(() => verifierSuite(acceptee.slice(0, 1), etape("intervention.planifiee"))).toThrow("Accord");
  expect(() => verifierSuite(acceptee, etape("intervention.refusee"))).toThrow("Réponse");
  expect(() => verifierSuite(acceptee, etape("artisan.choisi", "2", "2"))).toThrow("déjà");
});

test("une libération neutralise une ancienne confirmation dans les deux ordres", () => {
  const rdv = etape("intervention.planifiee");
  const fin = etape("creneau.libere");
  for (const dates of [[rdv, fin], [fin, rdv]]) {
    const fil = [...acceptee, ...dates];
    expect(suivreIncident(true, fil).situation).toBe("Rendez-vous annulé");
    expect(() => verifierSuite(fil, etape("facture.validee"))).toThrow("Confirmation");
    const suite = [...fil, etape("intervention.planifiee", "2")];
    expect(suivreIncident(true, suite).situation).toBe("Rendez-vous reprogrammé");
    expect(() => verifierSuite(suite, etape("facture.validee"))).not.toThrow();
  }
});

test("un report incomplet ou une seconde facture ne valident rien", () => {
  const premier = [...acceptee, etape("intervention.planifiee")];
  const attente = [...premier, etape("intervention.planifiee", "2")];
  expect(suivreIncident(true, attente).situation).toBe("Changement de date en cours");
  expect(() => verifierSuite(attente, etape("facture.validee"))).toThrow("Confirmation");
  expect(() => verifierSuite([...premier, etape("facture.validee")], etape("facture.validee", "2"))).toThrow("déjà");
});

async function situation(pool: Pool) {
  const b = await logement(pool);
  session.compte = b.locataire;
  const dossier = await declarerIncident(pool, b.saisie, b.depot);
  session.compte = b.bailleur;
  const qualification = await qualifierIncident(pool, dossier, { imputation: "bailleur", justification: "Réparation fictive" });
  const incident = dossier.incidentId;
  const org = b.organisationId;
  const emettre = async (type: FaitSuivi, cle: string, contenu: Record<string, string>) =>
    (await pool.query("select socle.emettre($1,$2,$3,$4) as id", [org, type, cle, contenu])).rows[0].id as string;
  const choix = (id: string, q = qualification) => emettre("artisan.choisi", id, {
    incident_id: incident, qualification_id: q, intervention_id: id, artisan_id: randomUUID(), devis_id: randomUUID(),
  });
  const reponse = (id: string, accepte: boolean, lien = incident) =>
    emettre(accepte ? "intervention.acceptee" : "intervention.refusee", id, { incident_id: lien, intervention_id: id });
  const date = (id: string, creneau: string, libre = false) => emettre(libre ? "creneau.libere" : "intervention.planifiee",
    creneau, { intervention_id: id, creneau_id: creneau });
  const livrer = (type: FaitSuivi) => livrerSuivi(pool, org, type);
  const voir = () => consulterSuivi(pool, dossier, "bailleur");
  return { ...b, org, incident, qualification, dossier, emettre, choix, reponse, date, livrer, voir };
}

test.skipIf(!url)("suivi incident SQL, refus, choix humain suivant, report puis facture unique", () => avecBase(async pool => {
  const b = await situation(pool);
  const ancien = randomUUID(), id = randomUUID(), c1 = randomUUID(), c2 = randomUUID();
  await b.choix(ancien);
  expect(await b.livrer("artisan.choisi")).toBe("succes");
  await b.reponse(ancien, false);
  expect(await b.livrer("intervention.refusee")).toBe("succes");
  expect((await b.voir()).situation).toBe("Nouvel artisan à choisir");
  await b.choix(id);
  expect(await b.livrer("artisan.choisi")).toBe("succes");
  await b.reponse(id, true);
  expect(await b.livrer("intervention.acceptee")).toBe("succes");
  await b.date(id, c1);
  await b.date(id, c1, true);
  expect(await b.livrer("creneau.libere")).toBe("succes");
  expect(await b.livrer("intervention.planifiee")).toBe("succes");
  expect((await b.voir()).situation).toBe("Rendez-vous annulé");
  await b.date(id, c2);
  expect(await b.livrer("intervention.planifiee")).toBe("succes");
  expect((await b.voir()).situation).toBe("Rendez-vous reprogrammé");
  const facture = randomUUID();
  const valider = (cle: string) => b.emettre("facture.validee", cle, { facture_id: facture, intervention_id: id });
  expect(await valider(facture)).toBe(await valider(facture));
  expect(await b.livrer("facture.validee")).toBe("succes");
  expect(await b.livrer("facture.validee")).toBe("vide");
  // Même si un émetteur redonne une clé différente à la même référence.
  await valider(randomUUID());
  expect(await b.livrer("facture.validee")).toBe("succes");
  const suivi = await b.voir();
  expect(suivi.etapes).toEqual(["Incident signalé", "Incident qualifié", "Artisan choisi", "Mission refusée",
    "Artisan choisi", "Mission acceptée", "Ancien créneau libéré", "Rendez-vous reprogrammé", "Facture validée"]);
  expect((await pool.query(
    "select evenement_id from socle.suivi_incidents where organization_id=$1 and nature='facture.validee'", [b.org])).rowCount).toBe(1);
  session.compte = b.locataire;
  expect(await consulterSuivi(pool, b.dossier, "locataire")).toEqual(suivi);
  expect(JSON.stringify(suivi)).not.toMatch(/[0-9a-f]{8}-|Réparation fictive/);
  const afficher = await ecranDomaine("07-incidents", "banc-suivi.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage();
    page.setDefaultTimeout(5000);
    await page.exposeFunction("consulter", () => consulterSuivi(pool, b.dossier, "locataire"));
    await afficher(page);
    await page.getByRole("status").waitFor();
    expect(await page.getByRole("status").textContent()).toBe("Facture validée");
    expect(await page.getByRole("listitem").allTextContents()).toEqual(suivi.etapes);
    for (const width of [390, 768, 1366]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  } finally { await navigateur.close(); }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221154903_socle_suivi_incidents.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("I3, une réponse en avance attend une reprise du bon dossier avec ticket", () => avecBase(async pool => {
  const b = await situation(pool);
  const id = randomUUID();
  const evenement = await b.reponse(id, true);
  expect(await b.livrer("intervention.acceptee")).toBe("echec");
  expect((await b.voir()).situation).toBe("Artisan à choisir");
  await b.choix(id);
  expect(await b.livrer("artisan.choisi")).toBe("succes");
  expect(await b.livrer("intervention.acceptee")).toBe("vide");
  await pool.query("select socle.reprendre($1,$2,'07','I3-REPRISE')", [b.org, evenement]);
  expect(await b.livrer("intervention.acceptee")).toBe("succes");
  const traces = await pool.query(
    "select etat,ticket from socle.journal where organization_id=$1 and evenement_id=$2 and domaine='07' order by numero",
    [b.org, evenement]);
  expect(traces.rows).toEqual([
    { etat: "attente", ticket: null }, { etat: "echec", ticket: null },
    { etat: "reprise", ticket: "I3-REPRISE" }, { etat: "succes", ticket: null },
  ]);
  expect((await b.voir()).etapes.filter(e => e === "Mission acceptée")).toHaveLength(1);
}));

test.skipIf(!url)("refuser une qualification étrangère, deux choix actifs et un dossier incohérent", () => avecBase(async pool => {
  const b = await situation(pool);
  const id = randomUUID();
  await b.choix(randomUUID(), randomUUID());
  expect(await b.livrer("artisan.choisi")).toBe("echec");
  await b.choix(id);
  expect(await b.livrer("artisan.choisi")).toBe("succes");
  await b.choix(randomUUID());
  expect(await b.livrer("artisan.choisi")).toBe("echec");
  await b.reponse(id, true, randomUUID());
  expect(await b.livrer("intervention.acceptee")).toBe("echec");
  expect((await b.voir()).etapes).toEqual(["Incident signalé", "Incident qualifié", "Artisan choisi"]);
}));

test.skipIf(!url)("deux livraisons concurrentes ne peuvent pas affecter deux artisans au même dossier", () => avecBase(async pool => {
  const b = await situation(pool);
  const a = randomUUID(), c = randomUUID();
  await Promise.all([b.choix(a), b.choix(c)]);
  const resultats = await Promise.all([b.livrer("artisan.choisi"), b.livrer("artisan.choisi")]);
  expect(resultats.sort()).toEqual(["echec", "succes"]);
  expect((await b.voir()).etapes.filter(e => e === "Artisan choisi")).toHaveLength(1);
  const { rows: [choix] } = await pool.query(
    "select intervention_id from socle.suivi_incidents where organization_id=$1", [b.org]);
  await b.emettre("artisan.choisi", randomUUID(), {
    incident_id: b.incident, intervention_id: choix.intervention_id, qualification_id: b.qualification,
    devis_id: randomUUID(), artisan_id: randomUUID(),
  });
  expect(await b.livrer("artisan.choisi")).toBe("echec");
  expect((await b.voir()).etapes.filter(e => e === "Artisan choisi")).toHaveLength(1);
}));

test.skipIf(!url)("une libération vaut même si l’ancienne confirmation ne parvient qu’après la facture", () => avecBase(async pool => {
  const b = await situation(pool);
  const id = randomUUID(), premiere = randomUUID(), seconde = randomUUID(), facture = randomUUID();
  await b.choix(id);
  await b.reponse(id, true);
  await b.date(id, premiere, true);
  await b.date(id, seconde);
  await b.emettre("facture.validee", facture, { facture_id: facture, intervention_id: id });
  for (const fait of ["artisan.choisi","intervention.acceptee","creneau.libere","intervention.planifiee","facture.validee"] as const) {
    expect(await b.livrer(fait)).toBe("succes");
  }
  await b.date(id, premiere);
  expect(await b.livrer("intervention.planifiee")).toBe("succes");
  const fil = await b.voir();
  expect(fil.situation).toBe("Facture validée");
  expect(fil.etapes).toContain("Rendez-vous reprogrammé");
  expect(fil.etapes).not.toContain("Rendez-vous confirmé");
}));

test.skipIf(!url)("aucune association par simple identifiant entre deux organisations", () => avecBase(async pool => {
  const a = await situation(pool), b = await situation(pool);
  const id = randomUUID();
  await a.choix(id);
  expect(await a.livrer("artisan.choisi")).toBe("succes");
  await b.reponse(id, true);
  expect(await b.livrer("intervention.acceptee")).toBe("echec");
  await expect(a.voir()).rejects.toThrow("refusé");
  await expect(consulterSuivi(pool, { ...a.dossier, organisationId: b.org }, "bailleur")).rejects.toThrow("refusé");
  session.compte = b.locataire;
  await expect(consulterSuivi(pool, a.dossier, "locataire")).rejects.toThrow("refusé");
  expect((await pool.query("select relrowsecurity from pg_class where oid='socle.suivi_incidents'::regclass")).rows[0].relrowsecurity).toBe(true);
  for (const role of ["anon", "authenticated", "service_role"]) {
    const droits = await pool.query("select has_table_privilege($1,'socle.suivi_incidents','select,insert,update,delete') as acces", [role]);
    expect(droits.rows[0].acces).toBe(false);
  }
}));

test.skipIf(!url)("imputation • le devis accepté, la mission, la facture et le suivi restent intacts après révision", () =>
  avecBase(async pool => {
    const { b, a, mission, version } = await factureTest(pool);
    const facture = version();
    const id = await facture.deposer();
    for (const fait of ["artisan.choisi","intervention.acceptee","intervention.planifiee"] as const) {
      expect(await livrerSuivi(pool,b.org,fait)).toBe("succes");
    }
    // Comparer toutes les colonnes sur des pièces existantes du banc de 00.
    // Les comptes seuls ne détecteraient pas une modification du montant.
    const etat = async () => (await pool.query(
      `select (select jsonb_agg(d order by d.devis_id) from socle.devis_artisans d
                  where d.organization_id=$1 and d.incident_id=$2) devis,
              (select to_jsonb(m) from socle.missions_artisans m
                  where m.organization_id=$1 and m.id=$3) mission,
              (select jsonb_agg(f order by f.id) from socle.factures_missions f
                  where f.organization_id=$1 and f.intervention_id=$3) factures,
              (select jsonb_agg(s order by s.evenement_id) from socle.suivi_incidents s
                  where s.organization_id=$1 and s.incident_id=$2) suivi`,[b.org,b.dossier.incidentId,mission.interventionId])).rows[0];
    const avant = await etat();
    expect(avant.devis).toHaveLength(2);
    expect(avant.mission).toMatchObject({ devis_id: a.devisId, choisi_par: b.bailleur });
    expect(avant.factures).toMatchObject([{ id, document_id: facture.documentId }]);
    expect(avant.suivi).toHaveLength(3);
    await dansTransaction(pool,db => noterCauseDifferente(db,b.dossier,mission.interventionId));
    session.compte = b.bailleur;
    await reviserDecision(pool,b.dossier,{ imputation: "locataire", justification: "Cause différente observée" });
    expect(await etat()).toEqual(avant);
    session.compte = b.locataire;
    await contesterDecision(pool,b.dossier,"revision","Vérifier le diagnostic");
    expect(await etat()).toEqual(avant);
  }));

test.skipIf(!url)("imputation • cause différente, deux décisions motivées et contestations sans dette ni événement parasite", () =>
  avecBase(async pool => {
    const b = await situation(pool);
    const id = randomUUID();
    await b.choix(id);
    expect(await b.livrer("artisan.choisi")).toBe("succes");
    const diagnostic = (mission = id) => dansTransaction(pool,db => noterCauseDifferente(db,b.dossier,mission));
    await expect(diagnostic()).rejects.toThrow("Accord");
    await b.reponse(id,true);
    expect(await b.livrer("intervention.acceptee")).toBe("succes");
    await expect(diagnostic(randomUUID())).rejects.toThrow("Accord");
    const revision = { imputation: "locataire", justification: "Nouveau motif fictif" } as const;
    const relire = () => voirImputation(pool,b.dossier,"bailleur");
    const reexaminer = () => reviserDecision(pool,b.dossier,revision);
    const etat = async () => (await pool.query(
      `select (select count(*) from public.appels_loyer where organization_id=$1) appels,
        (select count(*) from public.ecritures where organization_id=$1) ecritures,
        (select count(*) from socle.evenements where organization_id=$1) faits,
        (select imputation from socle.signalements where organization_id=$1 and id=$2) origine`,
      [b.org,b.incident])).rows[0];
    const avant = await etat();
    await expect(reexaminer()).rejects.toThrow("indisponible");
    expect(await relire()).toMatchObject({ initiale: { imputation: "bailleur" }, revision: null, revisable: false });
    session.compte = b.locataire;
    const contester = (motif = "Cause à vérifier") => contesterDecision(pool,b.dossier,"initiale",motif);
    await expect(contester(" ")).rejects.toThrow("motif");
    await expect(contesterDecision(pool,b.dossier,"revision","Anticipée")).rejects.toThrow("Actualisez");
    await Promise.all([contester(),contester()]);
    await expect(contester("Autre texte")).rejects.toThrow("Actualisez");
    // En attendant l’événement 10/20, simuler uniquement la livraison privée 07.
    await Promise.all([diagnostic(),diagnostic()]);
    await expect(reexaminer()).rejects.toThrow("refusé");
    session.compte = b.bailleur;
    expect(await relire()).toMatchObject({ initiale: { contestations: ["Cause à vérifier"] },
      revision: null, causeDifferente: true, revisable: true });
    await expect(reviserDecision(pool,b.dossier,{ ...revision, justification: "" })).rejects.toThrow("justifiez");
    await Promise.all([reexaminer(),reexaminer()]);
    await expect(reviserDecision(pool,b.dossier,{ ...revision, imputation: "tiers" })).rejects.toThrow("indisponible");
    session.compte = b.locataire;
    expect(await voirImputation(pool,b.dossier,"locataire")).toMatchObject({
      initiale: { justification: "Réparation fictive" }, revision, contestable: "revision", revisable: false,
    });
    await contesterDecision(pool,b.dossier,"revision","Désaccord sur la révision");
    expect(await etat()).toEqual(avant);
    expect((await pool.query("select etape from socle.reexamens_imputation where organization_id=$1",[b.org])).rows).toHaveLength(4);
    await expect(pool.query(readFileSync("supabase/retours-arriere/20261222123146_socle_reexamen_imputation.retour.sql","utf8")))
      .rejects.toThrow("Retour refusé");
  }));

test.skipIf(!url)("imputation • accès refusé aux autres dossiers et aux rôles techniques bruts", () =>
  avecBase(async pool => {
    const b = await situation(pool);
    const autre = await logement(pool);
    session.compte = autre.locataire;
    await expect(voirImputation(pool,b.dossier,"locataire")).rejects.toThrow("refusé");
    await expect(contesterDecision(pool,b.dossier,"initiale","Essai")).rejects.toThrow("refusé");
    session.compte = autre.bailleur;
    await expect(reviserDecision(pool,b.dossier,{ imputation: "tiers", justification: "Essai" })).rejects.toThrow("refusé");
    const resultat = await pool.query(
      `select relrowsecurity and not has_table_privilege('authenticated',oid,'select, insert, update, delete')
         and not has_table_privilege('anon',oid,'select, insert, update, delete')
         and not has_table_privilege('service_role',oid,'select, insert, update, delete') protegee
       from pg_class where oid='socle.reexamens_imputation'::regclass`);
    expect(resultat.rows).toEqual([{ protegee: true }]);
  }));

test.skipIf(!url)("imputation • chacun des colocataires lit sa contestation, seul le bailleur reçoit les deux", () =>
  avecBase(async pool => {
    const b = await situation(pool);
    const autre = await nouveauCompte(pool,b.org,"locataire");
    const personne = randomUUID();
    await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Test','Colocataire')",
      [personne,b.org,autre]);
    await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
      [b.org,b.bailId,personne]);
    const consulter = () => voirImputation(pool,b.dossier,"locataire");
    session.compte = b.locataire;
    await contesterDecision(pool,b.dossier,"initiale","Motif A");
    session.compte = autre;
    expect(await consulter()).toMatchObject({ initiale: { contestations: [] }, contestable: "initiale" });
    await contesterDecision(pool,b.dossier,"initiale","Motif B");
    expect(await consulter()).toMatchObject({ initiale: { contestations: ["Motif B"] }, contestable: null });
    await pool.query("update public.bail_personnes set date_depart=public.aujourdhui_paris() where person_id=$1",[personne]);
    await expect(consulter()).rejects.toThrow("refusé");
    session.compte = b.locataire;
    expect(await consulter()).toMatchObject({ initiale: { contestations: ["Motif A"] }, contestable: null });
    session.compte = b.bailleur;
    const vue = await voirImputation(pool,b.dossier,"bailleur");
    expect(vue?.initiale.contestations.sort()).toEqual(["Motif A","Motif B"]);
  }));

test.skipIf(!url)("Q29 • réviser la prise en charge ne transfère aucun devis du bailleur à l’occupant", () =>
  avecBase(async pool => {
    const { b, a, autre, mission, repondre } = await missionTest(pool);
    await repondre({ accepte: true });
    expect(await livrerSuivi(pool,b.org,"artisan.choisi")).toBe("succes");
    expect(await livrerSuivi(pool,b.org,"intervention.acceptee")).toBe("succes");
    const origine = await b.missions();
    expect(origine).toMatchObject([{ devis_id: a.devisId, choisi_par: b.bailleur }]);
    // Comme dans le test de réexamen, simuler ici le diagnostic reçu par 07.
    await dansTransaction(pool,db => noterCauseDifferente(db,b.dossier,mission.interventionId));
    session.compte = b.bailleur;
    await reviserDecision(pool,b.dossier,{ imputation: "locataire", justification: "Cause différente observée" });

    session.compte = b.locataire;
    const vue = await lireEspace(pool,{ role: "locataire", organisationId: b.org });
    expect(vue).toMatchObject({ dossiers: [{ decision: { revision: { imputation: "locataire" } } }] });
    await expect(b.comparer()).rejects.toThrow("refusé");
    for (const offre of [a,autre]) {
      await expect(b.choisir(offre.choix)).rejects.toThrow("refusé");
      for (const prive of [offre.devisId,offre.artisanId,offre.demandeId,offre.compte]) {
        expect(JSON.stringify(vue)).not.toContain(prive);
      }
    }
    expect(JSON.stringify(vue)).not.toMatch(/"(devisId|offres|centimes|montant|artisanId|garantie)"\s*:|:(11000|13000)\b/);
    expect(await b.missions()).toEqual(origine);
    expect(await b.faits()).toHaveLength(1);
  }));
