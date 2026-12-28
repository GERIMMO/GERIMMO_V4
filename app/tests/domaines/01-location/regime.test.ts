import { expect, test } from "vitest";
import { controlerRegime, type RegimeBail } from "@/domaines/01-location/regime";

const titulaire = { compteId: "alice", organisationId: "ici", role: "proprietaire_direct" } as const;
const contexte = {
  compteId: titulaire.compteId,
  adhesion: { ...titulaire, statut: "active" } as const,
  lien: { ...titulaire, bailId: "bail" },
};

const ordinaire: RegimeBail = {
  organisationId: "ici", bailId: "bail", qualiteVerifiee: "Personne physique",
  regime: "nu", etudiantVerifie: false, debut: "2026-09-01", dernierJour: "2029-08-31",
  loyerHcCentimes: 80001, depotCentimes: 80001, moisPayablesDavance: 1,
};
function controler(modifications: Partial<RegimeBail> = {}) {
  return controlerRegime(contexte, { ...ordinaire, ...modifications });
}

test.each(["Personne physique", "Indivision (personnes physiques)", "SCI familiale"] as const)(
  "nu ordinaire, trois ans au minimum pour %s", qualiteVerifiee => {
    expect(controler({ qualiteVerifiee })).toEqual({
      dureeMinimaleMois: 36, reconductionTaciteMois: 36, plafondCentimes: 80001,
    });
    expect(controler({ qualiteVerifiee, dernierJour: "2029-08-30" }).erreur).toMatch(/3 ans/);
    expect(controler({ qualiteVerifiee, dernierJour: "2030-08-31" }).reconductionTaciteMois).toBe(36);
  },
);

test.each(["SCI", "Personne morale"] as const)("nu, trois ans refusés et six ans requis pour %s", qualiteVerifiee => {
  expect(controler({ qualiteVerifiee }).erreur).toMatch(/6 ans/);
  expect(controler({ qualiteVerifiee, dernierJour: "2032-08-30" }).erreur).toMatch(/6 ans/);
  expect(controler({ qualiteVerifiee, dernierJour: "2032-08-31" })).toEqual({
    dureeMinimaleMois: 72, reconductionTaciteMois: 72, plafondCentimes: 80001,
  });
});

test("la qualité absente ne permet pas de retenir la durée la plus courte", () => {
  expect(controler({ qualiteVerifiee: null }).erreur).toMatch(/qualité/);
  expect(controler({ qualiteVerifiee: "inconnue" as RegimeBail["qualiteVerifiee"] }).erreur).toMatch(/qualité/);
  expect(controler({ regime: "mobilite" as RegimeBail["regime"] }).erreur).toMatch(/régime/);
});

test("meublé ordinaire, au moins douze mois même avec une SCI ou un étudiant", () => {
  const meuble = { regime: "meuble", qualiteVerifiee: "SCI", etudiantVerifie: true } as const;
  expect(controler({ ...meuble, dernierJour: "2027-08-30" }).erreur).toMatch(/un an/);
  expect(controler({ ...meuble, dernierJour: "2027-08-31" })).toEqual({
    dureeMinimaleMois: 12, reconductionTaciteMois: 12, plafondCentimes: 160002,
  });
  expect(controler(meuble).reconductionTaciteMois).toBe(12);
});

test("neuf mois convenus, qualité d'étudiant vérifiée et aucune reconduction tacite", () => {
  const etudiant = { regime: "meuble_etudiant", dernierJour: "2027-05-31" } as const;
  expect(controler(etudiant).erreur).toMatch(/étudiant/);
  expect(controler({ ...etudiant, etudiantVerifie: true })).toEqual({
    dureeMinimaleMois: 9, reconductionTaciteMois: null, plafondCentimes: 160002,
  });
  for (const dernierJour of ["2027-05-30", "2027-06-01", "2027-08-31"]) {
    expect(controler({ ...etudiant, etudiantVerifie: true, dernierJour }).erreur).toMatch(/neuf mois/);
  }
});

test("dates civiles réelles, jour de fin inclus, changement de mois et année bissextile", () => {
  expect(controler({ debut: "2026-02-29" }).erreur).toMatch(/dates/);
  expect(controler({ dernierJour: "2029-02-29" }).erreur).toMatch(/dates/);
  expect(controler({ dernierJour: "2026-08-31" }).erreur).toMatch(/précède/);
  expect(controler({ debut: "9999-01-01", dernierJour: "9999-12-31" }).erreur).toBeTruthy();
  expect(controler({ debut: "2024-02-29", dernierJour: "2027-02-27" }).dureeMinimaleMois).toBe(36);
  expect(controler({ debut: "2024-02-29", dernierJour: "2027-02-26" }).erreur).toMatch(/3 ans/);
  expect(controler({ debut: "2027-03-01", dernierJour: "2028-02-29", regime: "meuble" }).dureeMinimaleMois).toBe(12);
});

test.each([
  ["nu", 80001], ["meuble", 160002], ["meuble_etudiant", 160002],
] as const)("dépôt %s, plafond hors charges au centime et avance supérieure à deux mois", (regime, plafond) => {
  const parametres = { regime, etudiantVerifie: true,
    dernierJour: regime === "meuble_etudiant" ? "2027-05-31" : ordinaire.dernierJour };
  for (const moisPayablesDavance of [0, 1, 2]) {
    const bail = { ...parametres, moisPayablesDavance };
    expect(controler({ ...bail, depotCentimes: plafond }).plafondCentimes).toBe(plafond);
    expect(controler({ ...bail, depotCentimes: plafond + 1 }).erreur).toMatch(/hors charges/);
    expect(controler({ ...bail, depotCentimes: 0 }).plafondCentimes).toBe(plafond);
  }
  const avance = { ...parametres, moisPayablesDavance: 3 };
  expect(controler({ ...avance, depotCentimes: 1 }).erreur).toMatch(/Aucun dépôt/);
  expect(controler({ ...avance, depotCentimes: 0 }).plafondCentimes).toBe(0);
  expect(controler({ ...avance, moisPayablesDavance: 1, depotCentimes: plafond }).plafondCentimes).toBe(plafond);
});

test.each([
  { depotCentimes: -1 }, { depotCentimes: 0.1 }, { loyerHcCentimes: 0 }, { loyerHcCentimes: Infinity },
  { loyerHcCentimes: Number.MAX_SAFE_INTEGER, regime: "meuble" }, { moisPayablesDavance: -1 }, { moisPayablesDavance: 0.5 },
] as const)("valeurs invalides refusées %#", modifications => {
  expect(controler(modifications).erreur).toBeTruthy();
});

test("R4, aucune information sans accès de préparation à ce bail", () => {
  expect(() => controlerRegime(null, ordinaire)).toThrow("Accès refusé");
  expect(() => controler({ organisationId: "ailleurs", qualiteVerifiee: null })).toThrow("Accès refusé");
  expect(() => controler({ bailId: "autre" })).toThrow("Accès refusé");
  for (const role of ["garant", "locataire"] as const) {
    const tiers = { ...contexte, adhesion: { ...contexte.adhesion, role }, lien: { ...contexte.lien, role } };
    expect(() => controlerRegime(tiers, ordinaire)).toThrow("Accès refusé");
  }
});
