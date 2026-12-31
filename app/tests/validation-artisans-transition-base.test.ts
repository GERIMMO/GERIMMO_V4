/**
 * PUBLIER SANS BLOQUER LA VERSION EN LIGNE (constat du 31/12/2026).
 *
 * 20261229090437 fait refuser par la base une validation d'artisan sans consultation de l'Annuaire des Entreprises. La
 * version alors en ligne ne sait pas consigner cette consultation : entre la mise à jour de la base et la publication,
 * ou après un retour à cette version, elle n'aurait plus pu valider personne. Le contrôle en base est donc suspendu
 * par 20261231174500 (avant la publication) et rétabli par 20261231174600 (après).
 *
 * Ce que ces tests tiennent :
 *  1. pendant la transition, le circuit de la version précédente (constat du SIRET, deux assurances, relecture) aboutit,
 *     et les autres refus de la base restent en place ;
 *  2. après la seconde étape, le même dossier est refusé et un dossier complet passe ;
 *  3. les deux étapes se rejouent, se défont, et rendent exactement le contrôle d'origine.
 *
 * DDL dans une transaction annulée : ce fichier tourne en série (FICHIERS_EN_SERIE de vitest.config.ts).
 */
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local", quiet: true });
const DB_URL = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(DB_URL);

const AVANT = "20261231174500_transition_validation_artisans";
const APRES = "20261231174600_validation_artisans_apres_publication";
const migration = (nom: string) => readFileSync(`supabase/migrations/${nom}.sql`, "utf8");
const retour = (nom: string) => readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8");

describe("validation des artisans — place des deux étapes (sans base)", () => {
  it("la suspension suit le contrôle, et son rétablissement vient en dernier", () => {
    const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);
    const rang = (nom: string) => manifeste.indexOf(`${nom}.sql`);
    expect(rang("20261229090437_socle_controle_siret_justificatifs")).toBeGreaterThan(-1);
    expect(rang(AVANT)).toBeGreaterThan(rang("20261229090437_socle_controle_siret_justificatifs"));
    expect(rang(APRES)).toBeGreaterThan(rang(AVANT));
  });

  it("la nouvelle version exige elle-même le registre pendant la transition", () => {
    const action = readFileSync("src/app/actions/supervision-artisans.ts", "utf8");
    expect(action).toMatch(/artisan\.siret_etat !== "verifie" \|\| !artisan\.siret_registre_verifie_le/);
  });
});

describe.skipIf(!DB_URL)("validation des artisans — transition (avec base)", () => {
  const db = new Client({ connectionString: DB_URL });
  let superviseur = "";
  let artisan = "";

  const definition = async () => (await db.query(
    `select pg_get_triggerdef(oid) as d from pg_trigger
      where tgrelid='public.artisan_validations'::regclass and tgname='controler_validation_inscription_artisan'`
  )).rows.map((l) => l.d as string);
  const piece = (type: string) => db.query(
    `insert into public.artisan_pieces (artisan_id, type, storage_path, mime_type, taille_octets, empreinte, expire_le)
     values ($1::uuid, $2::public.artisan_piece_type, 'artisans/' || $1::text || '/' || gen_random_uuid() || '.pdf', 'application/pdf', 100, gen_random_uuid()::text, '2099-12-31')`,
    [artisan, type]);
  /** Une opération de la supervision, dans son propre point de reprise. Rend le message du refus, ou une chaîne vide. */
  const operer = async (operation: string, siretVu: boolean, piecesRelues: boolean) => {
    await db.query("savepoint operation");
    await db.query(`select set_config('request.jwt.claims', json_build_object('sub',$1::text,'role','authenticated','aal','aal2')::text, true)`, [superviseur]);
    await db.query("set local role authenticated");
    try {
      await db.query("select public.traiter_inscription_artisan_atomique($1,$2,null,$3,$4)", [artisan, operation, siretVu, piecesRelues]);
      await db.query("reset role");
      await db.query("release savepoint operation");
      return "";
    } catch (e) {
      await db.query("rollback to savepoint operation");
      return (e as Error).message;
    }
  };
  const statut = async () => (await db.query("select statut_plateforme as s from public.artisans where id=$1", [artisan])).rows[0].s;

  beforeAll(async () => { await db.connect(); });
  afterAll(async () => { await db.end(); });
  beforeEach(async () => {
    await db.query("begin");
    superviseur = (await db.query(
      `insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
       values (gen_random_uuid(), 'authenticated', 'authenticated', 'transition-' || gen_random_uuid() || '@test.local', 'x', now(),
         '{"provider":"email","providers":["email"]}', '{}', now(), now()) returning id`)).rows[0].id;
    await db.query("insert into public.memberships (account_id, organization_id, role) values ($1,null,'super_admin')", [superviseur]);
    artisan = (await db.query(
      "insert into public.artisans (raison_sociale, siret, telephone) values ('Artisan de transition', $1, '0600000000') returning id",
      [String(randomInt(10_000_000_000_000, 100_000_000_000_000))])).rows[0].id;
  });
  afterEach(async () => { await db.query("rollback"); });

  it("pendant la transition, la version précédente valide encore un dossier, sans perdre les autres contrôles", async () => {
    await db.query(migration(AVANT));
    expect(await definition()).toEqual([]);
    expect(await operer("validation", false, true)).toMatch(/SIRET/);
    expect(await operer("verifier_siret", true, false)).toBe("");
    expect(await operer("validation", false, true), "deux assurances toujours exigées").not.toBe("");
    await piece("rc_pro");
    await piece("decennale");
    expect(await operer("validation", false, false), "relecture toujours exigée").not.toBe("");
    expect(await operer("validation", false, true)).toBe("");
    expect(await statut()).toBe("valide");
  });

  it("après la publication, le même dossier est refusé ; avec le registre, le Kbis et l'URSSAF, il passe", async () => {
    await db.query(migration(AVANT));
    await db.query(migration(APRES));
    expect(await operer("verifier_siret", true, false)).toBe("");
    await piece("rc_pro");
    await piece("decennale");
    expect(await operer("validation", false, true)).toMatch(/Annuaire des Entreprises/);
    expect(await statut()).toBe("en_attente");
    await db.query("select public.consigner_siret_registre_artisan(id,siret,statut_plateforme) from public.artisans where id=$1", [artisan]);
    expect(await operer("validation", false, true)).toMatch(/Kbis/);
    await piece("kbis");
    await piece("urssaf");
    expect(await operer("validation", false, true)).toBe("");
    expect(await statut()).toBe("valide");
  });

  it("les deux étapes se rejouent, se défont et rendent le contrôle d'origine", async () => {
    await db.query(migration("20261229090437_socle_controle_siret_justificatifs"));
    const origine = await definition();
    expect(origine).toHaveLength(1);
    for (let i = 0; i < 2; i++) await db.query(migration(AVANT));
    expect(await definition()).toEqual([]);
    for (let i = 0; i < 2; i++) await db.query(migration(APRES));
    expect(await definition()).toEqual(origine);
    await db.query(retour(APRES));
    expect(await definition()).toEqual([]);
    await db.query(retour(AVANT));
    expect(await definition()).toEqual(origine);
  });
});
