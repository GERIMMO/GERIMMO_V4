/**
 * QUOTES-PARTS D'UNE COLOCATION — audit des écrans du 05/12/2026 (constat de Codex, n° 34 de la synthèse).
 *
 * Observé sur les deux bancs locaux : « quote-part cumulée 050 % » au-dessus d'une ligne à 50 %. Cause : l'écran du
 * bail additionnait les valeurs telles quelles, et l'API du banc rend les numeric en texte. En production, PostgREST
 * rend un nombre : le total était juste, mais une part décimale s'écrivait avec un point (« 33.33 % »).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formaterQuotePart, quotePartCumulee } from "@/lib/quote-part";

describe("quotePartCumulee", () => {
  it("additionne des nombres, même quand l'API rend du texte", () => {
    expect(quotePartCumulee(["50", null])).toBe(50);
    expect(quotePartCumulee([50, "50"])).toBe(100);
  });
  it("au centième de pourcent : trois tiers font 99,99, pas une poussière de flottant", () => {
    expect(quotePartCumulee([33.33, "33.33", 33.33])).toBe(99.99);
    expect(quotePartCumulee([0.1, 0.2])).toBe(0.3);
  });
  it("aucune part renseignée : 0, sans NaN", () => {
    expect(quotePartCumulee([null, undefined])).toBe(0);
    expect(quotePartCumulee(["abc"])).toBe(0);
  });
});

describe("formaterQuotePart", () => {
  it("écrit le pourcentage à la française", () => {
    expect(formaterQuotePart(50)).toBe("50 %");
    expect(formaterQuotePart("33.33")).toBe("33,33 %");
    expect(formaterQuotePart(99.99)).toBe("99,99 %");
  });
});

describe("l'écran du bail utilise ces deux fonctions", () => {
  const source = readFileSync("src/app/agence/[orgId]/baux/[bailId]/formulaire-colocation.tsx", "utf8");
  it("le total et chaque part passent par lib/quote-part", () => {
    expect(source).toContain("quotePartCumulee(colocataires.map((c) => c.quote_part))");
    expect(source).toContain("quote-part cumulée {formaterQuotePart(totalQp)}");
    expect(source).toContain("{formaterQuotePart(c.quote_part)}");
    expect(source).not.toMatch(/s \+ \(c\.quote_part \?\? 0\)/);
  });
});
