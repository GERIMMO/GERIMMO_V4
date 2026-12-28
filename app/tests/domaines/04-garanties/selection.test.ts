import { expect, it } from "vitest";
import { projectPreparations } from "@/domaines/04-garanties/selection";

const id = (n: number) => "00000000-0000-4000-8000-00000000000" + n;
const organization_id = id(1);
const lot_id = id(2);
const candidature_id = id(3);
const bail_id = id(4);
const base = { organization_id, version: 1 } as const;
const selection = {
  ...base, type: "candidature.retenue", donnees: { candidature_id, lot_id },
} as const;
const lease = { ...base, type: "bail.signe", donnees: { bail_id, lot_id } } as const;
const previous = { ...lease, donnees: { lot_id, bail_id: id(5) } };
const link = { organization_id, lot_id, candidature_id, bail_id };
const pending = { ...link, bail_id: null };

it("ne déduit aucun bail du lot, même avec un seul bail et une sélection rejouée", () => {
  expect(projectPreparations(organization_id, [selection, lease, selection], [])).toEqual([pending]);
  expect(projectPreparations(organization_id, [previous, selection, lease], [])).toEqual([pending]);
});

it("attend chaque fait manquant même si le lien est déjà connu", () => {
  expect(projectPreparations(organization_id, [lease], [link])).toEqual([]);
  expect(projectPreparations(organization_id, [selection, previous], [link])).toEqual([pending]);
});

it("associe uniquement le bail désigné dans les deux ordres, sans doublon", () => {
  for (const facts of [[lease, previous, selection], [selection, previous, lease]]) {
    expect(projectPreparations(organization_id, [...facts, selection, lease], [link, link]))
      .toEqual([link]);
  }
});

it("isole deux candidatures sur le même lot", () => {
  const second = { ...selection, donnees: { lot_id, candidature_id: id(8) } };
  expect(projectPreparations(organization_id, [selection, second, lease], [link]))
    .toEqual([link, { ...pending, ...second.donnees }]);
});

it("refuse les faits et les liens étrangers", () => {
  expect(() => projectPreparations(organization_id, [{ ...selection, organization_id: id(6) }], []))
    .toThrow("Organisation");
  expect(() => projectPreparations(organization_id, [selection, lease], [{ ...link, organization_id: id(6) }]))
    .toThrow("Organisation");
});

it("refuse les contradictions au lieu de choisir la dernière référence reçue", () => {
  const conflicting = { ...selection, donnees: { candidature_id, lot_id: id(7) } };
  expect(() => projectPreparations(organization_id, [selection, lease, previous], [link, { ...link, bail_id: id(5) }]))
    .toThrow("incompatibles");
  expect(() => projectPreparations(organization_id, [selection, lease], [{ ...link, lot_id: id(7) }]))
    .toThrow("lot");
  expect(() => projectPreparations(organization_id, [selection, conflicting], []))
    .toThrow("incompatibles");
});
