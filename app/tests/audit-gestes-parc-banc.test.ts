/**
 * AUDIT DES GESTES (30/11/2026), lot « parc, états des lieux, incidents, artisan, locataire » — LE BANC COMMUN.
 *
 * Ce fichier porte le banc des fichiers `tests/audit-gestes-parc-*.test.ts` : il ne teste aucun geste, il fournit de
 * quoi appeler une ACTION SERVEUR elle-même contre la base locale. Il vit dans un fichier `.test.ts` parce que cet
 * audit n'avait le droit de créer que des fichiers de ce nom : sa place est `tests/fixtures/` (à déplacer). Ses propres
 * essais (en bas) ne s'inscrivent que lorsqu'il est lancé lui-même, jamais dans les fichiers qui l'importent.
 *
 * LE CLIENT SIMULÉ. Les actions reçoivent, à la place du client Supabase, un client qui joue les mêmes appels sur UNE
 * connexion `pg`, dans la transaction du test (annulée à la fin : rien ne reste en base, aucun besoin de tourner en
 * série). Par rapport à `fixtures/supabase-sur-pg.ts`, dont il reprend le principe, il sait aussi modifier, supprimer,
 * trier, filtrer par liste et relire ce qu'il vient d'écrire. Fidélité à PostgREST, là où elle compte :
 *  - chaque appel est joué sous le rôle `authenticated` (ou `anon` sans session) avec le jeton du compte connecté :
 *    politiques RLS, droits de colonne et déclencheurs de la production s'appliquent ; les relectures du test, elles,
 *    se font sous le rôle propriétaire de la base (`lire`), pour voir ce qui est réellement enregistré ;
 *  - une erreur de la base n'est pas levée : elle revient dans `{ error: { code, message, details, hint } }` ;
 *  - chaque appel est une transaction à part : il est enveloppé dans un point de sauvegarde ;
 *  - les valeurs écrites passent par `json_populate_record(set)` et les arguments d'une fonction par `json_to_record`,
 *    comme PostgREST (un tableau JSON devient un tableau SQL ou un `jsonb` selon le type attendu, jamais deviné ici) ;
 *  - les lignes lues reviennent par `json_agg` (date en texte, `numeric` en nombre, horodatage ISO), comme PostgREST ;
 *  - une modification ou une suppression qui ne touche aucune ligne ne rend PAS d'erreur (c'est le comportement réel,
 *    et la source de plusieurs « succès » affichés à tort) ;
 *  - une fonction appelée avec des paramètres qui ne correspondent à aucune signature rend PGRST202.
 * Ce qu'il ne sait pas faire lève aussitôt (« non pris en charge ») : rien n'est deviné. Ressources imbriquées,
 * `or()`, comptages : absents des gestes de ce lot.
 *
 * LE STOCKAGE. `storage.from(seau).upload()` écrit la ligne de `storage.objects` sous l'identité du compte (les
 * politiques du seau s'appliquent, comme sur l'émulateur e2e/local) et garde les octets en mémoire. Aucun fichier sur
 * disque, aucun réseau.
 *
 * Nécessite SUPABASE_DB_URL (base locale jetable).
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

export const urlBase = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(urlBase);

export type ErreurBase = { code: string; message: string; details: string | null; hint: string | null };
export type Reponse<T = unknown> = { data: T | null; error: ErreurBase | null };

/** Ce que `redirect()` de Next fait d'une action : il lève. Le test attrape et lit `chemin`. */
export class RedirectionSimulee extends Error {
  constructor(public readonly chemin: string) {
    super(`REDIRECTION ${chemin}`);
  }
}

type Session = { compte: string | null; aal: "aal1" | "aal2" };

/** État du banc, remis à zéro à chaque test par `debuter()`. */
export const banc = {
  db: null as Client | null,
  session: { compte: null, aal: "aal2" } as Session,
  /** Chemins passés à `revalidatePath` par l'action. */
  revalidations: [] as string[],
  /** Appels joués par le client simulé : « rpc:nom », « select:table », « insert:table », « stockage:upload:seau »… */
  appels: [] as string[],
  /** Octets déposés, par « seau/chemin ». */
  fichiers: new Map<string, Uint8Array>(),
};

function base(): Client {
  if (!banc.db) throw new Error("banc : la base n'est pas ouverte (ouvrirBanc)");
  return banc.db;
}

const IDENTIFIANT = /^[a-z_][a-z0-9_]*$/;
function nomSql(nom: string): string {
  if (!IDENTIFIANT.test(nom)) throw new Error(`client simulé : identifiant « ${nom} » non pris en charge`);
  return `"${nom}"`;
}

function erreurDe(e: unknown): ErreurBase {
  const x = e as { code?: string; message?: string; detail?: string; hint?: string };
  return { code: x.code ?? "", message: x.message ?? String(e), details: x.detail ?? null, hint: x.hint ?? null };
}

let compteurPoints = 0;
/** Joue `travail` comme PostgREST joue une requête : sous l'identité de la session, dans sa propre transaction. */
async function sousIdentite<T>(travail: (db: Client) => Promise<T>): Promise<{ ok: T } | { erreur: ErreurBase }> {
  const db = base();
  const { compte, aal } = banc.session;
  const role = compte ? "authenticated" : "anon";
  const jeton = compte ? { sub: compte, role, aal, session_id: compte } : { role };
  const point = `geste_${++compteurPoints}`;
  await db.query(`savepoint ${point}`);
  try {
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(jeton)]);
    await db.query(`set role ${role}`);
    const ok = await travail(db);
    await db.query("reset role");
    await db.query(`release savepoint ${point}`);
    return { ok };
  } catch (e) {
    await db.query(`rollback to savepoint ${point}`);
    await db.query("reset role");
    return { erreur: erreurDe(e) };
  } finally {
    await db.query("select set_config('request.jwt.claims', '', false)");
  }
}

// ───────────────────────────────────────── Fonctions (rpc) ─────────────────────────────────────────

type Signature = { entrees: { nom: string; type: string }[]; obligatoires: number; ensemble: boolean; forme: "vide" | "scalaire" | "ligne" };
const signatures = new Map<string, Signature[]>();

async function signaturesDe(nom: string): Promise<Signature[]> {
  const connues = signatures.get(nom);
  if (connues) return connues;
  const { rows } = await base().query<{ noms: string[] | null; modes: string[] | null; types: string[]; defauts: number; ensemble: boolean; retour: string; genre: string }>(
    `select p.proargnames as noms, p.proargmodes::text[] as modes, p.pronargdefaults::int as defauts, p.proretset as ensemble,
            p.prorettype::regtype::text as retour, t.typtype::text as genre,
            array(select format_type(u.t, null) from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) with ordinality u(t, o) order by u.o) as types
       from pg_proc p join pg_type t on t.oid = p.prorettype
      where p.pronamespace = 'public'::regnamespace and p.proname = $1 and p.prokind = 'f'`,
    [nom]
  );
  const lues = rows.map((r): Signature => {
    const entrees = r.types
      .map((type, i) => ({ nom: r.noms?.[i] ?? "", type, mode: r.modes?.[i] ?? "i" }))
      .filter((a) => a.mode === "i" || a.mode === "b");
    return {
      entrees: entrees.map(({ nom: n, type }) => ({ nom: n, type })),
      obligatoires: entrees.length - r.defauts,
      ensemble: r.ensemble,
      forme: r.retour === "void" ? "vide" : r.genre === "c" || r.retour === "record" ? "ligne" : "scalaire",
    };
  });
  signatures.set(nom, lues);
  return lues;
}

async function appelerFonction(nom: string, args: Record<string, unknown>): Promise<Reponse> {
  banc.appels.push(`rpc:${nom}`);
  const cles = Object.keys(args);
  const candidates = (await signaturesDe(nom)).filter((s) => {
    const noms = s.entrees.map((e) => e.nom);
    return cles.every((c) => noms.includes(c)) && noms.slice(0, s.obligatoires).every((n) => cles.includes(n));
  });
  if (candidates.length !== 1) {
    return { data: null, error: { code: candidates.length ? "PGRST203" : "PGRST202", message: `Could not find the function public.${nom}(${cles.join(", ")}) in the schema cache`, details: null, hint: null } };
  }
  const s = candidates[0];
  const fournies = s.entrees.filter((e) => cles.includes(e.nom));
  const appel = `public.${nomSql(nom)}(${fournies.map((e) => `${nomSql(e.nom)} => _.${nomSql(e.nom)}`).join(", ")})`;
  const source = fournies.length ? `json_to_record($1::json) as _(${fournies.map((e) => `${nomSql(e.nom)} ${e.type}`).join(", ")})` : "(select 1) as _";
  const params = fournies.length ? [JSON.stringify(args)] : [];
  let texte: string;
  if (s.forme === "vide") texte = `select ${appel} as r from ${source}`;
  else if (s.ensemble) texte = s.forme === "ligne"
    ? `select coalesce(json_agg(row_to_json(f)), '[]'::json) as r from ${source}, lateral ${appel} f`
    : `select coalesce(json_agg(f.v), '[]'::json) as r from ${source}, lateral ${appel} f(v)`;
  else texte = s.forme === "ligne" ? `select row_to_json(f) as r from ${source}, lateral ${appel} f` : `select to_json(${appel}) as r from ${source}`;
  const r = await sousIdentite((db) => db.query<{ r: unknown }>(texte, params));
  if ("erreur" in r) return { data: null, error: r.erreur };
  return { data: s.forme === "vide" ? null : (r.ok.rows[0]?.r ?? null), error: null };
}

// ───────────────────────────────────────── Tables (from) ─────────────────────────────────────────

type Filtre = { sql: (prochain: (valeur: unknown) => string) => string };
type Verbe = "select" | "insert" | "update" | "upsert" | "delete";

/** Liste de colonnes simples (« a, b »), ou toutes (« * ») ; toujours préfixées par la table : une écriture relue croise aussi les valeurs envoyées. */
function colonnesDe(liste: string, cible: string): string {
  const brut = liste.trim();
  if (brut === "*" || brut === "") return `${cible}.*`;
  return brut.split(",").map((c) => `${cible}.${nomSql(c.trim())}`).join(", ");
}

class Requete implements PromiseLike<Reponse> {
  private verbe: Verbe = "select";
  private colonnes: string;
  private relire = false;
  private charge: Record<string, unknown>[] = [];
  private conflit: string | null = null;
  private filtres: Filtre[] = [];
  private tri: string[] = [];
  private limite: number | null = null;
  private attendu: "liste" | "une" | "une-ou-aucune" = "liste";

  constructor(private readonly table: string) {
    this.colonnes = colonnesDe("*", this.cible());
  }

  select(colonnes = "*", options?: unknown): this {
    if (options !== undefined) throw new Error("client simulé : options de select() non prises en charge");
    this.colonnes = colonnesDe(colonnes, this.cible());
    if (this.verbe !== "select") this.relire = true;
    return this;
  }
  insert(valeurs: Record<string, unknown> | Record<string, unknown>[]): this {
    this.verbe = "insert";
    this.charge = Array.isArray(valeurs) ? valeurs : [valeurs];
    return this;
  }
  upsert(valeurs: Record<string, unknown> | Record<string, unknown>[], options?: { onConflict?: string }): this {
    if (!options?.onConflict) throw new Error("client simulé : upsert() sans onConflict non pris en charge");
    this.verbe = "upsert";
    this.charge = Array.isArray(valeurs) ? valeurs : [valeurs];
    this.conflit = options.onConflict.split(",").map((c) => nomSql(c.trim())).join(", ");
    return this;
  }
  update(valeurs: Record<string, unknown>): this {
    this.verbe = "update";
    this.charge = [valeurs];
    return this;
  }
  delete(): this {
    this.verbe = "delete";
    return this;
  }

  private comparer(colonne: string, operateur: string, valeur: unknown): this {
    const c = `${this.cible()}.${nomSql(colonne)}`;
    this.filtres.push({ sql: (prochain) => `${c} ${operateur} ${prochain(valeur)}` });
    return this;
  }
  eq(colonne: string, valeur: unknown): this { return this.comparer(colonne, "=", valeur); }
  neq(colonne: string, valeur: unknown): this { return this.comparer(colonne, "<>", valeur); }
  gt(colonne: string, valeur: unknown): this { return this.comparer(colonne, ">", valeur); }
  gte(colonne: string, valeur: unknown): this { return this.comparer(colonne, ">=", valeur); }
  lt(colonne: string, valeur: unknown): this { return this.comparer(colonne, "<", valeur); }
  lte(colonne: string, valeur: unknown): this { return this.comparer(colonne, "<=", valeur); }
  in(colonne: string, valeurs: unknown[]): this {
    const c = `${this.cible()}.${nomSql(colonne)}`;
    // Comparaison en texte, comme PostgREST qui reçoit la liste dans l'URL.
    this.filtres.push({ sql: (prochain) => `${c}::text = any(${prochain(valeurs.map(String))}::text[])` });
    return this;
  }
  is(colonne: string, valeur: null | boolean): this {
    const c = `${this.cible()}.${nomSql(colonne)}`;
    const mot = valeur === null ? "null" : valeur ? "true" : "false";
    this.filtres.push({ sql: () => `${c} is ${mot}` });
    return this;
  }
  not(colonne: string, operateur: string, valeur: unknown): this {
    if (operateur !== "is" || valeur !== null) throw new Error(`client simulé : .not(${colonne}, ${operateur}) non pris en charge`);
    const c = `${this.cible()}.${nomSql(colonne)}`;
    this.filtres.push({ sql: () => `${c} is not null` });
    return this;
  }
  order(colonne: string, options: { ascending?: boolean; nullsFirst?: boolean } = {}): this {
    const sens = options.ascending === false ? "desc" : "asc";
    // PostgREST : sans précision, l'ordre des NULL est celui de PostgreSQL (derniers en croissant, premiers en décroissant).
    const nuls = options.nullsFirst === undefined ? "" : options.nullsFirst ? " nulls first" : " nulls last";
    this.tri.push(`${nomSql(colonne)} ${sens}${nuls}`);
    return this;
  }
  limit(n: number): this {
    this.limite = n;
    return this;
  }
  single(): this {
    this.attendu = "une";
    return this;
  }
  maybeSingle(): this {
    this.attendu = "une-ou-aucune";
    return this;
  }

  private cible(): string {
    return `public.${nomSql(this.table)}`;
  }

  private async jouer(): Promise<Reponse> {
    banc.appels.push(`${this.verbe}:${this.table}`);
    const params: unknown[] = [];
    const prochain = (valeur: unknown) => { params.push(valeur); return `$${params.length}`; };
    const cible = this.cible();
    const cles = [...new Set(this.charge.flatMap((l) => Object.keys(l)))].map(nomSql);
    let corps: string;
    if (this.verbe === "select") {
      const ou = this.filtres.length ? ` where ${this.filtres.map((f) => f.sql(prochain)).join(" and ")}` : "";
      corps = `select ${this.colonnes} from ${cible}${ou}${this.tri.length ? ` order by ${this.tri.join(", ")}` : ""}${this.limite === null ? "" : ` limit ${Number(this.limite)}`}`;
    } else {
      if (this.tri.length || this.limite !== null) throw new Error("client simulé : tri ou limite sur une écriture non pris en charge");
      const retour = this.relire ? ` returning ${this.colonnes}` : "";
      if (this.verbe === "insert" || this.verbe === "upsert") {
        if (this.filtres.length) throw new Error("client simulé : filtre sur une insertion non pris en charge");
        const source = `select ${cles.join(", ")} from json_populate_recordset(null::${cible}, ${prochain(JSON.stringify(this.charge))}::json)`;
        const surConflit = this.verbe === "upsert" ? ` on conflict (${this.conflit}) do update set ${cles.map((c) => `${c} = excluded.${c}`).join(", ")}` : "";
        corps = `insert into ${cible} (${cles.join(", ")}) ${source}${surConflit}${retour}`;
      } else {
        const charge = this.verbe === "update" ? prochain(JSON.stringify(this.charge[0])) : "";
        const ou = this.filtres.length ? ` where ${this.filtres.map((f) => f.sql(prochain)).join(" and ")}` : "";
        corps = this.verbe === "update"
          ? `update ${cible} set ${cles.map((c) => `${c} = _.${c}`).join(", ")} from (select * from json_populate_record(null::${cible}, ${charge}::json)) _${ou}${retour}`
          : `delete from ${cible}${ou}${retour}`;
      }
    }
    const lit = this.verbe === "select" || this.relire;
    const texte = lit ? `with l as (${corps}) select coalesce(json_agg(l), '[]'::json) as r from l` : corps;
    const r = await sousIdentite((db) => db.query<{ r: unknown[] }>(texte, params));
    if ("erreur" in r) return { data: null, error: r.erreur };
    if (!lit) return { data: null, error: null };
    const lignes = r.ok.rows[0]?.r ?? [];
    if (this.attendu === "liste") return { data: lignes, error: null };
    if (lignes.length === 1) return { data: lignes[0], error: null };
    if (lignes.length === 0 && this.attendu === "une-ou-aucune") return { data: null, error: null };
    return { data: null, error: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${lignes.length} rows`, hint: null } };
  }

  then<A = Reponse, B = never>(suite?: ((valeur: Reponse) => A | PromiseLike<A>) | null, echec?: ((raison: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.jouer().then(suite, echec);
  }
}

// ───────────────────────────────────────── Stockage ─────────────────────────────────────────

function seau(nom: string) {
  return {
    async upload(chemin: string, octets: Uint8Array | ArrayBuffer | Blob, options: { contentType?: string; upsert?: boolean } = {}): Promise<{ data: { path: string } | null; error: { message: string } | null }> {
      banc.appels.push(`stockage:upload:${nom}`);
      const contenu = octets instanceof Blob ? new Uint8Array(await octets.arrayBuffer()) : octets instanceof Uint8Array ? octets : new Uint8Array(octets);
      const meta = JSON.stringify({ mimetype: options.contentType ?? "application/octet-stream", size: contenu.length });
      // Comme le service de stockage : seule la politique INSERT est exigée (pas de RETURNING).
      const r = await sousIdentite((db) => db.query("insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, $3, $4)", [nom, chemin, banc.session.compte, meta]));
      if ("erreur" in r) return { data: null, error: { message: r.erreur.code === "23505" ? "The resource already exists" : r.erreur.message } };
      banc.fichiers.set(`${nom}/${chemin}`, contenu);
      return { data: { path: chemin }, error: null };
    },
    async download(chemin: string): Promise<{ data: Blob | null; error: { message: string } | null }> {
      banc.appels.push(`stockage:download:${nom}`);
      const r = await sousIdentite((db) => db.query("select 1 from storage.objects where bucket_id = $1 and name = $2", [nom, chemin]));
      const octets = banc.fichiers.get(`${nom}/${chemin}`);
      if ("erreur" in r || !r.ok.rows.length || !octets) return { data: null, error: { message: "Object not found" } };
      return { data: new Blob([octets.slice()]), error: null };
    },
  };
}

/** Le client que les actions reçoivent à la place de `createClient()` de `@/lib/supabase/server`. */
export function clientDeSession() {
  return {
    auth: {
      async getUser() {
        const compte = banc.session.compte;
        return { data: { user: compte ? { id: compte, email: `${compte}@exemple.invalid` } : null }, error: null };
      },
    },
    rpc: (nom: string, args: Record<string, unknown> = {}) => appelerFonction(nom, args),
    from: (table: string) => new Requete(table),
    storage: { from: seau },
  };
}

// ───────────────────────────────────────── Simulacres des modules de Next ─────────────────────────────────────────
// Dans chaque fichier de test :
//   vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
//   vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
//   vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
//   vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));   // aucune clé de service, donc aucun envoi

export const simulacreServeur = () => ({ createClient: async () => clientDeSession() });
export const simulacreCache = () => ({ revalidatePath: (chemin: string) => { banc.revalidations.push(chemin); } });
export const simulacreNavigation = () => ({ redirect: (chemin: string) => { throw new RedirectionSimulee(chemin); } });

/** Le chemin vers lequel l'action redirige (elle lève, comme sous Next) ; échoue si elle rend la main. */
export async function redirectionDe(geste: Promise<unknown>): Promise<string> {
  try {
    const rendu = await geste;
    throw new Error(`redirection attendue, l'action a rendu ${JSON.stringify(rendu)}`);
  } catch (e) {
    if (e instanceof RedirectionSimulee) return e.chemin;
    throw e;
  }
}

// ───────────────────────────────────────── Cycle de vie ─────────────────────────────────────────

export async function ouvrirBanc(): Promise<void> {
  banc.db = new Client({ connectionString: urlBase });
  await banc.db.connect();
}
export async function fermerBanc(): Promise<void> {
  await banc.db?.end();
  banc.db = null;
}
/** Début d'un test : transaction ouverte, personne de connecté, journaux vides. */
export async function debuter(): Promise<void> {
  await base().query("reset role");
  await base().query("begin");
  banc.session = { compte: null, aal: "aal2" };
  banc.revalidations = [];
  banc.appels = [];
  banc.fichiers = new Map();
}
/** Fin d'un test : tout est annulé. */
export async function annuler(): Promise<void> {
  await base().query("rollback");
  await base().query("reset role");
  await base().query("select set_config('request.jwt.claims', '', false)");
}
/** Le compte au nom duquel la prochaine action est jouée (`null` : visiteur sans session). */
export function seConnecter(compte: string | null, aal: "aal1" | "aal2" = "aal2"): void {
  banc.session = { compte, aal };
}
/** Oublie les appels et rafraîchissements relevés jusqu'ici (avant le geste que l'on veut observer). */
export function oublierAppels(): void {
  banc.appels = [];
  banc.revalidations = [];
}

// ───────────────────────────────────────── Lectures et fixtures (rôle propriétaire de la base) ─────────────────────────────────────────

/** Relit la base telle qu'elle est (hors RLS) : c'est la preuve qu'un geste a, ou n'a pas, enregistré. */
export async function lire<T extends Record<string, unknown> = Record<string, unknown>>(texte: string, params: unknown[] = []): Promise<T[]> {
  return (await base().query(texte, params)).rows as T[];
}
export async function creer(texte: string, params: unknown[] = []): Promise<string> {
  const { rows } = await base().query(texte, params);
  return String(rows[0].id);
}
export const formulaire = (champs: Record<string, string | string[] | File | File[] | null | undefined> = {}): FormData => {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) {
    if (valeur == null) continue;
    for (const v of Array.isArray(valeur) ? valeur : [valeur]) f.append(cle, v);
  }
  return f;
};
export const SIRET_FICTIF = () => String(Math.floor(Math.random() * 1e14)).padStart(14, "0");

export async function creerCompte(prefixe: string): Promise<string> {
  const compte = await creer(
    `insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
        created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current)
      values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated',$1||'-'||gen_random_uuid()||'@exemple.invalid','x',now(),
        '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now(),'','','','','') returning id`,
    [prefixe]
  );
  await base().query("insert into auth.sessions(id,user_id) values($1,$1)", [compte]);
  return compte;
}

export type RoleGerant = "proprietaire_direct" | "admin_agence" | "agent";
/** Un espace fictif et son compte de gestion (propriétaire direct par défaut ; agence sinon). */
export async function creerEspace(role: RoleGerant = "proprietaire_direct", nom = "Espace fictif de l'audit des gestes"): Promise<{ org: string; gerant: string }> {
  const type = role === "proprietaire_direct" ? "proprietaire_direct" : "agence";
  const org = await creer("insert into public.organizations(name,type,status) values($1,$2,'active') returning id", [nom, type]);
  const gerant = await creerCompte(role);
  await base().query("insert into public.memberships(account_id,organization_id,role) values($1,$2,$3)", [gerant, org, role]);
  return { org, gerant };
}
export async function ajouterMembre(org: string, role: string, prefixe = role): Promise<string> {
  const compte = await creerCompte(prefixe);
  await base().query("insert into public.memberships(account_id,organization_id,role) values($1,$2,$3)", [compte, org, role]);
  return compte;
}

export type Logement = { bien: string; lot: string };
export async function creerLogement(org: string, etatLot = "disponible", nom = "Logement fictif"): Promise<Logement> {
  const bien = await creer(
    "insert into public.biens(organization_id,nom,type,address_line1,postal_code,city,annee_construction) values($1,$2,'appartement','1 rue du Test','75011','Paris',1990) returning id",
    [org, nom]
  );
  const lot = await creer("insert into public.lots(organization_id,bien_id,nom,etat) values($1,$2,'Lot 1',$3) returning id", [org, bien, etatLot]);
  return { bien, lot };
}

export type Location = Logement & { locataire: string; compteLocataire: string; bail: string };
/** Un logement loué : locataire avec compte (adhésion « locataire »), bail dans l'état demandé. */
export async function creerLocation(org: string, etatBail = "actif"): Promise<Location> {
  const logement = await creerLogement(org, "loue");
  const compteLocataire = await ajouterMembre(org, "locataire");
  const locataire = await creer(
    "insert into public.persons(organization_id,account_id,nom,prenom,telephone,email) values($1,$2,'Martin','Léa','0600000000',$3) returning id",
    [org, compteLocataire, `lea.martin.${randomUUID()}@exemple.invalid`]
  );
  const bail = await creer(
    "insert into public.baux(organization_id,lot_id,type,etat,loyer_hc,charges,depot_garantie,date_debut,jour_echeance,locataire_principal) values($1,$2,'nu',$3,700,50,700,current_date-200,5,$4) returning id",
    [org, logement.lot, etatBail, locataire]
  );
  return { ...logement, locataire, compteLocataire, bail };
}

// ───────────────────────────────────────── Les essais du banc lui-même ─────────────────────────────────────────
// Inscrits seulement quand ce fichier est celui que vitest exécute (un fichier qui l'importe ne les rejoue pas).

if ((expect.getState().testPath ?? "").endsWith("audit-gestes-parc-banc.test.ts")) {
  describe.skipIf(!urlBase)("banc de l'audit des gestes : le client simulé se comporte comme PostgREST", () => {
    let a: { org: string; gerant: string };
    let b: { org: string; gerant: string };
    let bienA: string;

    beforeAll(ouvrirBanc);
    afterAll(fermerBanc);
    beforeEach(async () => {
      await debuter();
      a = await creerEspace("proprietaire_direct", "Espace fictif A du banc");
      b = await creerEspace("proprietaire_direct", "Espace fictif B du banc");
      bienA = (await creerLogement(a.org)).bien;
    });
    afterEach(annuler);

    it("lit sous la RLS du compte connecté : son espace, jamais celui d'un autre, rien sans session", async () => {
      seConnecter(a.gerant);
      const { data: mien, error } = await clientDeSession().from("biens").select("id, nom").eq("id", bienA).maybeSingle();
      expect(error).toBeNull();
      expect(mien).toEqual({ id: bienA, nom: "Logement fictif" });
      seConnecter(b.gerant);
      expect(await clientDeSession().from("biens").select("id").eq("id", bienA).maybeSingle()).toEqual({ data: null, error: null });
      expect(await clientDeSession().from("biens").select("id").eq("id", bienA)).toEqual({ data: [], error: null });
      seConnecter(null);
      const visiteur = await clientDeSession().from("biens").select("id").eq("id", bienA);
      expect(visiteur.data ?? []).toEqual([]);
      expect((await clientDeSession().auth.getUser()).data.user).toBeNull();
    });

    it("une modification qui ne touche aucune ligne ne rend pas d'erreur, et n'écrit rien chez l'autre", async () => {
      seConnecter(b.gerant);
      expect(await clientDeSession().from("biens").update({ nom: "Détourné" }).eq("id", bienA)).toEqual({ data: null, error: null });
      expect(await clientDeSession().from("biens").update({ nom: "Détourné" }).eq("id", bienA).select("id")).toEqual({ data: [], error: null });
      expect(await lire("select nom from public.biens where id=$1", [bienA])).toEqual([{ nom: "Logement fictif" }]);
      seConnecter(a.gerant);
      expect(await clientDeSession().from("biens").update({ nom: "Renommé" }).eq("id", bienA).select("id")).toEqual({ data: [{ id: bienA }], error: null });
      expect(await lire("select nom from public.biens where id=$1", [bienA])).toEqual([{ nom: "Renommé" }]);
    });

    it("une erreur de la base revient dans `error` sans casser la suite du test ; single() exige une ligne", async () => {
      seConnecter(a.gerant);
      const refus = await clientDeSession().from("biens").insert({ organization_id: b.org, nom: "Chez l'autre", type: "appartement", address_line1: "1 rue", postal_code: "75011", city: "Paris" });
      expect(refus.data).toBeNull();
      expect(refus.error?.code).toBe("42501");
      expect((await clientDeSession().from("biens").select("id").eq("id", randomUUID()).single()).error?.code).toBe("PGRST116");
      expect((await clientDeSession().from("biens").select("id").eq("id", bienA).single()).data).toEqual({ id: bienA });
      expect(await lire("select count(*)::int n from public.biens where organization_id=$1", [b.org])).toEqual([{ n: 0 }]);
    });

    it("appelle une fonction par ses paramètres nommés, rend PGRST202 quand aucune signature ne correspond", async () => {
      seConnecter(a.gerant);
      expect(await clientDeSession().rpc("is_super_admin")).toEqual({ data: false, error: null });
      const inconnue = await clientDeSession().rpc("retirer_bien", { p_organisation: a.org, p_bien: bienA });
      expect(inconnue.error?.code).toBe("PGRST202");
      const refus = await clientDeSession().rpc("retirer_bien", { p_org: b.org, p_bien: bienA });
      expect(refus.error).not.toBeNull();
      expect(banc.appels).toEqual(["rpc:is_super_admin", "rpc:retirer_bien", "rpc:retirer_bien"]);
    });

    it("refuse ce qu'il ne sait pas jouer au lieu de le deviner", () => {
      expect(() => clientDeSession().from("biens").select("id, lots(nom)")).toThrow(/non pris en charge/);
      expect(() => clientDeSession().from("biens").select("id", { count: "exact" })).toThrow(/non prises en charge/);
      expect(() => clientDeSession().from("biens; drop table x")).toThrow(/non pris en charge/);
    });
  });
}
