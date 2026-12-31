import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  proposerActivation, type DossierActivation, type SuiviActivation,
} from "@/domaines/04-garanties/activation";

const ids = { organisationId: randomUUID(), bailId: randomUUID(), garantieId: randomUUID() };
const cible = { ...ids, usage: "essai" } as const;
const dossier: DossierActivation = {
  ...ids, revision: 1, bailRelieEtSigne: true, preuve: "contrat_verifie",
  cumul: "compatible", debut: "2028-07-01", finExclue: "2028-08-01",
};
const veille = new Date("2028-06-30T21:59:59.999Z");
const effet = new Date("2028-06-30T22:00:00.000Z");

test("C9 · à minuit à Paris, une seule intention, même si le dossier n’a pas changé", () => {
  const avant = proposerActivation(cible, null, dossier, veille);
  expect(avant).toEqual({ suivi: { dossier, etat: "attente", activeeLe: null }, intention: null });
  const aTerme = proposerActivation(cible, avant.suivi, dossier, effet);
  expect(aTerme.suivi).toEqual({ dossier, etat: "active", activeeLe: effet.toISOString() });
  expect(aTerme.intention).toEqual({
    cle: ids.garantieId, donnees: { garantie_id: ids.garantieId, bail_id: ids.bailId },
  });
  const doublon = proposerActivation(cible, aTerme.suivi, { ...dossier }, effet);
  expect(doublon).toEqual({ suivi: aTerme.suivi, intention: null });
  expect(avant.suivi.activeeLe).toBeNull();
});

test("C9 · en hiver la date d’effet est atteinte à 23 h UTC la veille", () => {
  const hiver = { ...dossier, debut: "2028-01-01", finExclue: null, preuve: "acte_verifie" } as const;
  const avant = proposerActivation(cible, null, hiver, new Date("2027-12-31T22:59:59Z"));
  expect(avant.suivi.etat).toBe("attente");
  expect(avant.intention).toBeNull();
  const apres = proposerActivation(cible, avant.suivi, hiver, new Date("2027-12-31T23:00:00Z"));
  expect(apres.suivi.etat).toBe("active");
  expect(apres.intention?.cle).toBe(ids.garantieId);
});

test("C9 · une panne avant validation laisse le suivi intact et la reprise conserve la même clé", () => {
  // La transaction réelle et son journal appartiennent à 04-18.
  let conserve: SuiviActivation = proposerActivation(cible, null, dossier, veille).suivi;
  const intentions: string[] = [];
  function livrer(date: Date, panne: boolean) {
    const { suivi, intention } = proposerActivation(cible, conserve, dossier, date);
    if (intention) {
      if (panne) throw new Error("Émission indisponible");
      intentions.push(intention.cle);
    }
    conserve = suivi;
  }
  expect(() => livrer(effet, true)).toThrow("Émission indisponible");
  expect(conserve).toEqual({ dossier, etat: "attente", activeeLe: null });
  expect(intentions).toHaveLength(0);
  const reprise = new Date("2028-07-02T09:05:00Z");
  livrer(reprise, false);
  livrer(new Date("2028-07-03T08:00:00Z"), false);
  expect(intentions).toEqual([dossier.garantieId]);
  expect(conserve).toEqual({ dossier, etat: "active", activeeLe: reprise.toISOString() });
});

test("C9 · bail non relié, visa seul, preuve absente, contrôle incomplet ou conflit", () => {
  const cas: Partial<DossierActivation>[] = [
    { bailRelieEtSigne: false }, { preuve: "visa_seul" }, { preuve: null },
    { cumul: "a_verifier" }, { cumul: "conflit" },
  ];
  for (const incomplet of cas) {
    const avant = proposerActivation(cible, null, { ...dossier, ...incomplet }, effet);
    expect(avant.intention).toBeNull();
    expect(avant.suivi.activeeLe).toBeNull();
    expect(avant.suivi.etat).toBe(incomplet.cumul === "conflit" ? "conflit" : "attente");
    const corrige = { ...dossier, revision: 2, cumul: "deja_presente" } as const;
    expect(proposerActivation(cible, avant.suivi, corrige, effet).intention?.cle).toBe(ids.garantieId);
  }
});

test("C9 · fin exclue, correction et fait obsolète ne recréent jamais la première activation", () => {
  const fin = new Date("2028-07-31T22:00:00Z");
  const expire = proposerActivation(cible, null, dossier, fin);
  expect(expire).toEqual({ suivi: { dossier, etat: "terminee", activeeLe: null }, intention: null });
  const active = proposerActivation(cible, null, dossier, effet).suivi;
  const termine = proposerActivation(cible, active, dossier, fin);
  expect(termine).toEqual({ suivi: { ...active, etat: "terminee" }, intention: null });
  const correction = { ...dossier, revision: 2, finExclue: null };
  const rectifie = proposerActivation(cible, termine.suivi, correction, fin);
  expect(rectifie).toEqual({ suivi: { ...active, dossier: correction }, intention: null });
  expect(proposerActivation(cible, rectifie.suivi, dossier, fin)).toEqual(rectifie);
  expect(() => proposerActivation(cible, rectifie.suivi, { ...dossier, revision: 2 }, fin)).toThrow("contredisent");
});

test("C9 · refuser les autres organisations, baux ou garanties avant de comparer les versions", () => {
  const suivi = proposerActivation(cible, null, { ...dossier, revision: 2 }, veille).suivi;
  for (const champ of Object.keys(ids)) {
    const autre = { ...dossier, [champ]: randomUUID() };
    expect(() => proposerActivation(cible, suivi, autre, effet)).toThrow("Accès refusé");
    expect(() => proposerActivation(cible, { ...suivi, dossier: autre }, dossier, effet)).toThrow("Accès refusé");
  }
  expect(() => proposerActivation({ ...cible, usage: "reel" }, null, dossier, effet)).toThrow("indisponible");
});

test("C9 · refuser les dates impossibles, périodes vides et versions invalides", () => {
  for (const anomalie of [
    { debut: "2028-06-31" }, { debut: "0000-01-01" }, { finExclue: dossier.debut },
    { finExclue: "2028-13-01" }, { revision: 0 }, { revision: 1.5 },
  ]) {
    expect(() => proposerActivation(cible, null, { ...dossier, ...anomalie }, effet)).toThrow();
  }
  expect(() => proposerActivation(cible, null, dossier, new Date("invalide"))).toThrow();
});
