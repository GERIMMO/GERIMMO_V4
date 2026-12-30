import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { controlerCumul, type PeriodeGarantie } from "@/domaines/04-garanties/cumul";

const bail = { organisationId: randomUUID(), bailId: randomUUID() };
const cible = { ...bail, usage: "essai" } as const;
const mois = { ...bail, revision: 1, debut: "2028-02-01", finExclue: "2028-03-01" };
const visale: PeriodeGarantie = { ...mois, garantieId: randomUUID(), type: "visale" };
const gli: PeriodeGarantie = { ...mois, garantieId: randomUUID(), type: "gli", cumulCautionPermis: true };
const caution: PeriodeGarantie = {
  ...mois, garantieId: randomUUID(), type: "caution",
  situation: { bailleurs: ["Personne physique"], statut: "etudiant_non_boursier" },
};

function deuxSens(a: PeriodeGarantie, b: PeriodeGarantie, resultat: "compatible" | "conflit") {
  expect(controlerCumul(cible, a, [b])).toBe(resultat);
  expect(controlerCumul(cible, b, [a])).toBe(resultat);
}

test("C5 · Visale exclut assurance et caution sur le même risque, même pour un étudiant", () => {
  for (const autre of [gli, caution]) {
    deuxSens(visale, autre, "conflit");
    deuxSens(visale, { ...autre, debut: "2028-02-29", finExclue: "2028-04-01" }, "conflit");
    deuxSens(visale, { ...autre, debut: "2028-02-02", finExclue: "2028-02-04" }, "conflit");
  }
});

test("C5 · chaque période compte, y compris au-delà de l’année en cours et sans date de fin", () => {
  const avant = { ...gli, debut: "2026-03-01", finExclue: "2028-02-01" };
  const future = { ...caution, debut: "2031-02-01", finExclue: null };
  const ouverte = { ...visale, finExclue: null };
  deuxSens(ouverte, future, "conflit");
  deuxSens(ouverte, avant, "compatible");
  deuxSens(visale, { ...avant, finExclue: null }, "conflit");
  deuxSens(visale, future, "compatible");
  expect(controlerCumul(cible, ouverte, [avant, future])).toBe("conflit");
  expect(controlerCumul(cible, ouverte, [future, avant])).toBe("conflit");
});

test("C5 · deux garanties adjacentes passent, un seul jour commun suffit à bloquer", () => {
  for (const autre of [gli, caution]) {
    const mars = { ...autre, debut: "2028-03-01", finExclue: "2028-04-01" };
    deuxSens(visale, mars, "compatible");
    deuxSens({ ...visale, finExclue: "2028-03-02" }, mars, "conflit");
  }
});

test("C5 · à l’inverse de Visale, assurance et caution exigent une exception et un contrat compatible", () => {
  deuxSens(gli, caution, "compatible");
  deuxSens(gli, { ...caution, situation: { ...caution.situation, statut: "apprenti" } }, "compatible");
  deuxSens(gli, { ...caution, situation: { ...caution.situation, statut: "autre" } }, "conflit");
  deuxSens(caution, { ...gli, cumulCautionPermis: false }, "conflit");
  deuxSens(caution, { ...gli, cumulCautionPermis: null }, "conflit");
  deuxSens(caution, { ...caution, garantieId: randomUUID() }, "compatible");
});

test("C5 · simulation dans les deux ordres, refus de la seconde garantie, reprise sans doublon", () => {
  for (const [premiere, seconde] of [[visale, gli], [gli, visale], [visale, caution], [caution, visale]]) {
    const retenues: PeriodeGarantie[] = [];
    function proposer(p: PeriodeGarantie) {
      const decision = controlerCumul(cible, p, retenues);
      if (decision === "compatible") retenues.push(p);
      return decision;
    }
    expect(controlerCumul(cible, premiere, null)).toBe("a_verifier");
    expect(proposer(premiere)).toBe("compatible");
    expect(proposer(seconde)).toBe("conflit");
    expect(proposer({ ...premiere })).toBe("deja_presente");
    expect(proposer({ ...premiere, revision: 2 })).toBe("a_verifier");
    expect(proposer({ ...premiere, finExclue: null })).toBe("a_verifier");
    expect(proposer(seconde)).toBe("conflit");
    expect(retenues).toEqual([premiere]);
  }
});

test("C5 · aucun accord sur une autre organisation, un autre bail, une date invalide ou en usage réel", () => {
  for (const erreur of [
    { organisationId: randomUUID() }, { bailId: randomUUID() }, { garantieId: "" }, { revision: 0 },
    { debut: "2028-02-30" }, { finExclue: "2028-02-30" }, { finExclue: mois.debut }, { finExclue: "2027-01-01" },
  ]) {
    expect(controlerCumul(cible, { ...visale, ...erreur }, [])).toBe("a_verifier");
    expect(controlerCumul(cible, visale, [{ ...gli, ...erreur }])).toBe("a_verifier");
  }
  expect(controlerCumul({ ...cible, usage: "reel" }, visale, [])).toBe("a_verifier");
});
