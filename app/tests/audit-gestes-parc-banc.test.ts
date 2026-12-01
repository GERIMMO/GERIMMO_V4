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
 *  - une fonction appelée avec des paramètres qui ne correspondent à aucune signature rend PGRST202 ;
 *  - `upsert(..., { ignoreDuplicates: true })` écrit ON CONFLICT … DO NOTHING, sinon DO UPDATE (droits différents) ;
 *  - les lignes rendues par une fonction se filtrent (`rpc(...).lt("periode", fin)`), comme le compte rendu de gestion
 *    le fait.
 * Ce qu'il ne sait pas faire lève aussitôt (« non pris en charge ») : rien n'est deviné. Ressources imbriquées,
 * `or()`, comptages : absents des gestes de ce lot.
 *
 * LIMITES, À GARDER EN TÊTE EN LISANT UN RÉSULTAT. Ce client n'est pas PostgREST : il en rejoue le SQL. Un défaut qu'il
 * montre a donc été recoupé soit par du SQL direct, soit par la lecture de la politique ou de la fonction en cause (voir
 * `audit-gestes-defauts-parc.test.ts`). Une seule connexion : les appels simultanés d'une action (`Promise.all`) passent
 * l'un après l'autre, et un « double envoi » est ici deux envois successifs, jamais deux envois au même instant.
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
import { typesCommePostgrest } from "./fixtures/supabase-sur-pg";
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
let file: Promise<unknown> = Promise.resolve();
/**
 * Joue `travail` comme PostgREST joue une requête : sous l'identité de la session, dans sa propre transaction.
 * Les actions lancent parfois plusieurs lectures à la fois (`Promise.all`) : sur l'unique connexion du test, elles
 * passent l'une après l'autre (sinon leurs points de sauvegarde et leurs changements de rôle s'entremêleraient).
 */
function sousIdentite<T>(travail: (db: Client) => Promise<T>): Promise<{ ok: T } | { erreur: ErreurBase }> {
  const session = { ...banc.session };
  return enFile(() => jouerSousIdentite(session, travail));
}
function enFile<T>(travail: () => Promise<T>): Promise<T> {
  const tour = file.then(travail);
  file = tour.catch(() => undefined);
  return tour;
}
async function jouerSousIdentite<T>({ compte, aal }: Session, travail: (db: Client) => Promise<T>): Promise<{ ok: T } | { erreur: ErreurBase }> {
  const db = base();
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
  const { rows } = await enFile(() => base().query<{ noms: string[] | null; modes: string[] | null; types: string[]; defauts: number; ensemble: boolean; retour: string; genre: string }>(
    `select p.proargnames as noms, p.proargmodes::text[] as modes, p.pronargdefaults::int as defauts, p.proretset as ensemble,
            p.prorettype::regtype::text as retour, t.typtype::text as genre,
            array(select format_type(u.t, null) from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) with ordinality u(t, o) order by u.o) as types
       from pg_proc p join pg_type t on t.oid = p.prorettype
      where p.pronamespace = 'public'::regnamespace and p.proname = $1 and p.prokind = 'f'`,
    [nom]
  ));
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

type Filtre = { sql: (prochain: (valeur: unknown) => string) => string };

async function appelerFonction(nom: string, args: Record<string, unknown>, filtres: Filtre[] = []): Promise<Reponse> {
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
  const params: unknown[] = fournies.length ? [JSON.stringify(args)] : [];
  // Filtres posés sur les lignes rendues (`rpc(...).lt("periode", fin)`) : seulement pour une fonction qui rend des lignes.
  if (filtres.length && !(s.ensemble && s.forme === "ligne")) throw new Error(`client simulé : filtre sur le résultat de ${nom}() non pris en charge`);
  const prochain = (valeur: unknown) => { params.push(valeur); return `$${params.length}`; };
  const ou = filtres.length ? ` where ${filtres.map((f) => f.sql(prochain)).join(" and ")}` : "";
  let texte: string;
  if (s.forme === "vide") texte = `select ${appel} as r from ${source}`;
  else if (s.ensemble) texte = s.forme === "ligne"
    ? `select coalesce(json_agg(row_to_json(f)), '[]'::json) as r from ${source}, lateral ${appel} f${ou}`
    : `select coalesce(json_agg(f.v), '[]'::json) as r from ${source}, lateral ${appel} f(v)`;
  else texte = s.forme === "ligne" ? `select row_to_json(f) as r from ${source}, lateral ${appel} f` : `select to_json(${appel}) as r from ${source}`;
  const r = await sousIdentite((db) => db.query<{ r: unknown }>(texte, params));
  if ("erreur" in r) return { data: null, error: r.erreur };
  return { data: s.forme === "vide" ? null : (r.ok.rows[0]?.r ?? null), error: null };
}

/** `rpc(nom, args)` : s'attend comme une promesse ; accepte avant cela des filtres sur les lignes rendues. */
class AppelFonction<T = unknown> implements PromiseLike<Reponse<T>> {
  private filtres: Filtre[] = [];
  constructor(private readonly nom: string, private readonly args: Record<string, unknown>) {}
  private comparer(colonne: string, operateur: string, valeur: unknown): this {
    this.filtres.push({ sql: (prochain) => `f.${nomSql(colonne)} ${operateur} ${prochain(valeur)}` });
    return this;
  }
  eq(colonne: string, valeur: unknown): this { return this.comparer(colonne, "=", valeur); }
  gt(colonne: string, valeur: unknown): this { return this.comparer(colonne, ">", valeur); }
  gte(colonne: string, valeur: unknown): this { return this.comparer(colonne, ">=", valeur); }
  lt(colonne: string, valeur: unknown): this { return this.comparer(colonne, "<", valeur); }
  lte(colonne: string, valeur: unknown): this { return this.comparer(colonne, "<=", valeur); }
  then<A = Reponse<T>, B = never>(suite?: ((valeur: Reponse<T>) => A | PromiseLike<A>) | null, echec?: ((raison: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return (appelerFonction(this.nom, this.args, this.filtres) as Promise<Reponse<T>>).then(suite, echec);
  }
}

// ───────────────────────────────────────── Tables (from) ─────────────────────────────────────────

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
  private ignorerDoublons = false;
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
  upsert(valeurs: Record<string, unknown> | Record<string, unknown>[], options?: { onConflict?: string; ignoreDuplicates?: boolean }): this {
    if (!options?.onConflict) throw new Error("client simulé : upsert() sans onConflict non pris en charge");
    this.verbe = "upsert";
    // `ignoreDuplicates` : PostgREST écrit alors ON CONFLICT … DO NOTHING (aucun droit de modification n'est exigé).
    this.ignorerDoublons = options.ignoreDuplicates === true;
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
        const surConflit = this.verbe !== "upsert" ? "" : this.ignorerDoublons
          ? ` on conflict (${this.conflit}) do nothing`
          : ` on conflict (${this.conflit}) do update set ${cles.map((c) => `${c} = excluded.${c}`).join(", ")}`;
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
    rpc: <T = unknown>(nom: string, args: Record<string, unknown> = {}) => new AppelFonction<T>(nom, args),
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
  // Relectures : `numeric` en nombre et `date` en texte, comme les lit l'application.
  banc.db = new Client({ connectionString: urlBase, types: typesCommePostgrest });
  await banc.db.connect();
}
export async function fermerBanc(): Promise<void> {
  await banc.db?.end();
  banc.db = null;
}
/** Début d'un test : transaction ouverte, personne de connecté, journaux vides. */
export async function debuter(): Promise<void> {
  await file;
  await base().query("reset role");
  await base().query("begin");
  banc.session = { compte: null, aal: "aal2" };
  banc.revalidations = [];
  banc.appels = [];
  banc.fichiers = new Map();
}
/** Fin d'un test : tout est annulé. */
export async function annuler(): Promise<void> {
  // Une action interrompue par une erreur peut avoir laissé des lectures en attente : elles passent avant l'annulation.
  await file;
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

export type Artisan = { artisan: string; compte: string };
/** Un artisan fictif inscrit, avec son compte (inscription validée, SIRET vérifié par défaut). */
export async function creerArtisan(nom = "Plomberie fictive", statut: "valide" | "en_attente" | "refuse" = "valide"): Promise<Artisan> {
  const compte = await creerCompte("artisan");
  const artisan = await creer(
    "insert into public.artisans(account_id,raison_sociale,siret,telephone,statut_plateforme,siret_etat) values($1,$2,$3,'0611111111',$4,'verifie') returning id",
    [compte, nom, SIRET_FICTIF(), statut]
  );
  return { artisan, compte };
}

export type Dossier = { org: string; incident: string; consultation: string; sollicitation: string; devis: string; intervention: string; artisan: string; compteArtisan: string };
/**
 * Un dossier d'intervention fictif sur un logement loué : incident qualifié (à la charge du propriétaire), consultation,
 * demande retenue, devis retenu de 1 000,00 €, intervention dans l'état demandé. Mêmes lignes que
 * tests/facture-artisan-refus-base.test.ts.
 */
export async function creerDossier(org: string, location: Location, artisan: Artisan, statut: "proposee" | "acceptee" | "planifiee" | "en_cours" = "en_cours"): Promise<Dossier> {
  const incident = await creer(
    `insert into public.incidents(organization_id,numero,lot_id,bail_id,declarant_person_id,canal,categorie,description,etat,imputation,imputation_justification)
     values($1,'INC-'||substr(gen_random_uuid()::text,1,8),$2,$3,$4,'espace_locataire','plomberie_canalisation','Fuite sous évier',$5,'proprietaire','Joint usé par le temps') returning id`,
    [org, location.lot, location.bail, location.locataire, statut === "proposee" ? "affecte" : "en_cours"]
  );
  const consultation = await creer("insert into public.incident_consultations(organization_id,incident_id,metier,nature_travaux) values($1,$2,'plomberie','entretien_courant') returning id", [org, incident]);
  const sollicitation = await creer("insert into public.incident_sollicitations(organization_id,consultation_id,incident_id,artisan_id,statut) values($1,$2,$3,$4,'retenue') returning id", [org, consultation, incident, artisan.artisan]);
  const devis = await creer(
    "insert into public.incident_devis(organization_id,sollicitation_id,incident_id,artisan_id,montant_ttc_cents,description,valide_jusqu_au,statut) values($1,$2,$3,$4,100000,'Remplacement du joint',current_date+30,'retenu') returning id",
    [org, sollicitation, incident, artisan.artisan]
  );
  const intervention = await creer(
    `insert into public.incident_interventions(organization_id,incident_id,artisan_id,devis_id,nature_travaux,statut,acceptee_le,demarree_le)
     values($1,$2,$3,$4,'entretien_courant',$5::public.intervention_statut,case when $6 then null else now() end,case when $7 then now() else null end) returning id`,
    [org, incident, artisan.artisan, devis, statut, statut === "proposee", statut === "en_cours"]
  );
  return { org, incident, consultation, sollicitation, devis, intervention, artisan: artisan.artisan, compteArtisan: artisan.compte };
}

/** Joue un appel sous l'identité d'un compte (par le client simulé), puis rend la session précédente ; lève si la base refuse. */
export async function enTantQue<T>(compte: string, appel: (client: ReturnType<typeof clientDeSession>) => PromiseLike<Reponse<T>>): Promise<T | null> {
  const avant = banc.session;
  banc.session = { compte, aal: "aal2" };
  try {
    const { data, error } = await appel(clientDeSession());
    if (error) throw new Error(`fixture refusée par la base : ${error.message}`);
    return data;
  } finally {
    banc.session = avant;
  }
}

/**
 * L'artisan termine son intervention (photo « après », compte rendu) puis dépose sa facture par les vraies fonctions,
 * sous son identité. Rend l'identifiant de la facture ; l'alerte « facture à contrôler » de l'espace est alors ouverte.
 */
export async function terminerEtFacturer(d: Dossier, numero = "F-2026-12", montantCents = 100000): Promise<string> {
  const photo = `${d.org}/apres-${randomUUID()}.jpg`;
  await base().query("insert into storage.objects(bucket_id,name) values('documents',$1)", [photo]);
  const document = await creer("insert into public.documents(organization_id,type,storage_path,mime_type,taille_octets,empreinte) values($1,'photo_incident',$2,'image/jpeg',10,$3) returning id", [d.org, photo, `emp-${randomUUID()}`]);
  await base().query("insert into public.intervention_photos(organization_id,intervention_id,document_id,moment) values($1,$2,$3,'apres')", [d.org, d.intervention, document]);
  await enTantQue(d.compteArtisan, (c) => c.rpc("deposer_compte_rendu", { p_intervention: d.intervention, p_travaux: "Joint remplacé", p_cause_reelle: null, p_imputation_suggeree: null, p_montant_final_cents: montantCents, p_nouvelle_intervention: false }));
  const chemin = `${d.org}/factures-artisan/${d.intervention}/${randomUUID()}.pdf`;
  await enTantQue(d.compteArtisan, async (c) => {
    const depot = await c.storage.from("documents").upload(chemin, new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), { contentType: "application/pdf" });
    return { data: null, error: depot.error ? { code: "", message: depot.error.message, details: null, hint: null } : null };
  });
  const facture = await enTantQue(d.compteArtisan, (c) => c.rpc<string>("deposer_facture_artisan", {
    p_intervention: d.intervention, p_numero: numero, p_montant_ttc_cents: montantCents, p_justification: null, p_storage_path: chemin, p_mime: "application/pdf", p_taille: 5, p_empreinte: `emp-${randomUUID()}`,
  }));
  return String(facture);
}

/** Un petit JPEG et un petit PNG fictifs (signatures réelles : le type est relu dans les octets par l'application). */
export const octetsJpeg = (grain = 0) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, grain & 0xff, (grain >> 8) & 0xff, 0xff, 0xd9]);
export const octetsPng = (grain = 0) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, grain & 0xff, (grain >> 8) & 0xff]);
export const fichier = (octets: Uint8Array, nom: string, type: string) => new File([octets.slice()], nom, { type });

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
