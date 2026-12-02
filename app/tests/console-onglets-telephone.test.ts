/**
 * Au téléphone, les onglets d'une rubrique de la console passent à la ligne au lieu de défiler sans barre visible
 * (audit « concurrent hostile » du 02/12/2026, complément de Codex : trois onglets difficiles à découvrir à 390 px).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

describe("onglets de la console sur téléphone", () => {
  it("passent à la ligne sous 640 px, sans défilement horizontal caché", () => {
    const regle = /@media \(max-width: 640px\) \{ \.admin-onglets-interieur \{([^}]*)\}/.exec(css);
    expect(regle, "règle des onglets au téléphone").not.toBeNull();
    expect(regle![1]).toContain("flex-wrap: wrap");
    expect(regle![1]).toContain("overflow-x: visible");
  });
});
