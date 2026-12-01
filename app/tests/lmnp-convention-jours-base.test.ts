import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

/**
 * LMNP au réel : la convention de décompte des jours est enregistrée par détenteur (20261130120000).
 *
 * Décision du dirigeant du 30/11/2026, après la réponse de l'expert-comptable : la convention d'un plan se garde, elle ne se
 * recalcule pas en silence. Ce fichier fixe : une version par changement et aucune au double envoi ; la trace de chaque
 * geste avec la convention d'avant ; l'écriture par la fonction seulement, réservée au propriétaire direct de l'espace ;
 * aucune lecture croisée ; le retour arrière qui ferme l'écriture sans rien effacer, et le rejeu de la migration.
 * Tout est joué dans une transaction annulée. Fichier en série : le retour et le rejeu touchent les droits d'une fonction.
 */
const MIGRATION = readFileSync("supabase/migrations/20261130120000_lmnp_convention_jours.sql", "utf8");
const RETOUR = readFileSync("supabase/retours-arriere/20261130120000_lmnp_convention_jours.retour.sql", "utf8");

describe.skipIf(!url)("LMNP au réel : convention de décompte des jours", () => {
  let db: Client, owner: string, other: string, org: string, orgB: string, personne: string, seconde: string, etranger: string;
  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string) => { await admin(); await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]); await db.query("set local role authenticated"); };
  const refus = async (sql: string, params: unknown[]) => { await db.query("savepoint refus"); try { await db.query(sql, params); return ""; } catch (e) { await db.query("rollback to savepoint refus"); return (e as Error).message; } finally { await db.query("release savepoint refus"); } };
  const compte = async () => (await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-lmnp-'||gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`)).rows[0].id;
  const ENREGISTRER = "select public.enregistrer_convention_jours_lmnp($1,$2) id";
  const versions = async (p: string) => (await db.query("select version, convention, auteur from lmnp_conventions_jours where person_id=$1 order by version", [p])).rows;

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
    owner = await compte(); other = await compte();
    org = (await db.query("insert into organizations(name,status,type) values('TEST LMNP JOURS A','active','proprietaire_direct') returning id")).rows[0].id;
    orgB = (await db.query("insert into organizations(name,status,type) values('TEST LMNP JOURS B','active','proprietaire_direct') returning id")).rows[0].id;
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$4,'proprietaire_direct')", [owner, org, other, orgB]);
    personne = (await db.query("insert into persons(organization_id,nom,qualite) values($1,'TEST loueur','Personne physique') returning id", [org])).rows[0].id;
    seconde = (await db.query("insert into persons(organization_id,nom,qualite) values($1,'TEST second loueur','Personne physique') returning id", [org])).rows[0].id;
    etranger = (await db.query("insert into persons(organization_id,nom,qualite) values($1,'TEST autre loueur','Personne physique') returning id", [orgB])).rows[0].id;
  });
  beforeEach(async () => { await admin(); await db.query("savepoint scenario"); });
  afterEach(async () => { await db.query("rollback to savepoint scenario"); });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("première convention : version 1, tracée ; le même choix renvoyé n'ajoute ni version ni trace", async () => {
    await as(owner);
    const a = (await db.query(ENREGISTRER, [personne, "annee_360"])).rows[0].id;
    const b = (await db.query(ENREGISTRER, [personne, "annee_360"])).rows[0].id;
    expect(b).toBe(a);
    expect(await versions(personne)).toEqual([{ version: 1, convention: "annee_360", auteur: owner }]);
    await admin();
    expect((await db.query("select details from audit_log where action='lmnp_convention_jours' and organization_id=$1", [org])).rows)
      .toEqual([{ details: { person_id: personne, version: 1, convention: "annee_360", avant: null } }]);
  });

  it("un changement ajoute une version et garde l'ancienne ; la trace dit la convention d'avant ; chaque détenteur a la sienne", async () => {
    await as(owner);
    await db.query(ENREGISTRER, [personne, "annee_360"]);
    await db.query(ENREGISTRER, [personne, "jours_exacts"]);
    await db.query(ENREGISTRER, [personne, "annee_360"]);
    await db.query(ENREGISTRER, [seconde, "jours_exacts"]);
    expect((await versions(personne)).map(v => [v.version, v.convention])).toEqual([[1, "annee_360"], [2, "jours_exacts"], [3, "annee_360"]]);
    expect((await versions(seconde)).map(v => [v.version, v.convention])).toEqual([[1, "jours_exacts"]]);
    // L'auteur d'une version est le compte qui l'enregistre : un second propriétaire direct du même espace signe la sienne.
    await admin();
    const associe = await compte();
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')", [associe, org]);
    await as(associe);
    await db.query(ENREGISTRER, [personne, "jours_exacts"]);
    expect((await versions(personne)).map(v => [v.version, v.auteur])).toEqual([[1, owner], [2, owner], [3, owner], [4, associe]]);
    await as(owner);
    await db.query(ENREGISTRER, [personne, "annee_360"]);
    // La lecture de l'application : la dernière version du détenteur, dans son espace.
    expect((await db.query("select convention from lmnp_conventions_jours where organization_id=$1 and person_id=$2 order by version desc limit 1", [org, personne])).rows[0].convention).toBe("annee_360");
    await admin();
    expect((await db.query("select details->>'version' v, details->>'convention' c, details->>'avant' avant from audit_log where action='lmnp_convention_jours' and details->>'person_id'=$1 order by (details->>'version')::int", [personne])).rows)
      .toEqual([{ v: "1", c: "annee_360", avant: null }, { v: "2", c: "jours_exacts", avant: "annee_360" }, { v: "3", c: "annee_360", avant: "jours_exacts" }, { v: "4", c: "jours_exacts", avant: "annee_360" }, { v: "5", c: "annee_360", avant: "jours_exacts" }]);
    expect((await db.query("select account_id from audit_log where action='lmnp_convention_jours' and details->>'person_id'=$1 and details->>'version'='4'", [personne])).rows).toEqual([{ account_id: associe }]);
  });

  it("valeurs refusées : convention inconnue, vide ou absente ; personne inconnue", async () => {
    await as(owner);
    for (const faux of ["360", "exacts", "ANNEE_360", "", " annee_360", "jours_exacts; drop table x"]) expect(await refus(ENREGISTRER, [personne, faux]), faux).toMatch(/Choisissez le décompte des jours/);
    expect(await refus(ENREGISTRER, [personne, null])).toMatch(/Choisissez le décompte des jours/);
    expect(await refus(ENREGISTRER, ["00000000-0000-4000-8000-000000000000", "annee_360"])).toMatch(/Accès refusé/);
    expect(await refus(ENREGISTRER, [null, "annee_360"])).toMatch(/Accès refusé/);
    expect(await versions(personne)).toEqual([]);
  });

  it("aucune écriture directe, aucune écriture pour un autre espace, aucune lecture croisée", async () => {
    await as(owner);
    await db.query(ENREGISTRER, [personne, "jours_exacts"]);
    expect(await refus(ENREGISTRER, [etranger, "annee_360"])).toMatch(/Accès refusé/);
    expect(await refus("insert into lmnp_conventions_jours(organization_id,person_id,version,convention,auteur) values($1,$2,9,'annee_360',$3)", [org, personne, owner])).toMatch(/permission denied/);
    expect(await refus("update lmnp_conventions_jours set convention='annee_360' where person_id=$1", [personne])).toMatch(/permission denied/);
    expect(await refus("delete from lmnp_conventions_jours where person_id=$1", [personne])).toMatch(/permission denied/);
    await as(other);
    expect((await db.query("select * from lmnp_conventions_jours where organization_id=$1", [org])).rows).toHaveLength(0);
    expect(await refus(ENREGISTRER, [personne, "annee_360"])).toMatch(/Accès refusé/);
    await as(owner);
    expect((await versions(personne)).map(v => v.convention)).toEqual(["jours_exacts"]);
  });

  it("réservé au propriétaire direct : aucun autre rôle du même espace, ni un compte sans adhésion, ne lit ni n'écrit", async () => {
    await as(owner); await db.query(ENREGISTRER, [personne, "annee_360"]);
    // Relecture indépendante du 30/11 : seuls le locataire et l'agent étaient essayés ; ouvrir la lecture ou l'écriture à
    // l'administrateur d'agence ou au mandant ne faisait échouer aucun test.
    for (const role of ["admin_agence", "agent", "proprietaire_mandant", "locataire", "garant", "artisan", null]) {
      await admin();
      const c = await compte();
      if (role) await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,$3)", [c, org, role]);
      await as(c);
      expect((await db.query("select * from lmnp_conventions_jours")).rows, String(role)).toHaveLength(0);
      expect(await refus(ENREGISTRER, [personne, "jours_exacts"]), String(role)).toMatch(/Accès refusé/);
    }
    await as(owner);
    expect((await versions(personne)).map(v => v.convention)).toEqual(["annee_360"]);
  });

  it("supervision : un super-administrateur lit, mais l'écriture est refusée par la garde de la table", async () => {
    await as(owner); await db.query(ENREGISTRER, [personne, "annee_360"]);
    await admin();
    const superviseur = await compte();
    await db.query("insert into memberships(account_id,role) values($1,'super_admin')", [superviseur]);
    await as(superviseur);
    expect((await db.query("select convention from lmnp_conventions_jours where person_id=$1", [personne])).rows).toEqual([{ convention: "annee_360" }]);
    expect(await refus(ENREGISTRER, [personne, "jours_exacts"])).toMatch(/Traversée en lecture seule/);
    await as(owner);
    expect((await versions(personne)).map(v => v.convention)).toEqual(["annee_360"]);
  });

  it("l'enregistrement prend un verrou propre à la personne, tenu jusqu'à la fin de la transaction", async () => {
    // Sans ce verrou, deux envois simultanés pour la même personne lisaient la même dernière version : le second recevait
    // une erreur d'unicité (essai à deux sessions de la relecture du 30/11). Il se voit ici dans la table des verrous.
    const verrous = async (p: string) => (await db.query(
      "select count(*)::int n from pg_locks where locktype='advisory' and pid=pg_backend_pid() and granted and objsubid=1 and ((classid::bigint << 32) | objid::bigint) = hashtextextended('lmnp_convention_jours:' || $1::text, 0)", [p])).rows[0].n;
    await db.query("savepoint verrou");
    expect(await verrous(personne)).toBe(0);
    await as(owner); await db.query(ENREGISTRER, [personne, "annee_360"]);
    await admin();
    expect(await verrous(personne)).toBe(1);
    // Le verrou ne retient pas une autre personne.
    expect(await verrous(seconde)).toBe(0);
    await db.query("rollback to savepoint verrou");
    expect(await verrous(personne)).toBe(0);
  });

  it("abonnement fermé : plus de changement, la convention reste lisible", async () => {
    await as(owner); await db.query(ENREGISTRER, [personne, "annee_360"]);
    await admin(); await db.query("select public.tache_systeme()"); await db.query("update organizations set status='suspendue' where id=$1", [org]); await db.query("select set_config('gerimmo.systeme','',true)");
    await as(owner);
    expect(await refus(ENREGISTRER, [personne, "jours_exacts"])).toMatch(/Abonnement suspendu|n.enregistre plus/);
    expect((await versions(personne)).map(v => v.convention)).toEqual(["annee_360"]);
  });

  it("adhésion inactive et appel anonyme ne peuvent rien enregistrer ni lire", async () => {
    await db.query("update memberships set status='inactive' where account_id=$1", [owner]); await as(owner);
    expect(await refus(ENREGISTRER, [personne, "annee_360"])).toMatch(/Accès refusé/);
    await admin(); await db.query("set local role anon");
    expect(await refus(ENREGISTRER, [personne, "annee_360"])).toMatch(/permission denied/);
    expect(await refus("select * from lmnp_conventions_jours", [])).toMatch(/permission denied/);
  });

  it("le retour ferme l'écriture sans rien effacer ; il se rejoue ; la migration rouvre l'écriture et se rejoue", async () => {
    await as(owner); await db.query(ENREGISTRER, [personne, "jours_exacts"]);
    await admin();
    await db.query("savepoint retour");
    // Le retour retire aussi sa version du registre des migrations, sans quoi le chantier de publication refuserait de
    // rejouer la migration (constat RET-01) ; les versions voisines restent.
    const registre = "select version from supabase_migrations.schema_migrations where version like '20261130120000%' or version like '20261129140000%' order by 1";
    await db.query("delete from supabase_migrations.schema_migrations where version like '20261130120000%'");
    await db.query("insert into supabase_migrations.schema_migrations(version) values('20261130120000')");
    const avant = (await db.query(registre)).rows.map(x => x.version);
    expect(avant).toContain("20261130120000");
    await db.query(RETOUR); await db.query(RETOUR);
    expect((await db.query(registre)).rows.map(x => x.version)).toEqual(avant.filter(v => v !== "20261130120000"));
    await as(owner);
    expect(await refus(ENREGISTRER, [personne, "annee_360"])).toMatch(/permission denied/);
    // La convention enregistrée et sa trace restent, et restent lisibles par le propriétaire direct.
    expect((await versions(personne)).map(v => v.convention)).toEqual(["jours_exacts"]);
    await admin();
    expect((await db.query("select count(*)::int n from audit_log where action='lmnp_convention_jours' and organization_id=$1", [org])).rows[0].n).toBe(1);
    await db.query(MIGRATION); await db.query(MIGRATION);
    await as(owner);
    await db.query(ENREGISTRER, [personne, "annee_360"]);
    expect((await versions(personne)).map(v => [v.version, v.convention])).toEqual([[1, "jours_exacts"], [2, "annee_360"]]);
    await admin();
    await db.query("rollback to savepoint retour");
  });

  it("la fonction est fermée au rôle anonyme, à chemin de recherche vide, et la table porte ses gardes", async () => {
    const f = (await db.query("select p.prosecdef, p.proconfig, has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') connecte from pg_proc p where p.oid='public.enregistrer_convention_jours_lmnp(uuid,text)'::regprocedure")).rows[0];
    expect(f).toEqual({ prosecdef: true, proconfig: ['search_path=""'], anon: false, connecte: true });
    expect((await db.query("select relrowsecurity from pg_class where oid='public.lmnp_conventions_jours'::regclass")).rows[0].relrowsecurity).toBe(true);
    expect((await db.query("select tgname from pg_trigger where tgrelid='public.lmnp_conventions_jours'::regclass and not tgisinternal order by 1")).rows.map(r => r.tgname))
      .toEqual(["abonnement_lmnp_conventions_jours", "traversee_lecture_seule"]);
    expect((await db.query("select has_table_privilege('anon','public.lmnp_conventions_jours','select') a, has_table_privilege('authenticated','public.lmnp_conventions_jours','insert') i, has_table_privilege('authenticated','public.lmnp_conventions_jours','select') s")).rows[0]).toEqual({ a: false, i: false, s: true });
  });
});
