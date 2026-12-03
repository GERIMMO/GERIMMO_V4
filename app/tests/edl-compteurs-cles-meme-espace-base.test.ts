import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

/**
 * Relevés de compteurs et clés d'un état des lieux rangés sous l'espace de cet état des lieux (migration
 * 20261203100000, en marge de PA-EDL-02 de l'audit Codex du 02/12/2026).
 *
 * Avant : `edl_compteurs` et `edl_cles` n'avaient qu'une clé étrangère simple vers `etats_des_lieux(id)`. Le gérant d'un
 * espace V posait, par écriture directe sous le rôle `authenticated` (l'API, sans passer par l'application), un relevé ou
 * une clé rangé sous V sur l'état des lieux d'un espace A ; `generer_grille_edl` le recopiait ensuite, rangé sous A, dans
 * la sortie de A. Ce fichier fixe, en SQL direct :
 *  - le refus de cette écriture par la clé étrangère composée, pour l'API comme pour le rôle propriétaire de la base ;
 *  - le cas normal (son propre état des lieux) et la suppression en cascade avec l'état des lieux ;
 *  - le retour arrière (le défaut revient, sa version quitte le registre, il se rejoue) puis le rejeu de la migration,
 *    qui s'arrête en le disant devant une ligne mal rangée et passe une fois la ligne retirée.
 * Écrit pour une base où la migration est appliquée. Tout est joué dans une transaction annulée à la fin. Fichier en
 * série : le retour et le rejeu posent et retirent des clés étrangères sur `edl_compteurs`, `edl_cles` et
 * `etats_des_lieux`.
 */
const MIGRATION = readFileSync("supabase/migrations/20261203100000_edl_compteurs_cles_meme_espace.sql", "utf8");
const RETOUR = readFileSync("supabase/retours-arriere/20261203100000_edl_compteurs_cles_meme_espace.retour.sql", "utf8");
const CONTRAINTES = ["edl_compteurs_edl_meme_org_fk", "edl_cles_edl_meme_org_fk"];

describe.skipIf(!url)("Relevés et clés d'un état des lieux rangés sous son espace (20261203100000)", () => {
  let db: Client;
  let gerantA: string, gerantV: string, orgA: string, orgV: string, entreeA: string, bailA: string;

  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string) => {
    await admin();
    await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
  };
  /** Le message du refus, ou "" si la base a accepté. L'instruction refusée est annulée, la transaction continue. */
  const refus = async (sql: string, params?: unknown[]) => {
    await db.query("savepoint refus");
    try { await (params ? db.query(sql, params) : db.query(sql)); return ""; }
    catch (e) { await db.query("rollback to savepoint refus"); return (e as Error).message; }
    finally { await db.query("release savepoint refus"); }
  };
  const lignes = async <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as T[];
  const un = async (sql: string, params: unknown[] = []) => String((await db.query(sql, params)).rows[0].id);
  const compte = () => un(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-edl-meme-espace-'||gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`);
  const espace = (nom: string) => un("insert into public.organizations(name,status,type) values($1,'active','proprietaire_direct') returning id", [nom]);
  const bail = async (org: string, etat = "actif") => {
    const bien = await un("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city,annee_construction) values($1,'TEST bien','appartement','1 rue du Test','75011','Paris',1990) returning id", [org]);
    const lot = await un("insert into public.lots(organization_id,bien_id,nom,etat) values($1,$2,'Lot 1','loue') returning id", [org, bien]);
    const personne = await un("insert into public.persons(organization_id,nom,prenom) values($1,'TEST','Locataire') returning id", [org]);
    return un("insert into public.baux(organization_id,lot_id,type,etat,loyer_hc,charges,depot_garantie,date_debut,jour_echeance,locataire_principal) values($1,$2,'nu',$3,780,60,780,'2026-01-01',5,$4) returning id", [org, lot, etat, personne]);
  };
  const edl = (org: string, b: string, type = "entree") => un("insert into public.etats_des_lieux(organization_id,bail_id,type,date_edl) values($1,$2,$3,'2026-01-02') returning id", [org, b, type]);
  const POSER_COMPTEUR = "insert into public.edl_compteurs(organization_id,edl_id,type,numero,releve) values($1,$2,'eau_froide','C-TEST',12) returning id";
  const POSER_CLE = "insert into public.edl_cles(organization_id,edl_id,libelle,nombre) values($1,$2,'Porte d''entrée',2) returning id";
  const CLE_ETRANGERE = /edl_(compteurs|cles)_edl_meme_org_fk/;

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
    gerantA = await compte(); gerantV = await compte();
    orgA = await espace("TEST EDL MÊME ESPACE A"); orgV = await espace("TEST EDL MÊME ESPACE V");
    await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$4,'proprietaire_direct')", [gerantA, orgA, gerantV, orgV]);
    bailA = await bail(orgA);
    entreeA = await edl(orgA, bailA);
  });
  beforeEach(async () => { await admin(); await db.query("savepoint scenario"); });
  afterEach(async () => { await db.query("rollback to savepoint scenario"); });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("écriture directe par l'API : le gérant d'un autre espace ne pose ni relevé ni clé sur l'état des lieux de A", async () => {
    await as(gerantV);
    expect(await refus(POSER_COMPTEUR, [orgV, entreeA])).toMatch(CLE_ETRANGERE);
    expect(await refus(POSER_CLE, [orgV, entreeA])).toMatch(CLE_ETRANGERE);
    await admin();
    expect(await lignes("select 1 from public.edl_compteurs where edl_id=$1 union all select 1 from public.edl_cles where edl_id=$1", [entreeA])).toEqual([]);
  });

  it("cas normal : le gérant de A pose relevé et clé sur son état des lieux ; ils partent avec lui à sa suppression", async () => {
    await as(gerantA);
    expect(await refus(POSER_COMPTEUR, [orgA, entreeA])).toBe("");
    expect(await refus(POSER_CLE, [orgA, entreeA])).toBe("");
    await admin();
    expect(await lignes("select organization_id from public.edl_compteurs where edl_id=$1 union all select organization_id from public.edl_cles where edl_id=$1", [entreeA]))
      .toEqual([{ organization_id: orgA }, { organization_id: orgA }]);
    await db.query("delete from public.etats_des_lieux where id=$1", [entreeA]);
    expect(await lignes("select 1 from public.edl_compteurs where edl_id=$1 union all select 1 from public.edl_cles where edl_id=$1", [entreeA])).toEqual([]);
  });

  it("le rôle propriétaire de la base non plus ne range pas un relevé ou une clé sous un autre espace que son état des lieux", async () => {
    expect(await refus(POSER_COMPTEUR, [orgV, entreeA])).toMatch(CLE_ETRANGERE);
    expect(await refus(POSER_CLE, [orgV, entreeA])).toMatch(CLE_ETRANGERE);
  });

  it("le retour remet le défaut et retire sa version du registre ; il se rejoue ; la migration s'arrête devant une ligne mal rangée, puis se rejoue", async () => {
    const registre = "select version from supabase_migrations.schema_migrations where version like '20261203100000%' or version like '20261201195435%' order by 1";
    // Le registre local nomme les versions par leur fichier : on y pose la version telle que la production l'enregistre.
    await db.query("delete from supabase_migrations.schema_migrations where version like '20261203100000%'");
    await db.query("insert into supabase_migrations.schema_migrations(version) values('20261203100000')");
    const avant = (await lignes<{ version: string }>(registre)).map((x) => x.version);
    expect(avant).toContain("20261203100000");
    expect(avant.length).toBeGreaterThan(1);

    await db.query(RETOUR); await db.query(RETOUR);
    expect((await lignes<{ version: string }>(registre)).map((x) => x.version)).toEqual(avant.filter((v) => v !== "20261203100000"));
    expect(await lignes("select conname from pg_constraint where conname = any($1)", [CONTRAINTES])).toEqual([]);
    expect(await lignes("select indexname from pg_indexes where schemaname='public' and indexname in ('edl_compteurs_edl_org_idx','edl_cles_edl_org_idx')")).toEqual([]);
    // Les clés simples restent : un état des lieux supprimé emporte toujours ses relevés et ses clés.
    expect((await lignes("select conname from pg_constraint where conname in ('edl_compteurs_edl_id_fkey','edl_cles_edl_id_fkey') order by 1")).length).toBe(2);
    // Le défaut revient : le gérant de V pose un relevé et une clé sur l'état des lieux de A.
    await as(gerantV);
    expect(await refus(POSER_COMPTEUR, [orgV, entreeA])).toBe("");
    expect(await refus(POSER_CLE, [orgV, entreeA])).toBe("");
    await admin();

    // Rejouée sur une base qui porte une ligne mal rangée, la migration s'arrête en le disant, sans rien réécrire.
    expect(await refus(MIGRATION)).toMatch(/Migration arrêtée : 1 ligne\(s\) de public\.edl_compteurs sont rangées sous un autre espace que celui de leur état des lieux/);
    expect(await lignes("select organization_id from public.edl_compteurs where edl_id=$1", [entreeA])).toEqual([{ organization_id: orgV }]);
    await db.query("delete from public.edl_compteurs where edl_id=$1", [entreeA]);
    expect(await refus(MIGRATION)).toMatch(/Migration arrêtée : 1 ligne\(s\) de public\.edl_cles sont rangées/);
    // Les lignes retirées (décision prise), la migration passe, puis se rejoue sans erreur.
    await db.query("delete from public.edl_cles where edl_id=$1", [entreeA]);
    await db.query(MIGRATION); await db.query(MIGRATION);
    await as(gerantV);
    expect(await refus(POSER_COMPTEUR, [orgV, entreeA])).toMatch(CLE_ETRANGERE);
    expect(await refus(POSER_CLE, [orgV, entreeA])).toMatch(CLE_ETRANGERE);
    await as(gerantA);
    expect(await refus(POSER_COMPTEUR, [orgA, entreeA])).toBe("");
  });

  it("forme : contraintes validées, en cascade, sur l'unicité (id, espace) des états des lieux ; index couvrants ; rien d'ouvert au rôle anonyme", async () => {
    const formes = await lignes<{ conname: string; definition: string; convalidated: boolean }>(
      "select conname, pg_get_constraintdef(oid) definition, convalidated from pg_constraint where conname = any($1) order by conname", [CONTRAINTES]);
    expect(formes).toEqual([
      { conname: "edl_cles_edl_meme_org_fk", definition: "FOREIGN KEY (edl_id, organization_id) REFERENCES etats_des_lieux(id, organization_id) ON DELETE CASCADE", convalidated: true },
      { conname: "edl_compteurs_edl_meme_org_fk", definition: "FOREIGN KEY (edl_id, organization_id) REFERENCES etats_des_lieux(id, organization_id) ON DELETE CASCADE", convalidated: true },
    ]);
    expect(await lignes("select conname from pg_constraint where conrelid='public.etats_des_lieux'::regclass and conname='edl_id_org_unique' and contype='u'")).toHaveLength(1);
    expect(await lignes("select indexdef from pg_indexes where schemaname='public' and indexname in ('edl_cles_edl_org_idx','edl_compteurs_edl_org_idx') order by indexname")).toEqual([
      { indexdef: "CREATE INDEX edl_cles_edl_org_idx ON public.edl_cles USING btree (edl_id, organization_id)" },
      { indexdef: "CREATE INDEX edl_compteurs_edl_org_idx ON public.edl_compteurs USING btree (edl_id, organization_id)" },
    ]);
    expect(MIGRATION).toMatch(/select public\.fermer_fonctions_a_anon\(\);\s*$/);
  });
});
