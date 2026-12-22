import { describe, expect, it } from "vitest";
import { construireEcheancier } from "@/domaines/01-location/echeancier";

const identite = { compteId: "alice", organisationId: "A", role: "proprietaire_direct" } as const;
const contexte = {
  compteId: identite.compteId,
  adhesion: { ...identite, statut: "active" as const },
  lien: { ...identite, bailId: "bail-1" },
};
const bail = {
  organisationId: "A", bailId: "bail-1", premierJourDu: "2024-04-16",
  dernierJourDu: "2024-06-15", loyerHcCentimes: 80_000, chargesCentimes: 10_000,
  paiementEcheance: "echoir" as const, jourEcheance: 5,
};
const suivi = {
  organisationId: "A", bailId: "bail-1",
  premierePeriode: "2024-03-01", dernierePeriode: "2024-07-01", soldeAnterieurCentimes: 12_345,
};

describe("Échéancier du bail", () => {
  it("limite les appels aux mois dus et garde le report en dehors des loyers", () => {
    const resultat = construireEcheancier(contexte, bail, suivi);
    expect(resultat.soldeAnterieurCentimes).toBe(12_345);
    expect(resultat.appels.map((a) => [a.periode, a.dateEcheance, a.montantDuCentimes])).toEqual([
      ["2024-04-01", "2024-04-16", 45_000],
      ["2024-05-01", "2024-05-05", 90_000],
      ["2024-06-01", "2024-06-05", 45_000],
    ]);
    const credit = construireEcheancier(contexte, bail, { ...suivi, soldeAnterieurCentimes: -50 });
    expect(credit).toEqual({ appels: resultat.appels, soldeAnterieurCentimes: -50 });
  });

  it("reconstruit uniquement le mois manquant, même en cas de rejeu désordonné", () => {
    const initial = construireEcheancier(contexte, bail, suivi);
    const [avril, , juin] = initial.appels;
    const reprise = construireEcheancier(contexte, bail, suivi, [juin, avril]);
    expect(reprise).toEqual(initial);
    expect(construireEcheancier(contexte, bail, suivi, reprise.appels)).toEqual(initial);
    const nouveau = { ...bail, loyerHcCentimes: 82_000 };
    const relance = construireEcheancier(contexte, nouveau, suivi, [avril]);
    expect(relance.appels[0]).toEqual(avril);
    expect(relance.appels[1].loyerHcCentimes).toBe(82_000);
  });

  it("respecte le premier mois suivi lors d'une reprise de gestion", () => {
    const reprise = { ...suivi, premierePeriode: "2024-05-01" };
    const resultat = construireEcheancier(contexte, bail, reprise);
    expect(resultat.appels.map((a) => a.periode)).toEqual(["2024-05-01", "2024-06-01"]);
    expect(resultat.soldeAnterieurCentimes).toBe(12_345);
  });

  it("passe en janvier pour une échéance de décembre à terme échu", () => {
    const enCours = { ...bail, dernierJourDu: null, paiementEcheance: "echu" as const, jourEcheance: 28 };
    const hiver = { ...suivi, premierePeriode: "2024-12-01", dernierePeriode: "2025-01-01" };
    expect(construireEcheancier(contexte, enCours, hiver).appels.map((a) => a.dateEcheance))
      .toEqual(["2025-01-28", "2025-02-28"]);
  });

  it("R4 — refuse tout mélange entre baux, organisations ou comptes", () => {
    const [appel] = construireEcheancier(contexte, bail, suivi).appels;
    for (const difference of [{ organisationId: "B" }, { bailId: "bail-2" }]) {
      expect(() => construireEcheancier(contexte, { ...bail, ...difference }, suivi)).toThrow("Accès refusé");
      expect(() => construireEcheancier(contexte, bail, { ...suivi, ...difference })).toThrow("Accès refusé");
      expect(() => construireEcheancier(contexte, bail, suivi, [{ ...appel, ...difference }]))
        .toThrow("Accès refusé");
    }
    const autreCompte = { ...contexte, compteId: "bob" };
    expect(() => construireEcheancier(autreCompte, bail, suivi)).toThrow("Accès refusé");
  });

  it("refuse un historique ambigu pour une même période", () => {
    const [appel] = construireEcheancier(contexte, bail, suivi).appels;
    expect(() => construireEcheancier(contexte, bail, suivi, [appel, { ...appel, montantDuCentimes: 1 }]))
      .toThrow("même période");
  });

  it.each([0, 29, 1.5])("refuse le jour d'échéance %s", (jourEcheance) => {
    expect(() => construireEcheancier(contexte, { ...bail, jourEcheance }, suivi)).toThrow(RangeError);
  });

  it.each([
    { premierePeriode: "2024-08-01" }, { dernierePeriode: "2024-13-01" },
    { premierePeriode: "2024-04-15" }, { soldeAnterieurCentimes: 1.2 },
  ])("rejette une fenêtre ou un report invalide %o", (changement) => {
    expect(() => construireEcheancier(contexte, bail, { ...suivi, ...changement })).toThrow(RangeError);
  });
});
