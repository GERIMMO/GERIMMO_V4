// Exécution manuelle uniquement. L'inventaire ne sélectionne que les identifiants
// et les libellés nécessaires. Le mode d'application exige le SHA du plan relu.
import { createHash } from "node:crypto";
import { open, readFile, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const bienTest = ["AUDIT", "TEST", "TEST AUDIT CLAUDE"];
const numeroIncident = ["0004", "INC-2026-0004"];
const titres = ["TEST AUDIT CLAUDE"];
const candidats = {
  biens: { filtre: "nom = any($2::text[])", valeur: bienTest, libelle: "nom" },
  incidents: { filtre: "numero = any($2::text[])", valeur: numeroIncident, libelle: "numero" },
  persons: {
    filtre: "prenom = 'Lucie' and nom = any($2::text[])",
    valeur: ["TESTCLAUDE"],
    libelle: "concat(prenom, ' ', nom)",
  },
  alerts: { filtre: "type = 'manuelle' and titre = any($2::text[])", valeur: titres, libelle: "titre" },
};

const nomSql = (nom) => '"' + nom.replaceAll('"', '""') + '"';
const tableSql = (schema, table) => nomSql(schema) + "." + nomSql(table);
const liste = (lignes) => lignes.map(({ id }) => id).sort();
const somme = (texte) => createHash("sha256").update(texte).digest("hex");
const formatEmpreinte = /^[0-9a-f]{64}$/;
const parametres = process.argv.slice(2);
const projet = resolve(fileURLToPath(new URL("../../", import.meta.url)));

class Refus extends Error {}

function exiger(condition, message) {
  if (!condition) throw new Refus(message);
}

function verifierId(id) {
  exiger(typeof id === "string" && uuid.test(id), "Chaque identifiant doit être un UUID exact.");
  return id;
}

function validerPerimetre(configuration) {
  exiger(configuration && typeof configuration === "object", "Périmètre JSON attendu.");
  const organisation = verifierId(configuration.organisation);
  const selection = configuration.selection ?? {};
  exiger(
    typeof selection === "object" && !Array.isArray(selection) &&
      Object.keys(selection).every((table) => Object.hasOwn(candidats, table)),
    "Sélectionnez uniquement les biens, l’incident, la personne ou le rappel de cet audit.",
  );
  for (const ids of Object.values(selection)) {
    exiger(Array.isArray(ids) && ids.length > 0, "Fournissez une liste non vide d’identifiants à retenir.");
    ids.forEach(verifierId);
    exiger(new Set(ids).size === ids.length, "Un identifiant de sélection figure deux fois.");
  }
  const artisan = configuration.artisan;
  if (artisan) {
    verifierId(artisan.id);
    exiger(typeof artisan.raisonSociale === "string" && artisan.raisonSociale.trim(),
      "Confirmez la raison sociale exacte de l’artisan fictif.");
  }
  const comptes = configuration.comptes ?? [];
  exiger(Array.isArray(comptes), "Fournissez une liste de comptes test identifiés.");
  for (const compte of comptes) {
    verifierId(compte?.id);
    exiger(typeof compte.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(compte.email),
      "Confirmez l’adresse exacte de chaque compte test, sans sélecteur par domaine ou code postal.");
  }
  exiger(new Set(comptes.map(({ id }) => id)).size === comptes.length, "Un compte figure deux fois.");
  return { organisation, selection, artisan, comptes };
}

async function horsDuDepot(chemin) {
  const relatif = relative(await realpath(projet), chemin);
  return relatif.startsWith(`..${sep}`) || isAbsolute(relatif);
}

function cibleLocale() {
  const { PGHOST, PGDATABASE, PGUSER, PGPASSWORD, PGPORT = "5432" } = process.env;
  const port = Number(PGPORT);
  exiger(["127.0.0.1", "localhost"].includes(PGHOST) && /^gerimmo_ci_[a-z0-9_]+$/.test(PGDATABASE ?? "") &&
    PGUSER && Number.isInteger(port) && port > 0 && port <= 65535,
    "Seul le banc local dédié est admis pour cette commande.");
  return { host: PGHOST, port, user: PGUSER, database: PGDATABASE, password: PGPASSWORD, ssl: false };
}

async function cibleProduction(cible, empreinte) {
  exiger(cible && typeof cible === "object", "Renseignez la cible Supabase dans le périmètre privé.");
  const { hote, utilisateur, base, certificat, empreinteApprouvee } = cible;
  const messageCible = "Renseignez la connexion Supabase directe ou Session pooler et le chemin absolu de son certificat.";
  exiger([hote, utilisateur, base, certificat].every((valeur) => typeof valeur === "string"), messageCible);
  const accesDirect = /^db\.[a-z0-9]+\.supabase\.co$/.test(hote) && /^[a-z0-9_]+$/i.test(utilisateur);
  const accesSession = /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(hote) &&
    /^[a-z0-9_]+\.[a-z0-9]+$/i.test(utilisateur);
  exiger((accesDirect || accesSession) && /^[a-z0-9_]+$/i.test(base) && isAbsolute(certificat), messageCible);
  exiger(empreinte === undefined || empreinteApprouvee === empreinte,
    "Le périmètre de production doit porter l’empreinte approuvée par le responsable.");
  const password = process.env.NETTOYAGE_AUDIT_PRODUCTION_PGPASSWORD;
  exiger(password, "Fournissez le mot de passe de la connexion dédiée.");
  const ca = await readFile(certificat, "utf8");
  return { host: hote, port: 5432, user: utilisateur, database: base, password, ssl: { ca, rejectUnauthorized: true } };
}

async function inventorier(db, perimetre, destination) {
  const { organisation, selection, artisan, comptes } = perimetre;
  const existante = await db.query("select id from public.organizations where id = $1", [organisation]);
  exiger(existante.rowCount === 1, "Organisation introuvable.");
  const inventaire = {};
  const plan = {};

  for (const [table, { filtre, valeur, libelle }] of Object.entries(candidats)) {
    const { rows } = await db.query(
      `select id, ${libelle} as libelle${table === "biens" ? `, type,
        (select count(*)::int from public.lots l where l.bien_id = cible.id and l.organization_id = $1) as nombre_lots` : ""}
       from public.${table} cible where organization_id = $1 and ${filtre} order by id`,
      [organisation, valeur],
    );
    inventaire[table] = rows;
    const ids = selection[table] ?? [];
    exiger(ids.every((id) => rows.some((ligne) => ligne.id === id)), `Cible ${table} non reconnue dans l’organisation.`);
    plan[`public.${table}`] = [...ids].sort();
  }

  if (artisan) {
    const { rowCount } = await db.query(`
      select 1 from public.artisans a
      where a.id = $1 and a.raison_sociale = $2
        and (a.cree_par_organization_id = $3 or exists (
          select 1 from public.incident_sollicitations s
          where s.artisan_id = a.id and s.organization_id = $3 and s.incident_id = any($4::uuid[])
        ))
        and (a.account_id is null or a.account_id = any($5::uuid[]))
    `, [artisan.id, artisan.raisonSociale, organisation, plan["public.incidents"], comptes.map(({ id }) => id)]);
    exiger(rowCount === 1, "Artisan fictif non confirmé dans le périmètre, ou compte lié non sélectionné.");
    plan["public.artisans"] = [artisan.id];
  }

  if (comptes.length) {
    for (const compte of comptes) {
      const { rowCount } = await db.query(`
        select 1 from auth.users u join public.accounts a on a.id = u.id
        where u.id = $1 and lower(u.email) = lower($2) and lower(a.email) = lower($2)
          and coalesce(u.raw_app_meta_data->>'gerimmo_recette', '') <> 'permanente-v1'
          and (
            exists (select 1 from public.memberships m where m.account_id = a.id and m.organization_id = $3)
            or exists (select 1 from public.persons p where p.account_id = a.id and p.organization_id = $3)
            or exists (select 1 from public.artisans f where f.account_id = a.id and f.id = any($4::uuid[]))
          )
          and not exists (
            select 1 from public.memberships m where m.account_id = a.id
            and (m.organization_id is distinct from $3 or m.role = 'super_admin')
          )
          and not exists (
            select 1 from public.persons p where p.account_id = a.id and p.organization_id <> $3
          )
      `, [compte.id, compte.email, organisation, plan["public.artisans"] ?? []]);
      exiger(rowCount === 1, "Un compte ne correspond pas au périmètre, ou son identité est protégée.");
    }
    const ids = liste(comptes);
    plan["auth.users"] = ids;
    plan["public.accounts"] = ids;
    plan["public.memberships"] = liste((await db.query(
      "select id from public.memberships where organization_id=$1 and account_id=any($2::uuid[])",
      [organisation, ids],
    )).rows);
    plan["public.audit_log"] = liste((await db.query(
      "select id from public.audit_log where organization_id=$1 and account_id=any($2::uuid[])",
      [organisation, ids],
    )).rows);
  }

  async function ajouter(table, condition, ids) {
    if (!ids.length) return;
    const { rows } = await db.query(
      `select id from public.${table} where organization_id = $1 and ${condition}`,
      [organisation, ids],
    );
    plan[`public.${table}`] = liste(rows);
  }

  const biens = plan["public.biens"];
  const incidents = plan["public.incidents"];
  const personnes = plan["public.persons"];
  await ajouter("lots", "bien_id = any($2::uuid[])", biens);
  const lots = plan["public.lots"] ?? [];
  await ajouter("baux", "lot_id = any($2::uuid[]) and etat = 'brouillon' and document_signe is null", lots);
  await ajouter("detentions", "lot_id = any($2::uuid[])", lots);
  await ajouter("contrats_fourniture", "bien_id = any($2::uuid[])", biens);
  await ajouter("compteurs_consommation", "bien_id = any($2::uuid[])", biens);
  await ajouter("ecritures", "lot_id = any($2::uuid[]) and sens = 'depense'", lots);
  if (biens.length) {
    const { rows } = await db.query(
      "select id from public.ecritures where organization_id = $1 and bien_source_id = any($2::uuid[]) and sens = 'depense'",
      [organisation, biens],
    );
    plan["public.ecritures"] = [...new Set([...(plan["public.ecritures"] ?? []), ...liste(rows)])].sort();
  }
  await ajouter("messages", "person_id = any($2::uuid[])", personnes);
  for (const table of ["incident_consultations", "incident_sollicitations", "incident_devis"]) {
    await ajouter(table, "incident_id = any($2::uuid[])", incidents);
  }

  const lignes = Object.fromEntries(Object.entries(plan).filter(([, ids]) => ids.length));
  const inventairePublic = { destination, organisation, candidats: inventaire, lignes };
  return { ...inventairePublic, empreinte: somme(JSON.stringify(inventairePublic)) };
}

// Les références à quelque donnée réelle que ce soit, quelle que soit la
// règle ON DELETE, restent des blocages. La suppression des lignes explicitement
// approuvées ne repose donc pas sur les cascades des tables métier.
async function ordreSuppression(db, plan) {
  const tables = Object.keys(plan.lignes);
  const { rows: contraintes } = await db.query(`
    select pn.nspname||'.'||p.relname as parent, cn.nspname||'.'||c.relname as enfant,
      cn.nspname as schema_enfant, c.relname as table_enfant, con.confdeltype as regle,
      array_agg(ca.attname::text order by cle.pos) as cles_enfant,
      array_agg(pa.attname::text order by cle.pos) as cles_parent
    from pg_constraint con
    join pg_class p on p.oid = con.confrelid
    join pg_namespace pn on pn.oid = p.relnamespace
    join pg_class c on c.oid = con.conrelid
    join pg_namespace cn on cn.oid = c.relnamespace
    cross join lateral unnest(con.conkey, con.confkey) with ordinality as cle(enfant,parent,pos)
    join pg_attribute ca on ca.attrelid = c.oid and ca.attnum = cle.enfant
    join pg_attribute pa on pa.attrelid = p.oid and pa.attnum = cle.parent
    where con.contype = 'f' and (pn.nspname||'.'||p.relname) = any($1::text[])
    group by con.oid, pn.nspname, p.relname, cn.nspname, c.relname
    order by pn.nspname,p.relname,cn.nspname,c.relname,con.oid
  `, [tables]);
  const dependances = new Map(tables.map((table) => [table, new Set()]));
  const blocages = [];
  for (const contrainte of contraintes) {
    const { parent, enfant, schema_enfant, table_enfant, regle, cles_enfant, cles_parent } = contrainte;
    // Les identités et sessions internes Auth des seuls utilisateurs sélectionnés
    // suivent les cascades d'Auth. Elles ne sont jamais lues ni exportées.
    if (parent === "auth.users" && schema_enfant === "auth" && regle === "c") continue;
    const [schemaParent, tableParent] = parent.split(".");
    const jointure = cles_enfant.map((cle, index) =>
      `c.${nomSql(cle)} = p.${nomSql(cles_parent[index])}`).join(" and ");
    const ids = plan.lignes[enfant];
    const parametresFk = [plan.lignes[parent]];
    if (ids) parametresFk.push(ids);
    const relation = `from ${tableSql(schema_enfant, table_enfant)} c
      join ${tableSql(schemaParent, tableParent)} p on ${jointure} where p.id = any($1::uuid[])`;
    const { rowCount } = await db.query(
      `select 1 ${relation} ${ids ? "and not(c.id = any($2::uuid[]))" : ""} limit 1`, parametresFk,
    );
    if (rowCount) blocages.push(`${enfant} référence ${parent} hors de la liste relue`);
    if (ids && parent !== enfant && (await db.query(`select 1 ${relation} limit 1`, parametresFk.slice(0, 1))).rowCount) {
      dependances.get(parent).add(enfant);
    }
  }

  const idsMetier = tables.filter((table) => !["auth.users", "public.accounts", "public.memberships"].includes(table))
    .flatMap((table) => plan.lignes[table]);
  if (idsMetier.length) {
    const { rowCount } = await db.query(`
      select 1 from public.document_liens where entite_id = any($1::uuid[])
      union all
      select 1 from public.incident_devis where id = any($1::uuid[]) and document_id is not null
      limit 1
    `, [idsMetier]);
    if (rowCount) blocages.push("Une pièce dans la GED demande un inventaire et une sauvegarde séparés");
    const rappels = await db.query(`
      select 1 from public.alerts a
      where a.organization_id=$1 and not(a.id=any($2::uuid[]))
        and exists (select 1 from jsonb_each_text(a.details) d where d.value=any($3::text[]))
      limit 1
    `, [plan.organisation, plan.lignes["public.alerts"] ?? [], idsMetier]);
    if (rappels.rowCount) blocages.push("Un rappel relié aux dossiers exige une vérification séparée");
  }
  const idsFichiers = [...(plan.lignes["public.artisans"] ?? []), ...(plan.lignes["auth.users"] ?? [])];
  if (idsFichiers.length) {
    const storage = await db.query(`
      select 1 from storage.objects o where
        split_part(o.name, '/', 1) = any($1::text[])
        or (split_part(o.name, '/', 1) = 'artisans' and split_part(o.name, '/', 2) = any($1::text[]))
        or to_jsonb(o)->>'owner_id' = any($1::text[])
      limit 1
    `, [idsFichiers]);
    if (storage.rowCount) blocages.push("Le compte ou l’artisan possède des objets Storage à traiter séparément");
  }

  const ordre = [];
  while (dependances.size) {
    const sansEnfant = [...dependances].find(([, enfants]) => enfants.size === 0);
    if (!sansEnfant) {
      blocages.push("Dépendance circulaire entre des lignes à retirer");
      break;
    }
    const [table] = sansEnfant;
    ordre.push(table);
    dependances.delete(table);
    for (const enfants of dependances.values()) enfants.delete(table);
  }
  return { ordre, blocages: [...new Set(blocages)] };
}

async function verrouiller(db, plan) {
  for (const [table, ids] of Object.entries(plan.lignes).sort(([a], [b]) => a.localeCompare(b))) {
    const { rowCount } = await db.query(
      `select id from ${tableSql(...table.split("."))} where id=any($1::uuid[]) order by id for update`, [ids],
    );
    exiger(rowCount === ids.length, "Le plan a changé en cours d’application.");
  }
}

async function sauvegarder(db, plan, chemin) {
  const lignes = {};
  for (const [table, ids] of Object.entries(plan.lignes)) {
    const projection = table === "auth.users"
      ? "jsonb_build_object('id',t.id,'email',t.email,'created_at',t.created_at)"
      : "to_jsonb(t)";
    const { rows } = await db.query(
      `select ${projection} as ligne from ${tableSql(...table.split("."))} t where id=any($1::uuid[]) order by id`, [ids],
    );
    exiger(rows.length === ids.length, "Sauvegarde incomplète.");
    lignes[table] = rows.map(({ ligne }) => ligne);
  }
  const fichier = await open(chemin, "wx", 0o600);
  try {
    await fichier.writeFile(JSON.stringify({ date: new Date().toISOString(), plan, lignes }, null, 2) + "\n");
    await fichier.sync();
  } finally {
    await fichier.close();
  }
}

async function lancer() {
  const [mode, cheminPerimetre, empreinte, cheminSauvegarde] = parametres;
  const production = mode === "inventaire-production" || mode === "appliquer-production";
  const inventaire = mode === "inventaire" || mode === "inventaire-production";
  const appliquer = mode === "appliquer" || mode === "appliquer-production";
  exiger(
    (inventaire && parametres.length === 2) || (appliquer && parametres.length === 4 && formatEmpreinte.test(empreinte)),
    "Consultez les commandes disponibles avec node scripts/nettoyage-audit-29-12.mjs --help.",
  );
  let sauvegardePrivee;
  if (appliquer) {
    exiger(isAbsolute(cheminSauvegarde), "Utilisez un chemin absolu de sauvegarde hors du dépôt.");
    sauvegardePrivee = join(await realpath(dirname(cheminSauvegarde)), basename(cheminSauvegarde));
    exiger(await horsDuDepot(sauvegardePrivee), "Utilisez un chemin absolu de sauvegarde hors du dépôt.");
  }
  const fichierPerimetre = await realpath(cheminPerimetre);
  if (production) {
    exiger(await horsDuDepot(fichierPerimetre), "Conservez le périmètre de production hors du dépôt.");
  }
  const configuration = JSON.parse(await readFile(fichierPerimetre, "utf8"));
  const perimetre = validerPerimetre(configuration);
  exiger(production || !configuration.production, "Utilisez les commandes dédiées pour un périmètre de production.");
  const connexion = production ? await cibleProduction(configuration.production, empreinte) : cibleLocale();
  const destination = {
    environnement: production ? "production" : "local",
    hote: connexion.host,
    port: connexion.port,
    utilisateur: connexion.user,
    base: connexion.database,
    ...(connexion.ssl ? { empreinteCertificat: somme(connexion.ssl.ca) } : {}),
  };
  const db = new Client({ ...connexion, connectionTimeoutMillis: 10_000 });
  await db.connect();
  try {
    await db.query(inventaire ? "begin isolation level repeatable read read only" : "begin isolation level serializable");
    await db.query("set local lock_timeout = '3s'");
    await db.query("set local statement_timeout = '15s'");
    const plan = await inventorier(db, perimetre, destination);
    if (inventaire) {
      const { blocages } = await ordreSuppression(db, plan);
      console.log(JSON.stringify({ ...plan, blocages }, null, 2));
      await db.query("rollback");
      return;
    }
    exiger(Object.keys(plan.lignes).length && plan.empreinte === empreinte,
      "Inventaire vide ou modifié depuis sa relecture. Relancez le mode inventaire.");
    await verrouiller(db, plan);
    const { ordre, blocages } = await ordreSuppression(db, plan);
    exiger(blocages.length === 0, `Suppression refusée. ${blocages.join(". ")}.`);
    await sauvegarder(db, plan, sauvegardePrivee);
    for (const table of ordre) {
      const ids = plan.lignes[table];
      const { rowCount } = await db.query(
        `delete from ${tableSql(...table.split("."))} where id=any($1::uuid[])`, [ids],
      );
      exiger(rowCount === ids.length, `Nombre de suppressions inattendu dans ${table}.`);
    }
    await db.query("commit");
    console.log("Suppression des seules lignes confirmées. Sauvegarde privée écrite avant validation.");
  } catch (erreur) {
    await db.query("rollback").catch(() => {});
    throw erreur;
  } finally {
    await db.end();
  }
}

if (parametres.length === 1 && parametres[0] === "--help") {
  console.log("node scripts/nettoyage-audit-29-12.mjs inventaire <périmètre.json>");
  console.log("node scripts/nettoyage-audit-29-12.mjs appliquer <périmètre.json> <empreinte> <sauvegarde.json>");
  console.log("node scripts/nettoyage-audit-29-12.mjs inventaire-production <périmètre-privé.json>");
  console.log("node scripts/nettoyage-audit-29-12.mjs appliquer-production <périmètre-privé.json> <empreinte-approuvée> <sauvegarde.json>");
} else {
  lancer().catch((erreur) => {
    // Une erreur SQL pourrait citer une donnée métier. Le journal reste générique.
    console.error(erreur instanceof Refus ? erreur.message : "Nettoyage interrompu. Aucune validation SQL confirmée.");
    process.exitCode = 1;
  });
}
