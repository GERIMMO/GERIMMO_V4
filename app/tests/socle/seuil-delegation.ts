import type { Pool } from "pg";
import { readFileSync } from "node:fs";
import { expect } from "vitest";
import { session, logement } from "./banc-intervention";
import { consultationTest, entreprise } from "./banc-artisans";
import { choisirArtisan } from "@/socle/choix-artisan";
import { fixerSeuil, lireSeuil } from "@/socle/seuil-delegation";
import { repondreMission } from "@/socle/missions";

const nom = "20261223051506_socle_seuil_delegation";
const retour = readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8");

export async function verifierSchemaSeuil(pool: Pool) {
  const table = "socle.seuils_delegation";
  const { rows: [t] } = await pool.query("select relrowsecurity from pg_class where oid=$1::regclass", [table]);
  expect(t.relrowsecurity).toBe(true);
  for (const role of ["anon", "authenticated", "service_role"]) {
    const droits = await pool.query(
      "select has_table_privilege($1,$2,'select,insert,update,delete') as acces", [role, table]);
    expect(droits.rows[0].acces).toBe(false);
  }

  // On ne retire jamais les seuils de la base commune. Le schéma d'essai
  // reprend les deux tables parentes et disparaît à la fin de la transaction.
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("create schema essai_seuil");
    await db.query("create table essai_seuil.consultations_artisans (like socle.consultations_artisans including indexes)");
    await db.query("create table essai_seuil.missions_artisans (organization_id uuid, incident_id uuid)");
    const isoler = (s: string) => s.replaceAll("socle.", "essai_seuil.");
    const sql = isoler(readFileSync(`supabase/migrations/${nom}.sql`, "utf8"));
    for (let i = 0; i < 2; i++) {
      await db.query(sql);
      await db.query(sql);
      const colonnes = async () => (await db.query("select * from essai_seuil.missions_artisans limit 0")).fields.map(f => f.name);
      expect(await colonnes()).toContain("version_seuil");
      expect(await colonnes()).toContain("accord_depassement");
      await db.query(isoler(retour));
      await db.query(isoler(retour));
      expect(await colonnes()).toEqual(["organization_id", "incident_id"]);
      expect((await db.query("select to_regclass('essai_seuil.seuils_delegation') as seuil")).rows[0].seuil).toBeNull();
    }
  } finally {
    await db.query("rollback");
    db.release();
  }
}

export async function verifierIsolationSeuil(pool: Pool) {
  const voisin = await logement(pool);
  const a = await consultationTest(pool);
  const offre = await a.devis("Alpha", 11000);
  const regler = (centimes = 10000, version = 0) => fixerSeuil(pool, a.dossier, centimes, version);
  const lire = () => lireSeuil(pool, a.dossier);
  expect(await lire()).toEqual({ centimes: null, version: 0 });
  for (const valeur of [-1, 0.1, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    await expect(regler(valeur)).rejects.toThrow("invalide");
    await expect(regler(10000, valeur)).rejects.toThrow("invalide");
  }
  await expect(regler().then(() => { throw new Error("réponse perdue"); })).rejects.toThrow("perdue");
  const attendu = { centimes: 10000, version: 1 };
  expect(await Promise.all([regler(), regler(), lire()])).toEqual([attendu, attendu, attendu]);
  await expect(regler(11000)).rejects.toThrow("Relisez");
  for (const compte of [a.locataire, offre.compte, voisin.bailleur]) {
    session.compte = compte;
    await expect(lire()).rejects.toThrow("refusé");
    await expect(regler()).rejects.toThrow("refusé");
    await expect(choisirArtisan(pool, a.dossier, {
      ...offre.choix, versionSeuil: 1, depassementAccepte: 10000,
    })).rejects.toThrow("refusé");
  }
  session.compte = a.bailleur;
  const faux = { ...a.dossier, organisationId: voisin.organisationId };
  await expect(fixerSeuil(pool, faux, 0, 0)).rejects.toThrow("refusé");
  expect(await lire()).toEqual(attendu);
  expect(await a.missions()).toEqual([]);
  expect(await a.faits()).toEqual([]);
  await expect(pool.query(retour)).rejects.toThrow("Retour refusé");
}

export async function verifierMontantSeuil(pool: Pool, centimes: number) {
  const b = await consultationTest(pool);
  const a = await b.devis("Alpha", centimes);
  const choisir = (choix: Parameters<typeof choisirArtisan>[2]) => choisirArtisan(pool, b.dossier, choix);
  await fixerSeuil(pool, b.dossier, 10000, 0);
  expect(await b.comparer()).toMatchObject([{ versionSeuil: 1, seuilCentimes: 10000, centimes }]);
  const depassement = centimes > 10000;
  const choix = { ...a.choix, versionSeuil: 1, ...(depassement ? { depassementAccepte: 10000 } : {}) };
  await expect(choisir({ ...choix, confirme: false })).rejects.toThrow();
  await expect(choisir({ ...choix, versionSeuil: 0 })).rejects.toThrow("seuil");
  await expect(choisir({ ...choix, depassementAccepte: 9999 })).rejects.toThrow("seuil");
  if (depassement) await expect(choisir({ ...choix, depassementAccepte: undefined })).rejects.toThrow("seuil");
  expect(await b.faits()).toEqual([]);
  expect(await b.missions()).toEqual([]);
  await expect(choisir(choix).then(() => { throw new Error("réponse perdue"); })).rejects.toThrow("perdue");
  const [id, copie] = await Promise.all([choisir(choix), choisir(choix)]);
  expect(id).toBe(copie);
  await expect(choisir({ ...choix, depassementAccepte: 9999 })).rejects.toThrow("attribuée");
  await expect(fixerSeuil(pool, b.dossier, 9000, 1)).rejects.toThrow("attribuée");
  const decisions = await pool.query(
    "select choisi_par,version_seuil,accord_depassement from socle.missions_artisans where organization_id=$1", [b.org]);
  expect(decisions.rows).toEqual([{ choisi_par: b.bailleur, version_seuil: 1, accord_depassement: depassement }]);
  expect(await b.faits()).toEqual([{ donnees: {
    incident_id: b.dossier.incidentId, qualification_id: b.qualification, devis_id: a.devisId,
    artisan_id: a.artisanId, intervention_id: id,
  } }]);
}

export async function verifierRevisionSeuil(pool: Pool) {
  const b = await consultationTest(pool);
  const a = await b.devis("Alpha", 11000);
  const autre = await b.devis("Bravo", 13000);
  const c = await entreprise(pool, "Charlie");
  await expect(b.demander(c.artisanId)).rejects.toThrow("Deux demandes");
  const fixer = (n: number, version: number) => fixerSeuil(pool, b.dossier, n, version);
  await fixer(10000, 0);
  const anciens = { ...a.choix, versionSeuil: 1, depassementAccepte: 10000 };
  const course = await Promise.allSettled([fixer(12000, 1), fixer(13000, 1)]);
  expect(course.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(await fixer(10000, 2)).toEqual({ centimes: 10000, version: 3 });
  await expect(choisirArtisan(pool, b.dossier, anciens)).rejects.toThrow("seuil");
  const id = await choisirArtisan(pool, b.dossier, { ...anciens, versionSeuil: 3 });
  session.compte = a.compte;
  await repondreMission(pool, { organisationId: b.org, interventionId: id }, { accepte: false, motif: "Absent" });
  session.compte = b.bailleur;
  await b.demander(c.artisanId);
  expect(await fixer(0, 3)).toEqual({ centimes: 0, version: 4 });
  const choix = { ...autre.choix, versionSeuil: 4 };
  await expect(choisirArtisan(pool, b.dossier, choix)).rejects.toThrow("seuil");
  await choisirArtisan(pool, b.dossier, { ...choix, depassementAccepte: 0 });
  const preuve = await pool.query(
    `select m.version_seuil,s.centimes::int,s.fixe_par,m.accord_depassement from socle.missions_artisans m
      join socle.seuils_delegation s on s.organization_id=m.organization_id and s.incident_id=m.incident_id
        and s.version=m.version_seuil where m.organization_id=$1 order by m.version_seuil`, [b.org]);
  expect(preuve.rows).toEqual([
    { version_seuil: 3, centimes: 10000, fixe_par: b.bailleur, accord_depassement: true },
    { version_seuil: 4, centimes: 0, fixe_par: b.bailleur, accord_depassement: true },
  ]);
}
