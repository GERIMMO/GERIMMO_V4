/**
 * Au téléphone, les onglets d'une rubrique de la console passent à la ligne au lieu de défiler sans barre visible
 * (audit « concurrent hostile » du 02/12/2026, complément de Codex : trois onglets difficiles à découvrir à 390 px).
 * Audit visuel du 15/12/2026, lot B : passés à la ligne un par un, ils s'empilaient ; ils vont désormais deux par ligne
 * (grille), toujours tous visibles et sans défilement caché.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

describe("onglets de la console sur téléphone", () => {
  it("passent à la ligne sous 640 px, deux par ligne, sans défilement horizontal caché", () => {
    const regle = /@media \(max-width: 640px\) \{ \.admin-onglets-interieur \{([^}]*)\}/.exec(css);
    expect(regle, "règle des onglets au téléphone").not.toBeNull();
    expect(regle![1]).toContain("display: grid");
    expect(regle![1]).toContain("grid-template-columns: repeat(2, minmax(0, 1fr))");
    expect(regle![1]).toContain("overflow-x: visible");
    // Le libellé revient à la ligne dans sa case plutôt que de déborder.
    expect(css).toMatch(/@media \(max-width: 640px\) \{ \.admin-onglets-interieur \{[^}]*\} \.admin-onglet \{[^}]*white-space: normal/);
  });
});
