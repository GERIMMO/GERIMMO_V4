import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const application = fileURLToPath(new URL("../../", import.meta.url));
const horloge = "--require=./tests/fixtures/horloge-avancee.cjs";
const vitest = fileURLToPath(new URL("../../node_modules/vitest/vitest.mjs", import.meta.url));
// Tests rapides qui ont déjà régressé avec le calendrier, et contrôles des règles voisines.
// Une date représentant un cas métier passé ou une échéance légale n’a pas à être réécrite.
const tests = [
  "tests/abonnement-agence-souscription-fermee.test.ts",
  "tests/comptes-fermeture.test.ts",
  "tests/decisions-24-11-d3-reprise.test.ts",
  "tests/decisions-24-11-d3-reprise2.test.ts",
  "tests/documents-interlocuteurs-phase3.test.ts",
  "tests/reprise-abonnement-accord.test.ts",
  "tests/horloge-avancee.test.ts",
  "tests/verrou-facturation.test.ts",
];
const jours = process.argv.length > 2 ? process.argv.slice(2).map(Number) : Array.from({ length: 60 }, (_, i) => i + 1);
if (jours.some(jour => !Number.isSafeInteger(jour) || jour < 0)) {
  throw new Error("Indiquez un ou plusieurs jours entiers positifs ou nuls.");
}

for (const jour of jours) {
  const resultat = spawnSync(process.execPath, [vitest, "run", "--maxWorkers=2", ...tests], {
    cwd: application,
    env: {
      ...process.env,
      GERIMMO_TEST_AVANCE_JOURS: String(jour),
      NODE_OPTIONS: [process.env.NODE_OPTIONS, horloge].filter(Boolean).join(" "),
    },
    encoding: "utf8",
  });
  if (resultat.error || resultat.status !== 0) {
    process.stderr.write(`Échec sur l’horloge avancée à J+${jour}.\n`);
    process.stderr.write(resultat.stdout ?? "");
    process.stderr.write(resultat.stderr ?? "");
    if (resultat.error) process.stderr.write(`${resultat.error.message}\n`);
    process.exit(1);
  }
}
console.log(`${tests.length} fichiers vérifiés pour ${jours.length} dates de recette, jusqu’à J+${Math.max(...jours)}.`);
