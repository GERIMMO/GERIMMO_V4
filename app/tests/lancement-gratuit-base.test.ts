/**
 * Thira, phase 5 (07/12/2026) — la période de lancement gratuite, côté base (migration 20261207300000).
 *
 * Le dirigeant a demandé, mot pour mot : « Les inscriptions gratuites ne doivent pas être bridées à un seul
 * logement. » et « Enregistre la date d'inscription de chaque compte pour reconnaître plus tard les « premiers
 * inscrits ». » Sans cette migration, un espace passait en lecture seule au lendemain de son essai de deux mois.
 *
 * Ce que prouve ce fichier :
 *  1. la migration est au manifeste, additive, avec son retour listé ; le fichier tourne en série ;
 *  2. pendant le lancement, un essai échu reste ouvert, plusieurs logements compris ; un espace suspendu ou archivé
 *     par la supervision reste fermé ; ligne de réglage absente = lancement en cours (le plus prudent) ;
 *  3. le lancement fini (décision du dirigeant, par migration), la règle d'avant revient à l'identique ;
 *  4. personne ne lit ni n'écrit la table du lancement ; le visiteur n'appelle pas la lecture ; un compte ne peut pas
 *     réécrire sa date d'inscription ;
 *  5. rejouer la migration ne rouvre rien de ce qu'une décision aurait fermé ; le retour remet la règle d'avant.
 *
 * Nécessite SUPABASE_DB_URL (base locale fictive). Chaque test dans une transaction annulée. Le dernier bloc rejoue du
 * DDL : le fichier tourne en série (FICHIERS_EN_SERIE de vitest.config.ts).
 */
import { existsSync, readFileSync } from "node:fs";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
import { SQL_LANCEMENT_TERMINE } from "./aide/lancement-termine";

const NOM = "20261207300000_lancement_gratuit";
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

describe("lancement gratuit — manifeste, retour et migration additive (sans base)", () => {
  it("la migration est au manifeste une seule fois, avec son retour listé, et le fichier tourne en série", () => {
    const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);
    expect(manifeste.filter((l) => l === `${NOM}.sql`)).toHaveLength(1);
    expect(existsSync(`supabase/retours-arriere/${NOM}.retour.sql`)).toBe(true);
    expect(readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8")).toContain(`| \`${NOM}.retour.sql\` | \`${NOM}.sql\``);
    expect(readFileSync("tests/relais-migrations-manifeste.test.ts", "utf8")).toContain(`"${NOM}.sql",`);
    expect(readFileSync("vitest.config.ts", "utf8")).toContain('"tests/lancement-gratuit-base.test.ts"');
  });

  it("la migration est additive : une table, une fonction nouvelle, une seule fonction existante réécrite, aucune donnée touchée", () => {
    const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").replace(/^\s*--.*$/gm, "");
    expect(sql).not.toMatch(/\bdrop\s|\btruncate\b|\bdelete\s+from\b|\bupdate\s+public\./i);
    expect(sql.match(/create table if not exists public\.(\w+)/g)).toEqual(["create table if not exists public.lancement_gratuit"]);
    expect(sql.match(/create or replace function public\.(\w+)/g)?.map((x) => x.split(".")[1])).toEqual([
      "lancement_gratuit_actif",
      "org_ecriture_ouverte",
    ]);
    // Aucune date d'essai n'est repoussée : l'essai reste tel quel, seul le lancement le garde ouvert.
    expect(sql).not.toMatch(/essai_fin\s*=/);
    expect(sql).toContain("set search_path = ''");
    expect(sql.trim().endsWith("select public.fermer_fonctions_a_anon();")).toBe(true);
  });
});

describe.skipIf(!url)("lancement gratuit (avec base)", () => {
  const db = new Client({ connectionString: url });
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows as T[];
  const en = async (compte: string) => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: compte, role: "authenticated", aal: "aal1" })]);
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
  async function compte(): Promise<string> {
    await db.query("reset role");
    return String((await q<{ id: string }>(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
        'test-lancement-'||gen_random_uuid()||'@example.invalid', 'x', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '', '')
      returning id`))[0].id);
  }
  /** Un espace propriétaire de la grille en vigueur, dont l'essai a fini HIER, et son responsable. */
  async function essaiEchu(statut = "essai"): Promise<{ org: string; responsable: string }> {
    await db.query("reset role");
    const org = (await q<{ id: string }>(
      `insert into public.organizations (name, status, essai_fin, type)
       values ('Espace de test', $1::public.organization_status, public.aujourdhui_paris() - 1, 'proprietaire_direct') returning id`,
      [statut],
    ))[0].id;
    const responsable = await compte();
    await db.query("select public.tache_systeme()");
    await db.query("insert into public.memberships (account_id, organization_id, role) values ($1, $2, 'proprietaire_direct')", [responsable, org]);
    await db.query("select set_config('gerimmo.systeme', '', true)");
    return { org, responsable };
  }
  const ouverte = async (org: string) => {
    await db.query("reset role");
    return (await q<{ o: boolean }>("select public.org_ecriture_ouverte($1) o", [org]))[0].o;
  };
  /** Le responsable ajoute un logement, sous sa propre identité (garde d'écriture et RLS comprises). */
  const ajouterBien = async (org: string, responsable: string, nom: string) => {
    await en(responsable);
    const erreur = await refus(
      `insert into public.biens (organization_id, nom, type, address_line1, postal_code, city)
       values ($1, $2, 'appartement'::public.bien_type, '1 rue de l''Essai', '75001', 'Paris')`,
      [org, nom],
    );
    await db.query("reset role");
    return erreur;
  };
  const actif = async () => {
    await db.query("reset role");
    return (await q<{ a: boolean }>("select public.lancement_gratuit_actif() a"))[0].a;
  };

  beforeAll(async () => { await db.connect(); });
  afterAll(async () => { await db.end(); });
  beforeEach(async () => {
    await db.query("begin");
    // Quel que soit l'état laissé sur le banc, chaque test part de la livraison : lancement en cours.
    await db.query("update public.lancement_gratuit set actif = true where singleton");
  });
  afterEach(async () => { await db.query("rollback"); });

  it("à la livraison, le lancement est en cours ; sans ligne de réglage, il l'est aussi", async () => {
    expect(await q("select singleton, actif from public.lancement_gratuit")).toEqual([{ singleton: true, actif: true }]);
    expect(await actif()).toBe(true);
    await db.query("delete from public.lancement_gratuit");
    expect(await actif()).toBe(true);
  });

  it("pendant le lancement, un essai échu reste ouvert, sans limite de logements", async () => {
    const { org, responsable } = await essaiEchu();
    expect(await ouverte(org)).toBe(true);
    for (const nom of ["Studio", "T2", "Maison"]) expect(await ajouterBien(org, responsable, nom), nom).toBe("");
    expect((await q<{ n: number }>("select count(*)::int n from public.biens where organization_id = $1", [org]))[0].n).toBe(3);
    // Aucune date d'essai n'a été repoussée : seul le lancement garde l'espace ouvert.
    expect((await q<{ echu: boolean }>("select essai_fin < public.aujourdhui_paris() echu from public.organizations where id = $1", [org]))[0].echu).toBe(true);
  });

  it("pendant le lancement, un espace suspendu ou archivé par la supervision reste fermé", async () => {
    for (const statut of ["suspendue", "archivee"]) {
      const { org, responsable } = await essaiEchu(statut);
      expect(await ouverte(org), statut).toBe(false);
      expect(await ajouterBien(org, responsable, "Studio"), statut).not.toBe("");
    }
  });

  it("le lancement fini, la règle d'avant revient : l'essai échu passe en lecture seule, les données restent", async () => {
    const { org, responsable } = await essaiEchu();
    expect(await ajouterBien(org, responsable, "Studio")).toBe("");
    await db.query(SQL_LANCEMENT_TERMINE);
    expect(await actif()).toBe(false);
    expect(await ouverte(org)).toBe(false);
    expect(await ajouterBien(org, responsable, "T2")).toMatch(/Abonnement suspendu|n'enregistre plus de nouvelles saisies|lecture seule/i);
    expect((await q<{ n: number }>("select count(*)::int n from public.biens where organization_id = $1", [org]))[0].n).toBe(1);
  });

  it("personne ne lit ni n'écrit la table ; le visiteur n'appelle pas la lecture ; compte et traitement la lisent", async () => {
    const { responsable } = await essaiEchu();
    for (const [libelle, entrer] of [["compte", () => en(responsable)], ["visiteur", () => enRole("anon")], ["traitement", () => enRole("service_role")]] as const) {
      await entrer();
      expect(await refus("select * from public.lancement_gratuit"), libelle).toMatch(/permission denied/);
      expect(await refus("update public.lancement_gratuit set actif = false"), libelle).toMatch(/permission denied/);
    }
    await enRole("anon");
    expect(await refus("select public.lancement_gratuit_actif()")).toMatch(/permission denied/);
    for (const entrer of [() => en(responsable), () => enRole("service_role")]) {
      await entrer();
      expect((await q<{ a: boolean }>("select public.lancement_gratuit_actif() a"))[0].a).toBe(true);
    }
    await db.query("reset role");
  });

  it("la date d'inscription : posée à la création, décrite, et non modifiable par le compte", async () => {
    const { responsable } = await essaiEchu();
    const avant = (await q<{ d: string }>("select created_at::text d from public.accounts where id = $1", [responsable]))[0]?.d;
    expect(avant).toBeTruthy();
    expect((await q<{ c: string | null }>("select col_description('public.accounts'::regclass, attnum) c from pg_catalog.pg_attribute where attrelid = 'public.accounts'::regclass and attname = 'created_at'"))[0].c)
      .toContain("Date d'inscription du compte");
    await en(responsable);
    expect(await refus("update public.accounts set created_at = '2020-01-01' where id = $1", [responsable])).toMatch(/permission denied/);
    await db.query("reset role");
    expect((await q<{ d: string }>("select created_at::text d from public.accounts where id = $1", [responsable]))[0].d).toBe(avant);
  });

  it("rejouer la migration ne rouvre pas un lancement fini ; le retour remet la règle d'avant ; tout se rejoue", async () => {
    const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
    const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
    const definition = async () => (await q<{ d: string }>("select pg_get_functiondef('public.org_ecriture_ouverte(uuid)'::regprocedure) d"))[0].d;
    const table = async () => (await q<{ t: string | null }>("select to_regclass('public.lancement_gratuit')::text t"))[0].t;
    const lecture = async () => (await q<{ f: string | null }>("select to_regprocedure('public.lancement_gratuit_actif()')::text f"))[0].f;
    const commentaire = async () => (await q<{ c: string | null }>("select col_description('public.accounts'::regclass, attnum) c from pg_catalog.pg_attribute where attrelid = 'public.accounts'::regclass and attname = 'created_at'"))[0].c;
    const { org } = await essaiEchu();

    // Rejouée sur un lancement que le dirigeant aurait fini, la migration ne le rouvre pas.
    await db.query(SQL_LANCEMENT_TERMINE);
    await db.query(migration);
    expect(await actif()).toBe(false);
    expect(await ouverte(org)).toBe(false);
    await db.query("update public.lancement_gratuit set actif = true where singleton");
    expect(await ouverte(org)).toBe(true);

    // Le retour : la règle d'avant, sans la table ni la lecture ; les dates d'inscription restent.
    await db.query(retour);
    expect(await table()).toBeNull();
    expect(await lecture()).toBeNull();
    expect(await definition()).not.toContain("lancement_gratuit");
    expect(await ouverte(org)).toBe(false);
    expect(await commentaire()).toBeNull();
    expect((await q<{ n: number }>("select count(*)::int n from public.accounts where created_at is null"))[0].n).toBe(0);
    // Rejoué, il ne fait rien de plus ; la marche avant repose tout, lancement en cours.
    await db.query(retour);
    await db.query(migration);
    expect(await table()).toBe("lancement_gratuit");
    expect(await definition()).toContain("public.lancement_gratuit_actif()");
    expect(await actif()).toBe(true);
    expect(await ouverte(org)).toBe(true);
    expect(await commentaire()).toContain("premiers inscrits");
    await enRole("anon");
    expect(await refus("select public.lancement_gratuit_actif()")).toMatch(/permission denied/);
    await db.query("reset role");
  });
});
