import { expect, test } from "vitest";
import { suivreSortant, type DossierSortant } from "@/domaines/01-location/sortant";
import type { ContexteBail } from "@/domaines/01-location/acces";

const cible = { organisationId: "ici", lotId: "logement", bailId: "commun" };
const titulaire = { compteId: "bailleur", organisationId: "ici", role: "proprietaire_direct" } as const;
const contexte: ContexteBail = {
  compteId: titulaire.compteId, adhesion: { ...titulaire, statut: "active" },
  lien: { ...titulaire, bailId: cible.bailId },
};
const bail: DossierSortant["bail"] = {
  ...cible, objet: "logement", chambre: null, situation: "autre", loyerHcCentimes: 90000,
  loyersDuLot: [], plafondDuLotCentimes: null,
  locataires: ["alice", "bob"].map(personneId => ({ ...cible, personneId })),
};
const depart = { ...cible, congeId: "conge", sortantId: "alice" };
const conge = { ...depart, preuveId: "preuve", recuLe: "2026-01-10", effetLe: "2026-04-10", droitCommunVerifie: true };
const remplacement = {
  ...depart, entrantId: "carla", avenantId: "avenant", figureAuBailDepuis: "2026-06-18", inscriptionVerifiee: true,
};
const caution = { ...cible, acteId: "acte-a", garantId: "garant", locataireId: "alice" };
const dossier: DossierSortant = {
  bail, conge, remplacement, solidariteConvenue: true,
  cautions: [caution, { ...caution, acteId: "acte-b", locataireId: "bob" }],
};

function suivre(modifications: Partial<DossierSortant>) {
  return suivreSortant(contexte, { ...dossier, ...modifications });
}

test.each([
  ["2026-03-19", "2026-04-10"],
  ["2026-04-10", "2026-04-10"],
  ["2026-06-18", "2026-06-18"],
  ["2026-10-09", "2026-10-09"],
  ["2026-10-10", "2026-10-10"],
  ["2026-10-11", "2026-10-10"],
  [null, "2026-10-10"],
])("entrée au bail le %s, fin pour le sortant et sa seule caution le %s", (date, finSolidarite) => {
  expect(suivre({ remplacement: date ? { ...remplacement, figureAuBailDepuis: date } : null })).toEqual({
    etat: "bail_maintenu", sortantId: "alice", finSolidarite,
    cautions: [{ acteId: "acte-a", garantId: "garant", finSolidarite }],
  });
});

test("l’avenant reçu ensuite raccourcit la borne sans modifier le bail, même après relecture", () => {
  const avant = structuredClone(dossier);
  expect(suivre({ remplacement: null })).toMatchObject({ finSolidarite: "2026-10-10" });
  expect(suivre({})).toMatchObject({ finSolidarite: "2026-06-18" });
  expect(suivre({})).toEqual(suivre({}));
  expect(dossier).toEqual(avant);
});

test.each([["2027-08-31", "2028-02-29"], ["2028-08-31", "2029-02-28"]])(
  "six mois civils après le %s, y compris en février", (effetLe, finSolidarite) => {
    expect(suivre({ conge: { ...conge, recuLe: effetLe.slice(0, 4) + "-05-31", effetLe },
      remplacement: null, cautions: [] })).toMatchObject({ finSolidarite, cautions: [] });
  },
);

test("une clause absente, inconnue ou une situation particulière ne donne pas six mois par défaut", () => {
  expect(suivre({ solidariteConvenue: false })).toEqual({ etat: "sans_clause" });
  expect(() => suivre({ solidariteConvenue: null })).toThrow(/clause/);
  expect(() => suivre({ conge: { ...conge, droitCommunVerifie: false } })).toThrow(/clause/);
  expect(() => suivre({ bail: { ...bail, situation: null } })).toThrow(/situation/);
  for (const situation of ["epoux_seuls", "partenaires_pacses_seuls"] as const) {
    expect(suivre({ bail: { ...bail, situation } })).toEqual({ etat: "hors_bail_commun" });
  }
});

test("une chambre louée par un contrat individuel ne suit pas le bail commun", () => {
  const chambre = { ...cible, chambreId: "une", designation: "Chambre", surfacePrivativeM2: 12,
    volumePrivatifM3: 30, espacesPartages: "Cuisine" };
  expect(suivre({ bail: { ...bail, objet: "chambre", chambre, locataires: [bail.locataires[0]],
    plafondDuLotCentimes: 120000 }, cautions: [caution], remplacement: null })).toEqual({ etat: "hors_bail_commun" });
});

test("aucune borne sans preuve, avec dates inversées ou impossibles", () => {
  for (const variation of [{ congeId: "" }, { preuveId: "" }, { effetLe: "2025-12-31" }, { effetLe: "2026-02-29" }]) {
    expect(() => suivre({ conge: { ...conge, ...variation }, remplacement: null })).toThrow();
  }
});

test("une candidature, un occupant déjà présent ou un avenant incertain ne valent pas inscription", () => {
  for (const variation of [{ inscriptionVerifiee: false }, { avenantId: "" }, { entrantId: "alice" },
    { entrantId: "bob" }, { entrantId: "" }, { figureAuBailDepuis: "2026-06-31" }]) {
    expect(() => suivre({ remplacement: { ...remplacement, ...variation } })).toThrow();
  }
});

test("une caution sans rattachement certain ou un même acte en double suspend le calcul", () => {
  for (const cautions of [[{ ...caution, locataireId: "inconnu" }], [caution, caution],
    [{ ...caution, garantId: "" }], [{ ...caution, acteId: "" }]]) {
    expect(() => suivre({ cautions })).toThrow(/acte/);
  }
});

test("R4, seul le bailleur actif de ce bail peut établir le suivi", () => {
  expect(() => suivreSortant(null, dossier)).toThrow("Accès refusé");
  for (const role of ["locataire", "garant"] as const) {
    expect(() => suivreSortant({ ...contexte, adhesion: { ...titulaire, role, statut: "active" },
      lien: { ...titulaire, role, bailId: cible.bailId } }, dossier)).toThrow("Accès refusé");
  }
  expect(() => suivreSortant({ ...contexte, adhesion: { ...titulaire, statut: "inactive" } }, dossier)).toThrow("Accès refusé");
  expect(() => suivre({ bail: { ...bail, organisationId: "ailleurs" } })).toThrow("Accès refusé");
});

test("R4, vérifier chaque pièce, le sortant et le congé que désigne le remplacement", () => {
  for (const autre of [{ organisationId: "ailleurs" }, { lotId: "autre" }, { bailId: "voisin" }]) {
    expect(() => suivre({ conge: { ...conge, ...autre } })).toThrow("Accès refusé");
    expect(() => suivre({ remplacement: { ...remplacement, ...autre } })).toThrow("Accès refusé");
    expect(() => suivre({ cautions: [{ ...caution, ...autre }] })).toThrow("Accès refusé");
  }
  expect(() => suivre({ conge: { ...conge, sortantId: "inconnu" }, remplacement: null })).toThrow("Accès refusé");
  expect(() => suivre({ remplacement: { ...remplacement, sortantId: "bob" } })).toThrow("Accès refusé");
  expect(() => suivre({ remplacement: { ...remplacement, congeId: "autre" } })).toThrow("Accès refusé");
});
