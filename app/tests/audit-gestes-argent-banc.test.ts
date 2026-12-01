/**
 * Audit des gestes d'argent du propriétaire-bailleur (30/11/2026) : LE BANC que partagent les fichiers
 * `tests/audit-gestes-argent-*.test.ts`, et les essais du banc lui-même.
 *
 * But : jouer les ACTIONS SERVEUR pour de vrai (la fonction exportée du fichier « use server », pas seulement la fonction
 * SQL qu'elle appelle), avec une personne fictive connectée et des données fictives, puis RELIRE la base.
 *
 * Comment : `@/lib/supabase/server` est remplacé, dans chaque fichier, par `clientApi()` ci-dessous. Ce client exécute
 * les mêmes appels que supabase-js sur une connexion `pg` placée sous le rôle `authenticated` avec le jeton de la
 * personne (donc sous les politiques RLS, les droits de colonne et les déclencheurs de la production). La garde
 * `verifierGerant` n'est PAS simulée : elle lit vraiment l'adhésion, un mauvais rôle ou un autre espace est refusé par
 * le code de production. Tout tient dans une transaction annulée à la fin de chaque essai : rien ne reste en base.
 *
 * Fidélité à PostgREST, là où elle change le résultat d'un geste :
 *  - une erreur de la base n'est pas levée, elle est rendue dans `{ error: { code, message, details, hint } }` ;
 *  - chaque appel est une transaction à part (un point de sauvegarde) ; les appels lancés ensemble (`Promise.all`)
 *    passent l'un après l'autre sur la connexion ;
 *  - lectures et retours passent par `row_to_json` : un `numeric` est un nombre, une date un texte, comme par l'API ;
 *  - les écritures passent par `json_populate_recordset`, comme PostgREST ; sans `.select()`, un ajout ou une
 *    modification ne relit rien (pas de `returning`, donc pas de politique de lecture exigée) ;
 *  - les lectures imbriquées (`lot:lots(nom)`, `persons!detentions_person_id_fkey(nom)`) suivent les clés étrangères
 *    réelles : un objet vers le parent, une liste vers les enfants ;
 *  - le stockage écrit la ligne de `storage.objects` sous la politique du compartiment et garde les octets en mémoire.
 * Ce qui n'est pas simulé (`or`, `textSearch`, `!inner`…) LÈVE une erreur : rien ne passe pour un succès en silence.
 *
 * Limites, à garder en tête en lisant un essai vert : ce n'est pas PostgREST (pas d'en-têtes, pas de plafond de lignes,
 * pas de délai), ni le navigateur (le bouton, le formulaire et l'affichage du message ne sont pas joués), et deux envois
 * réellement simultanés ne sont pas essayés (une seule connexion) : le « double envoi » est ici deux envois à la suite.
 *
 * Nécessite SUPABASE_DB_URL (base locale jetable).
 */
import { createHash, randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

export const URL_BASE = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(URL_BASE);

export type ErreurApi = { code: string; message: string; details: string | null; hint: string | null };
export type ReponseApi = { data: unknown; error: ErreurApi | null; count?: number | null };
export type Compte = { id: string; email: string; session: string };
/** L'état que chaque fichier crée avec `vi.hoisted` et branche sur ses `vi.mock` (session et revalidations). */
export type EtatBanc = { client: unknown; revalidations: string[] };

// ───────────────────────────── Catalogue de la base ─────────────────────────────
type CleEtrangere = { nom: string; source: string; colonnes_source: string[]; cible: string; colonnes_cible: string[] };
/** `lignes` : la fonction rend des lignes à colonnes (type composé ou `returns table`), pas une valeur simple. */
type Fonction = { ensembliste: boolean; vide: boolean; lignes: boolean; json: Set<string> };
type Catalogue = {
  cles: CleEtrangere[];
  uniques: Map<string, string[][]>;
  fonctions: Map<string, Fonction>;
  compartiments: Map<string, { limite: number | null; types: string[] | null }>;
};

async function lireCatalogue(db: Client): Promise<Catalogue> {
  const colonnes = (table: string, cles: string) => `(select array_agg(a.attname::text order by k.ord)
    from unnest(${cles}) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid = ${table} and a.attnum = k.attnum)`;
  const { rows: cles } = await db.query<CleEtrangere>(`
    select c.conname as nom, s.relname as source, ${colonnes("c.conrelid", "c.conkey")} as colonnes_source,
           t.relname as cible, ${colonnes("c.confrelid", "c.confkey")} as colonnes_cible
      from pg_constraint c join pg_class s on s.oid = c.conrelid join pg_class t on t.oid = c.confrelid
     where c.contype = 'f' and s.relnamespace = 'public'::regnamespace and t.relnamespace = 'public'::regnamespace`);
  const { rows: uniques } = await db.query<{ table_nom: string; colonnes: string[] }>(`
    select t.relname as table_nom, (select array_agg(a.attname::text) from pg_attribute a
             where a.attrelid = i.indrelid and a.attnum = any(i.indkey::int2[])) as colonnes
      from pg_index i join pg_class t on t.oid = i.indrelid
     where i.indisunique and i.indpred is null and t.relnamespace = 'public'::regnamespace`);
  const { rows: fonctions } = await db.query<{ nom: string; ensembliste: boolean; retour: string; lignes: boolean; noms: string[]; types: string[] }>(`
    select p.proname as nom, p.proretset as ensembliste, p.prorettype::regtype::text as retour,
           (select t.typtype = 'c' or t.typname = 'record' from pg_type t where t.oid = p.prorettype) as lignes,
           coalesce(p.proargnames, '{}')::text[] as noms,
           coalesce((select array_agg(t.t::regtype::text order by t.ord) from unnest(p.proargtypes) with ordinality t(t, ord)), '{}') as types
      from pg_proc p where p.pronamespace = 'public'::regnamespace`);
  const { rows: compartiments } = await db.query<{ id: string; limite: string | null; types: string[] | null }>(
    "select id, file_size_limit::text as limite, allowed_mime_types as types from storage.buckets");
  const parTable = new Map<string, string[][]>();
  for (const u of uniques) parTable.set(u.table_nom, [...(parTable.get(u.table_nom) ?? []), u.colonnes ?? []]);
  const parNom = new Map<string, Fonction>();
  for (const f of fonctions) {
    const connue = parNom.get(f.nom) ?? { ensembliste: f.ensembliste, vide: f.retour === "void", lignes: f.lignes, json: new Set<string>() };
    f.types.forEach((type, i) => { if (/^jsonb?$/.test(type) && f.noms[i]) connue.json.add(f.noms[i]); });
    parNom.set(f.nom, connue);
  }
  return {
    cles, uniques: parTable, fonctions: parNom,
    compartiments: new Map(compartiments.map((c) => [c.id, { limite: c.limite === null ? null : Number(c.limite), types: c.types }])),
  };
}

// ───────────────────────────── Lecture de `select("…")` ─────────────────────────────
type Champ =
  | { genre: "tout" }
  | { genre: "colonne"; alias: string; colonne: string }
  | { genre: "relation"; alias: string; table: string; indice: string | null; champs: Champ[] };

const ident = (nom: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(nom)) throw new Error(`banc : identifiant non pris en charge « ${nom} »`);
  return `"${nom}"`;
};

function decouper(texte: string): string[] {
  const morceaux: string[] = [];
  let niveau = 0;
  let courant = "";
  for (const c of texte) {
    if (c === "(") niveau++;
    if (c === ")") niveau--;
    if (c === "," && niveau === 0) { morceaux.push(courant); courant = ""; } else courant += c;
  }
  morceaux.push(courant);
  return morceaux.map((m) => m.trim()).filter(Boolean);
}

export function lireChamps(texte: string): Champ[] {
  return decouper(texte).map((m): Champ => {
    if (m === "*") return { genre: "tout" };
    if (/::|->/.test(m)) throw new Error(`banc : sélection non prise en charge « ${m} »`);
    const ouverture = m.indexOf("(");
    if (ouverture < 0) {
      const [a, b] = m.split(":").map((x) => x.trim());
      return { genre: "colonne", alias: a, colonne: b ?? a };
    }
    if (!m.endsWith(")")) throw new Error(`banc : sélection illisible « ${m} »`);
    const tete = m.slice(0, ouverture).trim();
    const [alias, cible] = tete.includes(":") ? tete.split(":").map((x) => x.trim()) : [null, tete];
    const [table, ...indices] = cible.split("!");
    if (indices.some((i) => i === "inner" || i === "left") || indices.length > 1) throw new Error(`banc : jointure non prise en charge « ${m} »`);
    return { genre: "relation", alias: alias ?? table, table, indice: indices[0] ?? null, champs: lireChamps(m.slice(ouverture + 1, -1)) };
  });
}

class RefusApi extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

function lien(cat: Catalogue, parent: string, enfant: string, indice: string | null) {
  const candidats = [
    ...cat.cles.filter((c) => c.source === parent && c.cible === enfant).map((c) => ({ c, versParent: true })),
    ...cat.cles.filter((c) => c.source === enfant && c.cible === parent && parent !== enfant).map((c) => ({ c, versParent: false })),
  ].filter(({ c }) => !indice || c.nom === indice || c.colonnes_source.includes(indice));
  if (!candidats.length) throw new RefusApi("PGRST200", `Could not find a relationship between '${parent}' and '${enfant}' in the schema cache`);
  if (candidats.length > 1) throw new RefusApi("PGRST201", `Could not embed because more than one relationship was found for '${parent}' and '${enfant}'`);
  const { c, versParent } = candidats[0];
  // Clé de l'enfant unique : relation un-à-un, rendue en objet comme par PostgREST.
  const unique = (cat.uniques.get(c.source) ?? []).some((u) => u.length === c.colonnes_source.length && u.every((x) => c.colonnes_source.includes(x)));
  return versParent
    ? { objet: true, paires: c.colonnes_source.map((s, i) => [s, c.colonnes_cible[i]] as const) }
    : { objet: unique, paires: c.colonnes_cible.map((p, i) => [p, c.colonnes_source[i]] as const) };
}

/** Rend la projection SQL et la liste des colonnes de la table qu'elle lit (`null` = toutes). */
function projeter(cat: Catalogue, table: string, alias: string, champs: Champ[], rang: { n: number }): { sql: string; colonnes: string[] | null } {
  let colonnes: string[] | null = [];
  const parts = champs.map((champ) => {
    if (champ.genre === "tout") { colonnes = null; return `${alias}.*`; }
    if (champ.genre === "colonne") { colonnes?.push(champ.colonne); return `${alias}.${ident(champ.colonne)} as ${ident(champ.alias)}`; }
    const l = lien(cat, table, champ.table, champ.indice);
    const a = `r${++rang.n}`;
    const interieur = projeter(cat, champ.table, a, champ.champs, rang).sql;
    const jointure = l.paires.map(([p, e]) => { colonnes?.push(p); return `${a}.${ident(e)} = ${alias}.${ident(p)}`; }).join(" and ");
    const source = `(select ${interieur} from public.${ident(champ.table)} ${a} where ${jointure}) s`;
    return l.objet
      ? `(select row_to_json(s) from ${source} limit 1) as ${ident(champ.alias)}`
      : `(select coalesce(json_agg(row_to_json(s)), '[]'::json) from ${source}) as ${ident(champ.alias)}`;
  });
  return { sql: parts.join(", "), colonnes: colonnes === null ? null : [...new Set(colonnes)] };
}

// ───────────────────────────── Le client ─────────────────────────────
type Filtre = { op: string; colonne: string; valeur: unknown };
const SYMBOLES: Record<string, string> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike" };
const NON_SIMULEES = ["or", "contains", "containedBy", "overlaps", "textSearch", "match", "filter", "csv", "returns", "abortSignal", "rangeGt", "rangeLt"];

function erreurDe(e: unknown): ErreurApi {
  const x = e as { code?: string; message?: string; detail?: string; hint?: string };
  return { code: x.code ?? "", message: x.message ?? String(e), details: x.detail ?? null, hint: x.hint ?? null };
}

/** La clause `where` des filtres posés, sur l'alias `t0` ; les valeurs partent en paramètres. */
function clauseOu(filtres: Filtre[], params: unknown[]): string {
  const conditions = filtres.map((f) => {
    const colonne = `t0.${ident(f.colonne)}`;
    if (f.op === "is" || f.op === "not.is") {
      if (f.valeur !== null && typeof f.valeur !== "boolean") throw new Error(`banc : .is(${f.colonne}, ${String(f.valeur)}) non pris en charge`);
      return `${colonne} is ${f.op === "not.is" ? "not " : ""}${f.valeur === null ? "null" : String(f.valeur)}`;
    }
    params.push(f.valeur);
    if (f.op === "in") return `${colonne} = any($${params.length})`;
    if (f.op === "not.eq") return `not (${colonne} = $${params.length})`;
    return `${colonne} ${SYMBOLES[f.op]} $${params.length}`;
  });
  return conditions.length ? ` where ${conditions.join(" and ")}` : "";
}
const FILTRES = ["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in"];
const plusieursLignes = (n: number): ErreurApi => ({ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${n} rows`, hint: null });

export type Stockage = Map<string, Uint8Array>;

export function clientApi(db: Client, cat: Catalogue, compte: Compte | null, stockage: Stockage, file: { derniere: Promise<unknown> }) {
  let compteur = 0;
  /** Un appel = un point de sauvegarde ; les appels simultanés attendent leur tour sur la connexion. */
  function jouer<T>(travail: () => Promise<T>): Promise<{ ok: T } | { erreur: ErreurApi }> {
    const tour = file.derniere.then(async () => {
      const point = `api_${++compteur}_${randomUUID().slice(0, 8)}`;
      await db.query(`savepoint ${point}`);
      try {
        const ok = await travail();
        await db.query(`release savepoint ${point}`);
        return { ok };
      } catch (e) {
        await db.query(`rollback to savepoint ${point}`);
        if (e instanceof RefusApi) return { erreur: { code: e.code, message: e.message, details: null, hint: null } };
        return { erreur: erreurDe(e) };
      }
    });
    file.derniere = tour.catch(() => undefined);
    return tour;
  }

  function from(table: string) {
    const filtres: Filtre[] = [];
    const tris: string[] = [];
    let champs: string | null = null;
    let options: { count?: string; head?: boolean } = {};
    let limite: number | null = null;
    let decalage: number | null = null;
    let ecriture: { genre: "insert" | "update" | "delete" | "upsert"; valeurs?: unknown; conflit?: { colonnes: string; ignorer: boolean } } | null = null;

    const ou = (params: unknown[]) => clauseOu(filtres, params);

    async function executer(): Promise<{ lignes: Record<string, unknown>[] | null; total: number | null; erreur: ErreurApi | null }> {
      const r = await jouer(async () => {
        const lus = champs === null ? null : lireChamps(champs);
        if (!ecriture) {
          const params: unknown[] = [];
          const where = ou(params);
          const total = options.count ? (await db.query(`select count(*)::int as n from public.${ident(table)} t0${where}`, params)).rows[0].n as number : null;
          if (options.head) return { lignes: null, total };
          const projection = projeter(cat, table, "t0", lus ?? [{ genre: "tout" }], { n: 0 }).sql;
          const fin = `${tris.length ? ` order by ${tris.join(", ")}` : ""}${limite !== null ? ` limit ${limite}` : ""}${decalage !== null ? ` offset ${decalage}` : ""}`;
          const { rows } = await db.query(`select coalesce(json_agg(row_to_json(q)), '[]'::json) as lignes from (select ${projection} from public.${ident(table)} t0${where}${fin}) q`, params);
          return { lignes: rows[0].lignes as Record<string, unknown>[], total };
        }
        // Écritures : le corps passe en JSON, comme par l'API ; `returning` seulement si une relecture est demandée.
        const projection = lus ? projeter(cat, table, "t0", lus, { n: 0 }) : null;
        const retour = projection ? ` returning ${projection.colonnes === null ? "*" : projection.colonnes.map(ident).join(", ") || "1"}` : "";
        let sql: string;
        const params: unknown[] = [];
        if (ecriture.genre === "insert" || ecriture.genre === "upsert") {
          const lignes = (Array.isArray(ecriture.valeurs) ? ecriture.valeurs : [ecriture.valeurs]).map((l) => JSON.parse(JSON.stringify(l)) as Record<string, unknown>);
          const noms = [...new Set(lignes.flatMap((l) => Object.keys(l)))].map(ident);
          params.push(JSON.stringify(lignes));
          let conflit = "";
          if (ecriture.genre === "upsert") {
            const cibles = (ecriture.conflit?.colonnes ?? "id").split(",").map((c) => ident(c.trim()));
            const maj = noms.filter((n) => !cibles.includes(n)).map((n) => `${n} = excluded.${n}`);
            conflit = ` on conflict (${cibles.join(", ")}) do ${ecriture.conflit?.ignorer || !maj.length ? "nothing" : `update set ${maj.join(", ")}`}`;
          }
          sql = `insert into public.${ident(table)} (${noms.join(", ")}) select ${noms.join(", ")} from json_populate_recordset(null::public.${ident(table)}, $1::json)${conflit}${retour}`;
        } else {
          if (!filtres.length) throw new RefusApi("21000", `${ecriture.genre.toUpperCase()} requires a WHERE clause`);
          if (ecriture.genre === "update") {
            const valeurs = JSON.parse(JSON.stringify(ecriture.valeurs)) as Record<string, unknown>;
            params.push(JSON.stringify(valeurs));
            const where = ou(params);
            sql = `update public.${ident(table)} t0 set ${Object.keys(valeurs).map((n) => `${ident(n)} = corps.${ident(n)}`).join(", ")} from json_populate_record(null::public.${ident(table)}, $1::json) corps${where}${retour.replace(/returning (.+)/, (_, c: string) => `returning ${c.split(", ").map((x) => (x === "*" ? "t0.*" : x === "1" ? "1" : `t0.${x}`)).join(", ")}`)}`;
          } else sql = `delete from public.${ident(table)} t0${ou(params)}${retour}`;
        }
        if (!projection) { await db.query(sql, params); return { lignes: null, total: null }; }
        const { rows } = await db.query(`with ecrit as (${sql}) select coalesce(json_agg(row_to_json(q)), '[]'::json) as lignes from (select ${projection.sql} from ecrit t0) q`, params);
        return { lignes: rows[0].lignes as Record<string, unknown>[], total: null };
      });
      return "erreur" in r ? { lignes: null, total: null, erreur: r.erreur } : { ...r.ok, erreur: null };
    }

    const plusieurs = plusieursLignes;
    const requete: Record<string, unknown> = {
      select(colonnes = "*", opts: { count?: string; head?: boolean } = {}) { champs = colonnes.replace(/\s+/g, ""); options = opts; return requete; },
      insert(valeurs: unknown) { ecriture = { genre: "insert", valeurs }; return requete; },
      upsert(valeurs: unknown, opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) { ecriture = { genre: "upsert", valeurs, conflit: { colonnes: opts.onConflict ?? "id", ignorer: opts.ignoreDuplicates === true } }; return requete; },
      update(valeurs: unknown) { ecriture = { genre: "update", valeurs }; return requete; },
      delete() { ecriture = { genre: "delete" }; return requete; },
      not(colonne: string, op: string, valeur: unknown) {
        if (op !== "is" && op !== "eq") throw new Error(`banc : .not(${colonne}, ${op}) non pris en charge`);
        filtres.push({ op: `not.${op}`, colonne, valeur });
        return requete;
      },
      order(colonne: string, opts: { ascending?: boolean; nullsFirst?: boolean } = {}) {
        tris.push(`t0.${ident(colonne)} ${opts.ascending === false ? "desc" : "asc"}${opts.nullsFirst === undefined ? "" : opts.nullsFirst ? " nulls first" : " nulls last"}`);
        return requete;
      },
      limit(n: number) { limite = n; return requete; },
      range(de: number, a: number) { decalage = de; limite = a - de + 1; return requete; },
      async single(): Promise<ReponseApi> {
        const { lignes, erreur } = await executer();
        if (erreur) return { data: null, error: erreur };
        return lignes?.length === 1 ? { data: lignes[0], error: null } : { data: null, error: plusieurs(lignes?.length ?? 0) };
      },
      async maybeSingle(): Promise<ReponseApi> {
        const { lignes, erreur } = await executer();
        if (erreur) return { data: null, error: erreur };
        return (lignes?.length ?? 0) > 1 ? { data: null, error: plusieurs(lignes!.length) } : { data: lignes?.[0] ?? null, error: null };
      },
      then(resoudre: (r: ReponseApi) => unknown, rejeter?: (e: unknown) => unknown) {
        return executer().then(({ lignes, total, erreur }) => (erreur ? { data: null, error: erreur, count: null } : { data: lignes, error: null, count: total })).then(resoudre, rejeter);
      },
    };
    for (const op of FILTRES) requete[op] = (colonne: string, valeur: unknown) => { filtres.push({ op, colonne, valeur }); return requete; };
    for (const op of NON_SIMULEES) requete[op] = () => { throw new Error(`banc : opération non simulée « ${op} » sur ${table}`); };
    return requete;
  }

  /** Appel de fonction. Comme supabase-js, le résultat d'une fonction qui rend des lignes se filtre, se trie et se borne. */
  function rpc(nom: string, args: Record<string, unknown> = {}) {
    const filtres: Filtre[] = [];
    const tris: string[] = [];
    let limite: number | null = null;
    async function executer(): Promise<ReponseApi> {
      const fonction = cat.fonctions.get(nom);
      if (!fonction) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nom} in the schema cache`, details: null, hint: null } };
      const cles = Object.keys(args).filter((c) => args[c] !== undefined);
      const valeurs = cles.map((c) => (fonction.json.has(c) && args[c] !== null ? JSON.stringify(args[c]) : args[c]));
      const appel = `public.${ident(nom)}(${cles.map((c, i) => `${ident(c)} => $${i + 1}`).join(", ")})`;
      const enLignes = fonction.ensembliste && fonction.lignes;
      if (!enLignes && (filtres.length || tris.length || limite !== null)) throw new Error(`banc : filtre ou tri sur ${nom}, qui ne rend pas de lignes`);
      const fin = `${clauseOu(filtres, valeurs)}${tris.length ? ` order by ${tris.join(", ")}` : ""}${limite !== null ? ` limit ${limite}` : ""}`;
      const sql = fonction.vide ? `select ${appel}`
        : enLignes ? `select coalesce(json_agg(row_to_json(q)), '[]'::json) as r from (select t0.* from ${appel} t0${fin}) q`
        : fonction.ensembliste ? `select coalesce(json_agg(t0), '[]'::json) as r from ${appel} t0`
        : `select to_json(${appel}) as r`;
      const r = await jouer(() => db.query(sql, valeurs));
      if ("erreur" in r) return { data: null, error: r.erreur };
      return { data: fonction.vide ? null : r.ok.rows[0]?.r ?? null, error: null };
    }
    const uneLigne = async (stricte: boolean): Promise<ReponseApi> => {
      const r = await executer();
      if (r.error || !Array.isArray(r.data)) return r;
      if (r.data.length > 1 || (stricte && r.data.length !== 1)) return { data: null, error: plusieursLignes(r.data.length) };
      return { data: r.data[0] ?? null, error: null };
    };
    const requete: Record<string, unknown> = {
      order(colonne: string, opts: { ascending?: boolean } = {}) { tris.push(`t0.${ident(colonne)} ${opts.ascending === false ? "desc" : "asc"}`); return requete; },
      limit(n: number) { limite = n; return requete; },
      single: () => uneLigne(true),
      maybeSingle: () => uneLigne(false),
      then(resoudre: (r: ReponseApi) => unknown, rejeter?: (e: unknown) => unknown) { return executer().then(resoudre, rejeter); },
    };
    for (const op of FILTRES) requete[op] = (colonne: string, valeur: unknown) => { filtres.push({ op, colonne, valeur }); return requete; };
    for (const op of [...NON_SIMULEES, "select", "range", "not"]) requete[op] = () => { throw new Error(`banc : opération non simulée « ${op} » sur la fonction ${nom}`); };
    return requete as Record<string, unknown> & PromiseLike<ReponseApi>;
  }

  const storage = {
    from(compartiment: string) {
      const refus = (message: string) => ({ data: null, error: { message, name: "StorageApiError" } });
      return {
        async upload(chemin: string, corps: Uint8Array | ArrayBuffer | Blob, opts: { contentType?: string; upsert?: boolean } = {}) {
          const octets = corps instanceof Blob ? new Uint8Array(await corps.arrayBuffer()) : new Uint8Array(corps as ArrayBuffer);
          const regle = cat.compartiments.get(compartiment);
          if (!regle) return refus("Bucket not found");
          if (regle.limite !== null && octets.length > regle.limite) return refus("The object exceeded the maximum allowed size");
          if (regle.types && !regle.types.includes(opts.contentType ?? "")) return refus(`mime type ${opts.contentType ?? "inconnu"} is not supported`);
          if (opts.upsert) throw new Error("banc : upload avec upsert non simulé");
          const r = await jouer(() => db.query("insert into storage.objects(bucket_id, name, owner, metadata) values ($1, $2, $3, $4)",
            [compartiment, chemin, compte?.id ?? null, JSON.stringify({ size: octets.length, mimetype: opts.contentType ?? null })]));
          if ("erreur" in r) return refus(r.erreur.message);
          stockage.set(`${compartiment}/${chemin}`, octets);
          return { data: { path: chemin }, error: null };
        },
        async download(chemin: string) {
          const r = await jouer(() => db.query("select 1 from storage.objects where bucket_id = $1 and name = $2", [compartiment, chemin]));
          const octets = stockage.get(`${compartiment}/${chemin}`);
          if ("erreur" in r || !r.ok.rows.length || !octets) return refus("Object not found");
          return { data: new Blob([new Uint8Array(octets)]), error: null };
        },
        async remove(chemins: string[]) {
          const r = await jouer(() => db.query("delete from storage.objects where bucket_id = $1 and name = any($2) returning name", [compartiment, chemins]));
          if ("erreur" in r) return refus(r.erreur.message);
          for (const { name } of r.ok.rows as { name: string }[]) stockage.delete(`${compartiment}/${name}`);
          return { data: r.ok.rows, error: null };
        },
      };
    },
  };

  return {
    auth: { getUser: async () => ({ data: { user: compte ? { id: compte.id, email: compte.email } : null }, error: null }) },
    from, rpc, storage,
  };
}

// ───────────────────────────── Personnes, session, données fictives ─────────────────────────────
async function creerCompte(db: Client, prefixe = "bailleur"): Promise<Compte> {
  const id = randomUUID();
  const email = `${prefixe}-${id.slice(0, 8)}@example.com`;
  await db.query(
    "insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}')",
    [id, email]);
  const session = randomUUID();
  await db.query("insert into auth.sessions(id,user_id) values($1,$2)", [session, id]);
  return { id, email, session };
}

export type Espace = { org: string; compte: Compte };
/** Un espace fictif et son responsable. `proprietaire_direct` : le bailleur qui gère seul ; `agence` : un cabinet. */
async function creerEspace(db: Client, type: "proprietaire_direct" | "agence" = "proprietaire_direct", role?: string): Promise<Espace> {
  const org = (await db.query("insert into public.organizations(name,type,status,email_contact) values ($1,$2,'active','contact@example.com') returning id",
    [`AUDIT gestes ${randomUUID().slice(0, 8)}`, type])).rows[0].id as string;
  const compte = await creerCompte(db);
  await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,$3)", [compte.id, org, role ?? (type === "agence" ? "admin_agence" : "proprietaire_direct")]);
  return { org, compte };
}

async function ajouterMembre(db: Client, org: string, role: string): Promise<Compte> {
  const compte = await creerCompte(db, role.replace(/_/g, "-"));
  await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,$3)", [compte.id, org, role]);
  return compte;
}

export type BailFictif = { bien: string; lot: string; locataire: string; bail: string };
export type OptionsBail = { etat?: "actif" | "brouillon" | "preavis" | "termine"; nom?: string; emailLocataire?: string | null; depot?: number };
/**
 * Un bien, un logement, un locataire et un bail, posés directement en base (hors RLS) : 780 € de loyer, 60 € de charges,
 * 780 € de dépôt, effet au 1er janvier 2026. `etat: "brouillon"` laisse le logement disponible ; sinon il est loué.
 */
async function creerBail(db: Client, org: string, options: OptionsBail = {}): Promise<BailFictif> {
  const etat = options.etat ?? "actif";
  const nom = options.nom ?? `Logement ${randomUUID().slice(0, 6)}`;
  const bien = (await db.query("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'appartement','1 rue de l’Audit','75001','Paris') returning id", [org, `Bien ${nom}`])).rows[0].id as string;
  const lot = (await db.query("insert into public.lots(organization_id,bien_id,nom,etat) values($1,$2,$3,$4) returning id", [org, bien, nom, etat === "brouillon" ? "disponible" : "loue"])).rows[0].id as string;
  const locataire = (await db.query("insert into public.persons(organization_id,nom,prenom,email) values($1,'FICTIF','Locataire',$2) returning id",
    [org, options.emailLocataire === undefined ? `locataire-${randomUUID().slice(0, 8)}@example.com` : options.emailLocataire])).rows[0].id as string;
  const bail = (await db.query("insert into public.baux(organization_id,lot_id,type,etat,loyer_hc,charges,depot_garantie,date_debut,jour_echeance,locataire_principal) values($1,$2,'nu',$3,780,60,$4,'2026-01-01',5,$5) returning id",
    [org, lot, etat, options.depot ?? 780, locataire])).rows[0].id as string;
  return { bien, lot, locataire, bail };
}

/** Un PDF minimal mais complet (en-tête et marque de fin), au contenu distinct par texte. */
export const pdfFictif = (texte: string, nom = "piece.pdf") => new File([`%PDF-1.7\n${texte}\n%%EOF\n`], nom, { type: "application/pdf" });
export const empreinteDe = async (fichier: File) => createHash("sha256").update(new Uint8Array(await fichier.arrayBuffer())).digest("hex");

export function formulaire(champs: Record<string, string | File | null | undefined>): FormData {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) if (valeur != null) f.set(cle, valeur);
  return f;
}

/**
 * Ouvre le banc pour un fichier d'essais : connexion, transaction par essai, session de la personne.
 * `agir(compte)` connecte la personne ; `agir(null)` joue un visiteur sans session. `sql` lit et écrit hors RLS
 * (préparation des données et relecture de ce qui est vraiment enregistré), puis rend la main à la personne connectée.
 */
export function ouvrirBanc(etat: EtatBanc) {
  let db: Client;
  let cat: Catalogue;
  let courant: Compte | null = null;
  let stockage: Stockage = new Map();
  let file = { derniere: Promise.resolve() as Promise<unknown> };

  async function endosser() {
    await db.query("select set_config('request.jwt.claims', $1, false)", [courant
      ? JSON.stringify({ sub: courant.id, role: "authenticated", aal: "aal1", session_id: courant.session, email: courant.email })
      : JSON.stringify({ role: "anon" })]);
    await db.query(`set role ${courant ? "authenticated" : "anon"}`);
  }

  beforeAll(async () => {
    db = new Client({ connectionString: URL_BASE });
    await db.connect();
    cat = await lireCatalogue(db);
  });
  beforeEach(async () => {
    await db.query("reset role");
    await db.query("begin");
    courant = null;
    stockage = new Map();
    file = { derniere: Promise.resolve() };
    etat.client = null;
    etat.revalidations = [];
  });
  afterEach(async () => {
    await file.derniere;
    await db.query("rollback");
    await db.query("reset role");
  });
  afterAll(async () => { await db?.end(); });

  /** Hors RLS (rôle propriétaire de la base), sans changer la personne connectée : préparation et relecture. */
  async function horsRls<T>(travail: (db: Client) => Promise<T>): Promise<T> {
    await file.derniere;
    await db.query("reset role");
    await db.query("savepoint hors_rls");
    try {
      const rendu = await travail(db);
      await db.query("release savepoint hors_rls");
      return rendu;
    } catch (e) {
      await db.query("rollback to savepoint hors_rls");
      throw e;
    } finally { if (etat.client) await endosser(); }
  }

  return {
    get stockage() { return stockage; },
    /** Connecte la personne (`null` : visiteur sans session) : les actions jouées ensuite le sont sous son jeton. */
    async agir(compte: Compte | null) {
      courant = compte;
      await endosser();
      etat.client = clientApi(db, cat, compte, stockage, file);
    },
    horsRls,
    sql: <T extends Record<string, unknown> = Record<string, unknown>>(texte: string, params: unknown[] = []) =>
      horsRls(async (c) => (await c.query(texte, params)).rows as T[]),
    /** Sous le jeton de la personne connectée (RLS et gardes actives) : pour préparer un état par une fonction de la base. */
    async sqlSession<T extends Record<string, unknown> = Record<string, unknown>>(texte: string, params: unknown[] = []): Promise<T[]> {
      await file.derniere;
      return (await db.query(texte, params)).rows as T[];
    },
    creerEspace: (type: "proprietaire_direct" | "agence" = "proprietaire_direct", role?: string) => horsRls((c) => creerEspace(c, type, role)),
    creerCompte: (prefixe?: string) => horsRls((c) => creerCompte(c, prefixe)),
    ajouterMembre: (org: string, role: string) => horsRls((c) => ajouterMembre(c, org, role)),
    creerBail: (org: string, options: OptionsBail = {}) => horsRls((c) => creerBail(c, org, options)),
  };
}

// ───────────────────────────── Essais du banc lui-même ─────────────────────────────
// Ce fichier est importé par les autres : ses essais ne s'inscrivent que lorsqu'il est lancé pour lui-même.
const lancePourLuiMeme = (expect.getState().testPath ?? "").replace(/\\/g, "/").endsWith("tests/audit-gestes-argent-banc.test.ts");

if (lancePourLuiMeme) {
  describe("banc : lecture de select(…)", () => {
    it("colonnes, alias, relations imbriquées et indice de clé étrangère", () => {
      expect(lireChamps("id, nom")).toEqual([{ genre: "colonne", alias: "id", colonne: "id" }, { genre: "colonne", alias: "nom", colonne: "nom" }]);
      expect(lireChamps("bien_id:bien_source_id,lot:lots(nom,bien:biens(nom))")).toEqual([
        { genre: "colonne", alias: "bien_id", colonne: "bien_source_id" },
        { genre: "relation", alias: "lot", table: "lots", indice: null, champs: [
          { genre: "colonne", alias: "nom", colonne: "nom" },
          { genre: "relation", alias: "bien", table: "biens", indice: null, champs: [{ genre: "colonne", alias: "nom", colonne: "nom" }] },
        ] },
      ]);
      expect(lireChamps("person:persons!detentions_person_id_fkey(nom,prenom)")).toEqual([
        { genre: "relation", alias: "person", table: "persons", indice: "detentions_person_id_fkey", champs: [{ genre: "colonne", alias: "nom", colonne: "nom" }, { genre: "colonne", alias: "prenom", colonne: "prenom" }] },
      ]);
      expect(() => lireChamps("lots!inner(nom)")).toThrow(/non prise en charge/);
      expect(() => lireChamps("details->>cle")).toThrow(/non prise en charge/);
    });
  });

  describe.skipIf(!URL_BASE)("banc : le client parle à la base comme l'API", () => {
    const etat: EtatBanc = { client: null, revalidations: [] };
    const banc = ouvrirBanc(etat);
    type Client_ = ReturnType<typeof clientApi>;
    const api = () => etat.client as Client_;
    type Requete = { select: (c?: string, o?: object) => Requete; eq: (c: string, v: unknown) => Requete; is: (c: string, v: unknown) => Requete; in: (c: string, v: unknown[]) => Requete; order: (c: string, o?: object) => Requete; limit: (n: number) => Requete; insert: (v: unknown) => Requete; update: (v: unknown) => Requete; delete: () => Requete; or: () => Requete; single: () => Promise<ReponseApi>; maybeSingle: () => Promise<ReponseApi> } & PromiseLike<ReponseApi>;
    const table = (nom: string) => api().from(nom) as unknown as Requete;

    async function deuxEspaces() {
      const a = await banc.creerEspace();
      const b = await banc.creerEspace();
      const bien = async (org: string, nom: string) => {
        const id = (await banc.sql<{ id: string }>("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'appartement','1 rue du Banc','75001','Paris') returning id", [org, nom]))[0].id;
        const lot = (await banc.sql<{ id: string }>("insert into public.lots(organization_id,bien_id,nom) values($1,$2,$3) returning id", [org, id, `Lot de ${nom}`]))[0].id;
        return { id, lot };
      };
      return { a, b, bienA: await bien(a.org, "Bien A"), bienB: await bien(b.org, "Bien B") };
    }

    it("la RLS s'applique : on lit son espace, pas celui du voisin ; sans session on ne lit rien", async () => {
      const { a, bienA, bienB } = await deuxEspaces();
      await banc.agir(a.compte);
      expect((await table("biens").select("id,nom").in("id", [bienA.id, bienB.id])).data).toEqual([{ id: bienA.id, nom: "Bien A" }]);
      expect(await table("biens").select("id").eq("id", bienB.id).maybeSingle()).toEqual({ data: null, error: null });
      expect((await table("biens").select("id").eq("id", bienB.id).single()).error?.code).toBe("PGRST116");
      await banc.agir(null);
      const anonyme = await table("biens").select("id").eq("id", bienA.id);
      expect(anonyme.data ?? []).toEqual([]);
    });

    it("lecture imbriquée : un objet vers le parent, une liste vers les enfants, types de l'API", async () => {
      const { a, bienA } = await deuxEspaces();
      await banc.agir(a.compte);
      // Deux clés étrangères relient `lots` à `biens` (la simple et celle « même espace ») : sans indice, PostgREST refuse.
      expect((await table("lots").select("nom, bien:biens(nom)").eq("id", bienA.lot).single()).error?.code).toBe("PGRST201");
      const lot = await table("lots").select("nom, bien:biens!lots_bien_id_fkey(nom, postal_code)").eq("id", bienA.lot).single();
      expect(lot).toEqual({ data: { nom: "Lot de Bien A", bien: { nom: "Bien A", postal_code: "75001" } }, error: null });
      const bien = await table("biens").select("nom, lots!lots_bien_id_fkey(nom)").eq("id", bienA.id).single();
      expect(bien.data).toEqual({ nom: "Bien A", lots: [{ nom: "Lot de Bien A" }] });
      const compte = await table("biens").select("id", { count: "exact", head: true }).eq("organization_id", a.org);
      expect(compte).toEqual({ data: null, error: null, count: 1 });
    });

    it("une erreur de la base est rendue, pas levée, et n'abandonne pas la suite de l'essai", async () => {
      const { a, b, bienA } = await deuxEspaces();
      await banc.agir(a.compte);
      const refuse = await table("biens").insert({ organization_id: b.org, nom: "Chez le voisin", type: "appartement", address_line1: "1 rue", postal_code: "75001", city: "Paris" });
      expect(refuse.error?.code).toBe("42501");
      expect((await table("biens").select("nom").eq("id", bienA.id).single()).data).toEqual({ nom: "Bien A" });
      expect((await api().rpc("fonction_qui_n_existe_pas")).error?.code).toBe("PGRST202");
      expect(() => table("biens").select("id").or()).toThrow(/non simulée/);
    });

    it("écritures : sans .select() rien n'est relu ; une modification sans filtre est refusée ; les appels simultanés passent", async () => {
      const { a, bienA } = await deuxEspaces();
      await banc.agir(a.compte);
      expect(await table("biens").update({ nom: "Bien A renommé" }).eq("id", bienA.id)).toEqual({ data: null, error: null, count: null });
      expect((await table("biens").update({ nom: "Bien A bis" }).eq("id", bienA.id).select("id,nom").maybeSingle()).data).toEqual({ id: bienA.id, nom: "Bien A bis" });
      expect((await table("biens").update({ nom: "Tout" })).error?.code).toBe("21000");
      const ensemble = await Promise.all([table("biens").select("nom").eq("id", bienA.id).single(), table("lots").select("nom").eq("id", bienA.lot).single(), api().rpc("is_super_admin")]);
      expect(ensemble.map((r) => r.data)).toEqual([{ nom: "Bien A bis" }, { nom: "Lot de Bien A" }, false]);
      expect((await banc.sql("select nom from public.biens where id=$1", [bienA.id]))[0].nom).toBe("Bien A bis");
    });

    it("stockage : le dépôt suit la politique du compartiment (son espace seulement), les octets se relisent", async () => {
      const { a, b } = await deuxEspaces();
      await banc.agir(a.compte);
      const octets = new Uint8Array(await pdfFictif("banc").arrayBuffer());
      const chezSoi = `${a.org}/${randomUUID()}.pdf`;
      expect((await api().storage.from("documents").upload(chezSoi, octets, { contentType: "application/pdf" })).error).toBeNull();
      expect((await api().storage.from("documents").upload(`${b.org}/${randomUUID()}.pdf`, octets, { contentType: "application/pdf" })).error?.message).toMatch(/row-level security/);
      expect((await api().storage.from("documents").upload(`${a.org}/${randomUUID()}.exe`, octets, { contentType: "application/x-msdownload" })).error?.message).toMatch(/not supported/);
      expect(await banc.sql("select count(*)::int as n from storage.objects where name=$1", [chezSoi])).toEqual([{ n: 1 }]);
    });
  });
}
