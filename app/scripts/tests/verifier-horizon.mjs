import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const application = fileURLToPath(new URL("../../", import.meta.url));
const horloge = `--require="${resolve(application, "tests/fixtures/horloge-avancee.cjs")}"`;
const vitest = fileURLToPath(new URL("../../node_modules/vitest/vitest.mjs", import.meta.url));
const argumentsCommande = process.argv.slice(2);
const avecBase = argumentsCommande[0] === "--avec-base";
if (avecBase) argumentsCommande.shift();
const jours = argumentsCommande.length ? argumentsCommande : ["60"];
if (jours.some(jour => !/^\d+$/.test(jour) || !Number.isSafeInteger(Number(jour) * 86_400_000))) {
  throw new Error("Indiquez un ou plusieurs jours entiers positifs ou nuls.");
}

const env = { ...process.env };
const variablesBase = ["SUPABASE_DB_URL", "SUPALOCAL_DB", "GERIMMO_PILOTE_DB", "GERIMMO_HISTORIQUE_DB", "GERIMMO_ALERTES_TEST_DB",
  "GERIMMO_AUTH_REEL_DB", "SIGNATURE_TEST_DB_URL"];
const servicesTest = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY",
  "GERIMMO_AUTH_REEL_URL", "GERIMMO_AUTH_REEL_SERVICE", "POSTGREST_REEL_URL", "POSTGREST_REEL_JWT_SECRET",
  "SIGNATURE_TEST_API_URL", "PLANNING_CONFLITS_CONCURRENCE", "GERIMMO_ARTISAN_CLIENTS_LOCAUX", "GERIMMO_ARTISAN_REGLEMENTS_LOCAUX"];

// Deuxième relecture de la M1 (03/12/2026) : les tests rechargent `.env.local` avec dotenv, qui remplit les variables
// absentes. Une base ou un service retiré ci-dessous (ou jamais contrôlé, en mode avec base) y reviendrait, et la
// vérification écrirait, horloge avancée, dans la base du poste. On refuse donc de lancer tant que ce fichier en définit.
const fichierLocal = resolve(application, ".env.local");
const definisLocalement = existsSync(fichierLocal)
  ? readFileSync(fichierLocal, "utf8").split(/\r?\n/).flatMap((ligne) => {
    const trouve = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(ligne);
    return trouve && trouve[2].replace(/^(["'])(.*)\1$/, "$2") !== "" ? [trouve[1]] : [];
  })
  : [];
const reviendraient = [...variablesBase, ...servicesTest].filter((nom) => definisLocalement.includes(nom) && (!avecBase || !env[nom]));
if (reviendraient.length) {
  throw new Error(`.env.local définit ${reviendraient.join(", ")} : les tests le rechargeraient pendant la vérification. `
    + "Lancez-la sans ce fichier (renommez-le le temps de la vérification).");
}

if (!avecBase) {
  for (const nom of [...variablesBase, ...servicesTest]) delete env[nom];
} else {
  for (const nom of variablesBase.filter(nom => env[nom] || nom === "SUPABASE_DB_URL")) {
    const url = new URL(env[nom] ?? "");
    if (!/^postgres(?:ql)?:$/.test(url.protocol) || !["127.0.0.1", "localhost"].includes(url.hostname) || !/^\/gerimmo_ci_[a-z_]+$/.test(url.pathname)) {
      throw new Error(`${nom} doit désigner une base fictive locale gerimmo_ci_…`);
    }
  }
  for (const nom of ["NEXT_PUBLIC_SUPABASE_URL", "GERIMMO_AUTH_REEL_URL", "POSTGREST_REEL_URL", "SIGNATURE_TEST_API_URL"].filter(nom => env[nom])) {
    const url = new URL(env[nom]);
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error(`${nom} doit désigner un service HTTP fictif local.`);
  }
  if (jours.length !== 1) throw new Error("Un seul horizon par base de test à horloge avancée.");
  const { Client } = await import("pg");
  const base = new Client({ connectionString: env.SUPABASE_DB_URL });
  const dateVisee = Date.now() + Number(jours[0]) * 86_400_000;
  const jourVise = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", dateStyle: "short" }).format(dateVisee);
  await base.connect();
  try {
    const { rows: [mesure] } = await base.query("select extract(epoch from clock_timestamp())::float8 as secondes, aujourdhui_paris()::text as jour");
    if (Math.abs(mesure.secondes * 1000 - dateVisee) > 120_000 || mesure.jour !== jourVise) {
      throw new Error(`L’horloge de PostgreSQL et le jour de Paris doivent être avancés à J+${jours[0]}.`);
    }
  } finally { await base.end(); }
}

for (const jour of jours) {
  console.log(`Vérification Vitest ${avecBase ? "avec" : "hors"} base à J+${jour}.`);
  // Vitest découvre les tests. Les scénarios d’intégration se désactivent eux-mêmes en l’absence de base fictive.
  const resultat = spawnSync(process.execPath, [vitest, "run", `--maxWorkers=${avecBase ? 1 : 2}`], {
    cwd: application,
    env: {
      ...env,
      GERIMMO_TEST_AVANCE_JOURS: jour,
      GERIMMO_TEST_HORIZON: "1",
      NODE_OPTIONS: [env.NODE_OPTIONS, horloge].filter(Boolean).join(" "),
    },
    stdio: "inherit",
  });
  if (resultat.error || resultat.status !== 0) {
    process.stderr.write(`Échec sur l’horloge avancée à J+${jour}.\n`);
    if (resultat.error) process.stderr.write(`${resultat.error.message}\n`);
    process.exit(1);
  }
}
