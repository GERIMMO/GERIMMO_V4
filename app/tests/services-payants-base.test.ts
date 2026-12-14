/**
 * LES SERVICES PAYANTS À L'ACTE, FERMÉS PAR DÉFAUT (mission Thira, phase 2, 06/12/2026).
 *
 * Signature électronique, aides par IA des espaces et recommandé électronique coûtent à chaque usage. La migration
 * 20261206200000 leur donne un interrupteur chacun, FERMÉ À LA LIVRAISON, que seul le superviseur permanent en double
 * vérification ouvre ou ferme, sans nouvelle mise en ligne.
 *
 * Ce que ces tests tiennent :
 *  1. tout est fermé à la livraison ; personne ne lit ni n'écrit la table directement ; un visiteur ne lit rien ;
 *  2. un compte connecté et le traitement lisent les trois oui/non (pour l'écran et pour le refus du serveur) ;
 *  3. seul le superviseur permanent en double vérification règle un service ; le geste est journalisé ;
 *  4. les fonctions de l'application lisent juste, et une lecture impossible vaut « fermé » ; le superviseur, lui, garde
 *     les aides par IA des espaces même fermées ;
 *  5. la migration se rejoue sans rien rouvrir ni refermer ; son retour garde un réglage déjà fait et retire le reste.
 *
 * Nécessite SUPABASE_DB_URL (base locale fictive). Chaque test dans une transaction annulée. Le dernier bloc rejoue du
 * DDL : le fichier tourne en série (FICHIERS_EN_SERIE de vitest.config.ts).
 */
import { existsSync, readFileSync } from "node:fs";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { verifierBaseDeTest } from "./garde-base";
import { clientSurPg } from "./fixtures/supabase-sur-pg";
import { SERVICES_PAYANTS, SERVICES_PAYANTS_FERMES, lireEtatServicesPayants } from "../src/lib/services-payants";
import { exigerServicePayant, iaUtilisateursPermise, servicePayantOuvert, servicesPayantsOuverts, ServicePayantFerme } from "../src/lib/services-payants-serveur";

const NOM = "20261206200000_services_payants_reglage";
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

describe("services payants — manifeste, retour et lecture prudente (sans base)", () => {
  it("la migration est au manifeste une seule fois, avec son retour listé, et le fichier tourne en série", () => {
    const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);
    expect(manifeste.filter((l) => l === `${NOM}.sql`)).toHaveLength(1);
    expect(existsSync(`supabase/retours-arriere/${NOM}.retour.sql`)).toBe(true);
    expect(readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8")).toContain(`| \`${NOM}.retour.sql\` | \`${NOM}.sql\``);
    expect(readFileSync("tests/relais-migrations-manifeste.test.ts", "utf8")).toContain(`"${NOM}.sql",`);
    expect(readFileSync("vitest.config.ts", "utf8")).toContain('"tests/services-payants-base.test.ts"');
  });

  it("la migration est additive : une table, quatre fonctions nouvelles, tout fermé par défaut, fonctions fermées aux visiteurs", () => {
    const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").replace(/^\s*--.*$/gm, "");
    for (const s of SERVICES_PAYANTS) expect(sql, s).toContain(`${s} boolean not null default false`);
    expect(sql).not.toMatch(/\b(drop|truncate|delete from|alter table [^;]* drop)\b/i);
    expect(sql.match(/create or replace function public\.(\w+)/g)?.map((x) => x.split(".")[1])).toEqual([
      "service_payant_ouvert", "services_payants_ouverts", "lire_services_payants", "regler_service_payant",
    ]);
    expect(sql).toContain("revoke all on public.services_payants_reglage from public, anon, authenticated, service_role;");
    expect(sql).toContain("if public.is_permanent_super_admin() is not true then");
    expect(sql.trim().endsWith("select public.fermer_fonctions_a_anon();")).toBe(true);
  });

  it("une lecture impossible vaut « fermé », et seul un `true` explicite ouvre", async () => {
    const panne = { rpc: async () => { throw new Error("réseau"); } } as unknown as SupabaseClient;
    const erreur = { rpc: async () => ({ data: null, error: { message: "refus" } }) } as unknown as SupabaseClient;
    for (const db of [panne, erreur]) {
      expect(await servicePayantOuvert(db, "signature_electronique")).toBe(false);
      expect(await servicesPayantsOuverts(db)).toEqual(SERVICES_PAYANTS_FERMES);
      expect(await iaUtilisateursPermise(db)).toBe(false);
      await expect(exigerServicePayant(db, "recommande_electronique")).rejects.toBeInstanceOf(ServicePayantFerme);
    }
    expect(lireEtatServicesPayants({ signature_electronique: "true", ia_utilisateurs: 1, recommande_electronique: true }))
      .toEqual({ signature_electronique: false, ia_utilisateurs: false, recommande_electronique: true });
    expect(lireEtatServicesPayants(null)).toEqual(SERVICES_PAYANTS_FERMES);
  });
});

describe.skipIf(!url)("services payants (avec base)", () => {
  const db = new Client({ connectionString: url });
  const client = clientSurPg(db, { transactionnel: true }) as unknown as SupabaseClient;
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows as T[];
  const enService = async () => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true)");
  };
  const en = async (compte: string, aal = "aal2") => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: compte, role: "authenticated", aal })]);
    await db.query("set local role authenticated");
  };
  const enRole = async (role: "anon" | "service_role") => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role })]);
    await db.query(`set local role ${role}`);
  };
  const refus = async (sql: string, args: unknown[] = []) => {
    await db.query("savepoint refus");
    try { await db.query(sql, args); await db.query("release savepoint refus"); return ""; }
    catch (e) { await db.query("rollback to savepoint refus"); return (e as Error).message; }
  };
  async function compte(superviseur = false): Promise<string> {
    await enService();
    const c = String((await q<{ id: string }>(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
        'test-services-'||gen_random_uuid()||'@example.invalid', 'x', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '', '')
      returning id`))[0].id);
    if (superviseur) await db.query("insert into public.memberships (account_id, organization_id, role, status) values ($1, null, 'super_admin', 'active')", [c]);
    return c;
  }
  const reglage = async () => {
    await enService();
    return (await q<Record<string, boolean>>("select signature_electronique, ia_utilisateurs, recommande_electronique from public.services_payants_reglage"))[0];
  };

  beforeAll(async () => { await db.connect(); });
  afterAll(async () => { await db.end(); });
  beforeEach(async () => {
    await db.query("begin");
    await enService();
    // Quel que soit l'état laissé sur le banc, chaque test part de la livraison : tout fermé, jamais réglé.
    await db.query("update public.services_payants_reglage set signature_electronique = false, ia_utilisateurs = false, recommande_electronique = false, modifie_le = null, modifie_par = null");
  });
  afterEach(async () => { await db.query("rollback"); });

  it("à la livraison tout est fermé ; sans ligne de réglage, fermé aussi ; un service inconnu est fermé", async () => {
    const defauts = await q<{ d: string }>(`select column_default d from information_schema.columns
      where table_schema='public' and table_name='services_payants_reglage' and column_name = any($1) order by column_name`, [[...SERVICES_PAYANTS]]);
    expect(defauts.map((d) => d.d)).toEqual(["false", "false", "false"]);
    expect(await q("select singleton from public.services_payants_reglage")).toHaveLength(1);
    for (const s of [...SERVICES_PAYANTS, "autre", ""]) expect((await q<{ o: boolean }>("select public.service_payant_ouvert($1) o", [s]))[0].o, s).toBe(false);
    expect((await q<{ o: boolean }>("select public.service_payant_ouvert(null) o"))[0].o).toBe(false);
    await db.query("delete from public.services_payants_reglage");
    expect((await q<{ o: unknown }>("select public.services_payants_ouverts() o"))[0].o).toEqual(SERVICES_PAYANTS_FERMES);
  });

  it("personne ne lit ni n'écrit la table directement ; le visiteur ne lit rien ; compte et traitement lisent les trois oui/non", async () => {
    const ordinaire = await compte(), superviseur = await compte(true);
    for (const [libelle, entrer] of [["compte", () => en(ordinaire)], ["superviseur", () => en(superviseur)], ["visiteur", () => enRole("anon")], ["traitement", () => enRole("service_role")]] as const) {
      await entrer();
      expect(await refus("select * from public.services_payants_reglage"), libelle).toMatch(/permission denied/);
      expect(await refus("update public.services_payants_reglage set signature_electronique = true"), libelle).toMatch(/permission denied/);
    }
    await enRole("anon");
    for (const f of ["service_payant_ouvert('ia_utilisateurs')", "services_payants_ouverts()", "lire_services_payants()", "regler_service_payant('ia_utilisateurs', true)"]) {
      expect(await refus(`select public.${f}`), f).toMatch(/permission denied/);
    }
    await enRole("service_role");
    expect((await q<{ o: unknown }>("select public.services_payants_ouverts() o"))[0].o).toEqual(SERVICES_PAYANTS_FERMES);
    expect(await refus("select public.lire_services_payants()")).toMatch(/permission denied/);
    expect(await refus("select public.regler_service_payant('ia_utilisateurs', true)")).toMatch(/permission denied/);
    await en(ordinaire);
    expect((await q<{ o: boolean }>("select public.service_payant_ouvert('signature_electronique') o"))[0].o).toBe(false);
    expect(await refus("select public.lire_services_payants()")).toMatch(/réservé à la supervision/);
  });

  it("seul le superviseur permanent en double vérification règle un service ; le geste est journalisé", async () => {
    const ordinaire = await compte(), superviseur = await compte(true);
    await en(ordinaire);
    expect(await refus("select public.regler_service_payant('signature_electronique', true)")).toMatch(/double vérification/);
    await en(superviseur, "aal1");
    expect(await refus("select public.regler_service_payant('signature_electronique', true)")).toMatch(/double vérification/);
    expect(await refus("select public.lire_services_payants()")).toMatch(/réservé à la supervision/);
    await en(superviseur);
    expect(await refus("select public.regler_service_payant('courriel', true)")).toMatch(/Service payant inconnu/);
    expect(await refus("select public.regler_service_payant('ia_utilisateurs', null)")).toMatch(/ouvert ou fermé/);
    expect(await reglage()).toEqual(SERVICES_PAYANTS_FERMES);

    await en(superviseur);
    await db.query("select public.regler_service_payant('signature_electronique', true)");
    expect(await reglage()).toEqual({ ...SERVICES_PAYANTS_FERMES, signature_electronique: true });
    await en(superviseur);
    const lu = (await q<{ l: Record<string, unknown> }>("select public.lire_services_payants() l"))[0].l;
    expect(lu).toMatchObject({ ...SERVICES_PAYANTS_FERMES, signature_electronique: true });
    expect(typeof lu.modifie_le).toBe("string");
    await en(superviseur);
    await db.query("select public.regler_service_payant('signature_electronique', false)");
    expect(await reglage()).toEqual(SERVICES_PAYANTS_FERMES);
    await enService();
    expect((await q<{ p: string }>("select modifie_par p from public.services_payants_reglage"))[0].p).toBe(superviseur);
    const journal = await q<{ details: Record<string, unknown> }>("select details from public.supervision_operations where action = 'service_payant' and auteur = $1 order by details->>'ouvert' desc", [superviseur]);
    expect(journal.map((j) => j.details)).toEqual([
      { service: "signature_electronique", ouvert: true, precedent: false },
      { service: "signature_electronique", ouvert: false, precedent: true },
    ]);
  });

  it("les fonctions de l'application lisent le réglage ; le superviseur garde les aides par IA même fermées", async () => {
    const ordinaire = await compte(), superviseur = await compte(true);
    await en(ordinaire);
    expect(await servicesPayantsOuverts(client)).toEqual(SERVICES_PAYANTS_FERMES);
    expect(await iaUtilisateursPermise(client)).toBe(false);
    await expect(exigerServicePayant(client, "signature_electronique")).rejects.toThrow(/disponible prochainement/);
    await en(superviseur);
    expect(await iaUtilisateursPermise(client)).toBe(true);
    await en(superviseur, "aal1");
    expect(await iaUtilisateursPermise(client)).toBe(false);
    await enService();
    await db.query("update public.services_payants_reglage set ia_utilisateurs = true, recommande_electronique = true");
    await en(ordinaire);
    expect(await iaUtilisateursPermise(client)).toBe(true);
    expect(await servicePayantOuvert(client, "recommande_electronique")).toBe(true);
    await expect(exigerServicePayant(client, "recommande_electronique")).resolves.toBeUndefined();
    await enRole("service_role");
    expect(await servicePayantOuvert(client, "recommande_electronique")).toBe(true);
    expect(await servicePayantOuvert(client, "signature_electronique")).toBe(false);
  });

  it("rejouer la migration ne change rien ; le retour garde un réglage fait, retire tout sur un réglage d'origine", async () => {
    const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
    const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
    const fonctions = async () => (await q<{ f: string }>(`select p.proname f from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('service_payant_ouvert','services_payants_ouverts','lire_services_payants','regler_service_payant') order by 1`)).map((x) => x.f);
    const table = async () => (await q<{ t: string | null }>("select to_regclass('public.services_payants_reglage')::text t"))[0].t;

    await enService();
    await db.query("update public.services_payants_reglage set recommande_electronique = true, modifie_le = now()");
    await db.query("reset role");
    await db.query(migration);
    expect(await reglage()).toEqual({ ...SERVICES_PAYANTS_FERMES, recommande_electronique: true });
    await enRole("anon");
    expect(await refus("select public.services_payants_ouverts()")).toMatch(/permission denied/);

    // Un réglage déjà fait par le superviseur : la table reste, les fonctions partent, le code lit « fermé ».
    await db.query("reset role");
    await db.query(retour);
    expect(await fonctions()).toEqual([]);
    expect(await table()).toBe("services_payants_reglage");
    await enService();
    expect(await servicesPayantsOuverts(client)).toEqual(SERVICES_PAYANTS_FERMES);
    // Rejoué, il ne fait rien de plus ; la marche avant revient sur le réglage gardé.
    await db.query("reset role");
    await db.query(retour);
    await db.query(migration);
    expect(await reglage()).toEqual({ ...SERVICES_PAYANTS_FERMES, recommande_electronique: true });

    // Réglage d'origine : tout est retiré ; la marche avant repose tout fermé.
    await enService();
    await db.query("update public.services_payants_reglage set recommande_electronique = false, modifie_le = null");
    await db.query("reset role");
    await db.query(retour);
    expect(await fonctions()).toEqual([]);
    expect(await table()).toBeNull();
    await db.query(migration);
    expect(await fonctions()).toEqual(["lire_services_payants", "regler_service_payant", "service_payant_ouvert", "services_payants_ouverts"]);
    expect(await reglage()).toEqual(SERVICES_PAYANTS_FERMES);
  });
});
