import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { suivreEngagement, type Engagement } from "@/domaines/04-garanties/solidarite";

const ids = {
  organisationId: randomUUID(), bailId: randomUUID(), garantId: randomUUID(),
  acteId: randomUUID(), locataireId: randomUUID(),
};
const cible = { ...ids, usage: "essai" } as const;
const acte: Engagement = {
  ...ids, revision: 1, debut: "2028-01-01", duree: "absente", termeInclus: null,
  clauseContraire: false, resiliation: null, finTransmise: null,
};
const fevrier = "2028-02-29";
const prevision = {
  ...acte, revision: 2, finTransmise: { finExclue: "2028-09-10", confirmee: false },
};
const remplace = {
  ...acte, revision: 3, finTransmise: { finExclue: "2028-05-02", confirmee: true },
};
const resiliation = {
  recueLe: "2028-04-04", debutBailEnCours: "2027-07-01", termeBailInclus: "2028-06-30",
};
function lire(e: Engagement, jour = fevrier) {
  return suivreEngagement(cible, [e], jour);
}

test("C7 · congé au 10 mars sans remplaçant, 01 prévoit puis confirme le 10 septembre", () => {
  expect(lire(prevision)).toMatchObject({
    dateAffichee: "2028-09-10", confirmee: false, finExclue: null,
  });
  const confirme = { ...prevision, revision: 3, finTransmise: { ...prevision.finTransmise, confirmee: true } };
  expect(lire(confirme, "2028-09-09").dansPeriode).toBe(true);
  expect(lire(confirme, "2028-09-10").dansPeriode).toBe(false);
  expect(lire(confirme)).toMatchObject({ dateAffichee: "2028-09-10", confirmee: true });
});

test("C7 · remplaçant au 2 mai, double envoi, arrivée tardive et reprise après conflit", () => {
  const versions = [remplace, prevision, { ...remplace }, acte];
  expect(suivreEngagement(cible, versions, fevrier)).toEqual({
    revision: 3, dateAffichee: "2028-05-02", finExclue: "2028-05-02", confirmee: true,
    dansPeriode: true, clauseAVerifier: false,
  });
  expect(lire(remplace, "2028-05-01").dansPeriode).toBe(true);
  expect(lire(remplace, "2028-05-02").dansPeriode).toBe(false);
  expect(lire(remplace, "2027-12-31").dansPeriode).toBe(false);
  expect(() => suivreEngagement(cible, [...versions, { ...acte, revision: 3 }], fevrier)).toThrow();
  expect(suivreEngagement(cible, versions.reverse(), fevrier)).toEqual(lire(remplace));
});

test("C7 et C8 · couple exclu du calcul ordinaire, puis fin spéciale fournie sans motif", () => {
  expect(lire(acte, "2028-09-10")).toMatchObject({ dateAffichee: null, finExclue: null, dansPeriode: true });
  // Première présentation le 12 avril. Seule la date du lendemain nous parvient.
  const special = { ...acte, resiliation, finTransmise: { finExclue: "2028-04-13", confirmee: true } };
  expect(lire(special, "2028-04-12")).toEqual({
    revision: 1, dateAffichee: "2028-04-13", finExclue: "2028-04-13", confirmee: true,
    dansPeriode: true, clauseAVerifier: false,
  });
  expect(lire(special, "2028-04-13").dansPeriode).toBe(false);
});

test("C8 · résiliation reçue en avril, terme du bail au 30 juin inclus même après renouvellement", () => {
  for (const duree of ["absente", "indeterminee"] as const) {
    const resilie = { ...acte, duree, resiliation };
    expect(lire(resilie, "2028-06-30")).toMatchObject({
      dateAffichee: "2028-06-30", finExclue: "2028-07-01", confirmee: true, dansPeriode: true,
    });
    expect(lire(resilie, "2028-07-01").dansPeriode).toBe(false);
    expect(lire({ ...resilie, finTransmise: prevision.finTransmise })).toEqual(lire(resilie));
  }
});

test("C8 · terme plus court de l’acte prioritaire, aucune résiliation unilatérale à durée déterminée", () => {
  const court: Engagement = { ...remplace, duree: "determinee", termeInclus: fevrier };
  expect(lire(court)).toMatchObject({
    dateAffichee: fevrier, finExclue: "2028-03-01", dansPeriode: true, confirmee: true,
  });
  expect(lire(court, "2028-03-01").dansPeriode).toBe(false);
  expect(() => lire({ ...court, termeInclus: "2028-12-31", resiliation })).toThrow();
  expect(() => lire({ ...court, termeInclus: null })).toThrow();
  const previsionPlusCourte = { ...court, termeInclus: "2028-12-31", finTransmise: prevision.finTransmise };
  expect(lire(previsionPlusCourte)).toMatchObject({
    dateAffichee: "2028-09-10", confirmee: false, finExclue: "2029-01-01",
  });
});

test("C7 et C8 · la dette de février reste dans l’historique, clause contraire à vérifier séparément", () => {
  expect(lire(remplace)).toMatchObject({ dansPeriode: true, clauseAVerifier: false });
  expect(lire({ ...remplace, clauseContraire: true })).toMatchObject({ dansPeriode: true, clauseAVerifier: true });
});

test("Refus des dates impossibles, des périodes sans preuve et des mauvais rattachements, même anciens", () => {
  for (const champ of Object.keys(ids)) {
    const autre = { ...acte, [champ]: randomUUID() };
    expect(() => suivreEngagement(cible, [autre, remplace], fevrier)).toThrow("Accès refusé");
  }
  expect(() => suivreEngagement({ ...cible, usage: "reel" }, [acte], fevrier)).toThrow("indisponible");
  expect(() => suivreEngagement(cible, [], fevrier)).toThrow();
  expect(() => lire({ ...acte, revision: 0 })).toThrow();
  expect(() => lire({ ...acte, debut: "0000-01-01" })).toThrow();
  expect(() => lire(acte, "2028-02-30")).toThrow();
  expect(() => lire({ ...acte, finTransmise: { finExclue: "2028-06-31", confirmee: true } })).toThrow();
  for (const recueLe of ["2027-06-30", "2028-07-01", "2028-04-31"]) {
    expect(() => lire({ ...acte, resiliation: { ...resiliation, recueLe } })).toThrow();
  }
});
