import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { avecBase, nouveauCompte, session } from "./banc-signature";
import { bailDeTest, url } from "./banc-paiement";
import { calculerTerme } from "@/domaines/01-location/terme";
import { enregistrerNotification, suivreOccupation } from "@/socle/notification-conge";
import { dernierJourDu, type NotificationConge, type OccupationConge } from "@/domaines/01-location/notification";

async function situation(pool: Pool) {
  const bailleur = randomUUID();
  session.compte = bailleur;
  const bail = await bailDeTest(pool, bailleur);
  const c = { ...bail, congeId: randomUUID() };
  const locataire = await nouveauCompte(pool, c.organisationId, "locataire");
  const { rows: [b] } = await pool.query(
    `select b.lot_id, b.locataire_principal, p.id from public.baux b join public.persons p
      on p.organization_id=b.organization_id and p.account_id=$2 where b.id=$1`, [c.bailId, bailleur]);
  const lien = await pool.query("update public.persons set account_id=$1 where id=$2", [locataire, b.locataire_principal]);
  expect(lien.rowCount).toBe(1);
  const lotId: string = b.lot_id;
  const acteId = randomUUID();
  const base = { ...c, lotId, acteId, signeLe: "2025-01-02", signatureVerifiee: true };
  const remise = {
    ...c, acteId, auteurId: locataire, destinataireId: bailleur, preuveId: randomUUID(),
    mode: "lrar" as const, recueLe: "2025-01-10", verifiee: true,
  };
  const n: NotificationConge = {
    ...base, auteur: "locataire", regime: "nu", sortantId: b.locataire_principal, auteurId: locataire, reduction: null,
    receptions: [{ personneId: b.id, compteId: bailleur, mode: "lrar", presentation: "2025-01-06", remise }],
  };
  const premier = {
    ...bail, personneId: b.locataire_principal, nom: "Test", adresse: "Test",
    receptionPrevue: "2025-01-10", protection: "non_protege" as const,
  };
  const donne: NotificationConge = {
    ...base, auteur: "bailleur",
    projet: {
      ...bail, regime: "nu", terme: "2025-07-10", auteurId: bailleur, bailleur: "Test", adresseBailleur: "Test",
      designationLogement: "Test", qualite: "Personne physique", habilitationVerifiee: true, echeanceVerifiee: true,
      absenceSuspensionVerifiee: true, destinatairesRequis: [premier.personneId], destinataires: [premier],
      preparationLe: "2025-01-02", acquisition: null, notice: null,
      motif: { nature: "motif_legitime", faits: "Faits fictifs", justificationVerifiee: true },
    },
    receptions: [{ personneId: b.locataire_principal, compteId: locataire, mode: "lrar", presentation: "2025-01-06",
      remise: { ...remise, auteurId: bailleur, destinataireId: locataire } }],
  };
  const occupation: OccupationConge = { ...c, dernierJourOccupe: "2025-02-28", remplacement: null };
  const remplacement = {
    organisationId: c.organisationId, lotId, personneId: randomUUID(), occupeDepuis: "2025-03-03", accordBailleur: true,
  };
  const suivre = (o = occupation) => suivreOccupation(pool, c, async () => o);
  const enregistrer = (notification: NotificationConge = n) => enregistrerNotification(pool, c, async () => notification);
  const archives = async () => (await pool.query(
    "select detail,sortant_id,evenement_id from socle.notifications_conge where organization_id=$1", [c.organisationId])).rows;
  const faits = async () => (await pool.query(
    "select id,donnees,type,cle from socle.evenements where organization_id=$1", [c.organisationId])).rows;
  return { c, n, donne, remise, premier, locataire, bailleur, enregistrer, archives, faits, occupation, remplacement, suivre };
}

test.skipIf(!url)("congé SQL, dernière remise, première présentation en attente puis un seul fait v1", () => avecBase(async pool => {
  const b = await situation(pool);
  b.n.receptions[0].remise = null;
  expect(await b.enregistrer()).toBeNull();
  expect(await b.enregistrer()).toBeNull();
  expect(await b.faits()).toEqual([]);
  expect(await b.archives()).toMatchObject([{ evenement_id: null, sortant_id: b.n.sortantId,
    detail: { notification: { terme: null, destinataires: [{ presentation: "2025-01-06", recueLe: null }] } } }]);
  await expect(b.suivre()).rejects.toThrow("incomplète");

  b.n.receptions[0].remise = b.remise;
  const [un, deux] = await Promise.all([b.enregistrer(), b.enregistrer()]);
  expect(un).toBeTruthy();
  expect(deux).toBe(un);
  expect(await b.faits()).toEqual([{ id: un, type: "conge.enregistre", cle: b.c.congeId,
    donnees: { conge_id: b.c.congeId, bail_id: b.c.bailId } }]);
  const { rows } = await pool.query("select domaine from socle.livraisons where evenement_id=$1 order by domaine", [un]);
  expect(rows.map(r => r.domaine)).toEqual(["03", "09", "11"]);
  expect(await b.archives()).toMatchObject([{ evenement_id: un, detail: { notification: {
    terme: "2025-04-10", destinataires: [{ preuveId: b.remise.preuveId, recueLe: b.remise.recueLe }],
  } } }]);
}));

test.skipIf(!url)("congé SQL, deux colocataires, réception par chacun requise et ordre sans effet", () => avecBase(async pool => {
  const b = await situation(pool);
  const id = randomUUID();
  const compte = await nouveauCompte(pool, b.c.organisationId, "locataire");
  await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Test','Colocataire')",
    [id, b.c.organisationId, compte]);
  await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
    [b.c.organisationId, b.c.bailId, id]);
  const d = b.donne;
  await expect(b.enregistrer(d)).rejects.toThrow("Titulaire absent");
  d.projet.destinataires.push({ ...b.premier, personneId: id });
  d.projet.destinatairesRequis.push(id);
  d.receptions.push({ personneId: id, compteId: compte, mode: "recepisse", presentation: null, remise: null });
  expect(await b.enregistrer(d)).toBeNull();
  const seconde = { ...d.receptions[0].remise!, preuveId: randomUUID(), mode: "recepisse" as const, destinataireId: compte };
  d.receptions[1].remise = { ...seconde, recueLe: "2025-01-11" };
  await expect(b.enregistrer(d)).rejects.toThrow("hors délai");
  expect(await b.faits()).toEqual([]);
  d.receptions[1].remise = seconde;
  const evenement = await b.enregistrer(d);
  expect(evenement).toBeTruthy();
  d.receptions.reverse();
  expect(await b.enregistrer(d)).toBe(evenement);
  expect(await b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("congé SQL, locataire sortant, relocation effective avec accord du bailleur", () => avecBase(async pool => {
  const b = await situation(pool);
  const evenement = await b.enregistrer();
  expect(await b.suivre()).toEqual({ terme: "2025-04-10", dernierJourDu: "2025-04-10" });
  b.occupation.remplacement = b.remplacement;
  const attendu = { terme: "2025-04-10", dernierJourDu: "2025-03-02" };
  expect(await b.suivre()).toEqual(attendu);
  const reprise = await b.suivre();
  expect(reprise).toEqual(attendu);
  const id = { compteId: b.bailleur, organisationId: b.c.organisationId, role: "proprietaire_direct" as const };
  const acces = { compteId: b.bailleur, adhesion: { ...id, statut: "active" as const }, lien: { ...id, bailId: b.c.bailId } };
  const bail = { ...b.c, premierJourDu: "2024-01-01", dernierJourDu: reprise.dernierJourDu,
    loyerHcCentimes: 80000, chargesCentimes: 10000 };
  expect(calculerTerme(acces, bail, "2025-03-01")).toMatchObject({ joursDus: 2, montantDuCentimes: 5806 });
  expect(calculerTerme(acces, bail, "2025-04-01")).toBeNull();
  expect(await b.enregistrer()).toBe(evenement);
  await expect(b.suivre({ ...b.occupation, remplacement: null })).rejects.toThrow("déjà constatée");
  expect(await b.archives()).toMatchObject([{ detail: { occupation: b.occupation } }]);
  expect(await b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("congé SQL, réduction à vérifier puis confirmée sans transmettre de motif aux destinataires", () => avecBase(async pool => {
  const b = await situation(pool);
  b.n.reduction = {
    ...b.c, auteurId: b.locataire, destinataireId: b.bailleur, motif: "mutation", preciseDansConge: true,
    justifieALenvoi: true, reference: randomUUID(), eligibilite: "a_verifier",
  };
  expect(await b.enregistrer()).toBeNull();
  expect(await b.faits()).toEqual([]);
  b.n.reduction.eligibilite = "confirmee";
  await b.enregistrer();
  expect(await b.archives()).toMatchObject([{ detail: { notification: {
    terme: "2025-02-10", justificatif: b.n.reduction.reference,
  } } }]);
  expect((await b.faits())[0].donnees).toEqual({ conge_id: b.c.congeId, bail_id: b.c.bailId });
}));

test.skipIf(!url)("congé SQL, bailleur, seuls les jours occupés pendant le préavis sont dus", () => avecBase(async pool => {
  const b = await situation(pool);
  expect(await b.enregistrer(b.donne)).toBeTruthy();
  expect(await b.suivre({ ...b.occupation, dernierJourOccupe: null })).toEqual({ terme: "2025-07-10", dernierJourDu: null });
  expect(await b.suivre()).toEqual({ terme: "2025-07-10", dernierJourDu: "2025-02-28" });
}));

test("aucune déduction sur annonce seule, sans accord ou lorsque la relocation suit le préavis", () => {
  const c = { organisationId: randomUUID(), bailId: randomUUID(), congeId: randomUUID() };
  const o = { ...c, dernierJourOccupe: "2024-02-28", remplacement: null };
  const r = { organisationId: c.organisationId, lotId: randomUUID(), personneId: randomUUID(),
    occupeDepuis: "2024-03-01", accordBailleur: false };
  const fin = (remplacement: typeof r | null) => dernierJourDu("locataire", "2024-03-31", { ...o, remplacement }, "2024-04-05");
  expect(fin(null)).toBe("2024-03-31");
  expect(fin(r)).toBe("2024-03-31");
  expect(fin({ ...r, accordBailleur: true })).toBe("2024-02-29");
  expect(fin({ ...r, occupeDepuis: "2024-04-01", accordBailleur: true })).toBe("2024-03-31");
  expect(() => fin({ ...r, occupeDepuis: "2024-02-28" })).toThrow("périodes");
  expect(() => fin({ ...r, occupeDepuis: "2024-04-06" })).toThrow("périodes");
});

test.skipIf(!url)("congé SQL, incohérence d’une preuve et reprise après échec sans second événement", () => avecBase(async pool => {
  const b = await situation(pool);
  await expect(b.enregistrer({ ...b.n, signatureVerifiee: false })).rejects.toThrow("non vérifié");
  for (const modif of [
    { verifiee: false }, { acteId: randomUUID() }, { destinataireId: randomUUID() },
    { congeId: randomUUID() }, { recueLe: "2025-01-05" }, { recueLe: "2099-01-01" },
  ]) {
    b.n.receptions[0].remise = { ...b.remise, ...modif };
    await expect(b.enregistrer()).rejects.toThrow("Preuve");
  }
  expect(await b.archives()).toEqual([]);
  expect(await b.faits()).toEqual([]);
  b.n.receptions[0].remise = b.remise;
  const evt = await b.enregistrer();
  b.n.receptions[0].remise = { ...b.remise, preuveId: randomUUID() };
  await expect(b.enregistrer()).rejects.toThrow("contradictoires");
  expect(await b.faits()).toMatchObject([{ id: evt }]);
}));

test.skipIf(!url)("congé SQL, deux clés pour un même acte annulent la seconde émission dans sa transaction", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.enregistrer();
  const autre = { ...b.c, congeId: randomUUID() };
  await expect(enregistrerNotification(pool, autre, async () => ({
    ...b.n, ...autre, receptions: [{ ...b.n.receptions[0], remise: { ...b.remise, ...autre } }],
  }))).rejects.toMatchObject({ code: "23505" });
  expect(await b.faits()).toHaveLength(1);
  expect(await b.archives()).toHaveLength(1);
}));

test.skipIf(!url)("congé SQL, R4, droit frais pour chaque lecture, remise et occupation", () => avecBase(async pool => {
  const b = await situation(pool);
  const autre = await situation(pool);
  await expect(b.enregistrer()).rejects.toThrow("Accès");
  session.compte = b.bailleur;
  await expect(b.enregistrer(autre.n)).rejects.toThrow("Accès");
  await expect(b.enregistrer({ ...b.n, sortantId: autre.n.sortantId })).rejects.toThrow("Accès");
  await expect(b.enregistrer({ ...b.n, lotId: autre.n.lotId })).rejects.toThrow("Accès");
  await b.enregistrer();
  await expect(b.suivre({ ...b.occupation, remplacement: autre.remplacement })).rejects.toThrow("incohérente");
  session.compte = b.locataire;
  await expect(b.enregistrer()).rejects.toThrow("Accès");
  await expect(b.suivre()).rejects.toThrow("Accès");
  session.compte = await nouveauCompte(pool, b.c.organisationId, "garant");
  await expect(b.enregistrer()).rejects.toThrow("Accès");
  session.compte = "";
  await expect(b.enregistrer()).rejects.toThrow("Accès");
}));

test.skipIf(!url)("congé SQL, table privée RLS et retour interdit même après simple présentation", () => avecBase(async pool => {
  const b = await situation(pool);
  for (const role of ["anon", "authenticated", "service_role"]) {
    const { rows } = await pool.query(`select relrowsecurity and not
      has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class
      where oid='socle.notifications_conge'::regclass`, [role]);
    expect(rows).toEqual([{ isole: true }]);
  }
  b.n.receptions[0].remise = null;
  await b.enregistrer();
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221130637_socle_notifications_conge.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
  expect(await b.faits()).toEqual([]);
}));
