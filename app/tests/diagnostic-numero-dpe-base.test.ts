import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

/**
 * Numéro du DPE enregistré avec le diagnostic (20261129140000, décision du dirigeant du 29/11/2026 : « Oui, enregistre le
 * numéro du DPE »). La base n'accepte qu'un numéro au format de l'ADEME, sur un DPE ; les droits restent ceux de la table
 * (gérants de l'organisation) ; la migration se rejoue et son retour refuse d'effacer un numéro saisi. Tout est joué dans
 * une transaction annulée. Fichier en série : le retour et le rejeu posent un verrou de table (vitest.config.ts).
 */
const MIGRATION = readFileSync("supabase/migrations/20261129140000_diagnostic_numero_dpe.sql", "utf8");
const RETOUR = readFileSync("supabase/retours-arriere/20261129140000_diagnostic_numero_dpe.retour.sql", "utf8");
const NUMERO = "2669E0081199X";

describe.skipIf(!url)("Diagnostic : numéro du DPE", () => {
  let db: Client, owner: string, other: string, org: string, orgB: string, lot: string, lotB: string, dpe: string, dpeB: string;
  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string) => { await admin(); await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]); await db.query("set local role authenticated"); };
  const refus = async (sql: string, params: unknown[]) => { await db.query("savepoint refus"); try { await db.query(sql, params); return ""; } catch (e) { await db.query("rollback to savepoint refus"); return (e as Error).message; } finally { await db.query("release savepoint refus"); } };
  const compte = async () => (await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-lmnp-'||gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`)).rows[0].id;
  const numero = async (id: string) => (await db.query("select numero_dpe from public.diagnostics where id=$1", [id])).rows[0]?.numero_dpe ?? null;

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
    owner = await compte(); other = await compte();
    org = (await db.query("insert into organizations(name,status,type) values('TEST NUMERO DPE A','active','proprietaire_direct') returning id")).rows[0].id;
    orgB = (await db.query("insert into organizations(name,status,type) values('TEST NUMERO DPE B','active','proprietaire_direct') returning id")).rows[0].id;
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$4,'proprietaire_direct')", [owner, org, other, orgB]);
    const creerLot = async (o: string) => {
      const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'TEST Bien','appartement','1 rue TEST','69003','Lyon') returning id", [o])).rows[0].id;
      return (await db.query("insert into lots(organization_id,bien_id,nom) values($1,$2,'TEST Logement') returning id", [o, bien])).rows[0].id as string;
    };
    lot = await creerLot(org); lotB = await creerLot(orgB);
    const creerDpe = async (o: string, l: string) => (await db.query("insert into diagnostics(organization_id,lot_id,type,date_realisation,date_expiration,classe_dpe) values($1,$2,'dpe','2026-01-12','2036-01-11','E') returning id", [o, l])).rows[0].id as string;
    dpe = await creerDpe(org, lot); dpeB = await creerDpe(orgB, lotB);
  });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("la colonne est facultative : les diagnostics existants ne portent aucun numéro", async () => {
    expect(await numero(dpe)).toBeNull();
  });

  it("le propriétaire garde un numéro au format de l'ADEME sur le DPE de son espace ; celui d'un autre espace lui échappe", async () => {
    await as(owner);
    expect((await db.query("update public.diagnostics set numero_dpe=$1 where id=$2 returning id", [NUMERO, dpe])).rowCount).toBe(1);
    // Les règles d'accès par ligne : la mise à jour du DPE d'un autre espace ne touche aucune ligne, sans erreur.
    expect((await db.query("update public.diagnostics set numero_dpe=$1 where id=$2 returning id", [NUMERO, dpeB])).rowCount).toBe(0);
    await as(other);
    expect((await db.query("select numero_dpe from public.diagnostics where id=$1", [dpe])).rowCount).toBe(0);
    await admin();
    expect(await numero(dpe)).toBe(NUMERO);
    expect(await numero(dpeB)).toBeNull();
  });

  it("la base refuse un numéro mal formé, en minuscules ou trop long, même écrit hors de l'application", async () => {
    await admin();
    for (const faux of ["12345", "2669e0081199x", "2669E0081199XX", "2669E008119 X", " 2669E0081199X", ""])
      expect(await refus("update public.diagnostics set numero_dpe=$1 where id=$2", [faux, dpe]), `« ${faux} »`).toMatch(/diagnostics_numero_dpe_check/);
    expect(await numero(dpe)).toBe(NUMERO);
  });

  it("le numéro est réservé au DPE : refusé sur un autre diagnostic", async () => {
    await admin();
    expect(await refus("insert into public.diagnostics(organization_id,lot_id,type,date_realisation,numero_dpe) values($1,$2,'electricite','2026-01-12',$3)", [org, lot, NUMERO])).toMatch(/diagnostics_numero_dpe_check/);
  });

  it("un DPE collectif : le même numéro sur deux logements est admis (pas d'unicité)", async () => {
    await admin();
    await db.query("savepoint collectif");
    await db.query("update public.diagnostics set numero_dpe=$1 where id=$2", [NUMERO, dpeB]);
    expect(await numero(dpeB)).toBe(NUMERO);
    await db.query("rollback to savepoint collectif");
  });

  it("le retour refuse d'effacer un numéro saisi ; sans numéro, il retire la colonne, et la migration se rejoue", async () => {
    await admin();
    await db.query("savepoint retour");
    expect(await refus(RETOUR, [])).toMatch(/Retour refusé : \d+ diagnostic\(s\) portent un numéro de DPE/);
    expect(await numero(dpe)).toBe(NUMERO);
    await db.query("update public.diagnostics set numero_dpe=null where numero_dpe is not null");
    await db.query(RETOUR);
    const colonne = "select count(*)::int n from information_schema.columns where table_schema='public' and table_name='diagnostics' and column_name='numero_dpe'";
    expect((await db.query(colonne)).rows[0].n).toBe(0);
    // Rejouable : le retour sans colonne ne fait rien, la migration la repose, puis se rejoue sans effet.
    await db.query(RETOUR);
    await db.query(MIGRATION); await db.query(MIGRATION);
    expect((await db.query(colonne)).rows[0].n).toBe(1);
    expect((await db.query("select count(*)::int n from pg_constraint where conrelid='public.diagnostics'::regclass and conname='diagnostics_numero_dpe_check'")).rows[0].n).toBe(1);
    await db.query("rollback to savepoint retour");
  });
});
