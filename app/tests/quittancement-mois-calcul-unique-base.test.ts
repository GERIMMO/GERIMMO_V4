import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

/**
 * Loyers du mois : l'état des loyers d'un bail est calculé une fois, quel que soit le plan (20261209100000).
 *
 * Constat du 08/12/2026 (contrôle automatique de la PR #427, PostgreSQL 18) : la lecture de novembre a calculé 14 fois
 * `etat_loyers_bail` au lieu d'une, pour une ligne juste. Le calcul était une jointure `lateral` de la requête
 * principale : son nombre dépendait de l'ordre des jointures choisi d'après les statistiques, et le plan d'une fonction
 * SQL est gardé pour la session. La migration isole le calcul dans une étape `materialized` qui ne lit que les baux
 * retenus.
 *
 * Ce fichier fixe : la forme de la définition (le calcul n'apparaît que dans cette étape) ; les mêmes lignes que la
 * définition de 20261130130000, colonne par colonne, sur vingt-quatre mois et deux états de l'espace ; un calcul par bail
 * lu, y compris avec un plan préparé quand l'espace n'avait qu'un bail et qui sert encore après l'arrivée de douze baux
 * et de trente logements, et sous des réglages du planificateur qui écartent tour à tour chaque méthode de jointure ; la
 * signature et les droits inchangés, le rejeu sans effet ; le retour qui rend la définition de 20261130130000 à
 * l'identique et retire sa version du registre.
 * Tout est joué dans une transaction annulée. Fichier en série : le retour et le rejeu réécrivent une fonction et
 * referment des droits.
 */
const NOM = "20261209100000_quittancement_mois_calcul_unique";
const MIGRATION = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
const RETOUR = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
/** La définition d'avant : celle que le retour rend, et la référence des lignes. */
const PRECEDENTE = "20261130130000_quittancement_mois_baux_termines.sql";
const MIGRATION_PRECEDENTE = readFileSync(`supabase/migrations/${PRECEDENTE}`, "utf8");
const SIGNATURE = "public.quittancement_mois(uuid,date)";
const sansCommentaires = (sql: string) => sql.replace(/--.*$/gm, "");
/** Le texte de la fonction, de `create or replace function` au `$function$` final. */
const texteFonction = (sql: string) => {
  const debut = sql.indexOf("create or replace function public.quittancement_mois(");
  return sql.slice(debut, sql.indexOf("$function$", sql.indexOf("$function$", debut) + 1) + "$function$".length);
};

describe("20261209100000 — forme des fichiers (sans base)", () => {
  const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);

  it("la migration figure une fois au manifeste et c'est la dernière qui définit la fonction", () => {
    expect(manifeste.filter((f) => f === `${NOM}.sql`)).toHaveLength(1);
    const definit = (fichier: string) => /create\s+(?:or\s+replace\s+)?function\s+public\.quittancement_mois\s*\(/i
      .test(sansCommentaires(readFileSync(`supabase/migrations/${fichier}`, "utf8")));
    expect(manifeste.filter(definit).slice(-2)).toEqual([PRECEDENTE, `${NOM}.sql`]);
  });

  it("conventions : create or replace, search_path vide, fermeture à anon en dernière instruction, aucune donnée écrite", () => {
    const sql = sansCommentaires(MIGRATION);
    expect(sql).toMatch(/create or replace function public\.quittancement_mois\(p_org uuid, p_mois date\)/);
    expect(sql).toMatch(/set search_path to ''/);
    expect(sql.trim().endsWith("select public.fermer_fonctions_a_anon();")).toBe(true);
    expect(sql).not.toMatch(/\b(?:insert\s+into|update\s+public|delete\s+from|drop\s+|alter\s+|grant\s+|create\s+index)\b/i);
  });

  it("le calcul de l'état des loyers n'apparaît que dans l'étape `termes_du_mois`, qui ne lit que les baux retenus", () => {
    const corps = sansCommentaires(texteFonction(MIGRATION));
    expect(corps.match(/etat_loyers_bail\s*\(/g)).toHaveLength(1);
    const etape = corps.slice(corps.indexOf("termes_du_mois as materialized ("), corps.indexOf("\n  select\n    t.bail_id"));
    expect(etape).toContain("public.etat_loyers_bail(b.id)");
    // Sa seule source : la liste des baux retenus, puis le calcul de chacun ; aucune table jointe dans l'étape.
    expect(etape).toMatch(/from baux_du_mois b\s+cross join lateral \(/);
    expect(etape).not.toMatch(/\bjoin\s+public\./);
    // La requête principale ne joint que des tables, sur les lignes déjà calculées.
    const principale = corps.slice(corps.indexOf("\n  select\n    t.bail_id"));
    expect(principale).not.toMatch(/lateral|etat_loyers_bail/);
    expect(principale).toMatch(/from termes_du_mois t\s+join public\.lots l on l\.id = t\.lot_id/);
    // Les deux étapes sont `materialized` : calculées une fois, avant la requête principale.
    expect(corps.match(/\bas materialized \(/g)).toHaveLength(2);
  });

  it("le retour tient en une instruction, retire sa version et elle seule, et recopie la définition de 20261130130000", () => {
    const sql = sansCommentaires(RETOUR).trim();
    expect(sql.startsWith("do $retour_quittancement_mois_calcul_unique$")).toBe(true);
    expect(sql.endsWith("end $retour_quittancement_mois_calcul_unique$;")).toBe(true);
    expect(sql.match(/delete\s+from\s+supabase_migrations\.schema_migrations[^;]*;/gi)).toEqual([
      "delete from supabase_migrations.schema_migrations where version = '20261209100000';",
    ]);
    expect(texteFonction(RETOUR)).toBe(texteFonction(MIGRATION_PRECEDENTE));
  });

  it("le LISEZ-MOI des retours décrit ce retour et le place avant celui de 20261130130000", () => {
    const lisezMoi = readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8");
    expect(lisezMoi).toContain(`| \`${NOM}.retour.sql\` | \`${NOM}.sql\``);
    const ordre = lisezMoi.slice(lisezMoi.indexOf("Ordre complet si tout doit être défait"));
    expect(ordre.indexOf("`20261209100000`")).toBeGreaterThanOrEqual(0);
    expect(ordre.indexOf("`20261209100000`")).toBeLessThan(ordre.indexOf("`20261207400000`"));
  });
});

type Ligne = Record<string, unknown>;

describe.skipIf(!url)("Loyers du mois : un calcul de l'état des loyers par bail lu, quel que soit le plan (avec base)", () => {
  let db: Client, owner: string, org: string, autreOrg: string, bien: string, lot: string, sortant: string, bail: string;
  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string) => { await admin(); await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]); await db.query("set local role authenticated"); };
  const id = async (sql: string, params: unknown[] = []): Promise<string> => (await db.query(sql, params)).rows[0].id;
  const compte = () => id(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-calcul-unique-'||gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`);
  /** Les lignes d'un mois, telles que la fonction les rend au propriétaire (toutes les colonnes). */
  const lire = async (mois: string) => { await as(owner); return (await db.query("select * from public.quittancement_mois($1,$2::date)", [org, mois])).rows as Ligne[]; };
  /** Vingt-quatre mois, de janvier 2025 à décembre 2026. */
  const MOIS = Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`);
  const toutLire = async () => { const r: Record<string, Ligne[]> = {}; for (const m of MOIS) r[m] = await lire(m); return r; };
  const definition = async () => { await admin(); return (await db.query("select pg_get_functiondef($1::regprocedure) d", [SIGNATURE])).rows[0].d as string; };
  const droits = async () => { await admin(); return (await db.query(
    `select pg_get_function_result(p.oid) retour, p.prosecdef definer, p.provolatile::text volatilite, p.proconfig::text config,
            has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') authentifie,
            has_function_privilege('service_role', p.oid, 'execute') service
       from pg_proc p where p.oid = $1::regprocedure`, [SIGNATURE])).rows[0]; };
  /** Le compteur de PostgreSQL : appels de `etat_loyers_bail` dans la transaction en cours. */
  const calculs = async () => { await admin(); return Number((await db.query("select coalesce(sum(calls),0) n from pg_stat_xact_user_functions where schemaname='public' and funcname='etat_loyers_bail'")).rows[0].n); };
  const compter = async (mois: string) => { const avant = await calculs(); const lignes = await lire(mois); return { lignes: lignes.length, calculs: (await calculs()) - avant }; };
  /** Douze baux clôturés en 2025 (douze termes chacun, onze paiements : décembre reste dû), sur douze logements de l'espace. */
  const anciensBaux = async () => {
    await admin();
    await db.query("insert into lots(organization_id,bien_id,nom,etat) select $1,$2,'TEST ancien lot '||i,'disponible' from generate_series(1,12) i", [org, bien]);
    await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,date_sortie_reelle,loyer_hc,charges,jour_echeance,zone_tendue,charges_mode)
      select $1,l.id,$2,'nu','termine','2025-01-01','2025-12-31','2025-12-31',500,50,5,false,'provision' from lots l where l.organization_id=$1 and l.nom like 'TEST ancien lot %'`, [org, sortant]);
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      select b.organization_id,b.id,m::date,(m + interval '4 days')::date,500,50,550
        from baux b, generate_series('2025-01-01'::date,'2025-12-01'::date,interval '1 month') m
       where b.organization_id=$1 and b.date_debut='2025-01-01'`, [org]);
    await db.query(`insert into encaissements(organization_id,bail_id,montant,date_paiement,mode)
      select a.organization_id,a.bail_id,a.montant_du,a.date_echeance,'virement' from appels_loyer a join baux b on b.id=a.bail_id
       where b.organization_id=$1 and b.date_debut='2025-01-01' and a.periode <> '2025-12-01'`, [org]);
  };
  /** Trente logements d'un autre espace : des lignes de plus dans `lots`, hors de l'espace lu. */
  const logementsAilleurs = async () => {
    await admin();
    const autreBien = await id("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'TEST immeuble voisin','immeuble','Rue fictive','45000','Orléans',false) returning id", [autreOrg]);
    await db.query("insert into lots(organization_id,bien_id,nom,etat) select $1,$2,'TEST logement voisin '||i,'disponible' from generate_series(1,30) i", [autreOrg, autreBien]);
  };

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
    owner = await compte();
    org = await id("insert into organizations(name,status,type) values('TEST CALCUL UNIQUE','active','proprietaire_direct') returning id");
    autreOrg = await id("insert into organizations(name,status,type) values('TEST CALCUL UNIQUE VOISIN','active','proprietaire_direct') returning id");
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')", [owner, org]);
    bien = await id("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'TEST immeuble','immeuble','Rue fictive','45000','Orléans',false) returning id", [org]);
    lot = await id("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'TEST appartement','loue') returning id", [org, bien]);
    const bailleur = await id("insert into persons(organization_id,nom,qualite) values($1,'TEST bailleur','Personne physique') returning id", [org]);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2026-01-01')", [org, lot, bailleur]);
    sortant = await id("insert into persons(organization_id,nom,prenom) values($1,'Sortant','Camille') returning id", [org]);
    bail = await id("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,depot_garantie,jour_echeance,zone_tendue,charges_mode) values($1,$2,$3,'nu','actif','2026-09-15',900,60,900,5,false,'provision') returning id", [org, lot, sortant]);
    // Le scénario de 20261130130000 : congé pour le 20/11, puis les appels (septembre 512, octobre 960, novembre 640).
    await as(owner);
    await db.query("select public.enregistrer_conge($1,'locataire','2026-08-20',3::smallint)", [bail]);
    await db.query("select public.generer_appels_loyer($1)", [bail]);
    await admin();
    // Septembre payé ; octobre payé en partie (une dette antérieure pour novembre) ; novembre impayé.
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) select organization_id,bail_id,montant_du,date_echeance,'virement' from appels_loyer where bail_id=$1 and periode='2026-09-01'", [bail]);
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) values($1,$2,500,'2026-10-05','virement')", [org, bail]);
    await db.query("insert into etats_des_lieux(organization_id,bail_id,type,etat,date_edl) values($1,$2,'sortie','signe','2026-11-20')", [org, bail]);
  });
  beforeEach(async () => { await admin(); await db.query("savepoint scenario"); });
  afterEach(async () => { await db.query("rollback to savepoint scenario"); });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("les mêmes lignes que la définition de 20261130130000, colonne par colonne, sur vingt-quatre mois et deux états de l'espace", async () => {
    await anciensBaux();
    const comparer = async (etat: string) => {
      const nouvelles = await toutLire();
      await admin();
      await db.query("savepoint precedente");
      await db.query(MIGRATION_PRECEDENTE);
      const anciennes = await toutLire();
      await admin();
      await db.query("rollback to savepoint precedente");
      expect(nouvelles, etat).toEqual(anciennes);
      return nouvelles;
    };
    // Bail en préavis : septembre payé, octobre en partie, novembre dû avec la dette d'octobre.
    const avant = await comparer("bail en préavis");
    expect(avant["2026-11-01"].map((l) => [l.locataire, Number(l.montant_du), Number(l.montant_couvert), l.statut, l.dette_anterieure_periode !== null, Number(l.dette_anterieure_reste)]))
      .toEqual([["Sortant Camille", 640, 0, "impaye", true, 460]]);
    expect(avant["2025-03-01"].map((l) => l.statut)).toEqual(Array(12).fill("paye"));
    expect(avant["2025-12-01"].map((l) => l.statut)).toEqual(Array(12).fill("impaye"));
    expect(Object.values(avant).flat()).toHaveLength(3 + 12 * 12);
    // Bail clôturé, décompte de départ finalisé, nouveau locataire le même mois dans le même logement.
    await as(owner);
    await db.query("select public.terminer_bail($1,'2026-11-20')", [bail]);
    const restitution = await id("select public.demarrer_restitution($1,'2026-11-20',false) id", [bail]);
    await db.query("select public.finaliser_decompte($1)", [restitution]);
    await admin();
    const entrant = await id("insert into persons(organization_id,nom,prenom) values($1,'Entrant','Dominique') returning id", [org]);
    const suivant = await id("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,jour_echeance,zone_tendue,charges_mode) values($1,$2,$3,'nu','actif','2026-11-25',900,60,5,false,'provision') returning id", [org, lot, entrant]);
    await db.query("insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du,prorata) values($1,$2,'2026-11-01','2026-11-25',180,12,192,true)", [org, suivant]);
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) values($1,$2,192,'2026-11-25','virement')", [org, suivant]);
    const apres = await comparer("bail clôturé, décompte finalisé, nouveau bail");
    expect(apres["2026-11-01"].map((l) => [l.locataire, l.statut])).toEqual([["Entrant Dominique", "paye"], ["Sortant Camille", "au_decompte"]]);
  });

  it("un plan préparé quand l'espace n'avait qu'un bail sert encore après douze baux et trente logements de plus : un calcul par bail lu", async () => {
    // La définition rejouée : son plan est préparé à la première lecture qui suit, plan générique imposé, sur un espace
    // d'un bail et d'un logement. C'est la situation du contrôle du 08/12 : un plan de session choisi sur des tables
    // presque vides, servi ensuite à des tables plus remplies.
    await admin();
    await db.query(MIGRATION);
    await db.query("set local plan_cache_mode = force_generic_plan");
    await db.query("set local track_functions = 'all'");
    // Témoin : le compteur compte bien (un appel direct = un calcul).
    const temoin = await calculs();
    await db.query("select count(*) from public.etat_loyers_bail($1)", [bail]);
    expect((await calculs()) - temoin).toBe(1);
    expect(await compter("2026-11-01")).toEqual({ lignes: 1, calculs: 1 });
    await anciensBaux();
    await logementsAilleurs();
    for (const etat of ["même plan, tables plus remplies", "après analyse des tables"]) {
      if (etat === "après analyse des tables") { await admin(); for (const t of ["baux", "appels_loyer", "lots", "persons", "restitutions", "quittances"]) await db.query(`analyze public.${t}`); }
      expect(await compter("2026-11-01"), etat).toEqual({ lignes: 1, calculs: 1 });
      expect(await compter("2026-12-01"), etat).toEqual({ lignes: 0, calculs: 0 });
      expect(await compter("2025-06-01"), etat).toEqual({ lignes: 12, calculs: 12 });
    }
  });

  it("sous des réglages du planificateur qui écartent tour à tour chaque méthode de jointure et d'accès : un calcul par bail lu", async () => {
    await anciensBaux();
    await logementsAilleurs();
    await admin();
    await db.query("set local track_functions = 'all'");
    const reglages = [
      [], ["enable_hashjoin"], ["enable_mergejoin"], ["enable_nestloop"], ["enable_material"], ["enable_memoize"],
      ["enable_hashjoin", "enable_mergejoin"], ["enable_hashjoin", "enable_mergejoin", "enable_material", "enable_memoize"],
      ["enable_seqscan"], ["enable_indexscan", "enable_bitmapscan", "enable_indexonlyscan"],
    ];
    for (const mode of ["force_custom_plan", "force_generic_plan"]) {
      for (const coupes of reglages) {
        const nom = `${mode} ${coupes.join(",") || "par défaut"}`;
        await admin();
        await db.query("savepoint reglage");
        // La définition rejouée à chaque fois : un plan neuf, préparé sous ces réglages.
        await db.query(MIGRATION);
        await db.query("select set_config('plan_cache_mode',$1,true)", [mode]);
        for (const r of coupes) await db.query("select set_config($1,'off',true)", [r]);
        expect(await compter("2026-11-01"), nom).toEqual({ lignes: 1, calculs: 1 });
        expect(await compter("2025-06-01"), nom).toEqual({ lignes: 12, calculs: 12 });
        await admin();
        await db.query("rollback to savepoint reglage");
        await db.query("release savepoint reglage");
      }
    }
  });

  it("signature, type de retour et droits inchangés ; la migration jouée deux fois de plus ne change rien ; une seule fonction", async () => {
    const avant = { definition: await definition(), droits: await droits() };
    expect(avant.droits).toEqual({
      retour: "TABLE(bail_id uuid, appel_id uuid, lot_id uuid, lot_nom text, locataire text, montant_du numeric, montant_couvert numeric, statut text, quittance_id uuid, est_quittance boolean, email_envoye_at timestamp with time zone, dette_anterieure_periode date, dette_anterieure_reste numeric)",
      definer: true, volatilite: "s", config: '{"search_path=\\"\\""}', anon: false, authentifie: true, service: true,
    });
    expect(avant.definition).toContain("termes_du_mois as materialized (");
    expect(avant.definition).toContain("b.etat in ('actif', 'preavis', 'termine')");
    const lignes = { octobre: await lire("2026-10-01"), novembre: await lire("2026-11-01") };
    for (const passe of [1, 2]) {
      await admin();
      await db.query(MIGRATION);
      expect({ definition: await definition(), droits: await droits() }, `passe ${passe}`).toEqual(avant);
      expect({ octobre: await lire("2026-10-01"), novembre: await lire("2026-11-01") }, `passe ${passe}`).toEqual(lignes);
    }
    await admin();
    expect((await db.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='quittancement_mois'")).rows[0].n).toBe(1);
  });

  it("le retour rend la définition de 20261130130000 à l'identique et retire sa version du registre ; il se rejoue ; la migration repasse ensuite", async () => {
    await admin();
    const nouvelle = { definition: await definition(), droits: await droits() };
    // La référence : la définition de 20261130130000, rejouée telle quelle.
    await db.query(MIGRATION_PRECEDENTE);
    const ancienne = { definition: await definition(), droits: await droits() };
    expect(ancienne.definition).not.toContain("termes_du_mois");
    expect(ancienne.droits).toEqual(nouvelle.droits);
    await db.query(MIGRATION);
    expect({ definition: await definition(), droits: await droits() }).toEqual(nouvelle);
    const lignes = await lire("2026-11-01");

    // Le registre tel que le chantier l'écrit en production : la version sur 14 chiffres.
    await admin();
    await db.query("insert into supabase_migrations.schema_migrations(version,name) values('20261209100000','essai retour') on conflict do nothing");
    const registre = async () => { await admin(); return (await db.query("select version from supabase_migrations.schema_migrations where version in ('20261209100000','20261130130000',$1,$2) order by version", [NOM, PRECEDENTE.replace(/\.sql$/, "")])).rows.map((r) => r.version); };
    const autres = (await registre()).filter((v) => v !== "20261209100000");
    expect(await registre()).toContain("20261209100000");
    for (const passe of [1, 2]) {
      await admin();
      await db.query(RETOUR);
      expect({ definition: await definition(), droits: await droits() }, `passe ${passe}`).toEqual(ancienne);
      expect(await registre(), `passe ${passe}`).toEqual(autres);
      // Le résultat ne change pas au retour : seule la manière de le calculer revient.
      expect(await lire("2026-11-01"), `passe ${passe}`).toEqual(lignes);
    }
    // Marche avant après un retour : la migration redonne exactement l'état migré.
    await admin();
    await db.query(MIGRATION);
    expect({ definition: await definition(), droits: await droits() }).toEqual(nouvelle);
  });
});
