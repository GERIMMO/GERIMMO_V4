import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { examinerFacture, projeterFacture, type DetailFacture, type PosteFacture } from "@/domaines/01-location/facture";

const organisationId = randomUUID();
const factureId = randomUUID();
const interventionId = randomUUID();
const lotId = randomUUID();
const bail = { organisationId, lotId, bailId: randomUUID() };
const membre = { organisationId, compteId: randomUUID(), role: "proprietaire_direct" as const };
const acces = {
  compteId: membre.compteId, adhesion: { ...membre, statut: "active" as const },
  lien: { ...membre, bailId: bail.bailId },
};
const fait = {
  organization_id: organisationId, id: randomUUID(), type: "facture.validee", version: 1,
  donnees: { facture_id: factureId, intervention_id: interventionId },
};
const { reference } = projeterFacture(organisationId, fait, null);

function facture(): DetailFacture {
  const periode = { du: "2024-01-01", au: "2024-12-31" };
  const posteId = randomUUID();
  const eau: PosteFacture = {
    posteId, libelle: "Eau froide", montantCentimes: 120000, nature: "recuperable", fondsTravaux: false,
    justificatif: {
      ...periode, organisationId, factureId, lotId, posteId, documentId: randomUUID(),
      montantCentimes: 120000, verifie: true,
    },
  };
  return {
    ...periode, organisationId, factureId, interventionId, lotId, totalCentimes: 140000,
    postes: [
      eau,
      { posteId: randomUUID(), libelle: "Part propriétaire", montantCentimes: 15000,
        nature: "non_recuperable", fondsTravaux: false, justificatif: null },
      { posteId: randomUUID(), libelle: "Fonds de travaux", montantCentimes: 5000,
        nature: "recuperable", fondsTravaux: true, justificatif: null },
    ],
  };
}

test("R11, une référence de 08 sans montant ni débit, même après un second dépôt des mêmes UUID", () => {
  const premier = projeterFacture(organisationId, fait, null);
  expect(premier).toEqual({ nouvelle: true, reference: { organisationId, factureId, interventionId, evenementId: fait.id } });
  for (const id of [fait.id, randomUUID()]) {
    expect(projeterFacture(organisationId, { ...fait, id }, premier.reference)).toEqual({ nouvelle: false, reference });
  }
  expect(examinerFacture(acces, bail, reference, null)).toEqual({ etat: "reference_seule" });
});

test("une facture ne peut pas changer d'intervention lors de la reprise", () => {
  const autre = { ...fait, donnees: { ...fait.donnees, intervention_id: randomUUID() } };
  expect(() => projeterFacture(organisationId, autre, reference)).toThrow("contradictoire");
  expect(projeterFacture(organisationId, fait, reference).nouvelle).toBe(false);
});

test.each([
  { version: 2 }, { type: "candidature.retenue" }, { id: "" },
  { donnees: { ...fait.donnees, montant: "1200" } },
  { donnees: { ...fait.donnees, intervention_id: "" } },
  { donnees: { ...fait.donnees, facture_id: "facture" } },
  { donnees: { ...fait.donnees, libelle: "Eau" } },
])("la projection refuse une enveloppe hors contrat n° %#", modification => {
  expect(() => projeterFacture(organisationId, { ...fait, ...modification }, null)).toThrow("hors contrat");
});

test("détail vérifié, montant par poste et exclusions explicites", () => {
  const d = facture();
  const avant = structuredClone(d);
  const resultat = examinerFacture(acces, bail, reference, d);
  expect(resultat).toMatchObject({ etat: "ventilee", recuperableCentimes: 120000 });
  if (resultat.etat !== "ventilee") throw new Error();
  expect(resultat.lignes.map(l => l.statut)).toEqual(["retenu", "exclu", "exclu"]);
  expect(resultat.lignes[0].documentId).toBe(d.postes[0].justificatif?.documentId);
  expect(d).toEqual(avant);
  d.postes[0].nature = "non_recuperable";
  expect(examinerFacture(acces, bail, reference, d)).toMatchObject({ etat: "ventilee", recuperableCentimes: 0 });
});

test("ni la validation de la facture ni son libellé ne suffisent au classement", () => {
  const d = facture();
  const p = d.postes[0];
  const j = p.justificatif!;
  for (const modif of [
    { nature: "a_qualifier" as const }, { libelle: "" }, { justificatif: null },
    { justificatif: { ...j, verifie: false } }, { justificatif: { ...j, documentId: "" } },
    { justificatif: { ...j, posteId: randomUUID() } }, { justificatif: { ...j, montantCentimes: 120001 } },
    { justificatif: { ...j, du: "2023-01-01" } }, { justificatif: { ...j, au: "2024-12-30" } },
  ]) {
    d.postes[0] = { ...p, ...modif };
    const resultat = examinerFacture(acces, bail, reference, d);
    expect(resultat.etat).toBe("suspendue");
    expect(resultat).not.toHaveProperty("recuperableCentimes");
  }
});

test("la ventilation reste suspendue même si un autre poste est justifié", () => {
  const d = facture();
  d.postes[1].nature = "recuperable";
  const resultat = examinerFacture(acces, bail, reference, d);
  expect(resultat).toMatchObject({ etat: "suspendue", lignes: [
    { statut: "retenu" }, { statut: "suspendu" }, { statut: "exclu" },
  ] });
  expect(resultat).not.toHaveProperty("recuperableCentimes");
});

test("R4, le compte, le lot, l'organisation et les deux références sont indissociables", () => {
  const d = facture();
  const autre = randomUUID();
  expect(() => projeterFacture(autre, fait, null)).toThrow("Accès refusé");
  expect(() => projeterFacture(organisationId, fait, { ...reference, organisationId: autre })).toThrow("Accès refusé");
  expect(() => examinerFacture(null, bail, reference, d)).toThrow("Accès refusé");
  for (const role of ["garant", "locataire"] as const) {
    expect(() => examinerFacture({
      ...acces, lien: { ...acces.lien, role }, adhesion: { ...acces.adhesion, role },
    }, bail, reference, d)).toThrow("Accès refusé");
  }
  expect(() => examinerFacture(acces, { ...bail, bailId: autre }, reference, null)).toThrow("Accès refusé");
  for (const changement of [
    { organisationId: autre }, { lotId: autre }, { factureId: autre }, { interventionId: autre },
  ]) {
    expect(() => examinerFacture(acces, bail, reference, { ...d, ...changement })).toThrow("Accès refusé");
  }
  const j = d.postes[0].justificatif!;
  for (const changement of [{ organisationId: autre }, { lotId: autre }, { factureId: autre }]) {
    d.postes[0].justificatif = { ...j, ...changement };
    expect(() => examinerFacture(acces, bail, reference, d)).toThrow("Accès refusé");
  }
});

test("aucun total sur un écart de centime, un doublon de ligne ou une période incorrecte", () => {
  const d = facture();
  for (const modif of [
    { totalCentimes: d.totalCentimes + 1 }, { postes: [] }, { totalCentimes: Infinity },
    { postes: [d.postes[0], d.postes[0]], totalCentimes: 240000 },
    { postes: [{ ...d.postes[0], montantCentimes: 100.5 }] },
    { au: "2023-12-31" }, { du: "2024-02-31" },
  ]) expect(() => examinerFacture(acces, bail, reference, { ...d, ...modif })).toThrow();
});
