import { expect, test } from "vitest";
import { controlerColocation, type DossierColocation } from "@/domaines/01-location/colocation";

const logement = { organisationId: "ici", lotId: "logement" };
const cible = { ...logement, bailId: "bail" };
const titulaire = { compteId: "bailleur", organisationId: logement.organisationId, role: "proprietaire_direct" } as const;
const contexte = {
  compteId: titulaire.compteId,
  adhesion: { ...titulaire, statut: "active" } as const,
  lien: { ...titulaire, bailId: cible.bailId },
};
const alice = { ...cible, personneId: "alice" };
const bob = { ...cible, personneId: "bob" };
const chambre = {
  ...logement, chambreId: "cour", designation: "Chambre sur cour",
  surfacePrivativeM2: 9, volumePrivatifM3: 20, espacesPartages: "Cuisine et salle d’eau",
};
const autre = { ...logement, bailId: "autre", etat: "actif", loyerHcCentimes: 45000 } as const;
const individuel: DossierColocation = {
  ...cible, objet: "chambre", chambre, locataires: [alice], situation: "autre", loyerHcCentimes: 45001,
  loyersDuLot: [autre], plafondDuLotCentimes: 90001,
};
const commun: DossierColocation = {
  ...individuel, objet: "logement", chambre: null, locataires: [alice, bob],
  loyersDuLot: [], plafondDuLotCentimes: null, loyerHcCentimes: 90001,
};

function verifier(changements: Partial<DossierColocation>) {
  return controlerColocation(contexte, { ...individuel, ...changements });
}

test("un bail commun porte sur le logement entier, un bail isolé n’est pas une colocation", () => {
  expect(verifier(commun)).toEqual({ forme: "commun" });
  expect(verifier({ ...commun, locataires: [alice] })).toEqual({ forme: "hors_colocation" });
  expect(verifier({ ...commun, locataires: [alice, bob, { ...alice, personneId: "carole" }] })).toEqual({ forme: "commun" });
});

test.each(["epoux_seuls", "partenaires_pacses_seuls"] as const)("couple seul à la conclusion, %s", situation => {
  expect(verifier({ ...commun, situation })).toEqual({ forme: "hors_colocation" });
  expect(verifier({ situation })).toEqual({ forme: "hors_colocation" });
  expect(verifier({ ...commun, situation, locataires: [alice, bob, { ...alice, personneId: "carole" }] })).toEqual({
    erreur: expect.stringMatching(/occupants/),
  });
});

test("données absentes ou incohérentes, aucun classement implicite", () => {
  for (const locataires of [[], [alice, alice], [{ ...alice, personneId: "" }]]) {
    expect(verifier({ locataires })).toEqual({ erreur: expect.stringMatching(/locataires/) });
  }
  expect(verifier({ situation: null })).toEqual({ erreur: expect.stringMatching(/conclusion/) });
  expect(verifier({ locataires: [alice, bob] })).toEqual({ erreur: expect.stringMatching(/seul locataire/) });
  expect(verifier({ chambre: null })).toEqual({ erreur: expect.stringMatching(/chambre/) });
  expect(verifier({ ...commun, chambre })).toEqual({ erreur: expect.stringMatching(/chambre/) });
});

test.each([
  [{ volumePrivatifM3: 40, surfacePrivativeM2: 8.99 }, /9 m²/],
  [{ surfacePrivativeM2: 14, volumePrivatifM3: 19.99 }, /20 m³/],
  [{ surfacePrivativeM2: NaN }, /9 m²/],
  [{ volumePrivatifM3: Infinity }, /20 m³/],
  [{ espacesPartages: " " }, /espaces partagés/],
  [{ designation: "" }, /chambre privative/],
  [{ chambreId: " " }, /chambre privative/],
] as const)("les parties communes ne compensent pas une chambre insuffisante ou mal désignée %#", (ecart, message) => {
  expect(verifier({ chambre: { ...chambre, ...ecart } })).toEqual({ erreur: expect.stringMatching(message) });
});

test("exactement 9 m² et 20 m³, cumul au plafond et dépassement d’un centime", () => {
  expect(verifier({})).toEqual({ forme: "individuel", cumulHcCentimes: 90001 });
  expect(verifier({ plafondDuLotCentimes: 90000 })).toEqual({ erreur: expect.stringMatching(/somme/) });
});

test("loyers actifs et en préavis, une seule fois chacun, sans l’ancienne valeur du bail courant", () => {
  const loyersDuLot = [
    autre, { ...autre, etat: "preavis", bailId: "sortant", loyerHcCentimes: 10000 },
    { ...autre, bailId: cible.bailId }, { ...autre, etat: "termine", bailId: "clos" },
    { ...autre, etat: "brouillon", bailId: "projet" },
  ] as const;
  expect(verifier({ loyersDuLot })).toEqual({ erreur: expect.stringMatching(/somme/) });
  expect(verifier({ loyersDuLot, plafondDuLotCentimes: 100001 })).toEqual({
    forme: "individuel", cumulHcCentimes: 100001,
  });
  expect(verifier({ loyersDuLot: [autre, autre] })).toEqual({ erreur: expect.stringMatching(/liste des baux/) });
});

test.each([
  { plafondDuLotCentimes: null }, { plafondDuLotCentimes: 0 }, { loyerHcCentimes: -1 }, { loyerHcCentimes: 1.5 },
  { loyersDuLot: [{ ...autre, loyerHcCentimes: -100 }] },
  { loyersDuLot: [{ ...autre, loyerHcCentimes: Number.MAX_SAFE_INTEGER }], plafondDuLotCentimes: Number.MAX_SAFE_INTEGER },
])("un loyer ou plafond douteux suspend le contrôle %#", ecart => {
  expect(verifier(ecart)).toEqual({ erreur: expect.any(String) });
});

test("R4, ni liste ni montant exposés pour un bail, locataire, lot ou espace étranger", () => {
  expect(() => controlerColocation(null, individuel)).toThrow("Accès refusé");
  for (const role of ["garant", "locataire"] as const) {
    const tiers = { ...contexte, adhesion: { ...contexte.adhesion, role }, lien: { ...contexte.lien, role } };
    expect(() => controlerColocation(tiers, individuel)).toThrow("Accès refusé");
  }
  expect(() => verifier({ bailId: "autre" })).toThrow("Accès refusé");
  expect(() => verifier({ locataires: [{ ...alice, bailId: "autre" }] })).toThrow("Accès refusé");
  for (const ecart of [{ organisationId: "ailleurs" }, { lotId: "autre" }]) {
    expect(() => verifier(ecart)).toThrow("Accès refusé");
    expect(() => verifier({ chambre: { ...chambre, ...ecart } })).toThrow("Accès refusé");
    expect(() => verifier({ locataires: [{ ...alice, ...ecart }] })).toThrow("Accès refusé");
    expect(() => verifier({ loyersDuLot: [{ ...autre, ...ecart }] })).toThrow("Accès refusé");
  }
});
