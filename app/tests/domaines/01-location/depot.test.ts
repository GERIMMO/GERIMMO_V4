import { expect, test } from "vitest";
import { preparerDepot, type DossierDepot, type Retenue } from "@/domaines/01-location/depot";
import type { ContexteBail } from "@/domaines/01-location/acces";

const bail = { organisationId: "ici", lotId: "lot", bailId: "bail" };
const titulaire = { compteId: "bailleur", organisationId: bail.organisationId, role: "proprietaire_direct" } as const;
const contexte: ContexteBail = {
  compteId: titulaire.compteId, adhesion: { ...titulaire, statut: "active" }, lien: { ...titulaire, bailId: bail.bailId },
};
const sortie = { ...bail, edlId: "sortie" };
const remise = { ...bail, le: "2024-01-31", preuveId: "remise", definitiveVerifiee: true };
const justificatif = { ...bail, documentId: "devis", disponible: true, verifiee: true };
const grille = { ...bail, reference: "grille-verifiee", ageMois: 30, dureeMois: 120, lineaireVerifiee: true };
const validation = { ...sortie, ligneId: "sol", compteId: titulaire.compteId, documentId: "devis", montantCentimes: 9000 };
const reparation: Retenue = {
  ...sortie, nature: "degradation", ligneId: "sol", libelle: "Réparer le sol", coutCentimes: 12000,
  elementId: "repere-sol", imputable: true, grille, justificatif, validation,
};
const loyer: Retenue = {
  ...sortie, ligneId: "impaye", nature: "loyer", libelle: "Loyer restant dû", coutCentimes: 74000,
  justificatif: { ...justificatif, documentId: "relance" },
  validation: { ...validation, ligneId: "impaye", montantCentimes: 74000, documentId: "relance" },
};
const dossier: DossierDepot = {
  ...sortie, depotRecuCentimes: 80000, entreeId: "entree", conformite: "non_conforme",
  ecarts: ["repere-sol"], remise, lignes: [reparation],
};
const calculer = (modif: Partial<DossierDepot> = {}) => preparerDepot(contexte, { ...dossier, ...modif }, "2026-03-01");

test("R10, dépôt de 800 €, réparation de 120 € moins 30 € de vétusté, reste à rendre 710 €", () => {
  const avant = structuredClone(dossier);
  const resultat = calculer();
  expect(resultat).toMatchObject({
    remiseLe: "2024-01-31", echeance: "2024-03-31", alerte: "2024-03-31",
    lignes: [{ etat: "validee", coutCentimes: 12000, decoteCentimes: 3000, retenuCentimes: 9000, documentId: "devis" }],
    impayesCentimes: 0, degradationsCentimes: 9000, solde: { aRendreCentimes: 71000, excedentCentimes: 0 },
  });
  expect(calculer()).toEqual(resultat);
  expect(dossier).toEqual(avant);
});

test.each([
  ["2024-01-31", "2024-02-29"], ["2025-01-31", "2025-02-28"], ["2025-12-15", "2026-01-15"],
])("un mois après les clés du %s si conforme, même en présence d’un impayé", (le, echeance) => {
  expect(calculer({ remise: { ...remise, le }, conformite: "conforme", lignes: [loyer] }))
    .toMatchObject({ echeance, alerte: echeance, solde: { aRendreCentimes: 6000 } });
});

test("pas de départ du délai ni de solde sans restitution définitive vérifiée", () => {
  for (const piece of [null, { ...remise, definitiveVerifiee: false }]) {
    expect(calculer({ remise: piece })).toMatchObject({ remiseLe: null, echeance: null, alerte: null, solde: null });
  }
  for (const modif of [{ preuveId: "" }, { le: "2025-02-29" }, { le: "2026-03-02" }]) {
    expect(() => calculer({ remise: { ...remise, ...modif } })).toThrow();
  }
});

test("Q136, la seule usure ne justifie ni retenue ni attribution automatique de deux mois", () => {
  const usure: Retenue = { ...loyer, nature: "usure", validation: null, justificatif: null };
  expect(calculer({ conformite: null, lignes: [usure] })).toMatchObject({
    alerte: "2024-02-29", echeance: null, lignes: [{ etat: "exclue", retenuCentimes: 0 }],
    solde: { aRendreCentimes: 80000 },
  });
  expect(calculer({ lignes: [{ ...usure, validation: loyer.validation }] }).solde).toBeNull();
});

test("une dégradation sans entrée, sans écart concordant ou sur constats conformes reste bloquée", () => {
  for (const modif of [{ entreeId: null }, { ecarts: ["autre"] }, { conformite: "conforme" as const }]) {
    expect(calculer(modif)).toMatchObject({ lignes: [{ etat: "a_verifier", retenuCentimes: 0 }], solde: null });
  }
  expect(calculer({ entreeId: null, lignes: [loyer] })).toMatchObject({
    echeance: null, alerte: "2024-02-29", solde: { aRendreCentimes: 6000 },
  });
});

test("la vétusté s’applique au centime, sans grille arbitraire ni retenue sur un élément amorti", () => {
  const essai = (ageMois: number, dureeMois: number, coutCentimes = 90000) => calculer({
    lignes: [{ ...reparation, grille: { ...grille, ageMois, dureeMois }, coutCentimes, validation: null }],
  }).lignes[0];
  expect(essai(36, 84)).toMatchObject({ propositionCentimes: 51429, decoteCentimes: 38571, retenuCentimes: 0 });
  expect(essai(1, 2, 101).propositionCentimes).toBe(51);
  expect(essai(0, 84).propositionCentimes).toBe(90000);
  for (const age of [84, 85]) expect(essai(age, 84)).toMatchObject({ etat: "exclue", propositionCentimes: 0 });
  expect(essai(-1, 84).etat).toBe("a_verifier");
  expect(essai(1, 0).etat).toBe("a_verifier");
  for (const g of [null, { ...grille, lineaireVerifiee: false }, { ...grille, reference: "" }]) {
    expect(calculer({ lignes: [{ ...reparation, grille: g }] }).solde).toBeNull();
  }
  expect(calculer({ lignes: [{ ...reparation, imputable: false, validation: null }] }).solde?.aRendreCentimes).toBe(80000);
});

test("Q49, pièce manquante ou purgée, le délai continue mais le solde est bloqué", () => {
  for (const piece of [null, { ...justificatif, disponible: false }, { ...justificatif, verifiee: false }]) {
    expect(calculer({ lignes: [{ ...reparation, justificatif: piece }] })).toMatchObject({
      echeance: "2024-03-31", lignes: [{ etat: "justificatif_manquant", retenuCentimes: 0 }], solde: null,
    });
  }
  expect(calculer({ lignes: [{ ...loyer, justificatif: null }] }).solde).toBeNull();
});

test("le chiffrage seul ne déduit rien, changer de montant ou de devis demande une nouvelle validation", () => {
  for (const choix of [null, { ...validation, documentId: "autre" }, { ...validation, montantCentimes: 12000 }]) {
    expect(calculer({ lignes: [{ ...reparation, validation: choix }] })).toMatchObject({
      lignes: [{ etat: "a_valider", propositionCentimes: 9000, retenuCentimes: 0 }], solde: null,
    });
  }
});

test("un document peut justifier deux lignes distinctes, sans réutiliser une décision", () => {
  const ligne = { ...reparation, ligneId: "mur", elementId: "repere-mur", validation: { ...validation, ligneId: "mur" } };
  expect(calculer({ ecarts: [...dossier.ecarts, "repere-mur"], lignes: [reparation, ligne] }).solde?.aRendreCentimes).toBe(62000);
  expect(() => calculer({ lignes: [reparation, reparation] })).toThrow("Ligne");
  expect(() => calculer({ lignes: [{ ...ligne, validation }] })).toThrow("Accès");
});

test("les impayés priment sur les dégradations, le solde nul ou excédentaire ne produit pas de paiement", () => {
  const attendu = { aRendreCentimes: 0, excedentCentimes: 3000, imputeImpayesCentimes: 74000, imputeDegradationsCentimes: 6000 };
  for (const lignes of [[loyer, reparation], [reparation, loyer]]) expect(calculer({ lignes }).solde).toEqual(attendu);
  expect(calculer({ depotRecuCentimes: 9000 }).solde).toMatchObject({ aRendreCentimes: 0, excedentCentimes: 0 });
  expect(calculer({ depotRecuCentimes: 0, lignes: [] }).solde?.aRendreCentimes).toBe(0);
});

test("refuser les fractions de centime, les montants négatifs et un cumul non représentable", () => {
  for (const n of [-1, 0.1, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => calculer({ depotRecuCentimes: n })).toThrow("Montant");
    expect(() => calculer({ lignes: [{ ...loyer, coutCentimes: n }] })).toThrow("Montant");
  }
  const coutCentimes = Number.MAX_SAFE_INTEGER;
  expect(() => calculer({ lignes: [reparation, { ...loyer, coutCentimes, validation: {
    ...loyer.validation!, montantCentimes: coutCentimes,
  } }] })).toThrow("Montant");
});

test("R4, accès limité au bailleur direct actif de ce bail", () => {
  expect(() => preparerDepot(null, dossier, "2024-02-01")).toThrow("Accès");
  for (const role of ["locataire", "garant"] as const) {
    expect(() => preparerDepot({ ...contexte, adhesion: { ...titulaire, role, statut: "active" },
      lien: { ...titulaire, role, bailId: bail.bailId } }, dossier, "2024-02-01")).toThrow("Accès");
  }
  expect(() => preparerDepot({ ...contexte, adhesion: { ...titulaire, statut: "inactive" } }, dossier, "2024-02-01")).toThrow("Accès");
});

test("R4, écarter chaque pièce, grille, décision et retenue étrangère au dossier", () => {
  for (const autre of [{ organisationId: "ailleurs" }, { bailId: "autre" }, { lotId: "voisin" }]) {
    expect(() => calculer({ ...autre })).toThrow("Accès");
    expect(() => calculer({ remise: { ...remise, ...autre } })).toThrow("Accès");
    expect(() => calculer({ lignes: [{ ...reparation, ...autre }] })).toThrow("Accès");
    expect(() => calculer({ lignes: [{ ...reparation, grille: { ...grille, ...autre } }] })).toThrow("Accès");
    expect(() => calculer({ lignes: [{ ...reparation, justificatif: { ...justificatif, ...autre } }] })).toThrow("Accès");
    expect(() => calculer({ lignes: [{ ...reparation, validation: { ...validation, ...autre } }] })).toThrow("Accès");
  }
  expect(() => calculer({ lignes: [{ ...reparation, edlId: "autre" }] })).toThrow("Accès");
  expect(() => calculer({ lignes: [{ ...reparation, validation: { ...validation, compteId: "autre" } }] })).toThrow("Accès");
});
