import * as banc from "./socle/banc-intervention";
import { verifierEcheance, verifierEffacement, verifierEchecLivraison } from "./socle/conservation-candidatures";
import { verifierDiffusion, verifierRetraitsEtVisites, verifierRefusDiffusion } from "./socle/diffusion-location";
import { verifierChoix, verifierRefusChoix, verifierChoixPerime, verifierChoixOffre } from "./socle/selection-location";
import {
  verifierDossier, verifierRepriseDossier, verifierSchemaCandidatures,
} from "./socle/projections-candidatures";
import { verifierReportVisite, verifierAvisVisite, verifierAccesVisite } from "./socle/acces-visites";
import { verifierCycleOffre, verifierFicheOffre, verifierSchemaOffre } from "./socle/projection-offres";
import { verifierBailSci, verifierRepriseSci, verifierLectureSci, verifierSchemaSci } from "./socle/livraison-sci";
import { verifierRecetteLivre, verifierAncienFormulaire, verifierSchemaLivre, verifierPiecesLivre } from "./socle/livre-fiscal";
import { verifierVisites, verifierRepriseVisite, verifierSchemaVisites, verifierPerimetreVisite } from "./socle/visites";
import { verifierInvitations, verifierRetrait } from "./socle/avis-missions";
import { verifierExclusion, verifierMissionProtegee, verifierCourseExclusion, verifierLimiteExclusion } from "./socle/exclusions-artisans";
import { verifierComparables, verifierRepriseChiffrage } from "./socle/comparables-devis";
import { verifierRaccordSeuil, verifierRefusSeuil } from "./socle/raccord-seuil";
import {
  verifierSchemaSeuil, verifierIsolationSeuil, verifierMontantSeuil, verifierRevisionSeuil,
} from "./socle/seuil-delegation";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { expect, test } from "vitest";
import { traiterUneLivraison } from "@/socle/evenements";
// La CI des deux cibles fournit ici la base isolée et refuse tout cas ignoré.
// Le brouillon ne doit pas anticiper l’événement facture.validee.
import {
  verifierRetourBrouillons, verifierAccesBrouillons, verifierConfirmationBrouillon, verifierDepotExterne,
} from "./socle/brouillons-factures";

const contrats = readFileSync("../docs/EVENEMENTS.md", "utf8")
  .split("\n").filter(ligne => /^\|[a-z_]+\./.test(ligne))
  .map(ligne => ligne.split("|").slice(1, 5));

// L’attendu est indépendant du document et de la migration publiée.
const initiaux = [
  "bail.signe|01|02,03,04,05,06,11|bail_id,lot_id",
  "loyer.recu|01|01,02,05|encaissement_id,bail_id",
  "quittance.emise|01|02|quittance_id,bail_id",
  "ecriture.creee|05|06|ecriture_id",
  "incident.signale|07|08,09|incident_id,lot_id",
  "intervention.planifiee|09|07,08|intervention_id,creneau_id",
  "facture.validee|08|01,05,07|facture_id,intervention_id",
  "conge.enregistre|01|03,09,11|conge_id,bail_id",
  "edl_sortie.signe|01|01,11|edl_id,bail_id",
  "depot.restitue|01|02,05|restitution_id,bail_id",
  "lot.vacant|01|03,11|lot_id",
  "candidat.inscrit|12|03|candidat_id",
  "candidature.retenue|03|01,04,12|candidature_id,lot_id",
];
const demarrage = "intervention.demarree|08|09|intervention_id,creneau_id";
const travaux = [
  "devis.envoye|08|07|incident_id,qualification_id,devis_id",
  "compte_rendu.depose|08|07|intervention_id,creneau_id",
  "compte_rendu.a_reexaminer|08|07|intervention_id,creneau_id",
  "intervention.terminee|07|08|intervention_id,compte_rendu_id",
];
const intervention = [
  "incident.rattache|07|09|incident_id,bail_id",
  "incident.qualifie|07|08|incident_id,qualification_id",
  "artisan.choisi|08|07,09|incident_id,qualification_id,devis_id,artisan_id,intervention_id",
  "intervention.acceptee|08|07,09|incident_id,intervention_id",
  "intervention.refusee|08|07,09|incident_id,intervention_id",
  "creneau.libere|09|07,08|intervention_id,creneau_id",
];

const visites = [
  "visite.demandee|03|09|demande_id,offre_id,creneau_id,candidat_id",
  "visite.planifiee|09|03|demande_id,visite_id,creneau_id",
  "visite.indisponible|09|03|demande_id,creneau_id",
  "visite.annulee|09|03|demande_id,visite_id,creneau_id",
];

const candidature = "candidature.actualisee|12|03|projection_id,candidature_id,offre_id";
const correction = "fiche_location.actualisee|01|03|fiche_id,lot_id";

test("les treize faits initiaux et les dix-sept ajouts ont exactement les rôles et données convenus", () => {
  expect(contrats.map(c => c.join("|")).sort()).toEqual([...initiaux, ...intervention, demarrage, ...travaux, ...visites, correction, candidature].sort());
  expect(new Set(contrats.map(([type]) => type)).size).toBe(30);
  for (const [, source, cibles] of contrats) {
    const liste = cibles.split(",");
    expect(new Set(liste).size).toBe(liste.length);
    for (const numero of [source, ...liste]) expect(numero).toMatch(/^(0[1-9]|1[0-2])$/);
  }
});

// Base jetable dédiée, jamais la base des autres suites de parcours.
const url = process.env.SOCLE_TEST_DB;
const casBrouillons = [
  { nom: "droits privés, retour à vide et double application", verifier: verifierRetourBrouillons },
  { nom: "contrôle du compte, de la mission, de l’organisation et de la copie signée", verifier: verifierAccesBrouillons },
  { nom: "réponse perdue, écart justifié, mandat relu et aucun fait avant la décision du bailleur", verifier: verifierConfirmationBrouillon },
  { nom: "le PDF externe reste possible sans mandat et interdit une seconde facture", verifier: verifierDepotExterne },
];
test("le contrat de non-émission exige les quatre scénarios des brouillons", () => {
  expect(new Set(casBrouillons.map(cas => cas.verifier)).size).toBe(4);
});
test.skipIf(!url).each(casBrouillons)("brouillon SQL, $nom", ({ verifier }) => banc.avecBase(verifier));

test.skipIf(!url)("contrat SQL, concurrence, isolation et reprise manuelle, retour et double application", async () => {
  const cible = new URL(url!);
  expect(cible.hostname).toBe("127.0.0.1");
  expect(cible.pathname).toBe("/gerimmo_ci_socle");
  expect(cible.search).toBe("");
  const pool = new Pool({ connectionString: url });
  const a = randomUUID(), b = randomUUID();
  try {
    await pool.query("insert into public.organizations(id,name) values ($1,'Test A'),($2,'Test B')", [a,b]);
    for (const role of ["anon", "authenticated", "service_role"]) {
      expect((await pool.query("select has_schema_privilege($1,'socle','usage') as acces", [role])).rows[0].acces).toBe(false);
    }
    const emit = async (org: string, type: string, data: object) =>
      (await pool.query("select socle.emettre($1,$2,'test',$3) as id", [org,type,data])).rows[0].id;
    for (const [type, source, cibles, champs] of contrats) {
      const data = Object.fromEntries(champs.split(",").map(k => [k,randomUUID()]));
      // Avant la première émission, aucun doublon ne peut masquer un défaut de validation.
      await expect(emit(a, type, { ...data, hors_contrat: randomUUID() })).rejects.toThrow("Objet hors contrat");
      for (const champ of champs.split(",")) {
        await expect(emit(a, type, { ...data, [champ]: undefined })).rejects.toThrow("UUID requis");
        await expect(emit(a, type, { ...data, [champ]: "invalide" })).rejects.toThrow();
      }
      const refus = await pool.query(
        "select id from socle.evenements where organization_id = $1 and type = $2", [a, type],
      );
      expect(refus.rows).toHaveLength(0);
      const ids = await Promise.all([emit(a,type,data), emit(a,type,data)]);
      expect(ids[0]).toBe(ids[1]);
      const resultat = await pool.query(`select emetteur,domaine from socle.evenements e
        join socle.livraisons l on l.evenement_id=e.id where e.id=$1 order by domaine`, [ids[0]]);
      expect(resultat.rows).toEqual(cibles.split(",").map(domaine => ({ emetteur: source, domaine })));
      if ([...intervention, demarrage, ...travaux, ...visites, correction, candidature].some(ligne => ligne.startsWith(type + "|"))) {
        const premier = champs.split(",")[0];
        await expect(emit(a, type, { ...data, [premier]: randomUUID() })).rejects.toMatchObject({ code: "P0002" });
        const autre = await emit(b, type, data);
        expect(autre).not.toBe(ids[0]);
        const traces = await pool.query(
          `select domaine, etat from socle.journal
           where organization_id = $1 and evenement_id = $2 order by domaine`, [b, autre],
        );
        expect(traces.rows).toEqual(cibles.split(",").map(domaine => ({ domaine, etat: "attente" })));
        await expect(pool.query("select socle.reprendre($1,$2,$3,'T-7')", [a, autre, cibles.split(",")[0]]))
          .rejects.toThrow("Aucun échec à reprendre");
      }
    }
    // Retirer les dix-sept nouvelles émissions puis les rétablir sans perdre une
    // seule livraison, même si des messages sont encore en attente.
    const migration = "20261221150606_socle_contrat_intervention";
    const connexion = await pool.connect();
    try {
      await connexion.query("begin");
      const preuves = async () => (await connexion.query(
        `select e.id, e.type, e.donnees, l.domaine, l.etat, j.numero, j.etat as trace
           from socle.evenements e join socle.livraisons l
             on (e.organization_id, e.id) = (l.organization_id, l.evenement_id)
           join socle.journal j
             on (l.organization_id, l.evenement_id, l.domaine) = (j.organization_id, j.evenement_id, j.domaine)
          where e.organization_id=$1 order by j.numero`, [a],
      )).rows;
      const existant = await preuves();
      expect(existant).toHaveLength(contrats.reduce((n, [, , cibles]) => n + cibles.split(",").length, 0));
      const retenter = (type: string) => {
        const { donnees } = existant.find(ligne => ligne.type === type);
        return connexion.query("select socle.emettre($1,$2,'test',$3) as id", [a, type, donnees]);
      };
      const verifierDroits = async () => {
        for (const role of ["anon", "authenticated", "service_role"]) {
          const droits = await connexion.query(
            "select has_function_privilege($1,'socle.emettre(uuid,text,text,jsonb)','execute') as acces", [role],
          );
          expect(droits.rows).toEqual([{ acces: false }]);
        }
      };
      const delais = "20261230002608_socle_echeances_candidatures";
      const retirerDelais = readFileSync(`supabase/retours-arriere/${delais}.retour.sql`, "utf8");
      await connexion.query(retirerDelais);
      await connexion.query(retirerDelais);
      expect((await connexion.query("select to_regclass('socle.projections_a_purger') cible")).rows).toEqual([{ cible:null }]);
      const dossiers = "20261229191301_socle_projections_candidatures";
      const retirerDossiers = readFileSync(`supabase/retours-arriere/${dossiers}.retour.sql`, "utf8");
      await connexion.query(retirerDossiers);
      await connexion.query(retirerDossiers);
      await verifierDroits();
      await retenter("fiche_location.actualisee");
      await connexion.query("savepoint candidature");
      await expect(retenter("candidature.actualisee")).rejects.toMatchObject({ code:"P0002" });
      await connexion.query("rollback to candidature");
      expect(await preuves()).toEqual(existant);
      const acces = "20261229172050_socle_acces_visites";
      const retirerAcces = readFileSync(`supabase/retours-arriere/${acces}.retour.sql`, "utf8");
      await connexion.query(retirerAcces);
      await connexion.query(retirerAcces);
      const projection = "20261229152136_socle_projection_offres";
      await connexion.query(readFileSync(`supabase/retours-arriere/${projection}.retour.sql`, "utf8"));
      await verifierDroits();
      for (const ligne of visites) await retenter(ligne.split("|")[0]);
      await connexion.query("savepoint correction");
      await expect(retenter("fiche_location.actualisee")).rejects.toMatchObject({ code: "P0002" });
      await connexion.query("rollback to correction");
      expect(await preuves()).toEqual(existant);
      const contratVisites = "20261225165655_socle_contrat_visites";
      const retourVisites = readFileSync(`supabase/retours-arriere/${contratVisites}.retour.sql`, "utf8");
      await connexion.query(retourVisites);
      await connexion.query(retourVisites);
      await verifierDroits();
      for (const ligne of [...initiaux, ...intervention, demarrage, ...travaux]) await retenter(ligne.split("|")[0]);
      for (const ligne of visites) {
        await connexion.query("savepoint visite");
        await expect(retenter(ligne.split("|")[0])).rejects.toMatchObject({ code: "P0002" });
        await connexion.query("rollback to visite");
      }
      expect(await preuves()).toEqual(existant);
      const echanges = "20261222135405_socle_echanges_travaux";
      await connexion.query(readFileSync(`supabase/retours-arriere/${echanges}.retour.sql`, "utf8"));
      await verifierDroits();
      for (const ligne of [...initiaux, ...intervention, demarrage]) await retenter(ligne.split("|")[0]);
      for (const ligne of travaux) {
        await connexion.query("savepoint travaux");
        await expect(retenter(ligne.split("|")[0])).rejects.toMatchObject({ code: "P0002" });
        await connexion.query("rollback to travaux");
      }
      expect(await preuves()).toEqual(existant);
      await connexion.query(readFileSync("supabase/retours-arriere/20261221161629_socle_demarrage_intervention.retour.sql", "utf8"));
      await verifierDroits();
      for (const ligne of [...initiaux, ...intervention]) await retenter(ligne.split("|")[0]);
      await connexion.query("savepoint demarrage");
      await expect(retenter("intervention.demarree")).rejects.toMatchObject({ code: "P0002" });
      await connexion.query("rollback to demarrage");
      await connexion.query(readFileSync(`supabase/retours-arriere/${migration}.retour.sql`, "utf8"));
      await verifierDroits();
      for (const ligne of initiaux) await retenter(ligne.split("|")[0]);
      for (const ligne of intervention) {
        await connexion.query("savepoint inconnu");
        await expect(retenter(ligne.split("|")[0])).rejects.toMatchObject({ code: "P0002" });
        await connexion.query("rollback to inconnu");
      }
      expect(await preuves()).toEqual(existant);
      const sql = readFileSync(`supabase/migrations/${migration}.sql`, "utf8");
      await connexion.query(sql);
      await connexion.query(sql);
      const extension = readFileSync("supabase/migrations/20261221161629_socle_demarrage_intervention.sql", "utf8");
      await connexion.query(extension);
      await connexion.query(extension);
      await verifierDroits();
      const dernier = readFileSync(`supabase/migrations/${echanges}.sql`, "utf8");
      await connexion.query(dernier);
      await connexion.query(dernier);
      await verifierDroits();
      const contratEtendu = readFileSync(`supabase/migrations/${contratVisites}.sql`, "utf8");
      await connexion.query(contratEtendu);
      await connexion.query(contratEtendu);
      await verifierDroits();
      const contratOffres = readFileSync(`supabase/migrations/${projection}.sql`, "utf8");
      await connexion.query(contratOffres);
      await connexion.query(contratOffres);
      const ajoutAcces = readFileSync(`supabase/migrations/${acces}.sql`, "utf8");
      await connexion.query(ajoutAcces);
      await connexion.query(ajoutAcces);
      const ajoutDossiers = readFileSync(`supabase/migrations/${dossiers}.sql`, "utf8");
      await connexion.query(ajoutDossiers);
      await connexion.query(ajoutDossiers);
      const ajoutDelais = readFileSync(`supabase/migrations/${delais}.sql`, "utf8");
      await connexion.query(ajoutDelais);
      await connexion.query(ajoutDelais);
      await verifierDroits();
      for (const [type] of contrats) {
        const precedent = existant.find(ligne => ligne.type === type);
        expect((await retenter(type)).rows).toEqual([{ id: precedent.id }]);
      }
      expect(await preuves()).toEqual(existant);
    } finally {
      await connexion.query("rollback");
      connexion.release();
    }
    await expect(emit(a,"lot.vacant",{})).rejects.toThrow();
    await expect(emit(a,"lot.vacant",{lot_id:randomUUID()})).rejects.toThrow();
    await expect(emit(a,"inconnu",{})).rejects.toThrow();
    const id = await emit(b,"lot.vacant",{lot_id:randomUUID()});
    const reprise = (org: string) => pool.query("select socle.reprendre($1,$2,'03','T-42')",[org,id]);
    const traiter = (action: Parameters<typeof traiterUneLivraison>[4]) =>
      traiterUneLivraison(pool,b,"03","lot.vacant",action);
    expect(await traiter(async db => {
      await db.query("update public.organizations set name='Annulé' where id=$1",[b]);
      await db.query("select 1/0");
    })).toBe("echec");
    expect((await pool.query("select name from public.organizations where id=$1",[b])).rows[0].name).toBe("Test B");
    await expect(reprise(a)).rejects.toThrow();
    await reprise(b);
    let effets = 0;
    expect(await traiter(async (_, fait) => {
      if (fait.id !== id || await traiter(async () => { effets++; }) !== "vide") throw Error("Doublon");
      effets++;
    })).toBe("succes");
    expect(await traiter(async () => { effets++; })).toBe("vide");
    expect(effets).toBe(1);
    await expect(reprise(b)).rejects.toThrow();
    const journal = await pool.query("select etat from socle.journal where evenement_id=$1 and domaine='03' order by numero",[id]);
    expect(journal.rows.map(r => r.etat)).toEqual(["attente","echec","reprise","succes"]);

    // Retour sur le banc jetable, après l'arrêt des traitements. Aucune purge.
    const nom = "20261219232435_socle_etats_journal";
    const instantane = async () => (await pool.query(
      `select j.numero, j.etat, j.ticket, l.tentatives, l.etat as livraison
       from socle.journal j join socle.livraisons l using (organization_id, evenement_id, domaine)
       where j.organization_id = $1 order by j.numero`, [b],
    )).rows;
    const avant = await instantane();
    const etatInconnu = () => pool.query(
      "insert into socle.journal(organization_id, evenement_id, domaine, etat) values ($1,$2,'03','autre')",
      [b, id],
    );
    const erreur = { code: "23514", constraint: "journal_etat_connu" };
    await expect(etatInconnu()).rejects.toMatchObject(erreur);
    const db = await pool.connect();
    try {
      await db.query("begin");
      await db.query(readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8"));
      const controle = await db.query(
        "select 1 from pg_constraint where conrelid='socle.journal'::regclass and conname='journal_etat_connu'",
      );
      expect(controle.rows).toHaveLength(0);
      await db.query(readFileSync(`supabase/migrations/${nom}.sql`, "utf8"));
      await db.query("commit");
    } catch (erreur) {
      await db.query("rollback");
      throw erreur;
    } finally {
      db.release();
    }
    await expect(etatInconnu()).rejects.toMatchObject(erreur);
    expect(await instantane()).toEqual(avant);
    expect(await traiter(async () => { effets++; })).toBe("vide");
    expect(effets).toBe(1);
  } finally {
    await pool.end();
  }
});

test.skipIf(!url)("devis SQL, lecture isolée et prix médian uniquement à cinq devis comparables", () =>
  banc.avecBase(verifierComparables));
test.skipIf(!url)("devis SQL, aucun envoi à la lecture et un seul devis.envoye au rejeu du prix corrigé", () =>
  banc.avecBase(verifierRepriseChiffrage));

// Les deux CI exigent ce fichier sur PostgreSQL. Vérifier ce qui peut
// ou non déclencher artisan.choisi, sans changer le contenu de l’événement.
test.skipIf(!url)("seuil SQL, droits, retour et double application", () => banc.avecBase(verifierSchemaSeuil));
test.skipIf(!url)("seuil SQL, propriétaire, isolation et reprise", () => banc.avecBase(verifierIsolationSeuil));
test.skipIf(!url).each([9999, 10000, 10001])("seuil SQL, choix humain à %i centimes",
  centimes => banc.avecBase(pool => verifierMontantSeuil(pool, centimes)));
test.skipIf(!url)("seuil SQL, concurrence, ancienne version et nouvelle demande après refus", () =>
  banc.avecBase(verifierRevisionSeuil));
test.skipIf(!url)("seuil SQL, réglage sur la page du bailleur, relecture et double confirmation", () =>
  banc.avecBase(verifierRaccordSeuil));
test.skipIf(!url)("seuil SQL, refus du réglage par le bailleur quand les travaux incombent au locataire", () =>
  banc.avecBase(verifierRefusSeuil));

test.skipIf(!url)("avis SQL, clôture, validation, ancien onglet, isolation et double dépôt", () =>
  banc.avecBase(verifierInvitations));
test.skipIf(!url)("avis SQL, seuil commun et retrait par la supervision, motif réservé à l’auteur", () =>
  banc.avecBase(verifierRetrait));

test.skipIf(!url)("exclusion SQL, commande fermée hors du banc", verifierLimiteExclusion);
test.skipIf(!url)("exclusion SQL, supervision seule, carnet local, levée et suspension", () =>
  banc.avecBase(verifierExclusion));
test.skipIf(!url)("exclusion SQL, ne pas interrompre la mission ou la facture", () =>
  banc.avecBase(verifierMissionProtegee));
test.skipIf(!url)("exclusion SQL, accord de mission simultané", () =>
  banc.avecBase(verifierCourseExclusion));

test.skipIf(!url)("visites SQL, compte relié, déplacement atomique et reprise", () =>
  banc.avecBase(verifierReportVisite));
test.skipIf(!url)("visites SQL, accès révoqué et annulation avant la confirmation", () =>
  banc.avecBase(verifierAvisVisite));
test.skipIf(!url)("visites SQL, Q127, isolation et retour des droits à vide seulement", () =>
  banc.avecBase(verifierAccesVisite));
test.skipIf(!url)("visites SQL, deux candidats, une place, annulation et refus entre organisations", () =>
  banc.avecBase(verifierVisites));
test.skipIf(!url)("visites SQL, une intervention, une autre offre ou une date passée ne réservent rien", () =>
  banc.avecBase(verifierPerimetreVisite));
test.skipIf(!url)("visites SQL, reprise après panne avant confirmation", () =>
  banc.avecBase(verifierRepriseVisite));
test.skipIf(!url)("visites SQL, isolation des deux tables, protection du retour et double application", () =>
  banc.avecBase(verifierSchemaVisites));

test.skipIf(!url)("livre SQL, concurrence, panne après le lien, ticket et isolation", () =>
  banc.avecBase(verifierRecetteLivre));
test.skipIf(!url)("livre SQL, formulaire historique, un seul règlement et une seule recette", () =>
  banc.avecBase(verifierAncienFormulaire));
test.skipIf(!url)("livre SQL, signature, facture, restitution et refus entre organisations", () =>
  banc.avecBase(verifierPiecesLivre));
test.skipIf(!url)("livre SQL, annulation avant livraison, RLS, retour et double application", () =>
  banc.avecBase(verifierSchemaLivre));

test.skipIf(!url)("SCI SQL, bail signé, sans recette et sans usurpation de la preuve", () =>
  banc.avecBase(verifierBailSci));
test.skipIf(!url)("SCI SQL, panne, organisation étrangère et deux reprises simultanées", () =>
  banc.avecBase(verifierRepriseSci));
test.skipIf(!url)("SCI SQL, loyer sans signature locale et lecture limitée au bailleur", () =>
  banc.avecBase(verifierLectureSci));
test.skipIf(!url)("SCI SQL, droits, retour, rattrapage et seconde application", () =>
  banc.avecBase(verifierSchemaSci));

test.skipIf(!url)("offres SQL, vacance et bail, corrélation tardive et reprise", () =>
  banc.avecBase(verifierCycleOffre));
test.skipIf(!url)("offres SQL, révision, coût, médias et refus interorganisation", () =>
  banc.avecBase(verifierFicheOffre));
test.skipIf(!url)("offres SQL, absence de droits API, isolation du lot et retour protégé", () =>
  banc.avecBase(verifierSchemaOffre));

test.skipIf(!url)("candidatures SQL, visite effective, partage et retrait", () =>
  banc.avecBase(verifierDossier));
test.skipIf(!url)("candidatures SQL, révision en panne, ordre et reprise avec ticket", () =>
  banc.avecBase(verifierRepriseDossier));
test.skipIf(!url)("candidatures SQL, contrôle des droits et retour à vide", () =>
  banc.avecBase(verifierSchemaCandidatures));
test.skipIf(!url)("choix du bailleur, annulation sur panne et double clic", () =>
  banc.avecBase(verifierChoix));
test.skipIf(!url)("choix du bailleur, accès refusés et confirmation explicite", () =>
  banc.avecBase(verifierRefusChoix));
test.skipIf(!url)("choix du bailleur, dossier en attente de reprise", () =>
  banc.avecBase(verifierChoixPerime));
test.skipIf(!url)("choix du bailleur, correction ou fin de vacance en attente", () =>
  banc.avecBase(verifierChoixOffre));
test.skipIf(!url)("diffusion fictive, réponse perdue puis reprise sans doublon", () =>
  banc.avecBase(verifierDiffusion));
test.skipIf(!url)("diffusion fictive, choix, retraits et annulation de la visite future", () =>
  banc.avecBase(verifierRetraitsEtVisites));
test.skipIf(!url)("diffusion fictive, refus entre organisations et version dépassée", () =>
  banc.avecBase(verifierRefusDiffusion));
test.skipIf(!url)("échéance des candidatures, source, refus, correction et migration rejouée", () =>
  banc.avecBase(verifierEcheance));
test.skipIf(!url)("échéance des candidatures, accès coupé, panne et reprise concurrente", () =>
  banc.avecBase(verifierEffacement));
test.skipIf(!url)("échéance des candidatures, aucun retour des données après reprise de la livraison", () =>
  banc.avecBase(verifierEchecLivraison));
