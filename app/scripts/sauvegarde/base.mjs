// Export logique de la base Gerimmo, chiffré (25/09, audit R1).
//
// Les sauvegardes de la plateforme Supabase dépendent du plan et ne sont pas
// dans nos mains ; ce programme donne une copie que l'on tient soi-même :
// un `pg_dump` des schémas applicatifs, chiffré AES-256-GCM dans le même
// format que les fichiers (fichiers.mjs, en-tête GERIMMO1), avec un manifeste
// qui note la date, la taille et l'empreinte. Rien n'est planifié ici : il se
// lance à la main ou depuis un planificateur externe qui détient les secrets.
//
// 14/10/2026 (D07, AUD-C-02) : les tâches planifiées de la base (`cron.job`, schéma
// `cron`, que pg_dump ne copie pas) sont exportées avec le dump, chiffrées dans
// `taches-pg-cron.gcm`, et `extraire` produit le script qui les recrée (voir
// taches-planifiees.mjs et docs/sauvegarde-et-restauration.md).
//
// Ce qu'il ne fait PAS : il ne restaure rien (voir docs/sauvegarde-et-
// restauration.md, la restauration passe par pg_restore sur un projet de
// secours), il ne copie pas les fichiers du Storage (fichiers.mjs) et il ne
// remplace pas une sauvegarde automatique testée par la plateforme.
//
// Le mot de passe ne passe jamais en argument de commande (il serait lisible
// dans la liste des processus) : il est transmis à pg_dump par PGPASSWORD,
// dans l'environnement du seul processus enfant.
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chiffrer, dechiffrer, lireCle } from './fichiers.mjs';
import { lancerPsql, exporterTachesPlanifiees, FICHIER_REJEU, FICHIER_TACHES, FICHIER_TACHES_CLAIR, genererRejeu } from './taches-planifiees.mjs';

/** Données, droits et historique des migrations, nécessaires à une reprise sans réappliquer les migrations. */
export const SCHEMAS = ['public', 'auth', 'storage', 'support_interne', 'consommations_interne', 'gerimmo_session_interne', 'ged_securite_interne', 'socle', 'agenda_prive', 'reseau_prive', 'supabase_migrations'];
const LIMITE = 4 * 1024 * 1024 * 1024;
const empreinte = b => createHash('sha256').update(b).digest('hex');

/** Décompose la chaîne de connexion en arguments pg_dump sûrs + mot de passe séparé. */
export function argumentsConnexion(chaine) {
  let url;
  try { url = new URL(chaine ?? ''); } catch { throw new Error('Chaîne de connexion invalide.'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('La chaîne doit commencer par postgres://.');
  if (!url.hostname || !url.username) throw new Error('Hôte et utilisateur obligatoires.');
  const base = url.pathname.replace(/^\//, '');
  if (!base) throw new Error('Nom de base obligatoire.');
  const args = ['--host', url.hostname, '--port', url.port || '5432', '--username', decodeURIComponent(url.username), '--dbname', base];
  const sslmode = url.searchParams.get('sslmode');
  const env = { PGPASSWORD: decodeURIComponent(url.password), PGSSLMODE: sslmode ?? (['localhost', '127.0.0.1'].includes(url.hostname) ? 'prefer' : 'require') };
  return { args, env };
}

/**
 * Lance pg_dump et rend son flux complet en mémoire (format custom, sans
 * propriétaires). LES DROITS SONT SAUVEGARDÉS (audit 27/09) : toute la défense
 * repose sur des GRANT/REVOKE (fonctions fermées à anon, droits de colonnes).
 * Un dump `--no-privileges` restauré rendait à chaque fonction le droit
 * EXECUTE par défaut de PUBLIC — donc à anon. `--no-privileges` est retiré.
 */
export function lancerPgDump({ args, env }, commande = 'pg_dump', schemas = SCHEMAS, extras = []) {
  return new Promise((resoudre, rejeter) => {
    // Q6 (16/10) : l’exercice réel a réussi ; conserver les commentaires métier et sécurité.
    const complet = ['--format=custom', '--no-owner', '--strict-names', ...extras, ...schemas.flatMap(s => ['--schema', s]), ...args];
    const enfant = spawn(commande, complet, { env: { PATH: process.env.PATH, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    const morceaux = []; let taille = 0; let erreurs = '';
    enfant.stdout.on('data', m => { taille += m.length; if (taille > LIMITE) { enfant.kill(); rejeter(new Error('Export trop volumineux : traitement spécifique nécessaire.')); } morceaux.push(m); });
    enfant.stderr.on('data', m => { erreurs += m.toString().slice(0, 2000); });
    enfant.on('error', () => rejeter(new Error('pg_dump introuvable ou non exécutable.')));
    enfant.on('close', code => {
      // Le message de pg_dump peut citer l'hôte, jamais le mot de passe (il est dans l'environnement).
      if (code !== 0) return rejeter(new Error(`pg_dump a échoué (code ${code}) : ${erreurs.trim().split('\n')[0] || 'sans message'}`));
      resoudre(Buffer.concat(morceaux));
    });
  });
}

// Le workflow de sauvegarde peut précéder les migrations lors de la bascule.
export async function schemasSource(connexion, psql) {
  const resultat = await lancerPsql(connexion, `select
    exists(select 1 from supabase_migrations.schema_migrations
      where split_part(version, '_', 1) = '20261113022327')::int || ':' ||
    (to_regnamespace('gerimmo_session_interne') is not null)::int || ':' ||
    exists(select 1 from supabase_migrations.schema_migrations
      where split_part(version, '_', 1) = '20261119142934')::int || ':' ||
    (to_regnamespace('ged_securite_interne') is not null)::int || ':' ||
    exists(select 1 from supabase_migrations.schema_migrations
      where split_part(version, '_', 1) = '20261218220000')::int || ':' ||
    (to_regnamespace('socle') is not null)::int || ':' ||
    exists(select 1 from supabase_migrations.schema_migrations
      where split_part(version, '_', 1) = '20261222082942')::int || ':' ||
    (to_regnamespace('agenda_prive') is not null)::int || ':' ||
    exists(select 1 from supabase_migrations.schema_migrations
      where split_part(version, '_', 1) = '20261222144429')::int || ':' ||
    (to_regnamespace('reseau_prive') is not null)::int`, psql);
  const etat = /^([01]):\1:([01]):\2:([01]):\3:([01]):\4:([01]):\5$/.exec(resultat);
  if (!etat) throw new Error('Les schémas privés des sessions, des documents, du socle, des agendas ou du réseau divergent de l’historique des migrations. Sauvegarde interrompue.');
  return SCHEMAS.filter(s => (s !== 'gerimmo_session_interne' || etat[1] === '1')
    && (s !== 'ged_securite_interne' || etat[2] === '1')
    && (s !== 'socle' || etat[3] === '1')
    && (s !== 'agenda_prive' || etat[4] === '1')
    && (s !== 'reseau_prive' || etat[5] === '1'));
}

export async function exporter(dossier, cle, connexion, options = {}) {
  await fs.mkdir(dossier, { mode: 0o700 });
  let octets;
  // `snapshot` (exercice de restauration) : l'export lit exactement l'instantané
  // qu'une autre session a exporté, pour comparer source et copie sans course.
  const extras = options.snapshot ? [`--snapshot=${options.snapshot}`] : [];
  // D07 (AUD-C-02) : les tâches planifiées (`cron.job`, schéma `cron`) ne font pas partie des schémas sauvegardés par pg_dump.
  // Elles sont lues avec le dump et avant toute écriture : si la lecture échoue, rien n'est laissé à moitié.
  let taches, schemas;
  try {
    const source = argumentsConnexion(connexion);
    schemas = options.schemas ?? await schemasSource(source, options.psql);
    octets = await lancerPgDump(source, options.commande, schemas, extras);
    if (!options.schemas && (await schemasSource(source, options.psql)).length !== schemas.length) {
      throw new Error('Les migrations ont changé pendant la sauvegarde. Recommencez après la bascule.');
    }
    taches = await exporterTachesPlanifiees(argumentsConnexion(connexion), { psql: options.psql });
  }
  catch (e) { await fs.rmdir(dossier).catch(() => {}); throw e; }
  if (octets.length < 64) throw new Error('Export vide : rien n’a été écrit.');
  const date = new Date().toISOString();
  const clairTaches = Buffer.from(JSON.stringify({ version: 1, nature: 'taches-pg-cron', date, pg_cron: taches.pg_cron, taches: taches.taches }));
  await fs.writeFile(path.join(dossier, 'base.dump.gcm'), chiffrer(octets, cle), { mode: 0o600, flag: 'wx' });
  await fs.writeFile(path.join(dossier, FICHIER_TACHES), chiffrer(clairTaches, cle), { mode: 0o600, flag: 'wx' });
  const manifeste = { version: 1, nature: 'base', date, schemas, taille: octets.length, sha256: empreinte(octets), hote: argumentsConnexion(connexion).args[1],
    taches_planifiees: { fichier: FICHIER_TACHES, pg_cron: taches.pg_cron, nombre: taches.taches.length, sha256: empreinte(clairTaches) } };
  await fs.writeFile(path.join(dossier, 'manifeste-base.gcm'), chiffrer(Buffer.from(JSON.stringify(manifeste)), cle), { mode: 0o600, flag: 'wx' });
  return { octets: octets.length, sha256: manifeste.sha256, taches_planifiees: taches.taches.length };
}

async function lireSur(dossier, nom) {
  const chemin = path.join(dossier, nom), stat = await fs.lstat(chemin);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > LIMITE + 1024 * 1024) throw new Error('Fichier de sauvegarde invalide.');
  return fs.readFile(chemin);
}

/** Les tâches planifiées d'une archive, vérifiées (empreinte, nombre). Les archives d'avant le 14/10/2026 n'en portent pas : `null`. */
async function lireTaches(dossier, cle, m) {
  const t = m.taches_planifiees;
  if (t === undefined) return null;
  if (!t || t.fichier !== FICHIER_TACHES || !/^[a-f0-9]{64}$/.test(t.sha256 ?? '') || !Number.isInteger(t.nombre) || t.nombre < 0) throw new Error('Manifeste invalide.');
  const clair = dechiffrer(await lireSur(dossier, t.fichier), cle);
  if (empreinte(clair) !== t.sha256) throw new Error('Intégrité des tâches planifiées non confirmée.');
  const contenu = JSON.parse(clair.toString());
  if (contenu.nature !== 'taches-pg-cron' || !Array.isArray(contenu.taches) || contenu.taches.length !== t.nombre) throw new Error('Liste des tâches planifiées non conforme au manifeste.');
  return contenu;
}

export async function verifier(dossier, cle) {
  const m = JSON.parse(dechiffrer(await lireSur(dossier, 'manifeste-base.gcm'), cle).toString());
  if (m.version !== 1 || m.nature !== 'base' || !/^[a-f0-9]{64}$/.test(m.sha256 ?? '')) throw new Error('Manifeste invalide.');
  const octets = dechiffrer(await lireSur(dossier, 'base.dump.gcm'), cle);
  if (octets.length !== m.taille || empreinte(octets) !== m.sha256) throw new Error('Intégrité de l’export non confirmée.');
  await lireTaches(dossier, cle, m);
  return m;
}

export async function extraire(dossier, cle, destination) {
  const m = await verifier(dossier, cle);
  const taches = await lireTaches(dossier, cle, m);
  await fs.mkdir(destination, { mode: 0o700 });
  await fs.writeFile(path.join(destination, 'base.dump'), dechiffrer(await lireSur(dossier, 'base.dump.gcm'), cle), { flag: 'wx', mode: 0o600 });
  await fs.writeFile(path.join(destination, 'restauration-base.json'), JSON.stringify(m, null, 2), { flag: 'wx', mode: 0o600 });
  if (taches) {
    // D07 : la liste en clair et le script qui la rejoue (étape « activer pg_cron/pg_net et rejouer les cron.schedule »).
    await fs.writeFile(path.join(destination, FICHIER_TACHES_CLAIR), JSON.stringify(taches, null, 2), { flag: 'wx', mode: 0o600 });
    await fs.writeFile(path.join(destination, FICHIER_REJEU), genererRejeu(taches.taches), { flag: 'wx', mode: 0o600 });
  }
  return { octets: m.taille, date: m.date, taches_planifiees: taches ? taches.taches.length : null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [commande, dossier, destination] = process.argv.slice(2), cle = lireCle(process.env.GERIMMO_BACKUP_KEY);
    if (!dossier) throw new Error('Indiquer un dossier de sauvegarde.');
    let bilan;
    if (commande === 'exporter') bilan = await exporter(dossier, cle, process.env.GERIMMO_BACKUP_DB_URL);
    else if (commande === 'verifier') { const m = await verifier(dossier, cle); bilan = { date: m.date, octets: m.taille, integrite: 'vérifiée', taches_planifiees: m.taches_planifiees?.nombre ?? null }; }
    else if (commande === 'extraire' && destination) bilan = await extraire(dossier, cle, destination);
    else throw new Error('Commandes : exporter, verifier ou extraire (avec un dossier de destination neuf).');
    console.log(JSON.stringify(bilan));
  } catch (e) { console.error(e instanceof Error ? e.message : 'Opération interrompue.'); process.exitCode = 1; }
}
