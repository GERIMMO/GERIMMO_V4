import { describe, expect, it } from "vitest";
import { verificationTransitionImpayes, historiqueDettePropose, signalementAideLogement } from "@/lib/impaye-aide-logement";

describe("le signalement d’un impayé en tiers payant", () => {
  const defauts = [
    { jour: "2026-10-05", detteCentimes: 39000 },
    { jour: "2026-11-05", detteCentimes: 78000 },
  ];
  it("en 2026, atteint exactement deux termes nets et laisse deux mois", () => {
    expect(signalementAideLogement("2026-11-04", defauts, 39000)).toBeNull();
    expect(signalementAideLogement("2026-11-05", defauts, 39000)).toEqual({
      constitution: "2026-11-05", limite: "2027-01-05",
    });
  });
  it("en 2027, dépasse strictement 450 €", () => {
    const solde = [
      { jour: "2027-01-05", detteCentimes: 45000 },
      { jour: "2027-02-05", detteCentimes: 45001 },
    ];
    expect(signalementAideLogement("2027-02-04", solde)).toBeNull();
    expect(signalementAideLogement("2027-02-05", solde)).toEqual({
      constitution: "2027-02-05", limite: "2027-04-05",
    });
  });
  it("en 2027, retient aussi trois mois après le premier défaut, même de 1 €", () => {
    const solde = [{ jour: "2027-01-31", detteCentimes: 100 }];
    expect(signalementAideLogement("2027-04-29", solde)).toBeNull();
    expect(signalementAideLogement("2027-04-30", solde)).toEqual({
      constitution: "2027-04-30", limite: "2027-06-30",
    });
  });
  it("efface le délai quand la dette est entièrement réglée", () => {
    expect(signalementAideLogement("2027-04-30", [...defauts, { jour: "2027-02-04", detteCentimes: 0 }])).toBeNull();
  });
});

describe("repères pour l’encart CAF", () => {
  it("en 2026, une échéance égale au 1er janvier 2027 exige une vérification", () => {
    expect(verificationTransitionImpayes("2026-12-02", { constitution: "2026-11-01", limite: "2027-01-01" })).toBe(true);
    expect(verificationTransitionImpayes("2026-12-02", { constitution: "2026-10-31", limite: "2026-12-31" })).toBe(false);
  });

  it("en 2027, un impayé constitué fin 2026 appelle la caisse, sans conclure au dépassement", () => {
    expect(verificationTransitionImpayes("2027-03-01", { constitution: "2026-12-15", limite: "2027-02-15" })).toBe(true);
    expect(verificationTransitionImpayes("2027-03-01", { constitution: "2027-01-01", limite: "2027-03-01" })).toBe(false);
  });

  it("garde un repère indicatif pour un épisode commencé en 2026, même au-delà de la date calculée", () => {
    const soldes = [
      { jour: "2026-12-15", detteCentimes: 10000 },
      { jour: "2027-01-10", detteCentimes: 46000 },
    ];
    const jour = "2027-04-01";
    const resultat = signalementAideLogement(jour, soldes);
    expect(resultat).toEqual({ constitution: "2027-01-10", limite: "2027-03-10" });
    expect(verificationTransitionImpayes(jour, resultat!, soldes)).toBe(true);

    const apresPaiement = [...soldes, { jour: "2027-01-20", detteCentimes: 0 },
      { jour: "2027-01-25", detteCentimes: 46000 }];
    const nouveau = signalementAideLogement(jour, apresPaiement);
    expect(verificationTransitionImpayes(jour, nouveau!, apresPaiement)).toBe(false);
  });

  it("propose des soldes nets modifiables et ne compte pas deux fois la CAF", () => {
    const termes = [{ periode: "2026-10-01", date_echeance: "2026-10-05", montant_du: 600 }, { periode: "2026-11-01", date_echeance: "2026-11-05", montant_du: 600 }];
    const paiements = [
      { mode: "caf", montant: 210, mois_caf: "2026-10-01", date_paiement: "2026-11-05" },
      { mode: "virement", montant: 390, date_paiement: "2026-10-10" },
    ];
    expect(historiqueDettePropose("2026-11-05", termes, paiements)).toEqual([
      { jour: "2026-10-05", detteCentimes: 39000 },
      { jour: "2026-10-10", detteCentimes: 0 },
      { jour: "2026-11-05", detteCentimes: 60000 },
    ]);
  });
});
