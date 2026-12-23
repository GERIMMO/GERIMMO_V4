import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { avecBase, logement, session, url } from "./banc-intervention";
import { registreBrouillons, type ArchiveDevis, type MandatFacturation } from "@/socle/brouillons-factures";
import { missionTest } from "./banc-missions";
import { pieceFacture } from "./banc-factures";
import { deposerFacture } from "@/socle/factures-missions";

const migration = "20261223014237_socle_brouillons_factures";
const retour = readFileSync(`supabase/retours-arriere/${migration}.retour.sql`, "utf8");

async function dossier(pool: Pool, final = 11000) {
  const t = await missionTest(pool);
  const { mission, a } = t;
  const archive: ArchiveDevis = {
    ...mission, devisId: a.devisId, artisanId: a.artisanId, version: 3,
    signatureVerifiee: true, empreinte: "a".repeat(64), prive: true,
    lignes: [
      { libelle: "Joints", quantite: 2, prix_unitaire_ht_cents: 500, tva_bps: 1000 },
      { libelle: "Pose", quantite: 1.5, prix_unitaire_ht_cents: 6000, tva_bps: 1000 },
    ],
  };
  const mandat: MandatFacturation = {
    id: randomUUID(), organisationId: mission.organisationId, artisanId: a.artisanId, acceptePar: a.compte, actif: true,
  };
  const registre = registreBrouillons(pool, {
    photo: t.depot, archive: async () => archive, mandat: async () => mandat,
  });
  const finir = async () => {
    await t.repondre({ accepte: true });
    await t.planifier();
    await t.commencer();
    await t.finir({ ...t.rapport, centimes: final });
  };
  const ouvrir = () => registre.ouvrir(mission);
  return { ...t, archive, mandat, registre, finir, ouvrir };
}

test.skipIf(!url)("brouillon SQL, droits privés, retour à vide et double application", () => avecBase(async pool => {
  const db = await pool.connect();
  try {
    await db.query("begin");
    // Ce test s’exécute avant la première préparation de ce fichier sur la copie jetable.
    await db.query(retour);
    await db.query(retour);
    expect((await db.query("select to_regclass('socle.brouillons_factures') as nom")).rows[0].nom).toBeNull();
    const sql = readFileSync(`supabase/migrations/${migration}.sql`, "utf8");
    await db.query(sql);
    await db.query(sql);
    const { rows } = await db.query(
      "select relrowsecurity from pg_class where oid='socle.brouillons_factures'::regclass");
    expect(rows[0].relrowsecurity).toBe(true);
    for (const role of ["anon", "authenticated", "service_role"]) {
      const droits = await db.query(
        "select has_table_privilege($1,'socle.brouillons_factures','SELECT,INSERT,UPDATE,DELETE') as acces", [role]);
      expect(droits.rows[0].acces).toBe(false);
    }
  } finally { await db.query("rollback"); db.release(); }
}));

test.skipIf(!url)("brouillon SQL, contrôle du compte, de la mission, de l’organisation et de la copie signée", () => avecBase(async pool => {
  const t = await dossier(pool);
  await expect(t.ouvrir()).rejects.toThrow("Compte rendu");
  await t.finir();
  const voisin = await logement(pool);
  await expect(t.registre.ouvrir({ ...t.mission, organisationId: voisin.organisationId })).rejects.toThrow("refusé");
  for (const compte of [voisin.bailleur, t.b.bailleur, t.b.locataire, t.autre.compte]) {
    session.compte = compte;
    await expect(t.ouvrir()).rejects.toThrow("refusé");
  }
  session.compte = t.a.compte;
  t.photo.prive = false;
  await expect(t.ouvrir()).rejects.toThrow("Photo");
  t.photo.prive = true;
  const origine = structuredClone(t.archive);
  for (const difference of [
    { signatureVerifiee: false }, { prive: false }, { organisationId: voisin.organisationId },
    { artisanId: t.autre.artisanId }, { interventionId: randomUUID() }, { devisId: t.autre.devisId },
    { version: 0 }, { empreinte: "" },
  ]) {
    Object.assign(t.archive, origine, difference);
    await expect(t.ouvrir()).rejects.toThrow("Devis signé");
  }
  Object.assign(t.archive, origine);
  t.archive.lignes[0].prix_unitaire_ht_cents++;
  await expect(t.ouvrir()).rejects.toThrow("Total");
  t.archive.lignes[0].prix_unitaire_ht_cents--;
  const copie = await t.ouvrir();
  expect(copie).toMatchObject({ version: 3, devisCentimes: 11000, finalCentimes: 11000, confirme: false });
  expect(copie.lignes).toMatchObject(t.archive.lignes);
  expect(copie.lignes.map(l => l.montant_ttc_cents)).toEqual([1100, 9900]);
  t.archive.version++;
  await expect(t.ouvrir()).rejects.toThrow("modifié");
  t.archive.version--;
  t.archive.empreinte = "b".repeat(64);
  await expect(t.ouvrir()).rejects.toThrow("modifié");
  t.archive.empreinte = origine.empreinte;
  t.archive.lignes.reverse();
  await expect(t.ouvrir()).rejects.toThrow("modifié");
}));

test.skipIf(!url)("brouillon SQL, réponse perdue, écart justifié, mandat relu et aucun fait avant la décision du bailleur", () => avecBase(async pool => {
  const t = await dossier(pool, 11500);
  await t.finir();
  const [b, double] = await Promise.all([t.ouvrir(), t.ouvrir()]);
  expect(b).toEqual(double);
  const visa = {
    id: b.id, version: b.version, finalCentimes: b.finalCentimes, confirme: true as const,
    mandatId: t.mandat.id, justification: " Pièce supplémentaire ",
  };
  const confirmer = () => t.registre.confirmer(t.mission, visa);
  // Même une requête forgée sans le clic explicite doit échouer côté serveur.
  await expect(t.registre.confirmer(t.mission, { ...visa, confirme: false } as unknown as typeof visa))
    .rejects.toThrow("version");
  session.compte = t.b.bailleur;
  await expect(confirmer()).rejects.toThrow("refusé");
  session.compte = t.a.compte;
  const initial = { ...t.mandat };
  for (const changement of [
    { actif: false }, { acceptePar: t.autre.compte }, { organisationId: randomUUID() },
    { artisanId: t.autre.artisanId }, { id: randomUUID() },
  ]) {
    Object.assign(t.mandat, initial, changement);
    await expect(confirmer()).rejects.toThrow("Mandat");
  }
  Object.assign(t.mandat, initial);
  for (const changement of [{ id: randomUUID() }, { version: 1 }, { finalCentimes: 11000 }]) {
    await expect(t.registre.confirmer(t.mission, { ...visa, ...changement })).rejects.toThrow("version");
  }
  await expect(t.registre.confirmer(t.mission, { ...visa, justification: " " })).rejects.toThrow("Justifiez");
  await expect(t.registre.confirmer(t.mission, { ...visa, justification: "x".repeat(501) })).rejects.toThrow("Justifiez");
  expect((await t.ouvrir()).confirme).toBe(false);
  await expect(confirmer().then(() => { throw new Error("réponse perdue"); })).rejects.toThrow("réponse perdue");
  const relu = await t.ouvrir();
  expect(relu).toMatchObject({ ...b, confirme: true, justification: "Pièce supplémentaire" });
  expect(await confirmer()).toEqual(relu);
  await expect(t.registre.confirmer(t.mission, { ...visa, justification: "autre" })).rejects.toThrow("déjà");
  const { rows } = await pool.query(
    `select count(*)::int as nombre from socle.brouillons_factures
      where organization_id=$1 and intervention_id=$2 and confirme_le is not null`,
    [t.b.org, t.mission.interventionId]);
  expect(rows[0].nombre).toBe(1);
  expect((await pool.query("select 1 from socle.factures_missions where organization_id=$1", [t.b.org])).rows).toEqual([]);
  expect((await pool.query(
    "select 1 from socle.evenements where organization_id=$1 and type='facture.validee'", [t.b.org])).rows).toEqual([]);
  await expect(pool.query(retour)).rejects.toThrow("Retour refusé");
  t.mandat.actif = false;
  await expect(confirmer()).rejects.toThrow("Mandat");
}));

test.skipIf(!url)("brouillon SQL, le PDF externe reste possible sans mandat et interdit une seconde facture", () => avecBase(async pool => {
  const t = await dossier(pool);
  await t.finir();
  t.mandat.actif = false;
  const b = await t.ouvrir();
  expect(b.mandatId).toBeNull();
  t.mandat.actif = true;
  const visa = {
    id: b.id, version: b.version, finalCentimes: b.finalCentimes,
    mandatId: t.mandat.id, confirme: true as const, justification: "",
  };
  await expect(t.registre.confirmer(t.mission, { ...visa, justification: "Sans écart" })).rejects.toThrow("Justifiez");
  expect((await t.registre.confirmer(t.mission, visa)).confirme).toBe(true);
  t.mandat.actif = false;
  const doc = pieceFacture(t.mission, t.a.compte, t.depot);
  const deposer = () => deposerFacture(pool, t.mission, doc.documentId, doc.pieces);
  expect(await deposer()).toBe(await deposer());
  await expect(t.ouvrir()).rejects.toThrow("en vigueur");
}));
