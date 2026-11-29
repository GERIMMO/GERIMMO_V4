/**
 * Identité de l'éditeur : clés de l'ADEME (29/11/2026, décision du dirigeant) — migration 20261129130000, retour arrière et
 * rejeu, sur la base de test.
 *
 * La lecture d'un DPE auprès de l'ADEME est un envoi de données à un service extérieur : il est nommé dans les pages légales
 * (lib/editeur.ts), et le formulaire de /admin/parametres gagne deux champs, `localisationAdeme` et `coordonneesAdeme`. La
 * contrainte `identite_champs_connus` de `supervision_identite` est une liste FERMÉE : sans la migration, la base refuse le
 * premier enregistrement du nouveau formulaire. Ce fichier vérifie que la migration admet exactement les clés du formulaire,
 * dans son ordre, se rejoue sans effet ; que le retour refuse de retirer une valeur saisie, retire les clés vides, repose la
 * liste des vingt-six clés de 20261125106000, fait avancer la révision et retire sa version ; et que la migration se
 * réapplique ensuite.
 *
 * Tout se joue dans une transaction annulée, sur une base jetable. Fichier en série (vitest.config.ts) : `alter table` sur
 * supervision_identite et suspension de son déclencheur le temps du retour.
 */
import { existsSync, readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
import { CHAMPS_EDITEUR } from "@/lib/identite-editeur";

config({ path: ".env.local" });
const DB_URL = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(DB_URL);

const VERSION = "20261129130000";
const NOM = `${VERSION}_identite_prestataire_ademe`;
const MIGRATION = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
const REJOUABLE = MIGRATION.replace(/^select public\.fermer_fonctions_a_anon\(\);$/m, "");
const RETOUR = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8").replace(/^select public\.fermer_fonctions_a_anon\(\);$/m, "");
const CLES = Object.keys(CHAMPS_EDITEUR);
const CLES_ADEME = ["localisationAdeme", "coordonneesAdeme"];
const AVANT = CLES.filter((k) => !CLES_ADEME.includes(k));

describe("identité : clés de l'ADEME — manifeste (sans base)", () => {
  it("la migration est la dernière qui touche l'identité, au manifeste une seule fois, avec son retour listé et son test en série", () => {
    const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);
    expect(manifeste.filter((l) => l === `${NOM}.sql`)).toHaveLength(1);
    expect(manifeste.indexOf(`${NOM}.sql`)).toBeGreaterThan(manifeste.indexOf("20261125106000_type_vendeur_et_vente_sans_mediateur.sql"));
    expect(existsSync(`supabase/retours-arriere/${NOM}.retour.sql`)).toBe(true);
    expect(readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8")).toContain(`| \`${NOM}.retour.sql\` | \`${NOM}.sql\``);
    expect(readFileSync("tests/relais-migrations-manifeste.test.ts", "utf8")).toContain(`"${NOM}.sql",`);
    expect(readFileSync("vitest.config.ts", "utf8")).toContain('"tests/identite-prestataire-ademe-base.test.ts"');
    expect(MIGRATION).toContain(`supabase/retours-arriere/${NOM}.retour.sql`);
    // Rien d'autre que la contrainte : ni droit, ni règle d'accès, ni donnée écrite.
    const code = MIGRATION.replace(/^\s*--.*$/gm, "");
    expect(code).not.toMatch(/\bgrant\b|create policy|drop policy|\bupdate\s+public\.|\bdelete\s+from\b|\binsert\s+into\b/i);
    expect(CLES.slice(-3)).toEqual([...CLES_ADEME, "typeVendeur"]);
  });
});

describe.skipIf(!DB_URL)("identité : clés de l'ADEME — migration, retour et rejeu (avec base)", () => {
  let db: Client;
  const contrainte = async () => {
    const def = (await db.query("select pg_get_constraintdef(oid) as d from pg_constraint where conrelid='public.supervision_identite'::regclass and conname='identite_champs_connus'")).rows[0]?.d as string | undefined;
    return [...(def ?? "").matchAll(/'([A-Za-z]+)'::text/g)].map((m) => m[1]);
  };
  const echec = async (requete: () => Promise<unknown>) => {
    await db.query("savepoint essai");
    try { await requete(); await db.query("release savepoint essai"); return null; }
    catch (e) { await db.query("rollback to savepoint essai"); return `${(e as { code?: string }).code} ${(e as Error).message}`; }
  };
  /**
   * Écrit en session de maintenance, déclencheur de traçage suspendu (pas d'auteur) : seul le contenu admis est éprouvé. Un
   * refus de la base annule aussi la suspension (point de reprise), pour laisser la transaction utilisable.
   */
  const ecrire = async (valeurs: Record<string, string | null>) => {
    await db.query("savepoint ecriture");
    try {
      await db.query("alter table public.supervision_identite disable trigger supervision_identite_trace");
      const r = await db.query("update public.supervision_identite set valeurs = $1::jsonb where singleton", [JSON.stringify(valeurs)]);
      await db.query("alter table public.supervision_identite enable trigger supervision_identite_trace");
      await db.query("release savepoint ecriture");
      return r;
    } catch (e) { await db.query("rollback to savepoint ecriture"); throw e; }
  };
  const ligne = async () => (await db.query("select valeurs, revision from public.supervision_identite where singleton")).rows[0] as { valeurs: Record<string, unknown>; revision: number };
  const formulaire = (valeurs: Record<string, string> = {}) => Object.fromEntries(CLES.map((k) => [k, valeurs[k] ?? null]));

  beforeAll(async () => {
    db = new Client({ connectionString: DB_URL });
    await db.connect();
    await db.query("begin");
    await db.query("insert into public.supervision_identite(singleton) values(true) on conflict do nothing");
  });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });
  beforeEach(async () => { await db.query("savepoint cas"); });
  afterEach(async () => { await db.query("rollback to savepoint cas"); });

  it("la base admet exactement les clés du formulaire, dans son ordre ; une clé inconnue reste refusée", async () => {
    expect(await contrainte()).toEqual(CLES);
    expect((await ecrire(formulaire({ localisationAdeme: "France", coordonneesAdeme: "ADEME\nAdresse fictive" }))).rowCount).toBe(1);
    expect((await ligne()).valeurs).toMatchObject({ localisationAdeme: "France", coordonneesAdeme: "ADEME\nAdresse fictive" });
    expect(await echec(() => ecrire({ ...formulaire(), localisationAdemeBis: "x" }))).toMatch(/^23514 .*identite_champs_connus/);
  });

  it("la migration se rejoue sans effet", async () => {
    const avant = await contrainte();
    await db.query(REJOUABLE);
    await db.query(REJOUABLE);
    expect(await contrainte()).toEqual(avant);
  });

  it("le retour refuse de retirer une valeur saisie, sans rien modifier", async () => {
    await ecrire(formulaire({ coordonneesAdeme: "ADEME\nAdresse fictive" }));
    const avant = await ligne();
    expect(await echec(() => db.query(RETOUR))).toMatch(/Retour refusé : la localisation ou les coordonnées de l'ADEME sont enregistrées/);
    expect(await ligne()).toEqual(avant);
    expect(await contrainte()).toEqual(CLES);
  });

  it("le retour retire les clés vides, repose les vingt-six clés, fait avancer la révision, se rejoue ; la marche avant redonne le même état", async () => {
    await ecrire(formulaire({ denomination: "MARTIN Camille EI", coordonneesVercel: "Coordonnées fictives" }));
    const { revision } = await ligne();
    await db.query(RETOUR);
    expect(await contrainte()).toEqual(AVANT);
    const revenu = await ligne();
    for (const k of CLES_ADEME) expect(revenu.valeurs).not.toHaveProperty(k);
    expect(revenu.valeurs).toMatchObject({ denomination: "MARTIN Camille EI", coordonneesVercel: "Coordonnées fictives" });
    expect(revenu.revision).toBe(revision + 1);
    // Sous le code précédent, le nouveau formulaire serait refusé : la liste est de nouveau fermée aux deux clés.
    expect(await echec(() => ecrire(formulaire()))).toMatch(/^23514 .*identite_champs_connus/);
    // Rejouable, sans nouvelle avancée de révision (plus rien à retirer).
    await db.query(RETOUR);
    expect((await ligne()).revision).toBe(revision + 1);
    expect(await contrainte()).toEqual(AVANT);
    // Marche avant.
    await db.query(REJOUABLE);
    expect(await contrainte()).toEqual(CLES);
    expect((await ecrire(formulaire())).rowCount).toBe(1);
  });

  it("le retour retire sa version du registre des migrations, et elle seule", async () => {
    await db.query("create schema if not exists supabase_migrations");
    await db.query("create table if not exists supabase_migrations.schema_migrations(version text primary key, name text, statements text[])");
    await db.query("insert into supabase_migrations.schema_migrations(version,name) values($1,'essai'),('20261125106000','autre') on conflict (version) do nothing", [VERSION]);
    await db.query(RETOUR);
    const restantes = (await db.query("select version from supabase_migrations.schema_migrations where version in ($1,'20261125106000') order by 1", [VERSION])).rows.map((r) => r.version);
    expect(restantes).toEqual(["20261125106000"]);
  });
});
