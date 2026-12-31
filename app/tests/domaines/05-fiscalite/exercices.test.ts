import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { rapprocherExercices } from "@/domaines/05-fiscalite/exercices";
import type { LigneJournal, Rapprochement } from "@/domaines/05-fiscalite/rapprochement";

const organisationId = randomUUID();
const lotId = randomUUID();
const loyer: Rapprochement = {
  organisationId, lotId, bailId: randomUUID(), encaissementId: randomUUID(), ecritureId: randomUUID(),
  montantCentimes: 12001, datePaiement: "2025-12-31", dateImputation: "2025-12-31",
};
const inverse: LigneJournal = {
  organisationId, lotId, bailId: loyer.bailId, encaissementId: null, ecritureId: randomUUID(),
  contreEcritureDe: loyer.ecritureId, categorie: "loyer", sens: "depense",
  datePiece: "2026-01-01", dateImputation: "2026-01-02", montantCentimes: 12001,
};
const calcul = (liens: Rapprochement[], lignes: LigneJournal[]) => rapprocherExercices(organisationId, liens, lignes);

test("un loyer de décembre annulé en janvier conserve les deux pièces et leurs dates", () => {
  expect(calcul([loyer], [inverse])).toStrictEqual({
    mouvements: [
      { lotId, ecritureId: loyer.ecritureId, origineId: loyer.ecritureId, montantCentimes: 12001,
        datePiece: "2025-12-31", dateImputation: "2025-12-31" },
      { lotId, ecritureId: inverse.ecritureId, origineId: loyer.ecritureId, montantCentimes: -12001,
        datePiece: "2026-01-01", dateImputation: "2026-01-02" },
    ],
    exercices: [
      { lotId, annee: 2025, piecesCentimes: 12001, imputationsCentimes: 12001 },
      { lotId, annee: 2026, piecesCentimes: -12001, imputationsCentimes: -12001 },
    ],
    ecarts: [],
  });
});

test("décalage d'imputation et annulation la même année comptable, sans effacer les mouvements", () => {
  const bilan = calcul([{ ...loyer, dateImputation: "2026-01-01" }], [inverse]);
  expect(bilan.exercices).toEqual([
    { lotId, annee: 2025, piecesCentimes: 12001, imputationsCentimes: 0 },
    { lotId, annee: 2026, piecesCentimes: -12001, imputationsCentimes: 0 },
  ]);
  expect(bilan.mouvements).toHaveLength(2);
});

test("une correction seule attend l'original, puis la reprise complète ignore les doubles envois", () => {
  expect(calcul([], [inverse])).toEqual({ exercices: [], mouvements: [], ecarts: [inverse.ecritureId] });
  const autre = { ...loyer, encaissementId: randomUUID(), ecritureId: randomUUID(), montantCentimes: 2 };
  const b = { ...autre, lotId: randomUUID(), ecritureId: randomUUID(), encaissementId: randomUUID() };
  const reprise = calcul([b, autre, loyer, { ...loyer }], [inverse, { ...inverse }]);
  expect(reprise).toEqual(calcul([loyer, autre, b], [inverse]));
  expect(reprise.exercices).toHaveLength(3);
  expect(reprise.exercices).toContainEqual({ lotId, annee: 2025, piecesCentimes: 12003, imputationsCentimes: 12003 });
  expect(reprise.exercices).toContainEqual({ lotId: b.lotId, annee: 2025, piecesCentimes: 2, imputationsCentimes: 2 });
  expect(reprise.ecarts).toEqual([]);
});

test("une correction inexacte ou deux corrections distinctes écartent la paire entière, quel que soit l'ordre", () => {
  const anomalies: Partial<LigneJournal>[] = [
    { lotId: randomUUID() }, { bailId: randomUUID() }, { encaissementId: loyer.encaissementId },
    { categorie: "honoraires" }, { sens: "recette" }, { montantCentimes: 12000 },
    { datePiece: "2026-02-29" }, { dateImputation: "2026-15-01" },
  ];
  const attendu = { mouvements: [], exercices: [], ecarts: [loyer.ecritureId] };
  for (const ecart of anomalies) expect(calcul([loyer], [{ ...inverse, ...ecart }])).toEqual(attendu);
  const seconde = { ...inverse, ecritureId: randomUUID() };
  expect(calcul([loyer], [inverse, seconde])).toEqual(attendu);
  expect(calcul([loyer], [seconde, inverse])).toEqual(attendu);
});

test("une même référence altérée est refusée et un paiement rapproché deux fois est signalé", () => {
  expect(() => calcul([loyer, { ...loyer, datePaiement: "2026-01-02" }], [])).toThrow(/contradictoire/);
  expect(() => calcul([loyer], [inverse, { ...inverse, montantCentimes: 1 }])).toThrow(/contradictoire/);
  expect(() => calcul([loyer], [{ ...inverse, ecritureId: loyer.ecritureId }])).toThrow(/correction/);
  const doublon = { ...loyer, ecritureId: randomUUID() };
  expect(calcul([loyer, doublon], [inverse])).toEqual({
    mouvements: [], exercices: [], ecarts: [loyer.ecritureId, doublon.ecritureId].sort(),
  });
});

test("échec fermé si la donnée d'origine est invalide ou si la somme sort des entiers sûrs", () => {
  for (const ecart of [{ datePaiement: "2025-02-29" }, { dateImputation: "" }, { lotId: "" },
    { montantCentimes: 0 }, { montantCentimes: 1.1 }, { montantCentimes: Infinity }]) {
    expect(calcul([{ ...loyer, ...ecart }], [])).toEqual({ mouvements: [], exercices: [], ecarts: [loyer.ecritureId] });
  }
  expect(() => calcul([loyer, { ...loyer, ecritureId: randomUUID(), encaissementId: randomUUID(),
    montantCentimes: Number.MAX_SAFE_INTEGER }], [])).toThrow(/limites/);
});

test("un lien ou une contre-écriture d'une autre organisation bloque tout le calcul, même sans original", () => {
  const autre = randomUUID();
  expect(() => calcul([loyer, { ...loyer, organisationId: autre }], [])).toThrow("Accès refusé.");
  expect(() => calcul([], [{ ...inverse, organisationId: autre }])).toThrow("Accès refusé.");
  expect(() => rapprocherExercices(autre, [loyer], [inverse])).toThrow("Accès refusé.");
});

test("aucune annulation par proximité de date, de lot ou de montant", () => {
  for (const contreEcritureDe of [null, randomUUID()]) {
    const resultat = calcul([loyer], [{ ...inverse, contreEcritureDe }]);
    expect(resultat.ecarts).toEqual([inverse.ecritureId]);
    expect(resultat.exercices).toEqual([{ lotId, annee: 2025, piecesCentimes: 12001, imputationsCentimes: 12001 }]);
  }
});

test("une anomalie sur un paiement laisse les autres paiements visibles dans leur lot", () => {
  const valide = { ...loyer, encaissementId: randomUUID(), ecritureId: randomUUID(), montantCentimes: 808 };
  const resultat = calcul([loyer, valide], [{ ...inverse, montantCentimes: 12002 }]);
  expect(resultat.ecarts).toEqual([loyer.ecritureId]);
  expect(resultat.exercices).toEqual([{ lotId, annee: 2025, piecesCentimes: 808, imputationsCentimes: 808 }]);
});
