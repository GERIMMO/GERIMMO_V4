import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { controlerDroitsSci, droitsConformes, type Registre } from "@/domaines/06-sci/droits";

const org = randomUUID(), sci = randomUUID(), autre = randomUUID();
const exercice = { organization_id: org, person_id: sci, annee: 2025, total_parts: 100 };
const simple: Extract<Registre, { nature: "simple" }> = {
  ...exercice, id: randomUUID(), nature: "simple", version: 5,
  associes: [{ nom: "Camille Test", parts: 40 }, { nom: "Émile Test", parts: 60 }],
};
const detail: Extract<Registre, { nature: "detail" }> = {
  ...exercice, id: randomUUID(), nature: "detail", version: 1, justification: "Acte fictif",
  associes: [{ code: 4, nom: "Camille Test", pleine: 10 }, { code: 2, nom: "Émile Test", pleine: 60 }],
  demembrements: [{ nu: 4, usufruitier: 2, parts: 30 }],
  cessions: [{ jour: "2025-11-28", cedant: 4, acheteur: 2, droit: "pleine", parts: 5, acte: "Essai" }],
};
const fiche = { capital: 100, associes: [
  { nom: "Camille Test", pleine: 10, nue: 30, usufruit: 0 },
  { nom: "Émile Test", pleine: 60, nue: 0, usufruit: 30 },
] };
const verifier = (...versions: Registre[]) => controlerDroitsSci(org, sci, 2025, versions);
const incoherent = { etat: "incoherent" };

test("choisit la dernière version de la bonne SCI et de la bonne année, indépendamment de l’ordre", () => {
  const corrige = { ...simple, version: 6, id: randomUUID(), associes: [{ nom: "Lou Essai", parts: 100 }] };
  const voisine = { ...simple, person_id: autre, id: randomUUID(), version: 8 };
  const ancienne = { ...detail, annee: 2024, id: randomUUID() };
  expect(verifier(voisine, ancienne)).toEqual({ etat: "absent" });
  expect(verifier(corrige, voisine, ancienne, simple, structuredClone(corrige))).toEqual({
    etat: "verifie", version: 6, reference: corrige.id,
    fiche: { capital: 100, associes: [{ nom: "Lou Essai", pleine: 100, nue: 0, usufruit: 0 }] },
  });
});

test("l’autre organisation est refusée même si elle ne concerne pas l’année affichée", () => {
  expect(() => verifier(simple, { ...detail, organization_id: autre, annee: 2024 })).toThrow("Accès refusé");
  expect(() => controlerDroitsSci(org, "", 2025, [])).toThrow("Accès refusé");
});

test("la clôture détaillée prime, sans rejouer la cession ni additionner nue-propriété et usufruit", () => {
  const source = structuredClone(detail);
  expect(verifier(simple, source)).toEqual({ etat: "verifie", reference: detail.id, version: 1, fiche });
  expect(source).toEqual(detail);
  expect(verifier(source, simple, structuredClone(source))).toEqual(verifier(source));
});

test("aucun repli sur le registre simple ou une version ancienne si la dernière est incohérente", () => {
  const erreur = { ...detail, id: randomUUID(), version: 2, total_parts: 130 };
  expect(verifier(simple, detail, erreur)).toEqual(incoherent);
  expect(verifier(simple, { ...simple, id: randomUUID() })).toEqual(incoherent);
  expect(verifier(detail, { ...detail, version: 2 })).toEqual(incoherent);
  expect(verifier({ ...simple, version: 0 })).toEqual(incoherent);
  expect(verifier({ ...detail, id: "" })).toEqual(incoherent);
});

test("pas de fiche tronquée, d’associé indistinguable ou de part fractionnaire", () => {
  for (const valeur of [0, -1, 1.5, 1_000_000_000]) {
    expect(verifier({ ...simple, total_parts: valeur, associes: [{ nom: "Test", parts: valeur }] })).toEqual(incoherent);
  }
  expect(verifier({ ...simple, associes: [{ nom: "Test", parts: 75.5 }, { nom: "Essai", parts: 24.5 }] })).toEqual(incoherent);
  expect(verifier({ ...simple, associes: [{ nom: "Test", parts: 40 }, { nom: " TEST ", parts: 60 }] })).toEqual(incoherent);
  expect(verifier({ ...detail, associes: detail.associes.map(a => ({ ...a, code: 4 })) })).toEqual(incoherent);
});

test("refuse les démembrements sans paire valide et les actes incompatibles avec les parts à la clôture", () => {
  for (const d of [{ nu: 4, usufruitier: 4, parts: 30 }, { nu: 4, usufruitier: 3, parts: 30 },
    { nu: 4, usufruitier: 2, parts: 31 }]) {
    expect(verifier({ ...detail, demembrements: [d] })).toEqual(incoherent);
  }
  const acte = detail.cessions[0];
  for (const changement of [{ parts: 61 }, { jour: "2024-12-31" }, { jour: "2025-02-29" },
    { cedant: 2 }, { acheteur: 3 }, { acte: "" }]) {
    expect(verifier({ ...detail, cessions: [{ ...acte, ...changement }] })).toEqual(incoherent);
  }
  expect(verifier({ ...detail, cessions: [acte, { ...acte, jour: "2025-12-02", parts: 56 }] })).toEqual(incoherent);
});

test("à l’envoi, compare chaque droit et la référence relue, même à capital identique", () => {
  const controle = verifier(detail);
  expect(droitsConformes(controle, detail.id, { ...fiche, associes: [...fiche.associes].reverse() })).toBe(true);
  expect(droitsConformes(controle, simple.id, fiche)).toBe(false);
  expect(droitsConformes(verifier(), detail.id, fiche)).toBe(false);
  expect(droitsConformes(controle, detail.id, { ...fiche, capital: 101 })).toBe(false);
  const inverse = fiche.associes.map(a => ({ ...a, nue: a.usufruit, usufruit: a.nue }));
  expect(droitsConformes(controle, detail.id, { ...fiche, associes: inverse })).toBe(false);
  const remplace = fiche.associes.map(a => ({ ...a, nom: "Camille Test" }));
  expect(droitsConformes(controle, detail.id, { ...fiche, associes: remplace })).toBe(false);
});

test("une lecture interrompue ne rend aucun droit par défaut et la reprise relit la correction", () => {
  const dernier = { ...detail, version: 2, id: randomUUID() };
  const registres = [detail, dernier];
  Object.defineProperty(registres, 1, { get() { throw new Error("Lecture interrompue"); } });
  expect(() => controlerDroitsSci(org, sci, 2025, registres)).toThrow("Lecture interrompue");
  const reprise = verifier(detail, dernier);
  expect(droitsConformes(reprise, detail.id, fiche)).toBe(false);
  expect(droitsConformes(reprise, dernier.id, fiche)).toBe(true);
});
