import { describe, expect, it } from "vitest";
import type { ContexteBail } from "@/domaines/01-location/acces";
import { calculerTerme, type BailPourTerme } from "@/domaines/01-location/terme";

const bail: BailPourTerme = {
  organisationId: "A", bailId: "bail-1",
  premierJourDu: "2024-04-16", dernierJourDu: null,
  loyerHcCentimes: 80_000, chargesCentimes: 10_000,
};

function contexte(role: "proprietaire_direct" | "locataire" | "garant"): ContexteBail {
  const identite = { compteId: "alice", organisationId: "A", role };
  return {
    compteId: identite.compteId,
    adhesion: { ...identite, statut: "active" },
    lien: { ...identite, bailId: bail.bailId },
  };
}

const proprietaire = contexte("proprietaire_direct");
const avril = "2024-04-01";

describe("Terme mensuel en centimes", () => {
  it("R5 — compte les 15 derniers jours d'avril et sépare loyer et charges", () => {
    expect(calculerTerme(proprietaire, bail, avril)).toEqual({
      periode: avril, du: "2024-04-16", au: "2024-04-30", joursDus: 15, joursMois: 30,
      loyerHcCentimes: 40_000, chargesCentimes: 5_000, montantDuCentimes: 45_000,
    });
  });

  it("compte le seul 29 février sur les 29 jours du mois bissextile", () => {
    const jour = { ...bail, premierJourDu: "2024-02-29", dernierJourDu: "2024-02-29" };
    expect(calculerTerme(proprietaire, jour, "2024-02-01")).toMatchObject({
      joursDus: 1, joursMois: 29, loyerHcCentimes: 2_759,
      chargesCentimes: 345, montantDuCentimes: 3_104,
    });
  });

  it("arrondit chaque composante au demi-centime avant l'addition", () => {
    const fin = { ...bail, premierJourDu: "2023-12-01", dernierJourDu: "2024-04-15",
      loyerHcCentimes: 80_001, chargesCentimes: 10_001 };
    expect(calculerTerme(proprietaire, fin, avril)).toMatchObject({
      du: avril, au: fin.dernierJourDu, joursDus: 15,
      loyerHcCentimes: 40_001, chargesCentimes: 5_001, montantDuCentimes: 45_002,
    });
  });

  it.each([
    ["2025-02-01", 28], ["2025-03-01", 31], ["2025-10-01", 31], ["2025-12-01", 31],
  ] as const)("garde un mois complet au %s, y compris au changement d'heure", (periode, jours) => {
    expect(calculerTerme(contexte("locataire"), bail, periode)).toMatchObject({
      joursMois: jours, joursDus: jours, montantDuCentimes: 90_000,
    });
  });

  it("ne produit aucun terme hors de l'intervalle dû", () => {
    const court = { ...bail, dernierJourDu: "2024-04-30" };
    expect(calculerTerme(proprietaire, court, "2024-03-01")).toBeNull();
    expect(calculerTerme(proprietaire, court, "2024-05-01")).toBeNull();
  });

  it.each([
    { premierJourDu: "2025-02-29" }, { dernierJourDu: "2024-04-31" },
    { dernierJourDu: "2024-04-15" }, { premierJourDu: "2024-4-1" },
    { loyerHcCentimes: -1 }, { chargesCentimes: 0.1 }, { loyerHcCentimes: NaN },
    { chargesCentimes: Number.MAX_SAFE_INTEGER },
  ])("rejette les données de calcul invalides %o", (changement) => {
    expect(() => calculerTerme(proprietaire, { ...bail, ...changement }, avril)).toThrow(RangeError);
  });

  it("refuse deux représentations possibles du même mois", () => {
    expect(() => calculerTerme(proprietaire, bail, "2024-04-02")).toThrow("premier du mois");
  });

  it("R4 — vérifie la portée avant de révéler le moindre détail du calcul", () => {
    for (const acteur of [null, contexte("garant")]) {
      expect(() => calculerTerme(acteur, bail, avril)).toThrow("Accès refusé");
    }
    for (const cible of [{ ...bail, bailId: "bail-2" }, { ...bail, organisationId: "B" }]) {
      expect(() => calculerTerme(proprietaire, cible, "invalide")).toThrow("Accès refusé");
    }
  });
});
