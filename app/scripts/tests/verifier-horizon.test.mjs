import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("l’horizon découvre toute la suite sans base et transmet l’horloge aux outils lancés ailleurs", async () => {
  const app = await mkdtemp(join(tmpdir(), "gerimmo horizon "));
  try {
    for (const chemin of ["scripts/tests", "tests/fixtures", "node_modules/vitest", "e2e"]) {
      await mkdir(join(app, chemin), { recursive: true });
    }
    const verificateur = join(app, "scripts/tests/verifier-horizon.mjs");
    await copyFile(new URL("./verifier-horizon.mjs", import.meta.url), verificateur);
    await copyFile(new URL("../../tests/fixtures/horloge-avancee.cjs", import.meta.url), join(app, "tests/fixtures/horloge-avancee.cjs"));
    await writeFile(join(app, "node_modules/vitest/vitest.mjs"), `
      import assert from "node:assert/strict";
      import { execFileSync } from "node:child_process";
      assert.deepEqual(process.argv.slice(2).filter(arg => !arg.startsWith("--")), ["run"]);
      assert.equal(process.env.SUPABASE_DB_URL, undefined);
      assert.equal(process.env.SUPALOCAL_DB, undefined);
      assert.equal(process.env.GERIMMO_TEST_AVANCE_JOURS, "60");
      assert.equal(process.env.GERIMMO_TEST_HORIZON, "1");
      execFileSync(process.execPath, ["-e", 'if (Math.abs(Date.now()-performance.timeOrigin-performance.now()-60*86400000)>10000) process.exit(1)'], { cwd: "e2e" });
    `);
    const resultat = spawnSync(process.execPath, [verificateur], {
      cwd: app,
      env: { ...process.env, SUPABASE_DB_URL: "postgres://localhost/banc-fictif", SUPALOCAL_DB: "postgres://localhost/banc-fictif" },
      encoding: "utf8",
    });
    assert.equal(resultat.status, 0, resultat.stderr || resultat.stdout);
  } finally {
    await rm(app, { recursive: true, force: true });
  }
});

test("refuse de lancer quand .env.local redonnerait une base ou un service retiré", async () => {
  const app = await mkdtemp(join(tmpdir(), "gerimmo horizon local "));
  try {
    for (const chemin of ["scripts/tests", "tests/fixtures", "node_modules/vitest"]) await mkdir(join(app, chemin), { recursive: true });
    const verificateur = join(app, "scripts/tests/verifier-horizon.mjs");
    await copyFile(new URL("./verifier-horizon.mjs", import.meta.url), verificateur);
    await copyFile(new URL("../../tests/fixtures/horloge-avancee.cjs", import.meta.url), join(app, "tests/fixtures/horloge-avancee.cjs"));
    const lance = join(app, "vitest-lance");
    await writeFile(join(app, "node_modules/vitest/vitest.mjs"), `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(lance)}, "oui");`);
    // L'environnement de la CI définit déjà des bases de test (GERIMMO_AUTH_REEL_DB…) : on part d'un environnement sans
    // aucune base ni service, pour que seul `.env.local` en apporte.
    const retires = new Set(["SUPABASE_DB_URL", "SUPALOCAL_DB", "GERIMMO_PILOTE_DB", "GERIMMO_HISTORIQUE_DB", "GERIMMO_ALERTES_TEST_DB",
      "GERIMMO_AUTH_REEL_DB", "SIGNATURE_TEST_DB_URL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SERVICE_ROLE_KEY", "GERIMMO_AUTH_REEL_URL", "GERIMMO_AUTH_REEL_SERVICE", "POSTGREST_REEL_URL",
      "POSTGREST_REEL_JWT_SECRET", "SIGNATURE_TEST_API_URL", "PLANNING_CONFLITS_CONCURRENCE", "GERIMMO_ARTISAN_CLIENTS_LOCAUX",
      "GERIMMO_ARTISAN_REGLEMENTS_LOCAUX"]);
    const sansBase = Object.fromEntries(Object.entries(process.env).filter(([nom]) => !retires.has(nom)));
    const essayer = (contenu, args = [], env = {}) => writeFile(join(app, ".env.local"), contenu).then(() => spawnSync(process.execPath, [verificateur, ...args], {
      cwd: app, env: { ...sansBase, ...env }, encoding: "utf8",
    }));
    // Hors base : une base du poste dans .env.local arrête tout, avant Vitest.
    const refus = await essayer('SUPABASE_DB_URL="postgresql://postgres:x@127.0.0.1:5432/ma_base"\n# SUPALOCAL_DB=ignore\n');
    assert.notEqual(refus.status, 0);
    assert.match(refus.stderr, /\.env\.local définit SUPABASE_DB_URL :/);
    await assert.rejects(readFile(lance, "utf8"));
    // Une ligne vide ou commentée ne gêne pas ; Vitest est alors lancé.
    const accepte = await essayer("SUPABASE_DB_URL=\nNEXT_PUBLIC_SITE_URL=http://localhost:3000\n");
    assert.equal(accepte.status, 0, accepte.stderr || accepte.stdout);
    assert.equal(await readFile(lance, "utf8"), "oui");
    // Avec base : une base de .env.local que l'environnement ne donne pas échapperait au contrôle.
    const avecBase = await essayer("GERIMMO_AUTH_REEL_DB=postgresql://postgres:x@127.0.0.1:5432/autre\n", ["--avec-base"],
      { SUPABASE_DB_URL: "postgresql://postgres:x@127.0.0.1:5432/gerimmo_ci_sql" });
    assert.notEqual(avecBase.status, 0);
    assert.match(avecBase.stderr, /\.env\.local définit GERIMMO_AUTH_REEL_DB :/);
  } finally {
    await rm(app, { recursive: true, force: true });
  }
});
