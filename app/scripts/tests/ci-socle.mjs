import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../../", import.meta.url));
const domaine = /^(?:app\/(src|tests|e2e)|docs)\/domaines\/((?:0[1-9]|1[0-2])-[a-z0-9-]+)\//;
const vitest = /^app\/tests\/domaines\/.+\.test\.ts$/;
const navigateur = /^app\/e2e\/domaines\/.+\.spec\.ts$/;
const recette = "tests/domaines/01-location/recette-paiement.test.ts";
const restauration = "tests/exercice-restauration.test.ts";

// Comparer par numéro, car les noms des répertoires de documentation et de
// code peuvent différer. Une modification partagée engage tous les domaines.
export function selection(modifies, suivis) {
  const numeros = new Set();
  const requis = new Set();
  let tous = false;
  for (const chemin of modifies) {
    const correspondance = domaine.exec(chemin);
    if (!correspondance) {
      tous = true;
      continue;
    }
    const [, type, dossier] = correspondance;
    numeros.add(dossier.slice(0, 2));
    if (type && !chemin.endsWith("/.gitkeep")) requis.add(dossier);
  }

  // La recette de 00 vérifie aussi la séparation des organisations en base.
  // La décision IRL de 01 dépend du jour de Paris. Vérifier l'ordre des
  // retours sur le schéma actuel et sur la copie historique dès la demande.
  const tests = [
    "tests/socle.test.ts", "tests/retours-atomicite.test.ts", recette, restauration,
    "tests/jour-de-paris-migrations-rejeu.test.ts",
    "tests/jour-de-paris-suite-migrations-rejeu.test.ts",
  ];
  const parcours = new Set();
  for (const chemin of suivis) {
    if (/^app\/tests\/[^/]*securite[^/]*\.test\.ts$/.test(chemin)) {
      tests.push(chemin.slice(4));
      continue;
    }
    if (!vitest.test(chemin) && !navigateur.test(chemin)) continue;
    const dossier = domaine.exec(chemin)?.[2];
    if (!dossier) throw new Error("Nom de dossier de tests de domaine invalide.");
    if (!tous && !numeros.has(dossier.slice(0, 2))) continue;
    requis.delete(dossier);
    if (vitest.test(chemin)) {
      if (chemin.slice(4) !== recette) tests.push(chemin.slice(4));
    }
    else parcours.add("domaines/" + dossier + "/");
  }
  if (requis.size) throw new Error("Domaine modifié sans tests : " + [...requis].join(", "));
  return { tests, parcours: [...parcours] };
}

function git(...args) {
  return execFileSync("git", args, { cwd: resolve(app, ".."), encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
}

export function fichiersModifies(base) {
  if (!/^[a-f0-9]{40}$/.test(base) || git("rev-parse", "HEAD^1").trim() !== base) {
    throw new Error("Base de la demande absente ou différente du premier parent testé.");
  }
  // Les deux côtés d'un renommage sont testés. Aucun chemin interprété par un shell.
  return git("diff", "--no-renames", "--name-only", "-z", base, "HEAD", "--").split("\0").filter(Boolean);
}

export function verifierResultats(tests, rapport, modifies = []) {
  let total = 0;
  const details = [];
  const changements = new Set(modifies);
  for (const fichier of tests) {
    const resultat = rapport.testResults.find((r) => resolve(r.name) === resolve(app, fichier));
    if (!resultat?.assertionResults.length || resultat.assertionResults.some((t) => t.status !== "passed")) {
      throw new Error("Test absent, ignoré ou en échec : " + fichier);
    }
    if (fichier === recette && !resultat.assertionResults.some(t => t.title.startsWith("recette SQL,"))) {
      throw new Error("Recette des loyers incomplète");
    }
    if (fichier === restauration && !resultat.assertionResults.some(t => t.title.startsWith("restaure la base locale à l'identique,"))) {
      throw new Error("Restauration PostgreSQL absente");
    }
    const nombre = resultat.assertionResults.length;
    total += nombre;
    if (fichier === recette || (fichier.startsWith("tests/domaines/") && changements.has("app/" + fichier))) {
      // Aucun titre d'assertion ni chemin du runner dans la preuve. Les
      // séparateurs de commandes et de sorties GitHub sont exclus du nom.
      if (!/^tests\/(?:[A-Za-z0-9_-]+\/)+[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.test\.ts$/.test(fichier)) {
        throw new Error("Nom de fichier de preuve non transmissible");
      }
      details.push(fichier + "=" + nombre);
    }
  }
  if (!total) throw new Error("Aucun test exécuté");
  return { total, details: details.join(", ") };
}

export function verifierParcours({ stats }) {
  if (!Number.isSafeInteger(stats?.expected) || stats.expected < 1
    || stats.skipped !== 0 || stats.unexpected !== 0 || stats.flaky !== 0) {
    throw new Error("Parcours absent, ignoré, instable ou en échec");
  }
  return stats.expected;
}

// Seuls les comptes et les noms de fichiers validés remontent au contrôle.
function publier(nom, valeur) {
  appendFileSync(process.env.GITHUB_OUTPUT, nom + "=" + valeur + "\n");
}

const manifeste = "tests/relais-migrations-manifeste.test.ts";
const evenements = "tests/socle-evenements.test.ts";
const contrat = "contrat SQL, concurrence, isolation et reprise manuelle, retour et double application";

// Les preuves viennent des fichiers réellement exécutés, jamais du seul
// statut global du travail. Une homonymie de titre dans un autre test ne suffit pas.
export function preuveContrat(rapport) {
  const { total } = verifierResultats([evenements], rapport);
  const fichier = rapport.testResults.find(r => resolve(r.name) === resolve(app, evenements));
  if (!fichier.assertionResults.some(t => t.title === contrat)) throw new Error("Contrat SQL absent");
  return total;
}

export function couvertureDomaines(tests, rapport) {
  const totaux = new Map();
  for (const fichier of tests) {
    const numero = /^tests\/domaines\/(0[1-9]|1[0-2])-/.exec(fichier)?.[1];
    if (!numero) continue;
    const { total } = verifierResultats([fichier], rapport);
    totaux.set(numero, (totaux.get(numero) ?? 0) + total);
  }
  return [...totaux].sort().map(([n, total]) => n + "=" + total).join(", ");
}

function testerFichiers(tests, modifies) {
  const fichier = resolve(process.env.RUNNER_TEMP, "socle-tests.json");
  lancer("node_modules/vitest/vitest.mjs", ["run", "--maxWorkers=1", "--reporter=verbose",
    "--reporter=json", "--outputFile.json=" + fichier, ...tests]);
  const rapport = JSON.parse(readFileSync(fichier, "utf8"));
  const bilan = verifierResultats(tests, rapport, modifies);
  if (modifies) {
    publier("couverture", couvertureDomaines(tests, rapport));
    publier("restauration", verifierResultats([restauration], rapport).total);
  }
  else publier("manifeste", verifierResultats([manifeste], rapport).total);
  publier("tests", bilan.total);
  publier("fichiers", tests.length);
  if (bilan.details) publier("details", bilan.details);
}

function lancer(script, args, env = process.env) {
  execFileSync(process.execPath, [script, ...args], { cwd: app, env, stdio: "inherit" });
}

export function verifierMigrations(noms, lignes) {
  const appliquees = new Set(lignes);
  if (!noms.length || noms.length !== appliquees.size || lignes.length !== noms.length
    || new Set(noms).size !== noms.length || noms.some(n => !n.endsWith(".sql") || !appliquees.has(n))) {
    throw new Error("Migrations appliquées différentes du manifeste");
  }
  return lignes.length;
}

function executer() {
  for (const [variable, base] of [
    ["SUPABASE_DB_URL", "gerimmo_ci_sql"],
    ["SOCLE_TEST_DB", "gerimmo_ci_socle"],
    ["GERIMMO_HISTORIQUE_DB", "gerimmo_ci_historique"],
  ]) {
    const url = new URL(process.env[variable]);
    if (url.hostname !== "127.0.0.1" || url.pathname !== "/" + base || url.search) {
      throw new Error("Base de test locale attendue pour " + variable);
    }
  }
  const sql = JSON.parse(readFileSync(resolve(process.env.RUNNER_TEMP, "socle.json"), "utf8"));
  publier("evenements", preuveContrat(sql));
  const noms = readFileSync(resolve(app, "e2e/local/ordre-migrations.txt"), "utf8").trim().split(/\r?\n/);
  const lignes = execFileSync("psql", [process.env.SOCLE_TEST_DB, "-XAt", "-v", "ON_ERROR_STOP=1",
    "-c", "select name from e2e_local.migrations"], { encoding: "utf8" }).trim().split(/\r?\n/);
  publier("migrations", verifierMigrations(noms, lignes));
  const modifies = fichiersModifies(process.env.BASE_SHA);
  const suivis = git("ls-files", "-z", "--", "app/tests", "app/e2e/domaines").split("\0");
  const { tests, parcours } = selection(modifies, suivis);
  console.log("Tests du socle et des domaines", tests, parcours);
  testerFichiers(tests, modifies);
  testerParcours(parcours);
  publier("parcours", verifierParcours(JSON.parse(readFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE, "utf8"))));
}

// Playwright démarre lui-même Next sur 3000 dans ce travail. Même sans
// parcours de domaine, éprouver le démarrage avec la navigation du socle.
export function testerParcours(parcours, demarrer = lancer) {
  if (parcours.length) {
    demarrer("e2e/local/seed-parcours.mjs", []);
    demarrer("e2e/local/generer-matrice.mjs", []);
  }
  const cibles = parcours.length ? parcours : ["socle-navigation.spec.ts", "--no-deps"];
  demarrer("node_modules/@playwright/test/cli.js", ["test", "--config", "e2e/playwright.config.ts",
    "--project=mobile", "--reporter=list,github,json", "--forbid-only", ...cibles], {
    ...process.env, E2E_CI: "1", E2E_USE_BUILD: "0", E2E_BASE_URL: "http://localhost:3000",
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  if (mode === "qualite") testerFichiers(process.argv.slice(3));
  else if (mode === "compilation") {
    publier("parcours", verifierParcours(JSON.parse(readFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE, "utf8"))));
  } else if (!mode) executer();
  else throw new Error("Contrôle inconnu");
}
