import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

const JOUR = 86_400_000;

it("l’horloge avancée laisse les tests espionner puis restaurer Date.now", () => {
  const script = `
    const assert = require("node:assert/strict");
    const relire = Date.now.bind(Date);
    const avant = relire();
    Object.defineProperty(Date, "now", { value: () => relire() + 120_000, configurable: true, writable: true });
    assert.ok(Date.now() - avant >= 120_000);
    assert.ok(new Date().getTime() - avant < 10_000);
  `;
  expect(() => execFileSync(process.execPath, ["--require", "./tests/fixtures/horloge-avancee.cjs", "-e", script], {
    env: { ...process.env, NODE_OPTIONS: "", GERIMMO_TEST_AVANCE_JOURS: "30" },
  })).not.toThrow();
});

it("l’horloge avancée garde les méthodes statiques que le serveur copie dans son bac à sable", () => {
  const script = `
    const assert = require("node:assert/strict");
    const copie = Object.create(null, Object.getOwnPropertyDescriptors(Date));
    assert.equal(copie.parse("2026-12-03T00:00:00Z"), 1796256000000);
    assert.equal(copie.UTC(2026, 11, 3), 1796256000000);
  `;
  expect(() => execFileSync(process.execPath, ["--require", "./tests/fixtures/horloge-avancee.cjs", "-e", script], {
    env: { ...process.env, NODE_OPTIONS: "", GERIMMO_TEST_AVANCE_JOURS: "30" },
  })).not.toThrow();
});

it("l’horloge avancée atteint aussi le processus qui exécute les assertions", () => {
  const jours = Number(process.env.GERIMMO_TEST_AVANCE_JOURS ?? 0);
  const horlogeReelle = performance.timeOrigin + performance.now();
  expect(Math.abs(Date.now() - horlogeReelle - jours * JOUR)).toBeLessThan(10_000);
});
