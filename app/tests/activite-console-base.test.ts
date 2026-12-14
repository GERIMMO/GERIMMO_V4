/**
 * LE BLOC « ACTIVITÉ » DE LA CONSOLE (mission Thira, phase 4, 07/12/2026 ; migration 20261207200000).
 *
 * Ce que ces tests tiennent :
 *  1. la migration est additive, au manifeste une seule fois, avec son retour ; les deux tables sont fermées à tous ;
 *     chaque fonction n'est ouverte qu'au rôle qui en a besoin ; aucun compte n'est marqué « test » à la livraison ;
 *  2. les chiffres : inscriptions (total, 30 jours, propriétaires, agences), espaces actifs du mois (loyer enregistré ou
 *     quittance émise ce mois-ci), retour (définition de la mission : part des espaces actifs le mois précédent qui le
 *     sont encore ce mois-ci), e-mails du mois et du jour, dernière action par
 *     compte ; les comptes de supervision ne sont jamais comptés ; la réponse est lisible par la console (`lireActivite`) ;
 *  3. un espace dont tous les titulaires sont marqués « test » sort des chiffres ; un seul titulaire marqué ne suffit pas ;
 *  4. seul le superviseur permanent en double vérification pose ou retire la marque ; jamais sur un compte de supervision
 *     ni sur un compte inconnu ; un geste sans effet n'écrit rien ; retirer la marque ne supprime aucune ligne ; chaque
 *     geste est journalisé ;
 *  5. le compteur de pages vues : une vue par appel, une page mal formée est ignorée, serveur de l'application seulement ;
 *  6. la migration se rejoue sans rien changer ; son retour garde ce qui serait perdu.
 *
 * Nécessite SUPABASE_DB_URL (base locale fictive). Chaque test dans une transaction annulée ; les chiffres sont comparés
 * avant et après (la base de test peut contenir d'autres données). Le dernier bloc rejoue du DDL : le fichier tourne en
 * série (FICHIERS_EN_SERIE de vitest.config.ts).
 */
import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
import { lireActivite } from "../src/lib/activite";

const NOM = "20261207200000_activite_console";
const FONCTIONS = ["noter_visite", "marquer_compte_test", "lire_activite"];
const TABLES = ["comptes_test", "visites_pages"];
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

describe("activité — manifeste et migration additive (sans base)", () => {
  it("la migration est au manifeste une seule fois, après la phase 3, avec son retour listé, et le fichier tourne en série", () => {
    const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);
    expect(manifeste.filter((l) => l === `${NOM}.sql`)).toHaveLength(1);
    expect(manifeste.indexOf(`${NOM}.sql`)).toBeGreaterThan(manifeste.indexOf("20261207100000_garde_fous_courriels_fichiers.sql"));
    expect(existsSync(`supabase/retours-arriere/${NOM}.retour.sql`)).toBe(true);
    expect(readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8")).toContain(`| \`${NOM}.retour.sql\` | \`${NOM}.sql\``);
    expect(readFileSync("tests/relais-migrations-manifeste.test.ts", "utf8")).toContain(`"${NOM}.sql",`);
    expect(readFileSync("vitest.config.ts", "utf8")).toContain('"tests/activite-console-base.test.ts"');
  });

  it("la migration est additive : deux tables et trois fonctions nouvelles, aucun compte marqué d'office", () => {
    const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").replace(/^\s*--.*$/gm, "");
    expect(sql).not.toMatch(/\b(drop|truncate|delete from)\b/i);
    expect(sql.match(/alter table public\.(\w+)/g)?.map((x) => x.split(".")[1]).every((t) => TABLES.includes(t))).toBe(true);
    expect(sql.match(/create table if not exists public\.(\w+)/g)?.map((x) => x.split(".")[1])).toEqual(TABLES);
    expect(sql.match(/create or replace function public\.(\w+)/g)?.map((x) => x.split(".")[1])).toEqual(FONCTIONS);
    for (const t of TABLES) expect(sql, t).toContain(`revoke all on public.${t} from public, anon, authenticated, service_role;`);
    // Le seul « insert into public.comptes_test » est celui de marquer_compte_test : la migration ne marque personne.
    expect(sql.match(/insert into public\.comptes_test/g)).toHaveLength(1);
    expect(sql.trim().endsWith("select public.fermer_fonctions_a_anon();")).toBe(true);
  });
});

type Brut = Record<string, unknown> & {
  inscriptions: Record<string, number>; retour: Record<string, number>; actifs_mois: number;
  pages: { aujourdhui: number; sept_jours: number; trente_jours: number; detail: { page: string; vues: number }[] };
  courriels: Record<string, number>; comptes: Record<string, unknown>[]; comptes_test: Record<string, unknown>[];
};

describe.skipIf(!url)("le bloc « Activité » (avec base)", () => {
  const db = new Client({ connectionString: url });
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
        'test-activite-'||gen_random_uuid()||'@example.invalid', 'x', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '', '')
      returning id`))[0].id);
    if (superviseur) await db.query("insert into public.memberships (account_id, organization_id, role, status) values ($1, null, 'super_admin', 'active')", [c]);
    return c;
  }
  /** Un espace fictif, créé il y a `ilYa` jours, avec son titulaire. */
  async function espace(nom: string, type: "proprietaire_direct" | "agence", titulaire: string, ilYa = 0): Promise<string> {
    await db.query("reset role");
    const org = String((await q<{ id: string }>(`insert into public.organizations (name, type, status, created_at)
      values ($1, $2, 'active', now() - make_interval(days => $3)) returning id`, [nom, type, ilYa]))[0].id);
    await db.query("insert into public.memberships (account_id, organization_id, role, status) values ($1, $2, $3, 'active')",
      [titulaire, org, type === "agence" ? "admin_agence" : "proprietaire_direct"]);
    return org;
  }
  /** Le moment d'un loyer enregistré : ce mois-ci, le mois précédent (sa dernière heure) ou avant (heure de Paris). */
  const MOMENTS = {
    ce_mois: "now()",
    mois_precedent: "(date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris') - interval '1 hour'",
    avant: "((date_trunc('month', now() at time zone 'Europe/Paris') - interval '1 month') at time zone 'Europe/Paris') - interval '1 hour'",
  } as const;
  async function loyer(org: string, quand: keyof typeof MOMENTS = "ce_mois") {
    await db.query("reset role");
    const bien = (await q<{ id: string }>("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'Bien fictif','appartement','1 rue de l’Essai','75001','Paris') returning id", [org]))[0].id;
    const lot = (await q<{ id: string }>("insert into public.lots(organization_id,bien_id,nom,etat) values($1,$2,'Lot fictif','loue') returning id", [org, bien]))[0].id;
    const locataire = (await q<{ id: string }>("insert into public.persons(organization_id,nom,prenom,email) values($1,'FICTIF','Locataire',$2) returning id",
      [org, `locataire-${randomUUID().slice(0, 8)}@example.invalid`]))[0].id;
    const bail = (await q<{ id: string }>("insert into public.baux(organization_id,lot_id,type,etat,loyer_hc,charges,depot_garantie,date_debut,jour_echeance,locataire_principal) values($1,$2,'nu','actif',780,60,780,'2026-01-01',5,$3) returning id",
      [org, lot, locataire]))[0].id;
    await db.query(`insert into public.encaissements(organization_id,bail_id,montant,date_paiement,created_at) values($1,$2,840,current_date,${MOMENTS[quand]})`, [org, bail]);
  }
  const lire = async (superviseur: string): Promise<Brut> => {
    await en(superviseur);
    const l = (await q<{ l: Brut }>("select public.lire_activite() l"))[0].l;
    await db.query("reset role");
    return l;
  };
  const marquer = async (compteCible: string, test: boolean) => (await q<{ m: boolean }>("select public.marquer_compte_test($1, $2) m", [compteCible, test]))[0].m;
  const parCompte = (l: Brut, id: string) => l.comptes.find((c) => c.id === id);

  beforeAll(async () => { await db.connect(); });
  afterAll(async () => { await db.end(); });
  beforeEach(async () => { await db.query("begin"); });
  afterEach(async () => { await db.query("rollback"); });

  it("tables fermées à tous ; noter_visite au serveur seulement ; lire_activite au superviseur ; marquer au superviseur permanent", async () => {
    const ordinaire = await compte(), superviseur = await compte(true);
    for (const [libelle, entrer] of [["compte", () => en(ordinaire)], ["superviseur", () => en(superviseur)], ["visiteur", () => enRole("anon")], ["traitement", () => enRole("service_role")]] as const) {
      for (const t of TABLES) {
        await entrer();
        expect(await refus(`select * from public.${t}`), `${libelle} ${t}`).toMatch(/permission denied/);
        await entrer();
        expect(await refus(`insert into public.${t} default values`), `${libelle} ${t}`).toMatch(/permission denied/);
      }
    }
    await enRole("anon");
    for (const f of ["noter_visite('accueil')", "lire_activite()", `marquer_compte_test('${ordinaire}', true)`]) {
      expect(await refus(`select public.${f}`), f).toMatch(/permission denied/);
    }
    await en(ordinaire);
    expect(await refus("select public.noter_visite('accueil')")).toMatch(/permission denied/);
    expect(await refus("select public.lire_activite()")).toMatch(/Accès réservé à la supervision/);
    expect(await refus(`select public.marquer_compte_test('${ordinaire}', true)`)).toMatch(/double vérification/);
    await en(superviseur, "aal1");
    expect(await refus(`select public.marquer_compte_test('${ordinaire}', true)`)).toMatch(/double vérification/);
    await enRole("service_role");
    expect(await refus("select public.lire_activite()")).toMatch(/permission denied/);
    expect(await refus(`select public.marquer_compte_test('${ordinaire}', true)`)).toMatch(/permission denied/);
    // L'erreur d'accès porte le code « accès refusé » (42501), comme les autres lectures de la console.
    await en(ordinaire);
    await db.query("savepoint code");
    const code = await db.query("select public.lire_activite()").then(() => "", (e: { code?: string }) => e.code ?? "");
    await db.query("rollback to savepoint code");
    expect(code).toBe("42501");
  });

  it("compte les inscriptions, les espaces actifs du mois, le retour, les e-mails et la dernière action ; jamais la supervision", async () => {
    const superviseur = await compte(true);
    const avant = await lire(superviseur);
    const a1 = await compte(), b1 = await compte(), c1 = await compte(), d1 = await compte();
    const A = await espace("Espace fictif A", "proprietaire_direct", a1);
    const B = await espace("Agence fictive B", "agence", b1, 10);
    const C = await espace("Espace fictif C", "proprietaire_direct", c1, 10);
    const D = await espace("Espace fictif D", "proprietaire_direct", d1, 45);
    // A : un loyer ce mois-ci seulement (actif, pas encore mesurable pour le retour).
    // B : actif le mois précédent ET ce mois-ci (revenu). C : actif le mois précédent seulement (pas revenu).
    // D : un loyer avant le mois précédent seulement (ni actif, ni compté dans le retour).
    // Une simple reconnexion ne compte plus : le retour suit l'activité, pas la connexion.
    await loyer(A);
    await loyer(B, "mois_precedent");
    await loyer(B);
    await loyer(C, "mois_precedent");
    await loyer(D, "avant");
    await db.query("update auth.users set last_sign_in_at = now() where id = any($1)", [[b1, c1, d1]]);
    await db.query("insert into public.audit_log (account_id, organization_id, action, details) values ($1, $2, 'quittance_emise', '{}')", [a1, A]);
    // Deux e-mails remis au service d'envoi aujourd'hui, un échec, et un remis avant le début du mois (temps universel).
    const courriel = (etat: string, quand = "now()") =>
      db.query(`insert into public.courriels_durables (id, empreinte, etat, cree_le) values ($1, 'e', $2, ${quand})`, [randomUUID().replaceAll("-", "").repeat(2), etat]);
    await courriel("accepte");
    await courriel("livre");
    await courriel("echec");
    await courriel("accepte", "(date_trunc('month', now() at time zone 'UTC') at time zone 'UTC') - interval '1 second'");

    const apres = await lire(superviseur);
    const delta = (f: (l: Brut) => number) => f(apres) - f(avant);
    expect(delta((l) => l.inscriptions.total)).toBe(4);
    expect(delta((l) => l.inscriptions.trente_jours)).toBe(3);
    expect(delta((l) => l.inscriptions.proprietaires)).toBe(3);
    expect(delta((l) => l.inscriptions.agences)).toBe(1);
    expect(delta((l) => l.actifs_mois)).toBe(2);
    expect(delta((l) => l.retour.eligibles)).toBe(2);
    expect(delta((l) => l.retour.revenus)).toBe(1);
    expect(delta((l) => l.courriels.mois)).toBe(2);
    expect(delta((l) => l.courriels.aujourdhui)).toBe(2);
    expect(parCompte(apres, a1)).toMatchObject({ role: "proprietaire_direct", espaces: "Espace fictif A", derniere_action: "quittance_emise", test: false });
    expect(parCompte(apres, b1)).toMatchObject({ role: "admin_agence", espaces: "Agence fictive B", test: false });
    expect(typeof parCompte(apres, b1)?.derniere_connexion).toBe("string");
    expect(parCompte(apres, superviseur)).toBeUndefined();
    // La console lit cette réponse telle quelle.
    const lue = lireActivite(apres);
    expect(lue).not.toBeNull();
    expect(lue?.comptes.find((c) => c.id === a1)).toMatchObject({ role: "proprietaire_direct", derniereAction: "quittance_emise", test: false });
  });

  it("un espace sort des chiffres quand tous ses titulaires sont marqués « test » ; un seul ne suffit pas", async () => {
    const superviseur = await compte(true);
    const a1 = await compte(), a2 = await compte(), c1 = await compte(), locataire = await compte();
    const A = await espace("Espace fictif à deux titulaires", "proprietaire_direct", a1, 5);
    await db.query("insert into public.memberships (account_id, organization_id, role, status) values ($1, $2, 'proprietaire_direct', 'active')", [a2, A]);
    await db.query("insert into public.memberships (account_id, organization_id, role, status) values ($1, $2, 'locataire', 'active')", [locataire, A]);
    const C = await espace("Espace fictif de test", "proprietaire_direct", c1, 5);
    // A et C actifs le mois précédent et ce mois-ci : tous deux comptés dans le retour.
    for (const org of [A, C]) { await loyer(org, "mois_precedent"); await loyer(org); }
    const avant = await lire(superviseur);

    await en(superviseur);
    expect(await marquer(c1, true)).toBe(true);
    expect(await marquer(a1, true)).toBe(true);
    expect(await marquer(locataire, true)).toBe(true);
    const apres = await lire(superviseur);
    // Seul l'espace dont tous les titulaires sont marqués sort ; A garde un titulaire compté (a2).
    expect(apres.inscriptions.total - avant.inscriptions.total).toBe(-1);
    expect(apres.retour.eligibles - avant.retour.eligibles).toBe(-1);
    expect(apres.retour.revenus - avant.retour.revenus).toBe(-1);
    expect(parCompte(apres, c1)?.test).toBe(true);
    expect(parCompte(apres, a2)?.test).toBe(false);
    expect(apres.comptes_test.map((c) => c.id)).toEqual(expect.arrayContaining([c1, a1, locataire]));

    // a2 marqué à son tour : A sort aussi ; retirer la marque de a1 le fait revenir.
    await en(superviseur);
    await marquer(a2, true);
    expect((await lire(superviseur)).inscriptions.total - avant.inscriptions.total).toBe(-2);
    await en(superviseur);
    await marquer(a1, false);
    expect((await lire(superviseur)).inscriptions.total - avant.inscriptions.total).toBe(-1);
  });

  it("la marque : jamais sur la supervision ni un compte inconnu ; un geste sans effet n'écrit rien ; rien n'est supprimé ; tout est journalisé", async () => {
    const superviseur = await compte(true), autreSuperviseur = await compte(true), cible = await compte();
    await en(superviseur);
    expect(await refus(`select public.marquer_compte_test('${autreSuperviseur}', true)`)).toMatch(/compte de supervision/);
    expect(await refus(`select public.marquer_compte_test('${superviseur}', true)`)).toMatch(/compte de supervision/);
    expect(await refus(`select public.marquer_compte_test('${randomUUID()}', true)`)).toMatch(/Compte introuvable/);
    expect(await refus(`select public.marquer_compte_test('${cible}', null)`)).toMatch(/Compte introuvable/);
    expect(await marquer(cible, false)).toBe(false);
    expect(await marquer(cible, true)).toBe(true);
    expect(await marquer(cible, true)).toBe(false);
    expect(await marquer(cible, false)).toBe(true);
    await db.query("reset role");
    expect(await q("select test, modifie_par from public.comptes_test where account_id = $1", [cible])).toEqual([{ test: false, modifie_par: superviseur }]);
    const journal = await q<{ details: unknown; auteur: string }>("select details, auteur from public.supervision_operations where action = 'compte_test' and objet = $1 order by cree_le, details->>'test' desc", [cible]);
    expect(journal).toEqual([{ details: { test: true, avant: false }, auteur: superviseur }, { details: { test: false, avant: true }, auteur: superviseur }]);
  });

  it("le compteur de pages vues : une vue par appel, page mal formée ignorée, lu par la console", async () => {
    const superviseur = await compte(true);
    const avant = await lire(superviseur);
    const vuesAccueil = async () => Number((await q<{ v: number }>(
      "select coalesce(sum(vues), 0) v from public.visites_pages where jour = (now() at time zone 'Europe/Paris')::date and page = 'accueil'"))[0].v);
    const base = await vuesAccueil();
    await enRole("service_role");
    for (const p of ["accueil", "accueil", "Accueil", "../admin", "a".repeat(41), null]) await db.query("select public.noter_visite($1)", [p]);
    await db.query("reset role");
    expect(await vuesAccueil()).toBe(base + 2);
    expect(await q("select page from public.visites_pages where page !~ '^[a-z0-9-]{1,40}$'")).toEqual([]);
    const apres = await lire(superviseur);
    expect(apres.pages.aujourdhui - avant.pages.aujourdhui).toBe(2);
    expect(apres.pages.trente_jours - avant.pages.trente_jours).toBe(2);
    expect(apres.pages.detail.find((p) => p.page === "accueil")?.vues).toBeGreaterThanOrEqual(2);
  });

  it("rejouer la migration ne change rien ; le retour garde les comptes marqués et les pages vues, retire tout sinon", async () => {
    const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
    const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
    const fonctions = async () => (await q<{ f: string }>(`select p.proname f from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = any($1) order by 1`, [FONCTIONS])).map((x) => x.f);
    const tables = async () => (await q<{ t: string }>("select c.relname t from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = any($1) order by 1", [TABLES])).map((x) => x.t);
    const superviseur = await compte(true), cible = await compte();
    await en(superviseur);
    await marquer(cible, true);
    await enRole("service_role");
    await db.query("select public.noter_visite('tarifs')");
    await db.query("reset role");
    await db.query(migration);
    expect(await q("select test from public.comptes_test where account_id = $1", [cible])).toEqual([{ test: true }]);

    // Un compte marqué et des pages vues : les fonctions partent, les tables restent.
    await db.query(retour);
    expect(await fonctions()).toEqual([]);
    expect(await tables()).toEqual([...TABLES].sort());
    await db.query(retour);
    await db.query(migration);
    expect(await fonctions()).toEqual([...FONCTIONS].sort());

    // Plus aucun compte marqué ni page vue : tout est retiré ; la marche avant repose deux tables vides.
    await db.query("update public.comptes_test set test = false");
    await db.query("delete from public.visites_pages");
    await db.query(retour);
    expect(await fonctions()).toEqual([]);
    expect(await tables()).toEqual([]);
    await db.query(migration);
    expect(await tables()).toEqual([...TABLES].sort());
    expect(await q("select count(*)::int n from public.comptes_test")).toEqual([{ n: 0 }]);
  });
});
