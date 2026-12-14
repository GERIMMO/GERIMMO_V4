import { describe, expect, it } from "vitest";
import { calculerPlusValueImmobiliere, type CessionImmobiliere } from "@/lib/plus-value-immobiliere";

const base: CessionImmobiliere = {
  achat: "2016-06-02", vente: "2026-06-02", mode: "nue",
  prixAchat: 20_000_000, prixVente: 28_000_000, chargesAcquereur: 0, fraisVente: 200_000,
  fraisAchat: 0, modeFrais: "forfait", travaux: 0, modeTravaux: "forfait",
  amortissementsAchat: 0, amortissementsTravaux: 0, reference: "Vente de recette",
};

describe("Plus-value immobilière en nom propre", () => {
  it("applique les forfaits, les deux abattements et les impôts au prix corrigé", () => {
    expect(calculerPlusValueImmobiliere(base)).toMatchObject({
      annees: 10, tauxIR: 3000, tauxPS: 825, cessionCorrigee: 27_800_000, acquisitionCorrigee: 24_500_000,
      brute: 3_300_000, taxableIR: 2_310_000, taxablePS: 3_027_800, impot: 438_900, prelevements: 520_782, surtaxe: 0,
    });
  });
  it("isole les amortissements d’achat et de travaux après la réforme", () => {
    const lmnp = { ...base, mode: "lmnp" as const, modeTravaux: "reels" as const, travaux: 2_000_000,
      amortissementsTravaux: 200_000, amortissementsAchat: 1_500_000 };
    expect(calculerPlusValueImmobiliere(lmnp)).toMatchObject({ travaux: 1_800_000, acquisitionCorrigee: 21_800_000, brute: 6_000_000 });
    expect(calculerPlusValueImmobiliere({ ...lmnp, vente: "2025-02-14" })).toHaveProperty("erreur");
    expect(calculerPlusValueImmobiliere({ ...lmnp, vente: "2025-02-15" })).toHaveProperty("erreur");
    expect(calculerPlusValueImmobiliere({ ...lmnp, vente: "2025-02-16" })).toMatchObject({ brute: 6_000_000 });
    expect(calculerPlusValueImmobiliere({ ...lmnp, mode: "lmnp_residence_exclue", amortissementsAchat: 0 })).toMatchObject({ brute: 4_500_000 });
  });
  it("garde les prélèvements à 22 ans et applique une extinction à 30 ans", () => {
    expect(calculerPlusValueImmobiliere({ ...base, achat: "2004-06-02" })).toMatchObject({ annees: 22, taxableIR: 0, tauxPS: 2800, taxablePS: 2_376_000 });
    expect(calculerPlusValueImmobiliere({ ...base, achat: "1996-06-02" })).toMatchObject({ annees: 30, total: 0 });
    expect(calculerPlusValueImmobiliere({ ...base, achat: "2004-06-03" })).toMatchObject({ annees: 21, tauxIR: 9600 });
  });
  it("applique le lissage de la surtaxe et contrôle le prix d’exonération", () => {
    const simple = { ...base, achat: "2022-01-01", fraisVente: 0, modeFrais: "reels" as const, modeTravaux: "reels" as const };
    expect(calculerPlusValueImmobiliere({ ...simple, prixVente: 25_500_000 })).toMatchObject({ surtaxe: 85_000 });
    expect(calculerPlusValueImmobiliere({ ...simple, prixAchat: 1, prixVente: 1_500_000 })).toMatchObject({ exonerePetitPrix: true, total: 0 });
    expect(calculerPlusValueImmobiliere({ ...simple, prixAchat: 1, prixVente: 1_500_000, chargesAcquereur: 50000 })).toMatchObject({ exonerePetitPrix: false });
    expect(calculerPlusValueImmobiliere({ ...base, achat: "2021-06-02" })).toHaveProperty("erreur");
    expect(calculerPlusValueImmobiliere({ ...base, achat: "2021-06-01" })).toHaveProperty("total");
  });
});
