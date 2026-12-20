import { describe, expect, it } from "vitest";
import { appliquerFait } from "@/domaines/03-mise-en-location/vacance";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lot = { organisationId: uuid(1), lotId: uuid(2) };
const enveloppe = { organization_id: lot.organisationId, version: 1 } as const;
const vacance = {
  ...enveloppe, id: uuid(3), type: "lot.vacant", donnees: { lot_id: lot.lotId },
} as const;
const bail = {
  ...enveloppe, id: uuid(4), type: "bail.signe",
  donnees: { lot_id: lot.lotId, bail_id: uuid(5) },
} as const;
const lien = { ...lot, bailId: bail.donnees.bail_id, evenementVacanceId: vacance.id };
const suivante = { ...vacance, id: uuid(6) };
const initial = appliquerFait(lot, [], vacance);

describe("Mise en location — vacance du lot", () => {
  it("crée un seul brouillon et préserve une offre déjà modifiée au rejeu", () => {
    expect(initial).toEqual([{ ...lot, evenementVacanceId: vacance.id, etat: "brouillon" }]);
    expect(appliquerFait(lot, initial, vacance)).toBe(initial);
    const ouvertes = [{ ...initial[0], etat: "ouverte" }] as const;
    expect(appliquerFait(lot, ouvertes, vacance)).toBe(ouvertes);
  });

  it("ne crée ni ne ferme une offre sur préavis ou inscription", () => {
    for (const fait of [
      { ...enveloppe, id: uuid(7), type: "conge.enregistre",
        donnees: { conge_id: uuid(8), bail_id: uuid(5) } },
      { ...enveloppe, id: uuid(9), type: "candidat.inscrit", donnees: { candidat_id: uuid(10) } },
    ] as const) {
      expect(appliquerFait(lot, [], fait)).toEqual([]);
      expect(appliquerFait(lot, initial, fait)).toBe(initial);
    }
  });

  it("clôt seulement le cycle associé et ignore ses faits tardifs", () => {
    const fermees = appliquerFait(lot, initial, bail, lien);
    expect(fermees[0].etat).toBe("cloturee");
    expect(appliquerFait(lot, fermees, vacance)).toBe(fermees);
    const cycles = appliquerFait(lot, fermees, suivante);
    expect(cycles.map(o => o.etat)).toEqual(["cloturee", "brouillon"]);
    expect(appliquerFait(lot, cycles, bail, lien)).toBe(cycles);
    expect(appliquerFait(lot, cycles, vacance)).toBe(cycles);
  });

  it("permet une reprise si le bail arrive avant sa vacance ou si deux cycles se chevauchent", () => {
    expect(() => appliquerFait(lot, [], bail, lien)).toThrow(/non reçue/);
    expect(() => appliquerFait(lot, initial, suivante)).toThrow(/encore actif/);
    expect(appliquerFait(lot, initial, bail, lien)[0].etat).toBe("cloturee");
  });

  it("refuse de déduire le cycle du lot ou d’un lien étranger", () => {
    for (const doute of [undefined, { ...lien, organisationId: uuid(11) },
      { ...lien, lotId: uuid(12) }, { ...lien, bailId: uuid(13) }]) {
      expect(() => appliquerFait(lot, initial, bail, doute)).toThrow(/Corrélation/);
    }
  });

  it("refuse une livraison ou un historique hors périmètre", () => {
    expect(() => appliquerFait(lot, [], { ...vacance, organization_id: uuid(14) })).toThrow(/Périmètre/);
    expect(() => appliquerFait(lot, [], { ...vacance, donnees: { lot_id: uuid(15) } })).toThrow(/Lot/);
    expect(() => appliquerFait(lot, [{ ...initial[0], organisationId: uuid(16) }], vacance)).toThrow(/Périmètre/);
  });
});
