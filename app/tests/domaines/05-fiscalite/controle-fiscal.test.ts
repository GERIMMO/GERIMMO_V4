import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { controlerRepartitions, type Repartition } from "@/domaines/05-fiscalite/controle-fiscal";
import type { LigneJournal, Rapprochement } from "@/domaines/05-fiscalite/rapprochement";

const organisationId = randomUUID();
const lotId = randomUUID();
const ecritureId = randomUUID();
const loyer: Rapprochement = {
  organisationId, lotId, ecritureId, encaissementId: randomUUID(), bailId: randomUUID(),
  montantCentimes: 52001, datePaiement: "2025-12-31", dateImputation: "2026-01-03",
};
const suivant = { ...loyer, ecritureId: randomUUID(), encaissementId: randomUUID(), datePaiement: "2025-12-01" };
const inverse: LigneJournal = {
  organisationId, lotId, bailId: loyer.bailId, encaissementId: null, ecritureId: randomUUID(),
  contreEcritureDe: ecritureId, categorie: "loyer", sens: "depense",
  datePiece: "2026-01-05", dateImputation: "2026-01-06", montantCentimes: 52001,
};
const part: Repartition = {
  organisationId, ecritureId, loyerHcCentimes: 50001, chargesCentimes: 2000, nonVentileCentimes: 0,
};
const seconde = { ...part, ecritureId: suivant.ecritureId };
const copie = { ...part, ecritureId: inverse.ecritureId };
const verifier = (parts: Repartition[], liens = [loyer], corrections: LigneJournal[] = []) =>
  controlerRepartitions(organisationId, liens, corrections, parts);

test("le contrôle suit les pièces par lot et année, y compris si l'inverse ne porte pas de copie", () => {
  const autre = { ...suivant, lotId: randomUUID() };
  const attendu = [
    { lotId: autre.lotId, annee: 2025, journalCentimes: 52001, repartiCentimes: 52001, ecartCentimes: 0, anomalies: [] },
    { lotId, annee: 2025, journalCentimes: 52001, repartiCentimes: 52001, ecartCentimes: 0, anomalies: [] },
    { lotId, annee: 2026, journalCentimes: -52001, repartiCentimes: -52001, ecartCentimes: 0, anomalies: [] },
  ];
  for (const pieces of [[seconde, part, copie], [seconde, part]]) {
    expect(verifier(pieces, [loyer, autre], [inverse])).toEqual({
      exercices: attendu, sansPiece: [], ecartsJournal: [], ordreParDate: null,
    });
  }
});

test("une part à préciser n'est pas ajoutée aux loyers ni aux charges, y compris lors de l'annulation", () => {
  const restant = { ...part, loyerHcCentimes: 49000, nonVentileCentimes: 1001 };
  const bilan = verifier([restant], [loyer], [inverse]);
  expect(bilan.exercices.map(x => x.ecartCentimes)).toEqual([1001, -1001]);
  expect(bilan.exercices.map(x => x.repartiCentimes)).toEqual([51000, -51000]);
  expect(bilan.exercices.flatMap(x => x.anomalies)).toEqual([
    { ecritureId, motif: "part à préciser" }, { ecritureId: inverse.ecritureId, motif: "part à préciser" },
  ]);
});

test("deux différences opposées d'un centime restent signalées même si leur somme est nulle", () => {
  const [bilan] = verifier([{ ...part, chargesCentimes: 2001 }, { ...seconde, chargesCentimes: 1999 }],
    [loyer, suivant]).exercices;
  expect(bilan.ecartCentimes).toBe(0);
  expect(bilan.anomalies).toEqual([
    { ecritureId: suivant.ecritureId, motif: "montant différent" }, { ecritureId, motif: "montant différent" },
  ]);
});

test("ni une répartition absente ni une pièce orpheline ne deviennent un zéro", () => {
  const orpheline = { ...part, ecritureId: randomUUID() };
  const bilan = verifier([orpheline, part], [loyer, suivant]);
  expect(bilan.sansPiece).toEqual([orpheline.ecritureId]);
  expect(bilan.exercices).toEqual([{
    lotId, annee: 2025, journalCentimes: 104002, repartiCentimes: null, ecartCentimes: null,
    anomalies: [{ ecritureId: suivant.ecritureId, motif: "absente" }],
  }]);
  expect(verifier([copie], [loyer], [inverse]).exercices[1].anomalies).toEqual([
    { ecritureId: inverse.ecritureId, motif: "absente" },
  ]);
});

test("un inverse de même total avec d'autres composantes n'est pas accepté", () => {
  const bilan = verifier([part, { ...copie, loyerHcCentimes: 50000, chargesCentimes: 2001 }], [loyer], [inverse]);
  expect(bilan.exercices[1]).toMatchObject({
    repartiCentimes: null, ecartCentimes: null, anomalies: [{ ecritureId: inverse.ecritureId, motif: "inverse différent" }],
  });
});

test("une anomalie du journal reste visible et ne produit aucun total fiscal", () => {
  expect(verifier([part], [loyer], [{ ...inverse, montantCentimes: 52000 }])).toEqual({
    exercices: [], ecartsJournal: [ecritureId], sansPiece: [], ordreParDate: null,
  });
});

test("montants invalides et dépassement des entiers sûrs", () => {
  for (const montant of [-1, 0.001, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    for (const champ of ["loyerHcCentimes", "chargesCentimes", "nonVentileCentimes"]) {
      expect(verifier([{ ...part, [champ]: montant }]).exercices[0]).toMatchObject({
        repartiCentimes: null, ecartCentimes: null, anomalies: [{ ecritureId, motif: "invalide" }],
      });
    }
  }
  expect(() => verifier([{ ...part, loyerHcCentimes: Number.MAX_SAFE_INTEGER }])).toThrow(/limites/);
});

test("panne puis reprise sans doublon et refus d'une version contradictoire", () => {
  const interrompu = verifier([part, copie], [loyer], [inverse]);
  expect(verifier([copie, part, { ...part }], [loyer, loyer], [inverse, inverse])).toEqual(interrompu);
  expect(() => verifier([part, { ...part, chargesCentimes: 10 }])).toThrow(/contradictoire/);
});

test("le refus entre organisations couvre aussi une répartition sans pièce", () => {
  const autre = randomUUID();
  expect(() => verifier([part, { ...seconde, organisationId: autre }])).toThrow("Accès refusé.");
  expect(() => verifier([part], [{ ...loyer, organisationId: autre }])).toThrow("Accès refusé.");
  expect(() => verifier([part], [loyer], [{ ...inverse, organisationId: autre }])).toThrow("Accès refusé.");
});

test("Q73 fermée, même pour des paiements saisis à rebours et une demande d'activation", () => {
  const liens = [loyer, suivant];
  const parts = [part, seconde];
  const avant = structuredClone({ liens, parts });
  const resultat = controlerRepartitions(organisationId, liens, [], parts);
  expect(resultat.ordreParDate).toBeNull();
  expect(Reflect.apply(controlerRepartitions, null, [organisationId, liens, [], parts, true])).toEqual(resultat);
  expect({ liens, parts }).toEqual(avant);
});
