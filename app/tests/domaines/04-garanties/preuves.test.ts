import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  verifierActeCaution, verifierPreuvesVisale,
  type ActeCaution, type BailGaranti, type ContratVisale, type Visa,
} from "@/domaines/04-garanties/preuves";

const lien = { organisationId: randomUUID(), bailId: randomUUID(), locataireId: randomUUID() };
const bail: BailGaranti = {
  ...lien, usage: "essai", documentBailId: randomUUID(), signeLe: "2026-12-31", effetLe: "2027-01-01",
};
const visa: Visa = {
  ...lien, documentId: randomUUID(), certifie: true, debut: "2026-12-01",
  finIncluse: "2026-12-31", recuLe: "2026-12-01",
};
const contrat: ContratVisale = {
  ...lien, documentId: randomUUID(), visaId: visa.documentId, valideLe: "2026-12-12",
  recuLe: "2027-02-01", ordreConfirmeSiMemeJour: null,
};
const engagement: Parameters<typeof verifierActeCaution>[0] = {
  ...bail, garantId: randomUUID(), acteId: randomUUID(), colocation: true,
  bailleurs: ["Personne physique"], statut: "autre", autreGarantie: "aucune",
};
const acte: ActeCaution = {
  ...lien, documentId: randomUUID(), acteId: engagement.acteId, garantId: engagement.garantId,
  signeLe: "2026-12-29", recuLe: "2027-01-03", colocataireDesigneId: lien.locataireId,
  personnePhysique: true, forme: "simple", attestations: {
    mentionParCaution: true, limiteEnLettres: true, limiteEnChiffres: true, loyer: true,
    revision: true, mentionsRequises: true, remiseDuBail: true,
  },
};

test("C4 · le visa ne vaut pas contrat, une preuve conclue à temps peut arriver tard", () => {
  expect(verifierPreuvesVisale(bail, visa, null)).toEqual({
    conforme: false, motif: "Contrat Visale du propriétaire à vérifier.",
  });
  const attendu = { conforme: true, motif: null };
  expect(verifierPreuvesVisale(bail, visa, contrat)).toEqual(attendu);
  expect(verifierPreuvesVisale(bail, null, contrat).conforme).toBe(false);
  expect(verifierPreuvesVisale(bail, visa, contrat)).toEqual(attendu);
  for (const erreur of [
    { visaId: randomUUID() }, { documentId: visa.documentId }, { documentId: bail.documentBailId },
    { valideLe: "2026-11-30" }, { valideLe: "2027-01-01" }, { valideLe: "2026-12-00" },
    { recuLe: "2026-12-11" }, { recuLe: "2027-02-29" },
  ]) expect(verifierPreuvesVisale(bail, visa, { ...contrat, ...erreur }).conforme).toBe(false);
});

test("C4 · validité inclusive, ordre des signatures le même jour et passage à janvier", () => {
  for (const erreur of [
    { certifie: false }, { debut: "2027-01-01" }, { finIncluse: "2026-12-30" }, { debut: "2026-11-31" },
    { finIncluse: "2026-12-32" }, { documentId: bail.documentBailId },
  ]) expect(verifierPreuvesVisale(bail, { ...visa, ...erreur }, contrat).conforme).toBe(false);
  expect(verifierPreuvesVisale(bail, visa, { ...contrat, valideLe: visa.debut }).conforme).toBe(true);
  for (const ordreConfirmeSiMemeJour of [true, false, null]) {
    const memeJour = { ...contrat, valideLe: bail.signeLe, ordreConfirmeSiMemeJour };
    expect(verifierPreuvesVisale(bail, visa, memeJour).conforme).toBe(ordreConfirmeSiMemeJour === true);
  }
  for (const effetLe of ["2026-12-30", "2027-01-02", "2027-01-32"]) {
    expect(verifierPreuvesVisale({ ...bail, effetLe }, visa, contrat).conforme).toBe(false);
  }
  const apresBail = { ...contrat, valideLe: "2027-01-01", ordreConfirmeSiMemeJour: true };
  expect(verifierPreuvesVisale(bail, { ...visa, finIncluse: "2027-01-30" }, apresBail).conforme).toBe(false);
  const fevrier = { ...bail, signeLe: "2027-02-25", effetLe: "2027-03-01" };
  const limite = { ...visa, finIncluse: "2027-02-25" };
  expect(verifierPreuvesVisale(fevrier, limite, contrat).conforme).toBe(true);
  expect(verifierPreuvesVisale({ ...fevrier, effetLe: "2027-03-02" }, limite, contrat).conforme).toBe(false);
});

test("C4 et C6 · droits réels fermés et refus d’un justificatif d’une autre organisation, bail ou personne", () => {
  expect(verifierPreuvesVisale({ ...bail, usage: "reel" }, visa, contrat).conforme).toBe(false);
  expect(verifierActeCaution({ ...engagement, usage: "reel" }, acte).conforme).toBe(false);
  for (const erreur of [{ organisationId: randomUUID() }, { bailId: randomUUID() }, { locataireId: randomUUID() }]) {
    expect(verifierPreuvesVisale(bail, { ...visa, ...erreur }, contrat).conforme).toBe(false);
    expect(verifierPreuvesVisale(bail, visa, { ...contrat, ...erreur }).conforme).toBe(false);
    expect(verifierActeCaution(engagement, { ...acte, ...erreur }).conforme).toBe(false);
  }
});

test("C6 · exigence d’un acte signé distinct, d’une forme explicite et du bon colocataire", () => {
  expect(verifierActeCaution(engagement, null).motif).toMatch(/Acte.*signé/);
  const conforme = { conforme: true, motif: null, forme: "simple" };
  expect(verifierActeCaution(engagement, acte)).toEqual(conforme);
  expect(verifierActeCaution(engagement, { ...acte, forme: "solidaire" })).toEqual({ ...conforme, forme: "solidaire" });
  for (const erreur of [
    { documentId: bail.documentBailId }, { acteId: randomUUID() }, { garantId: randomUUID() },
    { signeLe: "" }, { signeLe: "2027-01-04" }, { personnePhysique: false }, { forme: null },
  ]) expect(verifierActeCaution(engagement, { ...acte, ...erreur }).conforme).toBe(false);
  for (const colocataireDesigneId of [null, randomUUID()]) {
    expect(verifierActeCaution(engagement, { ...acte, colocataireDesigneId }).motif).toMatch(/colocataire/);
  }
  const memePersonne = { garantId: lien.locataireId };
  expect(verifierActeCaution({ ...engagement, ...memePersonne }, { ...acte, ...memePersonne }).conforme).toBe(false);
  const seul = { ...acte, colocataireDesigneId: null };
  expect(verifierActeCaution({ ...engagement, colocation: false }, seul)).toEqual(conforme);
  expect(verifierActeCaution(engagement, acte)).toEqual(conforme);
});

test("C6 · chaque mention et la remise du bail doivent être attestées", () => {
  for (const cle of Object.keys(acte.attestations)) {
    const incomplet = { ...acte, attestations: { ...acte.attestations, [cle]: false } };
    expect(verifierActeCaution(engagement, incomplet).motif).toMatch(/Mentions.*remise/);
  }
});

test("C6 · une personne morale doit aussi satisfaire les restrictions propres au bailleur", () => {
  for (const qualite of ["SCI", "Personne morale"] as const) {
    const societe = { ...engagement, bailleurs: ["Personne physique", qualite] } as const;
    for (const statut of ["etudiant_boursier", "apprenti", "autre", null] as const) {
      expect(verifierActeCaution({ ...societe, statut }, acte).motif).toMatch(/sans bourse/);
    }
    const etudiant = { ...societe, statut: "etudiant_non_boursier" } as const;
    expect(verifierActeCaution(etudiant, acte).conforme).toBe(true);
    expect(verifierActeCaution({ ...etudiant, autreGarantie: "gli_incompatible" }, acte).conforme).toBe(false);
  }
  expect(verifierActeCaution({ ...engagement, bailleurs: ["SCI familiale"] }, acte).conforme).toBe(true);
  for (const bailleurs of [[], [null]]) {
    expect(verifierActeCaution({ ...engagement, bailleurs }, acte).conforme).toBe(false);
  }
});

test("C6 · le cumul avec l’assurance exige à la fois une exception et un contrat compatible", () => {
  for (const statut of ["etudiant_non_boursier", "etudiant_boursier", "apprenti", "autre", null] as const) {
    for (const autreGarantie of ["gli_compatible", "gli_incompatible", "visale", null] as const) {
      const resultat = verifierActeCaution({ ...engagement, statut, autreGarantie }, acte);
      const possible = autreGarantie === "gli_compatible" && statut !== "autre" && statut !== null;
      expect(resultat.conforme).toBe(possible);
      if (!possible) expect(resultat.motif).toMatch(/Cumul/);
    }
  }
});
