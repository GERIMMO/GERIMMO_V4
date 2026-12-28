import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { rapprocherSci, type Detention, type Exercice, type PieceSci } from "@/domaines/06-sci/rapprochement";

const org = randomUUID(), autre = randomUUID();
const lotId = randomUUID(), sciId = randomUUID(), seconde = randomUUID();

function loyer(jour = "2026-12-31", montantCentimes = 71325, lot = lotId): PieceSci {
  const ecritureId = randomUUID();
  return {
    fait: { id: randomUUID(), organization_id: org, type: "ecriture.creee", version: 1, donnees: { ecriture_id: ecritureId } },
    origine: { organisationId: org, ecritureId, lotId: lot, dateImputation: jour, montantCentimes },
    annulation: null,
  };
}

function annuler(p: PieceSci, dateImputation = "2027-01-01") {
  return { ...p, annulation: { ...p.origine, ecritureId: randomUUID(), inverseDe: p.origine.ecritureId, dateImputation } };
}

const unique: Detention = {
  organisationId: org, lotId, titulaireId: sciId, debut: "2025-01-01", fin: null, pourcentage: 100, sci: true,
};
const exercice: Exercice = { organisationId: org, id: randomUUID(), sciId, debut: "2026-07-01", fin: "2027-06-30" };
const traiter = (pieces: PieceSci[], droits = [unique], dates: Exercice[] = []) => rapprocherSci(org, pieces, droits, dates);

test("un fait répété ne masque pas un second paiement identique et indépendant", () => {
  const a = loyer(), b = loyer();
  const attendu = { totaux: [{
    sciId, exerciceId: null, debut: "2026-01-01", fin: "2026-12-31",
    recettesCentimes: 142650, annulationsCentimes: 0, soldeCentimes: 142650,
  }], aVerifier: [] };
  expect(traiter([a, b, structuredClone(a)])).toEqual(attendu);
  expect(traiter([b, a])).toEqual(attendu);
});

test("une panne au milieu de la lecture ne laisse pas de cumul partiel à la reprise", () => {
  const a = loyer(), b = loyer();
  const interrompue = [a, b];
  Object.defineProperty(interrompue, 1, { get() { throw new Error("Lecture interrompue"); } });
  expect(() => traiter(interrompue)).toThrow("Lecture interrompue");
  expect(traiter([a, b, a]).totaux[0].soldeCentimes).toBe(142650);
});

test("une cession ne déplace pas l’annulation de la première SCI vers la deuxième", () => {
  const a = annuler(loyer()), b = loyer("2027-01-01", 100), c = loyer("2027-01-01", 200, randomUUID());
  const bilan = traiter([a,b,c,a], [
    { ...unique, fin: "2026-12-31" },
    { ...unique, titulaireId: seconde, debut: "2027-01-01" },
    { ...unique, titulaireId: seconde, lotId: c.origine.lotId },
  ]);
  expect(bilan.totaux).toHaveLength(3);
  expect(bilan.totaux).toEqual(expect.arrayContaining([
    expect.objectContaining({ sciId, debut: "2026-01-01", soldeCentimes: 71325 }),
    expect.objectContaining({ sciId, debut: "2027-01-01", soldeCentimes: -71325 }),
    expect.objectContaining({ sciId: seconde, debut: "2027-01-01", soldeCentimes: 300 }),
  ]));
  expect(bilan.aVerifier).toEqual([]);
});

test("les deux bornes de l’exercice décalé sont incluses et les exercices d’une autre SCI sont ignorés", () => {
  const a = annuler(loyer(exercice.debut), exercice.fin);
  const dates = [exercice, { ...exercice, id: randomUUID(), sciId: seconde }];
  expect(traiter([a], [unique], dates)).toEqual({ totaux: [{
    sciId, exerciceId: exercice.id, debut: exercice.debut, fin: exercice.fin,
    recettesCentimes: 71325, annulationsCentimes: 71325, soldeCentimes: 0,
  }], aVerifier: [] });
});

test("un trou ou un chevauchement n’est pas résolu en choisissant le premier exercice", () => {
  const a = loyer();
  for (const dates of [[{ ...exercice, fin: "2026-12-30" }], [exercice, { ...exercice, id: randomUUID() }]]) {
    expect(traiter([a], [unique], dates)).toEqual({
      totaux: [], aVerifier: [{ ecritureId: a.origine.ecritureId, motif: "exercice" }],
    });
  }
});

test("signale un titulaire incertain sans inventer de société ni multiplier la recette", () => {
  const a = loyer();
  for (const droits of [[], [unique, { ...unique, titulaireId: seconde }], [{ ...unique, pourcentage: 50 }],
    [{ ...unique, sci: null }], [{ ...unique, lotId: randomUUID() }], [{ ...unique, fin: "2026-12-30" }]]) {
    expect(traiter([a,a], droits)).toEqual({
      totaux: [], aVerifier: [{ ecritureId: a.origine.ecritureId, motif: "détention" }],
    });
  }
  expect(traiter([a], [{ ...unique, sci: false }])).toEqual({ totaux: [], aVerifier: [] });
});

test("toute source étrangère est refusée avant le classement, même sans montant à retenir", () => {
  const a = annuler(loyer());
  expect(() => traiter([{ ...a, fait: { ...a.fait, organization_id: autre } }])).toThrow("Accès refusé");
  expect(() => traiter([{ ...a, origine: { ...a.origine, organisationId: autre } }])).toThrow("Accès refusé");
  expect(() => traiter([{ ...a, annulation: { ...a.annulation, organisationId: autre } }])).toThrow("Accès refusé");
  expect(() => traiter([], [{ ...unique, organisationId: autre }])).toThrow("Accès refusé");
  expect(() => traiter([], [], [{ ...exercice, organisationId: autre }])).toThrow("Accès refusé");
});

test("seule la référence v1 de la ligne du livre est admise", () => {
  const a = loyer();
  const horsContrat: Partial<PieceSci["fait"]>[] = [{ version: 2 }, { type: "loyer.recu" }, { id: "invalide" }, { donnees: {} },
    { donnees: { ecriture_id: randomUUID() } }, { donnees: { ...a.fait.donnees, montant: "1" } }];
  for (const changement of horsContrat) {
    expect(() => traiter([{ ...a, fait: { ...a.fait, ...changement } }])).toThrow("hors contrat");
  }
});

test("une référence réutilisée ou un faux inverse ne peuvent augmenter les totaux", () => {
  const a = annuler(loyer());
  expect(() => traiter([a, { ...a, annulation: null }])).toThrow("contradictoire");
  expect(() => traiter([a, { ...a, fait: { ...a.fait, id: randomUUID() } }])).toThrow("déjà utilisée");
  expect(() => traiter([{ ...a, annulation: { ...a.annulation, ecritureId: a.origine.ecritureId } }])).toThrow("déjà utilisée");
  for (const changement of [{ lotId: randomUUID() }, { montantCentimes: 1 }, { inverseDe: randomUUID() },
    { dateImputation: "2027-02-29" }]) {
    expect(() => traiter([{ ...a, annulation: { ...a.annulation, ...changement } }])).toThrow("Annulation");
  }
});

test("refuse les périodes invalides et les montants imprécis ou hors limites", () => {
  expect(() => traiter([loyer("2026-02-29")])).toThrow("Recette");
  expect(() => traiter([], [{ ...unique, fin: "2024-12-31" }])).toThrow("Détentions");
  expect(() => traiter([], [unique], [{ ...exercice, fin: "2025-07-01" }])).toThrow("Exercices");
  for (const montant of [0, -1, 23.1, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => traiter([loyer("2026-10-01", montant)])).toThrow("Recette");
  }
  expect(() => traiter([loyer("2026-10-01", Number.MAX_SAFE_INTEGER), loyer()])).toThrow("hors limites");
});
