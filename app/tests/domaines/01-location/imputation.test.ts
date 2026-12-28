import { describe, expect, it } from "vitest";
import { imputerVersement, type Dette, type Versement } from "@/domaines/01-location/imputation";

const cible = { organisationId: "A", bailId: "bail-1" };
const identite = { compteId: "alice", organisationId: "A", role: "proprietaire_direct" } as const;
const contexte = {
  compteId: identite.compteId,
  adhesion: { ...identite, statut: "active" as const },
  lien: { ...identite, bailId: cible.bailId },
};
const paiement: Versement = {
  ...cible, datePaiement: "2024-06-05", montantCentimes: 30_000, appelDesigne: null,
};
const avril: Dette = {
  ...cible, appelId: "avril", dateNaissance: "2024-04-01", dateEcheance: "2024-04-05",
  rangInteret: 1, resteCentimes: 20_000,
};
const mai = { ...avril, appelId: "mai", dateNaissance: "2024-05-01", dateEcheance: "2024-05-05" };
const juin = { ...avril, appelId: "juin", dateNaissance: "2024-06-01", dateEcheance: "2024-06-05" };

describe("Répartition du versement", () => {
  it("sert d'abord l'appel désigné puis la dette échue la plus ancienne à intérêt égal", () => {
    const choix = { ...paiement, appelDesigne: "juin" };
    expect(imputerVersement(contexte, choix, [mai, juin, avril])).toEqual({
      affectations: [
        { appelId: "juin", montantCentimes: 20_000 },
        { appelId: "avril", montantCentimes: 10_000 },
      ],
      creditCentimes: 0,
    });
  });

  it("ne répartit pas entre deux dettes à égalité si le débiteur en désigne une", () => {
    const choix = { ...paiement, appelDesigne: "bis", montantCentimes: 10_000 };
    const bis = { ...avril, appelId: "bis" };
    expect(imputerVersement(contexte, choix, [avril, bis]).affectations)
      .toEqual([{ appelId: "bis", montantCentimes: 10_000 }]);
  });

  it("sans indication, traite les échéances atteintes puis l'intérêt puis l'ancienneté", () => {
    const future = { ...mai, dateEcheance: "2024-06-06" };
    const secondaire = { ...avril, rangInteret: 2 };
    expect(imputerVersement(contexte, paiement, [future, secondaire, juin]).affectations).toEqual([
      { appelId: "juin", montantCentimes: 20_000 },
      { appelId: "avril", montantCentimes: 10_000 },
    ]);
    const resultat = imputerVersement(contexte, paiement, [juin, avril, mai]);
    expect(resultat.affectations).toEqual([
      { appelId: "avril", montantCentimes: 20_000 }, { appelId: "mai", montantCentimes: 10_000 },
    ]);
    expect(imputerVersement(contexte, paiement, [mai, juin, avril])).toEqual(resultat);
  });

  it("partage au prorata à égalité et attribue le centime restant au plus fort reste", () => {
    const double = { ...avril, appelId: "bis", resteCentimes: 40_000 };
    const versement = { ...paiement, montantCentimes: 101 };
    const repartition = imputerVersement(contexte, versement, [avril, double]);
    expect(repartition.affectations).toEqual([
      { appelId: "avril", montantCentimes: 34 }, { appelId: "bis", montantCentimes: 67 },
    ]);
    expect(repartition.creditCentimes).toBe(0);
    expect(imputerVersement(contexte, versement, [double, avril])).toEqual(repartition);
  });

  it("conserve chaque centime, même si plusieurs parts ont le même reste", () => {
    const dettes = ["c", "a", "b"].map((appelId) => ({ ...avril, appelId, resteCentimes: 3 }));
    for (let montantCentimes = 1; montantCentimes <= 12; montantCentimes++) {
      const versement = { ...paiement, montantCentimes };
      const resultat = imputerVersement(contexte, versement, dettes);
      expect(imputerVersement(contexte, versement, [...dettes].reverse())).toEqual(resultat);
      const total = resultat.affectations.reduce((somme, part) => somme + part.montantCentimes, 0);
      expect(total).toBe(Math.min(9, montantCentimes));
      expect(total + resultat.creditCentimes).toBe(montantCentimes);
      expect(resultat.affectations.every((p) => p.montantCentimes > 0 && p.montantCentimes <= 3)).toBe(true);
    }
  });

  it("laisse le surplus en crédit, y compris si tout est déjà soldé", () => {
    const solde = { ...mai, resteCentimes: 0 };
    expect(imputerVersement(contexte, paiement, [avril, solde])).toEqual({
      affectations: [{ appelId: "avril", montantCentimes: 20_000 }], creditCentimes: 10_000,
    });
    expect(imputerVersement(contexte, paiement, [solde])).toEqual({ affectations: [], creditCentimes: 30_000 });
  });

  it("ne redirige pas silencieusement une désignation impossible", () => {
    const choix = { ...paiement, appelDesigne: "mai" };
    expect(() => imputerVersement(contexte, choix, [avril])).toThrow("désigné");
    expect(() => imputerVersement(contexte, choix, [avril, { ...mai, resteCentimes: 0 }])).toThrow("désigné");
  });

  it("R4 — refuse la saisie au locataire et au garant ainsi que les références étrangères", () => {
    for (const role of ["locataire", "garant"] as const) {
      const acteur = { ...contexte, adhesion: { ...contexte.adhesion, role }, lien: { ...contexte.lien, role } };
      expect(() => imputerVersement(acteur, paiement, [avril])).toThrow("Accès refusé");
    }
    for (const changement of [{ organisationId: "B" }, { bailId: "autre" }]) {
      expect(() => imputerVersement(contexte, { ...paiement, ...changement }, [avril])).toThrow("Accès refusé");
      expect(() => imputerVersement(contexte, paiement, [avril, { ...mai, ...changement }])).toThrow("Accès refusé");
    }
  });

  it.each([0, -1, 0.1, Number.MAX_SAFE_INTEGER + 1])("refuse un versement invalide de %s", (montantCentimes) => {
    expect(() => imputerVersement(contexte, { ...paiement, montantCentimes }, [avril])).toThrow(RangeError);
  });

  it("refuse les doublons, les dates impossibles et les données de dette incomplètes", () => {
    expect(() => imputerVersement(contexte, paiement, [avril, avril])).toThrow("dupliquée");
    for (const changement of [{ dateEcheance: "2024-04-31" }, { resteCentimes: -1 }, { rangInteret: 0 }]) {
      expect(() => imputerVersement(contexte, paiement, [{ ...avril, ...changement }])).toThrow(RangeError);
    }
  });
});
