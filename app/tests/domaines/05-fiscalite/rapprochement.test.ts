import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { rapprocherLoyer, type LigneJournal, type Versement } from "@/domaines/05-fiscalite/rapprochement";

const organisationId = randomUUID();
const paiement: Versement = {
  organisationId, encaissementId: randomUUID(), bailId: randomUUID(), lotId: randomUUID(),
  montantCentimes: 12501, datePaiement: "2024-02-29",
};
const fait = {
  id: randomUUID(), organization_id: organisationId, type: "loyer.recu", version: 1,
  donnees: { encaissement_id: paiement.encaissementId, bail_id: paiement.bailId },
};
const ligne: LigneJournal = {
  organisationId, ecritureId: randomUUID(), encaissementId: paiement.encaissementId,
  bailId: paiement.bailId, lotId: paiement.lotId, montantCentimes: 12501, categorie: "loyer",
  sens: "recette", contreEcritureDe: null, datePiece: "2024-02-29", dateImputation: "2024-03-01",
};
const attendu = { ...paiement, ecritureId: ligne.ecritureId, dateImputation: "2024-03-01" };
const traiter = (journal: LigneJournal[]) => rapprocherLoyer(organisationId, fait, paiement, journal, null);

test("un paiement partiel retrouve la recette existante et ne transmet que sa référence", () => {
  const frais = { ...ligne, ecritureId: randomUUID(), categorie: "honoraires", sens: "depense" as const };
  expect(traiter([frais, ligne])).toStrictEqual({
    lien: attendu,
    emission: { type: "ecriture.creee", cle: ligne.ecritureId, donnees: { ecriture_id: ligne.ecritureId } },
  });
});

test("deux versements identiques le même jour retrouvent chacun leur ligne, quel que soit l'ordre", () => {
  const autre = { ...ligne, encaissementId: randomUUID(), ecritureId: randomUUID() };
  const journal = [autre, ligne];
  expect(traiter(journal).lien).toEqual(attendu);
  const second = { ...fait, id: randomUUID(), donnees: { ...fait.donnees, encaissement_id: autre.encaissementId } };
  const resultat = rapprocherLoyer(organisationId, second, { ...paiement, encaissementId: autre.encaissementId },
    [ligne, autre], null);
  expect(resultat.emission?.cle).toBe(autre.ecritureId);
});

test("panne avant sauvegarde, reprise puis double livraison après sauvegarde", () => {
  const interrompu = traiter([ligne]);
  const reprise = traiter([ligne]);
  expect(reprise).toStrictEqual(interrompu);
  // Même paiement, y compris si un autre identifiant de livraison a été attribué.
  for (const message of [fait, { ...fait, id: randomUUID() }]) {
    expect(rapprocherLoyer(organisationId, message, paiement, [ligne], reprise.lien))
      .toStrictEqual({ lien: attendu, emission: null });
  }
});

test("aucun rapprochement approximatif ou ambigu, même avec une ligne correcte parmi deux", () => {
  expect(() => traiter([])).toThrow(/Écriture/);
  expect(() => traiter([ligne, { ...ligne, ecritureId: randomUUID(), montantCentimes: 1 }])).toThrow(/Écriture/);
  const ecarts: Partial<LigneJournal>[] = [
    { ecritureId: "invalide" }, { encaissementId: null }, { encaissementId: randomUUID() },
    { bailId: randomUUID() }, { lotId: randomUUID() }, { montantCentimes: 12500 }, { categorie: "honoraires" },
    { sens: "depense" }, { contreEcritureDe: randomUUID() }, { datePiece: "2024-02-28" }, { dateImputation: "2024-13-01" },
  ];
  for (const ecart of ecarts) expect(() => traiter([{ ...ligne, ...ecart }])).toThrow(/Écriture/);
});

test("un rejeu ne peut pas remplacer un autre rapprochement, même pour un centime", () => {
  for (const champ of Object.keys(attendu)) {
    const conflit = { ...attendu, [champ]: champ === "montantCentimes" ? 12502 : randomUUID() };
    expect(() => rapprocherLoyer(organisationId, fait, paiement, [ligne], conflit)).toThrow(/contradictoire|refusé/);
  }
});

test("refus entre organisations à chaque frontière, y compris pour une ligne étrangère supplémentaire", () => {
  const autre = randomUUID();
  expect(() => rapprocherLoyer(autre, fait, paiement, [ligne], null)).toThrow("Accès refusé.");
  expect(() => rapprocherLoyer(organisationId, { ...fait, organization_id: autre }, paiement, [ligne], null)).toThrow("Accès refusé.");
  expect(() => rapprocherLoyer(organisationId, fait, { ...paiement, organisationId: autre }, [ligne], null)).toThrow("Accès refusé.");
  expect(() => traiter([ligne, { ...ligne, organisationId: autre, encaissementId: randomUUID() }])).toThrow("Accès refusé.");
  expect(() => rapprocherLoyer(organisationId, fait, paiement, [ligne], { ...attendu, organisationId: autre })).toThrow("Accès refusé.");
});

test("le contrat exclut les autres faits, versions, références invalides et champs ajoutés", () => {
  for (const changement of [
    { type: "quittance.emise" }, { version: 2 }, { id: "" }, { donnees: { bail_id: paiement.bailId } },
    { donnees: { ...fait.donnees, montant: "12501" } }, { donnees: { ...fait.donnees, bail_id: "x" } },
    { donnees: { ...fait.donnees, encaissement_id: "x" } },
  ]) {
    expect(() => rapprocherLoyer(organisationId, { ...fait, ...changement }, paiement, [ligne], null)).toThrow(/hors contrat/);
  }
});

test("refus des montants et dates impossibles même quand la ligne et le paiement concordent", () => {
  for (const montantCentimes of [0, -1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => rapprocherLoyer(organisationId, fait, { ...paiement, montantCentimes },
      [{ ...ligne, montantCentimes }], null)).toThrow(/Versement/);
  }
  for (const datePaiement of ["2025-02-29", "2024-01-00", "0000-01-01", "2024-02-29T00:00:00Z"]) {
    expect(() => rapprocherLoyer(organisationId, fait, { ...paiement, datePaiement },
      [{ ...ligne, datePiece: datePaiement }], null)).toThrow(/Versement/);
  }
  for (const ecart of [{ encaissementId: randomUUID() }, { bailId: randomUUID() }, { lotId: "" }]) {
    expect(() => rapprocherLoyer(organisationId, fait, { ...paiement, ...ecart }, [ligne], null)).toThrow(/Versement/);
  }
});
