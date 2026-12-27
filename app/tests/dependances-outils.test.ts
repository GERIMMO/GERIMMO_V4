import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const verrou: { packages: Record<string, { version: string; dev?: boolean }> } =
  JSON.parse(readFileSync("package-lock.json", "utf8"));

// Q146 · Seuils corrigés de l’audit npm du 27/12/2026.
// Vérifier aussi les copies imbriquées qu’une mise à jour pourrait réintroduire.
test.each([
  ["body-parser", "2.4.0"],
  ["cross-spawn", "7.1.1"],
  ["vite", "8.3.7"],
])("%s reste un outil de développement en version corrigée", (outil, minimum) => {
  const copies = Object.entries(verrou.packages).filter(([chemin]) =>
    chemin.split("node_modules/").at(-1) === outil,
  );
  expect(copies.length).toBeGreaterThan(0);
  for (const [chemin, paquet] of copies) {
    expect(paquet.dev, chemin).toBe(true);
    expect(paquet.version, chemin).toMatch(/^\d+\.\d+\.\d+$/);
    expect(paquet.version.localeCompare(minimum, "fr", { numeric: true }), chemin)
      .toBeGreaterThanOrEqual(0);
  }
});
