import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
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
