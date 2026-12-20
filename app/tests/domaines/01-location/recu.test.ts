import { describe, expect, it } from "vitest";
import type { ContexteBail } from "@/domaines/01-location/acces";
import { preparerRecus } from "@/domaines/01-location/recu";

const reference = { organisationId: "A", bailId: "bail-1", appelId: "avril" };
const appel = { ...reference, periode: "2024-04-01", montantDuCentimes: 90_000 };
const premier = {
  ...reference, encaissementId: "v1", ordre: 1, datePaiement: "2024-04-05", montantCentimes: 30_000,
};
const second = {
  ...reference, encaissementId: "v2", ordre: 2, datePaiement: "2024-04-12", montantCentimes: 20_000,
};

function contexte(role: "proprietaire_direct" | "locataire" | "garant"): ContexteBail {
  const identite = { compteId: "alice", organisationId: "A", role };
  return {
    compteId: identite.compteId,
    adhesion: { ...identite, statut: "active" },
    lien: { ...identite, bailId: appel.bailId },
  };
}

const proprietaire = contexte("proprietaire_direct");
const locataire = contexte("locataire");

describe("Reçus de versements partiels", () => {
  it("R1 — aucun reçu à vide et un seul reçu après la répétition de 300 €", () => {
    expect(preparerRecus(proprietaire, appel, [])).toEqual({ recus: [], resteCentimes: 90_000 });
    expect(preparerRecus(proprietaire, appel, [premier, premier])).toEqual({
      resteCentimes: 60_000,
      recus: [{
        ...reference, nature: "recu", periode: "2024-04-01", encaissementId: "v1",
        datePaiement: "2024-04-05", montantCentimes: 30_000, resteCentimes: 60_000,
      }],
    });
  });

  it("prépare deux reçus datés de 300 € puis 200 €, jamais un reçu cumulé ni une quittance", () => {
    const resultat = preparerRecus(locataire, appel, [second, premier, second]);
    expect(resultat.resteCentimes).toBe(40_000);
    expect(resultat.recus.map((r) =>
      [r.nature, r.encaissementId, r.datePaiement, r.montantCentimes, r.resteCentimes])).toEqual([
      ["recu", "v1", "2024-04-05", 30_000, 60_000],
      ["recu", "v2", "2024-04-12", 20_000, 40_000],
    ]);
    expect(preparerRecus(proprietaire, appel, [premier, second])).toEqual(resultat);
  });

  it("distingue deux versements de même date et de même montant", () => {
    const autre = { ...premier, ordre: 2, encaissementId: "autre" };
    const pieces = preparerRecus(locataire, appel, [autre, premier]);
    expect(pieces.recus.map((r) => r.encaissementId)).toEqual(["v1", "autre"]);
    expect(pieces.resteCentimes).toBe(30_000);
  });

  it("R2 — conserve le premier reçu au règlement du solde, même livré à rebours", () => {
    const solde = { ...second, montantCentimes: 60_000 };
    const avant = preparerRecus(locataire, appel, [premier]);
    expect(preparerRecus(locataire, appel, [solde, premier])).toEqual({
      recus: avant.recus, resteCentimes: 0,
    });
    expect(preparerRecus(locataire, appel, [{ ...premier, montantCentimes: 90_000 }]).recus).toEqual([]);
  });

  it("R4 — refuse la consultation au garant et tout mélange d'organisations, baux ou périodes", () => {
    for (const acteur of [null, contexte("garant")]) {
      expect(() => preparerRecus(acteur, appel, [premier])).toThrow("Accès refusé");
    }
    for (const changement of [{ organisationId: "B" }, { bailId: "autre" }]) {
      expect(() => preparerRecus(locataire, { ...appel, ...changement }, [])).toThrow("Accès refusé");
    }
    for (const changement of [{ organisationId: "B" }, { bailId: "autre" }, { appelId: "mai" }]) {
      expect(() => preparerRecus(locataire, appel, [premier, { ...second, ...changement }]))
        .toThrow("Accès refusé");
    }
  });

  it.each([{ ordre: 2 }, { montantCentimes: 30_001 }, { datePaiement: "2024-04-06" }])(
    "rejette le rejeu contradictoire %o",
    (changement) => {
      expect(() => preparerRecus(locataire, appel, [premier, { ...premier, ...changement }]))
        .toThrow("contradictoires");
    },
  );

  it("ne produit aucune pièce sur une répartition incohérente", () => {
    expect(() => preparerRecus(locataire, appel, [premier, { ...second, ordre: 1 }])).toThrow("ambigu");
    for (const changement of [{ montantCentimes: 0 }, { montantCentimes: 0.1 },
      { montantCentimes: 61_000 }, { datePaiement: "2024-04-31" }, { encaissementId: "" }]) {
      expect(() => preparerRecus(locataire, appel, [premier, { ...second, ...changement }])).toThrow();
    }
  });
});
