import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { examinerGli, type DonneesGli } from "@/domaines/04-garanties/comparaison";

const portee = { organisationId: randomUUID(), candidatureId: randomUUID(), revision: 3 };
const cible = { ...portee, usage: "essai" } as const;
const exemple: DonneesGli = {
  ...portee,
  etudiant: false,
  salarieEnCdd: false,
  assietteAnnuelleCentimes: 1_200_000,
  tauxPointsDeBase: 250,
};
const communs = ["Franchise", "Délai de carence", "Plafond de garantie"];

test("C3 · 12 000 € par an à 2,5 % coûtent 300 € bruts, sans valeur par défaut", () => {
  expect(examinerGli(cible, exemple)).toEqual({ primeBruteAnnuelleCentimes: 30_000, aVerifier: communs });
  for (const invalide of [null, -1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(examinerGli(cible, { ...exemple, tauxPointsDeBase: invalide })?.primeBruteAnnuelleCentimes).toBeNull();
    expect(examinerGli(cible, { ...exemple, assietteAnnuelleCentimes: invalide })?.primeBruteAnnuelleCentimes).toBeNull();
  }
  expect(examinerGli(cible, { ...exemple, assietteAnnuelleCentimes: 0 })?.primeBruteAnnuelleCentimes).toBeNull();
  expect(examinerGli(cible, { ...exemple, tauxPointsDeBase: 0 })?.primeBruteAnnuelleCentimes).toBe(0);
});

test("C3 · arrondi annuel au centime, y compris si le produit intermédiaire dépasse la précision usuelle", () => {
  function prime(assiette: number, taux = 250) {
    return examinerGli(cible, { ...exemple, assietteAnnuelleCentimes: assiette, tauxPointsDeBase: taux })
      ?.primeBruteAnnuelleCentimes;
  }
  expect(prime(1_200_019)).toBe(30_000);
  expect(prime(1_200_020)).toBe(30_001);
  expect(prime(1_200_021)).toBe(30_001);
  expect(prime(8_000_000_000_000_019)).toBe(200_000_000_000_000);
  expect(prime(Number.MAX_SAFE_INTEGER, 10_001)).toBeNull();
});

test("C3 · les points à vérifier dépendent du profil, sans seuil de revenus ni décision", () => {
  function controles(etudiant: boolean | null, salarieEnCdd: boolean | null) {
    return examinerGli(cible, { ...exemple, etudiant, salarieEnCdd, tauxPointsDeBase: null });
  }
  expect(controles(true, false)).toEqual({
    primeBruteAnnuelleCentimes: null, aVerifier: [...communs, "Justificatif étudiant"],
  });
  expect(controles(false, true)?.aVerifier).toEqual([...communs, "Durée restante du CDD"]);
  expect(controles(true, true)?.aVerifier).toEqual([...communs, "Justificatif étudiant", "Durée restante du CDD"]);
  expect(controles(null, null)?.aVerifier).toEqual([...communs, "Statut étudiant", "Type de contrat de travail"]);
});

test("C3 · usage réel fermé, refus entre organisations, candidatures ou révisions", () => {
  expect(examinerGli({ ...cible, usage: "reel" }, exemple)).toBeNull();
  for (const changement of [{ organisationId: randomUUID() }, { candidatureId: randomUUID() }, { revision: 2 }]) {
    expect(examinerGli(cible, { ...exemple, ...changement })).toBeNull();
  }
  for (const erreur of [{ organisationId: "" }, { candidatureId: "inconnu" }, { revision: 0 }, { revision: 1.5 }]) {
    expect(examinerGli({ ...cible, ...erreur }, { ...exemple, ...erreur })).toBeNull();
  }
});

test("C3 · après une indisponibilité, résultat identique sans classement, souscription ni envoi", () => {
  const envoi = vi.fn();
  vi.stubGlobal("fetch", envoi);
  try {
    const avant = examinerGli(cible, exemple);
    expect(examinerGli(cible, { ...exemple, tauxPointsDeBase: null })?.primeBruteAnnuelleCentimes).toBeNull();
    const reprise = examinerGli(cible, exemple);
    expect(reprise).toEqual(avant);
    expect(examinerGli(cible, exemple)).toStrictEqual({ primeBruteAnnuelleCentimes: 30_000, aVerifier: communs });
    expect(envoi).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
