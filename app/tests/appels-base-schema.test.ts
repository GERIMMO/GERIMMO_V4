/**
 * Audit du 30/11/2026 — chaque appel de l'application à la base vise un objet qui existe.
 *
 * Le client Supabase n'est pas typé par le schéma : `supabase.rpc("nom", { p_x: … })` et
 * `supabase.from("table").select("colonnes")` sont des chaînes que le compilateur ne vérifie pas. Une faute de frappe
 * dans un nom de fonction, de paramètre, de table ou de colonne ne se voit qu'au clic : « Could not find the function »,
 * « column … does not exist ». Ce test lit tout `src/` par son arbre syntaxique et compare chaque appel au schéma réel
 * de la base de test (celle que `e2e/local/preparer-ci.mjs` construit avec toutes les migrations) :
 *
 *  — chaque fonction appelée par `rpc` existe, reçoit des paramètres qu'elle connaît et tous ceux qu'elle exige ;
 *  — chaque table ou vue visée par `from` existe, ainsi que chaque colonne lue (`select`, relations comprises), écrite
 *    (`insert`, `update`, `upsert`) ou filtrée (`eq`, `in`, `order`…) ;
 *  — un appel fait avec la session d'un utilisateur vise une fonction que les comptes connectés peuvent exécuter et des
 *    colonnes qu'ils peuvent lire ou écrire (droits de la base, table par table et colonne par colonne).
 *
 * Limites, dites pour ne pas surestimer ce contrôle : un nom ou une sélection construits à l'exécution ne sont pas
 * vérifiés ; un client reçu en paramètre n'est pas classé (session ou service) et échappe donc au contrôle des droits ;
 * les politiques de ligne (RLS) et le comportement des fonctions ne sont pas examinés ici.
 *
 * Nécessite SUPABASE_DB_URL. Lecture seule : rien n'est écrit en base.
 */
import { Client } from "pg";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { arbre, fichiersSources } from "./analyse-ast";
import { verifierBaseDeTest } from "./garde-base";

const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

type Origine = "session" | "service" | "parametre" | "inconnu";
type Cles = { cles: string[]; complet: boolean; inconnu?: boolean };
type AppelRpc = { ou: string; nom: string | undefined; schema: string; origine: Origine } & Cles;
type Etape = { m: string; texte?: string; dynamique?: boolean; col?: string; ignoreDoublons?: boolean } & Partial<Cles>;
type AppelFrom = { ou: string; table: string | undefined; schema: string; origine: Origine; etapes: Etape[] };
type Appels = { rpc: AppelRpc[]; from: AppelFrom[] };

const FILTRES = ["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in", "contains", "containedBy", "overlaps", "order", "filter", "not", "textSearch", "rangeGt", "rangeLt"];
const AUTRES_FROM = /^(Array|Buffer|Object|Uint8Array|Set|Map|Readable|String|Date)$/;

const sansEnveloppe = (n: ts.Expression): ts.Expression => {
  let e = n;
  while (ts.isAsExpression(e) || ts.isParenthesizedExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e) || ts.isAwaitExpression(e)) e = e.expression;
  return e;
};

function texteDe(noeud: ts.Expression | undefined, constantes: Map<string, string>): string | undefined {
  if (!noeud) return undefined;
  const n = sansEnveloppe(noeud);
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isIdentifier(n)) return constantes.get(n.text);
  // Une sélection assemblée à partir de constantes du même fichier se lit encore : `id, ${COLONNES}` ou "a" + SUITE.
  if (ts.isTemplateExpression(n)) {
    let texte = n.head.text;
    for (const morceau of n.templateSpans) {
      const valeur = texteDe(morceau.expression, constantes);
      if (valeur === undefined) return undefined;
      texte += valeur + morceau.literal.text;
    }
    return texte;
  }
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const gauche = texteDe(n.left, constantes), droite = texteDe(n.right, constantes);
    return gauche !== undefined && droite !== undefined ? gauche + droite : undefined;
  }
  return undefined;
}

function clesObjet(noeud: ts.Expression | undefined): Cles {
  if (!noeud) return { cles: [], complet: true };
  const n = sansEnveloppe(noeud);
  if (ts.isArrayLiteralExpression(n)) {
    const tous = n.elements.map((e) => clesObjet(e));
    return { cles: [...new Set(tous.flatMap((t) => t.cles))], complet: tous.every((t) => t.complet), inconnu: tous.some((t) => t.inconnu) };
  }
  if (!ts.isObjectLiteralExpression(n)) return { cles: [], complet: false, inconnu: true };
  const cles: string[] = [];
  let complet = true;
  for (const p of n.properties) {
    if ((ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) cles.push(p.name.text);
    else complet = false;
  }
  return { cles, complet };
}

/** D'où vient le client qui porte l'appel : la session de l'utilisateur, la clé de service, un paramètre, ou inconnu. */
function origineClient(expr: ts.Expression, source: ts.SourceFile): Origine {
  let e = sansEnveloppe(expr);
  while (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === "schema") e = sansEnveloppe(e.expression.expression);
  const texte = e.getText(source);
  if (/clientDeService\(/.test(texte)) return "service";
  if (/createClient\(/.test(texte)) return "session";
  if (ts.isPropertyAccessExpression(e)) return /service/i.test(e.name.text) ? "service" : e.name.text === "supabase" ? "session" : "inconnu";
  if (!ts.isIdentifier(e)) return "inconnu";
  const nom = e.text;
  const classer = (decl: ts.VariableDeclaration): Origine | undefined => {
    const init = decl.initializer ? sansEnveloppe(decl.initializer) : undefined;
    const texteInit = init?.getText(source) ?? "";
    if (ts.isIdentifier(decl.name) && decl.name.text === nom) {
      if (/clientDeService\(/.test(texteInit)) return "service";
      if (/createClient\(/.test(texteInit)) return "session";
      return "inconnu";
    }
    if (ts.isObjectBindingPattern(decl.name)) {
      for (const el of decl.name.elements) {
        if (!ts.isIdentifier(el.name) || el.name.text !== nom) continue;
        const prop = el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName.text : nom;
        if (/service/i.test(prop)) return "service";
        // « const { supabase } = await verifierGerant(orgId) » : la garde rend le client de la session. Un simple
        // « const { db } = options » ne dit rien de l'origine.
        if (prop === "supabase" && init && ts.isCallExpression(init)) return "session";
        return "inconnu";
      }
    }
    return undefined;
  };
  let portee: ts.Node | undefined = e.parent;
  while (portee) {
    if (ts.isFunctionLike(portee) || ts.isSourceFile(portee)) {
      if (ts.isFunctionLike(portee) && portee.parameters.some((p) => ts.isIdentifier(p.name) && p.name.text === nom)) return "parametre";
      let trouve: Origine | undefined;
      const limite = portee;
      const chercher = (n: ts.Node) => {
        if (trouve) return;
        if (n !== limite && ts.isFunctionLike(n) && !(e.pos >= n.pos && e.end <= n.end)) return;
        if (ts.isVariableDeclaration(n) && n.pos < e.pos) trouve = classer(n) ?? trouve;
        ts.forEachChild(n, chercher);
      };
      chercher(limite);
      if (trouve) return trouve;
    }
    portee = portee.parent;
  }
  return "inconnu";
}

/** Tous les appels `rpc` et `from` d'une liste de fichiers. */
function releverAppels(sources: ts.SourceFile[]): Appels {
  const appels: Appels = { rpc: [], from: [] };
  for (const source of sources) {
    const constantes = new Map<string, string>();
    const collecter = (n: ts.Node) => {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && ts.isVariableDeclarationList(n.parent) && n.parent.flags & ts.NodeFlags.Const) {
        const valeur = texteDe(n.initializer, constantes);
        if (valeur !== undefined) constantes.set(n.name.text, valeur);
      }
      ts.forEachChild(n, collecter);
    };
    collecter(source);
    const ou = (n: ts.Node) => `${source.fileName}:${source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1}`;
    const schemaDe = (expr: ts.Expression): string => {
      let e: ts.Expression = expr;
      for (;;) {
        e = sansEnveloppe(e);
        if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
          if (e.expression.name.text === "schema") return texteDe(e.arguments[0], constantes) ?? "?";
          e = e.expression.expression;
        } else if (ts.isPropertyAccessExpression(e)) e = e.expression;
        else return "public";
      }
    };
    /** Les étapes chaînées après un appel : `.select(…).eq(…)…`. */
    const chaineDe = (depart: ts.Node): Etape[] => {
      const etapes: Etape[] = [];
      let courant: ts.Node = depart;
      while (ts.isPropertyAccessExpression(courant.parent) && courant.parent.expression === courant && ts.isCallExpression(courant.parent.parent)) {
        const m = courant.parent.name.text;
        const appel: ts.CallExpression = courant.parent.parent;
        const args = appel.arguments;
        if (m === "select") etapes.push({ m, texte: args.length ? texteDe(args[0], constantes) : "*", dynamique: args.length > 0 && texteDe(args[0], constantes) === undefined });
        else if (["insert", "update", "upsert", "match"].includes(m)) etapes.push({ m, ...clesObjet(args[0]), ignoreDoublons: /ignoreDuplicates\s*:\s*true/.test(args[1]?.getText(source) ?? "") });
        else if (FILTRES.includes(m)) etapes.push({ m, col: texteDe(args[0], constantes), dynamique: texteDe(args[0], constantes) === undefined });
        else etapes.push({ m });
        courant = appel;
      }
      return etapes;
    };
    // Petites aides locales qui reçoivent le nom en paramètre : `const lire = (table: string) => db.from(table)…` ou
    // `appeler(nom, args)`. Le nom se lit alors à chaque appel de l'aide, pas dans son corps.
    const aides = new Map<string, { genre: "rpc" | "from"; rang: number; interne: ts.CallExpression }>();
    const internes = new Set<ts.Node>();
    const collecterAides = (n: ts.Node) => {
      let nom: string | undefined;
      let fonction: ts.FunctionLikeDeclaration | undefined;
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
        const i = sansEnveloppe(n.initializer);
        if (ts.isArrowFunction(i) || ts.isFunctionExpression(i)) [nom, fonction] = [n.name.text, i];
      } else if (ts.isFunctionDeclaration(n) && n.name) [nom, fonction] = [n.name.text, n];
      if (nom && fonction?.body) {
        const parametres = fonction.parameters.map((p) => (ts.isIdentifier(p.name) ? p.name.text : ""));
        const nomAide = nom;
        const chercher = (m: ts.Node) => {
          if (m !== fonction!.body && ts.isFunctionLike(m)) return;
          if (ts.isCallExpression(m) && ts.isPropertyAccessExpression(m.expression) && ["rpc", "from"].includes(m.expression.name.text) && m.arguments[0] && ts.isIdentifier(m.arguments[0])) {
            const rang = parametres.indexOf(m.arguments[0].text);
            if (rang >= 0 && !aides.has(nomAide)) {
              aides.set(nomAide, { genre: m.expression.name.text as "rpc" | "from", rang, interne: m });
              internes.add(m);
            }
          }
          ts.forEachChild(m, chercher);
        };
        chercher(fonction.body);
      }
      ts.forEachChild(n, collecterAides);
    };
    collecterAides(source);
    const visiter = (n: ts.Node) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && aides.has(n.expression.text)) {
        const aide = aides.get(n.expression.text)!;
        const cible = (aide.interne.expression as ts.PropertyAccessExpression).expression;
        const valeur = texteDe(n.arguments[aide.rang], constantes);
        if (aide.genre === "rpc") appels.rpc.push({ ou: ou(n), nom: valeur, schema: schemaDe(cible), origine: origineClient(cible, source), cles: [], complet: false, inconnu: true });
        else appels.from.push({ ou: ou(n), table: valeur, schema: schemaDe(cible), origine: origineClient(cible, source), etapes: [...chaineDe(aide.interne), ...chaineDe(n)] });
      } else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && !internes.has(n)) {
        const methode = n.expression.name.text;
        const cible = n.expression.expression;
        if (methode === "rpc") {
          appels.rpc.push({ ou: ou(n), nom: texteDe(n.arguments[0], constantes), schema: schemaDe(cible), origine: origineClient(cible, source), ...clesObjet(n.arguments[1]) });
        } else if (methode === "from" && n.arguments.length === 1) {
          const stockage = ts.isPropertyAccessExpression(cible) && cible.name.text === "storage";
          if (!stockage && !AUTRES_FROM.test(cible.getText(source))) {
            appels.from.push({ ou: ou(n), table: texteDe(n.arguments[0], constantes), schema: schemaDe(cible), origine: origineClient(cible, source), etapes: chaineDe(n) });
          }
        }
      }
      ts.forEachChild(n, visiter);
    };
    visiter(source);
  }
  return appels;
}

type Surcharge = { entrees: string[]; requis: string[]; auth: boolean; service: boolean };
type Schema = {
  fonctions: Map<string, Surcharge[]>;
  relations: Map<string, { genre: string; cols: Set<string> }>;
  cles: { schema: string; rel: string; contrainte: string; cible: string; cols: string[] }[];
  droitsTables: Map<string, { sel: boolean; ins: boolean; upd: boolean; del: boolean }>;
  droitsColonnes: Map<string, { sel: boolean; ins: boolean; upd: boolean }>;
};

async function lireSchema(db: Client): Promise<Schema> {
  const fonctions = new Map<string, Surcharge[]>();
  const lignes = await db.query<{ schema: string; nom: string; pronargs: number; pronargdefaults: number; proargnames: string[] | null; modes: string[] | null; auth: boolean; service: boolean }>(`
    select n.nspname as schema, p.proname as nom, p.pronargs::int, p.pronargdefaults::int, p.proargnames, p.proargmodes::text[] as modes,
           has_function_privilege('authenticated', p.oid, 'execute') as auth, has_function_privilege('service_role', p.oid, 'execute') as service
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname not in ('pg_catalog', 'information_schema') and p.prokind = 'f'`);
  for (const f of lignes.rows) {
    const noms = f.proargnames ?? [];
    const modes = f.modes ?? noms.slice(0, f.pronargs).map(() => "i");
    const entrees: string[] = [];
    noms.forEach((nom, i) => {
      if (["i", "b", "v"].includes(modes[i] ?? "i") && entrees.length < f.pronargs) entrees.push(nom);
    });
    const cle = `${f.schema}.${f.nom}`;
    fonctions.set(cle, [...(fonctions.get(cle) ?? []), { entrees, requis: entrees.slice(0, Math.max(0, entrees.length - f.pronargdefaults)), auth: f.auth, service: f.service }]);
  }
  const relations = new Map<string, { genre: string; cols: Set<string> }>();
  const droitsTables: Schema["droitsTables"] = new Map();
  const droitsColonnes: Schema["droitsColonnes"] = new Map();
  const colonnes = await db.query<{ schema: string; rel: string; genre: string; col: string; sel: boolean; ins: boolean; upd: boolean; tsel: boolean; tins: boolean; tupd: boolean; tdel: boolean }>(`
    select n.nspname as schema, c.relname as rel, c.relkind::text as genre, a.attname as col,
      has_column_privilege('authenticated', c.oid, a.attnum, 'select') as sel, has_column_privilege('authenticated', c.oid, a.attnum, 'insert') as ins,
      has_column_privilege('authenticated', c.oid, a.attnum, 'update') as upd,
      has_table_privilege('authenticated', c.oid, 'select') as tsel, has_table_privilege('authenticated', c.oid, 'insert') as tins,
      has_table_privilege('authenticated', c.oid, 'update') as tupd, has_table_privilege('authenticated', c.oid, 'delete') as tdel
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where c.relkind in ('r', 'v', 'm', 'p', 'f') and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')`);
  for (const c of colonnes.rows) {
    const cle = `${c.schema}.${c.rel}`;
    if (!relations.has(cle)) relations.set(cle, { genre: c.genre, cols: new Set() });
    relations.get(cle)!.cols.add(c.col);
    droitsTables.set(cle, { sel: c.tsel, ins: c.tins, upd: c.tupd, del: c.tdel });
    droitsColonnes.set(`${cle}.${c.col}`, { sel: c.sel, ins: c.ins, upd: c.upd });
  }
  const cles = await db.query<Schema["cles"][number]>(`
    select n.nspname as schema, c.relname as rel, k.conname as contrainte, f.relname as cible,
      (select array_agg(a.attname::text order by x.ord) from unnest(k.conkey) with ordinality x(num, ord)
         join pg_attribute a on a.attrelid = k.conrelid and a.attnum = x.num) as cols
    from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace
    join pg_class f on f.oid = k.confrelid where k.contype = 'f'`);
  return { fonctions, relations, cles: cles.rows, droitsTables, droitsColonnes };
}

/** Les éléments de premier niveau d'une sélection PostgREST (les virgules entre parenthèses ne coupent pas). */
function decouper(texte: string): string[] {
  const parts: string[] = [];
  let niveau = 0;
  let courant = "";
  for (const ch of texte) {
    if (ch === "(") niveau++;
    if (ch === ")") niveau--;
    if (ch === "," && niveau === 0) {
      parts.push(courant);
      courant = "";
    } else courant += ch;
  }
  if (courant.trim()) parts.push(courant);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Les colonnes d'une sélection, relation par relation ; `inconnues` reçoit les relations que le schéma ne résout pas. */
function colonnesSelection(texte: string, schema: string, rel: string, s: Schema, inconnues: string[], chemin = ""): [string, string][] {
  if (!s.relations.has(`${schema}.${rel}`)) return [];
  const sortie: [string, string][] = [];
  for (const element of decouper(texte)) {
    const ouverture = element.indexOf("(");
    if (ouverture >= 0 && element.endsWith(")")) {
      let tete = element.slice(0, ouverture).trim();
      if (/\.(sum|avg|min|max|count)$/.test(tete) || tete === "count") continue;
      if (tete.includes(":")) tete = tete.slice(tete.indexOf(":") + 1);
      const nomRel = tete.split("!")[0];
      const cible = s.relations.has(`${schema}.${nomRel}`)
        ? nomRel
        : s.cles.find((k) => k.schema === schema && k.rel === rel && (k.contrainte === nomRel || (k.cols.length === 1 && k.cols[0] === nomRel)))?.cible;
      if (!cible) inconnues.push(`${rel}${chemin} → ${nomRel}(…)`);
      else sortie.push(...colonnesSelection(element.slice(ouverture + 1, -1), schema, cible, s, inconnues, `${chemin}.${nomRel}`));
      continue;
    }
    let col = element;
    if (col === "*") {
      sortie.push([rel, "*"]);
      continue;
    }
    if (col.includes(":") && (!col.includes("::") || col.indexOf(":") < col.indexOf("::"))) col = col.slice(col.indexOf(":") + 1);
    col = col.split("::")[0].split("->")[0].trim().replace(/\.(sum|avg|min|max|count)\(\)$/, "");
    if (col && col !== "count()") sortie.push([rel, col]);
  }
  return sortie;
}

type Constats = { existence: string[]; droits: string[]; verifies: { rpc: number; from: number; colonnes: number }; nonVerifies: string[] };

function comparer(appels: Appels, s: Schema, routees: Set<string>): Constats {
  const existence: string[] = [];
  const droits: string[] = [];
  const verifies = { rpc: 0, from: 0, colonnes: 0 };
  const nonVerifies: string[] = [];
  for (const a of appels.rpc) {
    if (a.nom === undefined) nonVerifies.push(`${a.ou} — nom de fonction construit à l'exécution`);
    if (a.nom === undefined || routees.has(a.nom)) continue;
    verifies.rpc++;
    const surcharges = s.fonctions.get(`${a.schema}.${a.nom}`);
    if (!surcharges) {
      existence.push(`${a.ou} — fonction absente : ${a.schema}.${a.nom}`);
      continue;
    }
    if (!a.inconnu && !surcharges.some((f) => a.cles.every((k) => f.entrees.includes(k)) && (!a.complet || f.requis.every((k) => a.cles.includes(k))))) {
      const f = surcharges[0];
      existence.push(`${a.ou} — paramètres de ${a.nom} : reçus (${a.cles.join(", ")}), attendus (${f.entrees.join(", ")}) ; inconnus [${a.cles.filter((k) => !f.entrees.includes(k)).join(", ")}], manquants [${a.complet ? f.requis.filter((k) => !a.cles.includes(k)).join(", ") : "?"}]`);
    }
    if (a.origine === "session" && !surcharges.some((f) => f.auth)) droits.push(`${a.ou} — ${a.nom} est appelée avec la session d'un utilisateur, mais fermée aux comptes connectés`);
    if (a.origine === "service" && !surcharges.some((f) => f.service)) droits.push(`${a.ou} — ${a.nom} est appelée avec la clé de service, mais fermée à ce rôle`);
  }
  for (const a of appels.from) {
    if (a.table === undefined) {
      nonVerifies.push(`${a.ou} — nom de table construit à l'exécution`);
      continue;
    }
    verifies.from++;
    const cleTable = `${a.schema}.${a.table}`;
    const table = s.relations.get(cleTable);
    if (!table) {
      existence.push(`${a.ou} — table absente : ${cleTable}`);
      continue;
    }
    const session = a.origine === "session";
    const droitsTable = s.droitsTables.get(cleTable);
    if (session && a.etapes.some((e) => e.m === "delete") && !droitsTable?.del) droits.push(`${a.ou} — suppression dans ${a.table} interdite aux comptes connectés`);
    for (const e of a.etapes) {
      if (e.m === "select") {
        if (e.dynamique) {
          nonVerifies.push(`${a.ou} — sélection de ${a.table} construite à l'exécution`);
          continue;
        }
        const inconnues: string[] = [];
        for (const [rel, col] of colonnesSelection(e.texte ?? "*", a.schema, a.table, s, inconnues)) {
          if (col === "*") {
            if (session && !s.droitsTables.get(`${a.schema}.${rel}`)?.sel) droits.push(`${a.ou} — lecture « * » de ${rel} sans droit sur toutes ses colonnes pour les comptes connectés`);
            continue;
          }
          verifies.colonnes++;
          if (!s.relations.get(`${a.schema}.${rel}`)?.cols.has(col)) existence.push(`${a.ou} — colonne absente : ${rel}.${col} (select)`);
          else if (session && !s.droitsColonnes.get(`${a.schema}.${rel}.${col}`)?.sel) droits.push(`${a.ou} — colonne ${rel}.${col} illisible pour les comptes connectés`);
        }
        for (const r of inconnues) existence.push(`${a.ou} — relation inconnue : ${r}`);
      } else if (["insert", "update", "upsert", "match"].includes(e.m)) {
        for (const k of e.cles ?? []) {
          verifies.colonnes++;
          if (!table.cols.has(k)) {
            existence.push(`${a.ou} — colonne absente : ${a.table}.${k} (${e.m})`);
            continue;
          }
          if (!session || e.m === "match") continue;
          const d = s.droitsColonnes.get(`${cleTable}.${k}`);
          if (e.m !== "update" && !d?.ins) droits.push(`${a.ou} — colonne ${a.table}.${k} non insérable par les comptes connectés (${e.m})`);
          if ((e.m === "update" || (e.m === "upsert" && !e.ignoreDoublons)) && !d?.upd) droits.push(`${a.ou} — colonne ${a.table}.${k} non modifiable par les comptes connectés (${e.m})`);
        }
      } else if (e.col !== undefined && !e.col.includes(".")) {
        const col = e.col.split("->")[0].trim();
        verifies.colonnes++;
        if (!table.cols.has(col)) existence.push(`${a.ou} — colonne absente : ${a.table}.${col} (${e.m})`);
        else if (session && !s.droitsColonnes.get(`${cleTable}.${col}`)?.sel) droits.push(`${a.ou} — filtre sur ${a.table}.${col}, illisible pour les comptes connectés (${e.m})`);
      }
    }
  }
  return { existence, droits, verifies, nonVerifies };
}

/**
 * Les noms que `src/lib/stripe-file.ts` détourne vers `stripe_evenement_appliquer` (p_action) : ce ne sont pas des
 * fonctions de la base, et le test le lit dans le fichier lui-même plutôt que de les tenir pour acquis.
 */
function nomsRoutesParLaFileStripe(): Set<string> {
  const texte = arbre("src/lib/stripe-file.ts").text;
  const liste = /\[((?:\s*"[a-z_]+"\s*,?)+)\]\s*\.includes\(nom\)/.exec(texte);
  if (!liste || !texte.includes('cible.rpc("stripe_evenement_appliquer"')) return new Set();
  return new Set([...liste[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]));
}

describe.skipIf(!url)("Appels à la base : fonctions, paramètres, tables, colonnes et droits (schéma réel)", () => {
  let db: Client;
  let schema: Schema;
  let constats: Constats;
  beforeAll(async () => {
    db = new Client({ connectionString: url });
    await db.connect();
    schema = await lireSchema(db);
    constats = comparer(releverAppels(fichiersSources("src").map((f) => arbre(f))), schema, nomsRoutesParLaFileStripe());
  }, 120_000);
  afterAll(async () => {
    await db.end();
  });

  it("le relevé couvre bien l'application : des centaines d'appels et des milliers de colonnes sont comparés", () => {
    expect(constats.verifies.rpc).toBeGreaterThan(500);
    expect(constats.verifies.from).toBeGreaterThan(800);
    expect(constats.verifies.colonnes).toBeGreaterThan(5000);
  });

  // Limite dite en tête : ce qui est construit à l'exécution n'est pas comparé. Le plafond garde ce reste marginal ; s'il
  // est atteint, préférer des noms littéraux (ou des constantes du même fichier), que ce test sait lire.
  it("les appels construits à l'exécution, que ce test ne peut pas comparer, restent une petite minorité", () => {
    expect(constats.nonVerifies.length).toBeLessThan(40);
  });

  it("chaque fonction, paramètre, table, relation et colonne nommés dans src/ existe dans la base", () => {
    expect(constats.existence).toEqual([]);
  });

  it("un appel fait avec la session d'un utilisateur vise une fonction et des colonnes ouvertes aux comptes connectés", () => {
    expect(constats.droits).toEqual([]);
  });

  it("les noms détournés par la file Stripe sont lus dans stripe-file.ts, et ceux qui restent des fonctions existent", () => {
    const routees = nomsRoutesParLaFileStripe();
    expect([...routees].sort()).toEqual(["abonnement_appliquer", "abonnement_defaut_a_regulariser", "abonnement_details", "abonnement_facture_payee", "abonnement_regulariser_facture"]);
    expect(schema.fonctions.has("public.stripe_evenement_appliquer")).toBe(true);
  });

  it("le contrôle voit les fautes : fonction, paramètre, table, relation, colonne et droit erronés sont tous signalés", () => {
    const faux = ts.createSourceFile("essai.ts", `
      declare const supabase: any; declare function clientDeService(): any;
      const COLONNES = "id, etat, pas_la";
      export async function essai(orgId: string) {
        const { supabase: session } = await verifierGerant(orgId);
        const service = clientDeService();
        await supabase.rpc("fonction_inexistante", {});
        await supabase.rpc("enregistrer_convention_jours_lmnp", { p_personne: 1, p_conventionx: 2 });
        await supabase.rpc("enregistrer_convention_jours_lmnp", { p_personne: 1 });
        await supabase.rpc("enregistrer_convention_jours_lmnp", { p_personne: 1, p_convention: "annee_360" });
        await supabase.from("baux").select("id, colonne_inexistante, lots(nom, truc), inconnue(id)");
        await supabase.from("table_inexistante").select("*");
        await supabase.from("baux").update({ pas_une_colonne: 1 }).eq("autre_fausse", 1).order("encore_fausse");
        await supabase.from("baux").select(COLONNES).eq("id", 1);
        await supabase.from("baux").select("id, alias:etat, loyer_hc::text, lot:lots!inner(id, bien:biens(id, faux_champ))").in("etat", ["actif"]);
        await session.rpc("fermer_fonctions_a_anon");
        await session.from("lmnp_conventions_jours").insert({ convention: "annee_360" });
        await session.from("lmnp_conventions_jours").upsert({ convention: "annee_360" }, { ignoreDuplicates: true });
        await session.from("lmnp_conventions_jours").select("id, convention");
        await service.from("lmnp_conventions_jours").insert({ convention: "annee_360" });
        await supabase.storage.from("documents").upload("x", "y");
        Array.from([1, 2]);
        const lire = (table: string) => supabase.from(table).select("*").eq("organization_id", orgId);
        await lire("baux"); await lire("table_par_aide").order("id");
        const appeler = (nom: string, args?: object) => supabase.rpc(nom, args);
        await appeler("fonction_par_aide", {}); await appeler("fermer_fonctions_a_anon");
      }`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const { existence, droits } = comparer(releverAppels([faux]), schema, new Set());
    const lignes = (liste: string[]) => liste.map((l) => l.replace(/^essai\.ts:\d+ — /, ""));
    expect(lignes(existence)).toEqual([
      "fonction absente : public.fonction_inexistante",
      "paramètres de enregistrer_convention_jours_lmnp : reçus (p_personne, p_conventionx), attendus (p_personne, p_convention) ; inconnus [p_conventionx], manquants [p_convention]",
      "paramètres de enregistrer_convention_jours_lmnp : reçus (p_personne), attendus (p_personne, p_convention) ; inconnus [], manquants [p_convention]",
      "fonction absente : public.fonction_par_aide",
      "colonne absente : baux.colonne_inexistante (select)",
      "colonne absente : lots.truc (select)",
      "relation inconnue : baux → inconnue(…)",
      "table absente : public.table_inexistante",
      "colonne absente : baux.pas_une_colonne (update)",
      "colonne absente : baux.autre_fausse (eq)",
      "colonne absente : baux.encore_fausse (order)",
      "colonne absente : baux.pas_la (select)",
      "colonne absente : biens.faux_champ (select)",
      "table absente : public.table_par_aide",
    ]);
    // Droits : une fonction d'entretien fermée aux comptes, et une table que la session lit sans pouvoir y écrire.
    expect(lignes(droits)).toEqual([
      "fermer_fonctions_a_anon est appelée avec la session d'un utilisateur, mais fermée aux comptes connectés",
      "colonne lmnp_conventions_jours.convention non insérable par les comptes connectés (insert)",
      "colonne lmnp_conventions_jours.convention non insérable par les comptes connectés (upsert)",
    ]);
  });
});
