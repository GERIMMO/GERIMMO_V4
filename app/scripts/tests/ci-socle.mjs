import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../../", import.meta.url));
const domaine = /^(?:app\/(src|tests|e2e)|docs)\/domaines\/((?:0[1-9]|1[0-2])-[a-z0-9-]+)\//;
const vitest = /^app\/tests\/domaines\/.+\.test\.ts$/;
const navigateur = /^app\/e2e\/domaines\/.+\.spec\.ts$/;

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

  const tests = ["tests/socle.test.ts", "tests/retours-atomicite.test.ts"];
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
    if (vitest.test(chemin)) tests.push(chemin.slice(4));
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

export function verifierResultats(tests, rapport) {
  for (const fichier of tests) {
    const resultat = rapport.testResults.find((r) => resolve(r.name) === resolve(app, fichier));
    if (!resultat?.assertionResults.length || resultat.assertionResults.some((t) => t.status !== "passed")) {
      throw new Error("Test absent, ignoré ou en échec : " + fichier);
    }
  }
}

function lancer(script, args, env = process.env) {
  execFileSync(process.execPath, [script, ...args], { cwd: app, env, stdio: "inherit" });
}

function executer() {
  for (const [variable, base] of [["SUPABASE_DB_URL", "gerimmo_ci_sql"], ["SOCLE_TEST_DB", "gerimmo_ci_socle"]]) {
    const url = new URL(process.env[variable]);
    if (url.hostname !== "127.0.0.1" || url.pathname !== "/" + base || url.search) {
      throw new Error("Base de test locale attendue pour " + variable);
    }
  }
  const modifies = fichiersModifies(process.env.BASE_SHA);
  const suivis = git("ls-files", "-z", "--", "app/tests", "app/e2e/domaines").split("\0");
  const { tests, parcours } = selection(modifies, suivis);
  const fichier = resolve(process.env.RUNNER_TEMP, "socle-domaines.json");
  console.log("Tests du socle et des domaines", tests, parcours);
  lancer("node_modules/vitest/vitest.mjs", ["run", "--maxWorkers=1", "--reporter=verbose",
    "--reporter=json", "--outputFile.json=" + fichier, ...tests]);
  verifierResultats(tests, JSON.parse(readFileSync(fichier, "utf8")));

  testerParcours(parcours);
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
    "--project=mobile", ...cibles], {
    ...process.env, E2E_CI: "1", E2E_USE_BUILD: "0", E2E_BASE_URL: "http://localhost:3000",
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) executer();
