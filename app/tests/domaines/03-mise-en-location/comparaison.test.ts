import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  comparerCandidatures, type CadreComparaison, type DossierComparaison,
} from "@/domaines/03-mise-en-location/comparaison";

const perimetre = { organisationId: randomUUID(), offreId: randomUUID() };
const cadre: CadreComparaison = {
  ...perimetre, usage: "essai", proprietaireAutorise: true, totalChargesComprisesCentimes: 82_000,
};
const ressource = (mensuelCentimes: number | null) => ({ id: randomUUID(), mensuelCentimes });
const toutes = ["A", "B", "C", "D"];

function dossier(changements: Partial<DossierComparaison> = {}): DossierComparaison {
  return {
    ...perimetre, candidatureId: randomUUID(), revision: 1,
    ressourcesJustifiees: [ressource(246_000)], necessaires: toutes, satisfaites: ["A", "B", "C"],
    ...changements,
  };
}

test("G · 2 460 € pour 820 € et trois rubriques sur quatre donnent le même rang, derrière quatre sur quatre", () => {
  const a = dossier(), b = dossier({ satisfaites: ["B", "C", "D"] }), c = dossier({ satisfaites: toutes });
  const resultats = comparerCandidatures(cadre, [a, b, c]);
  expect(resultats?.classes).toEqual([c, a, b].map(({ candidatureId, revision }, index) => ({
    candidatureId, revision, couverture: { numerateur: 246_000, denominateur: 82_000 },
    completude: { numerateur: index === 0 ? 4 : 3, denominateur: 4 }, rang: index === 0 ? 1 : 2,
  })));
  expect(resultats?.aCompleter).toEqual([]);
  const corrige = { ...a, revision: 2, ressourcesJustifiees: [ressource(246_001)] };
  const nouveau = comparerCandidatures(cadre, [a, b, c].map(d => d === a ? corrige : d));
  expect(nouveau?.classes.map(d => [d.candidatureId, d.rang])).toEqual([
    [a.candidatureId, 1], [c.candidatureId, 2], [b.candidatureId, 3],
  ]);
  expect(resultats?.classes[1].revision).toBe(1);
});

test("l'arrondi du quotient et la complétude ne peuvent inverser un centime d'écart", () => {
  const plus = 9_007_199_254_740_988;
  expect(plus / 82_000).toBe((plus - 1) / 82_000);
  const a = dossier({ ressourcesJustifiees: [ressource(plus)], satisfaites: [] });
  const b = dossier({ ressourcesJustifiees: [ressource(plus - 1)], satisfaites: toutes });
  expect(comparerCandidatures(cadre, [b, a])?.classes.map(d => [d.candidatureId, d.rang]))
    .toEqual([[a.candidatureId, 1], [b.candidatureId, 2]]);
});

test("alternatives, doublons et rubriques non applicables ne changent ni la somme ni le rang", () => {
  const revenu = ressource(123_000);
  const a = dossier({
    ressourcesJustifiees: [revenu, { ...revenu, id: revenu.id.toUpperCase() }, ressource(123_000)],
    necessaires: ["A", "D", "D"], satisfaites: ["D", "D", "C"],
  });
  const b = dossier({ satisfaites: ["A", "B"] });
  const c = dossier({ necessaires: ["A", "B", "D"], satisfaites: ["A", "D"] });
  const vue = comparerCandidatures(cadre, [a, b, c]);
  expect(vue?.classes.map(d => [d.candidatureId, d.rang])).toEqual([
    [c.candidatureId, 1], [a.candidatureId, 2], [b.candidatureId, 2],
  ]);
  expect(vue?.classes[1].couverture?.numerateur).toBe(246_000);
  expect(vue?.classes[1].completude).toEqual({ numerateur: 1, denominateur: 2 });
});

test("les informations étrangères aux indicateurs ne sont ni utilisées ni restituées, quel que soit l'ordre", () => {
  const a = dossier(), b = dossier(), c = dossier({ satisfaites: toutes });
  const autreProfil = { nom: "Fictif", age: 99, origine: "exemple", adresse: "ailleurs", handicap: true,
    situationFamiliale: "exemple", contrat: "exemple", provenance: "autre", canal: "externe", score: 1000 };
  const avant = comparerCandidatures(cadre, [a, b, c]);
  const apres = comparerCandidatures(cadre, [a, b, c].map(d => d === b ? { ...d, ...autreProfil } : d));
  expect(apres).toEqual(avant);
  const inverse = comparerCandidatures(cadre, [c, { ...b, ...autreProfil }, a]);
  expect(inverse?.classes).toEqual(expect.arrayContaining(avant!.classes));
  expect(inverse?.classes).toHaveLength(3);
});

test("valeur inconnue ou incohérente, aucun rang et aucun rejet, un zéro justifié reste comparable", () => {
  const r = ressource(100);
  const inconnus = [
    dossier({ ressourcesJustifiees: null }), dossier({ ressourcesJustifiees: [] }),
    dossier({ ressourcesJustifiees: [r, ressource(null)] }), dossier({ ressourcesJustifiees: [r, { ...r, mensuelCentimes: 200 }] }),
    dossier({ ressourcesJustifiees: [r, ressource(Number.MAX_SAFE_INTEGER)] }),
    dossier({ ressourcesJustifiees: [ressource(-1)] }), dossier({ ressourcesJustifiees: [ressource(0.1)] }),
    dossier({ necessaires: null }), dossier({ necessaires: [] }), dossier({ necessaires: ["inconnue"] }),
    dossier({ satisfaites: null }),
  ];
  const zero = dossier({ ressourcesJustifiees: [ressource(0)], satisfaites: [] });
  const vue = comparerCandidatures(cadre, [...inconnus, zero]);
  expect(vue?.classes).toEqual([expect.objectContaining({ candidatureId: zero.candidatureId, rang: 1 })]);
  expect(vue?.aCompleter.map(d => d.candidatureId)).toEqual(inconnus.map(d => d.candidatureId));
  for (const ligne of vue!.aCompleter) expect(ligne).not.toHaveProperty("rang");
  for (const total of [null, 0, -1, NaN]) {
    const invalide = comparerCandidatures({ ...cadre, totalChargesComprisesCentimes: total }, [zero]);
    expect(invalide?.classes).toEqual([]);
    expect(invalide?.aCompleter[0].couverture).toBeNull();
    expect(invalide?.aCompleter[0].completude).toEqual({ numerateur: 0, denominateur: 4 });
  }
});

test("refus hors essais Q127, sans droit et entre offres ou organisations, reprise sans doublon", () => {
  const a = dossier();
  expect(comparerCandidatures({ ...cadre, usage: "reel" }, [a])).toBeNull();
  expect(comparerCandidatures({ ...cadre, proprietaireAutorise: false }, [a])).toBeNull();
  for (const mauvais of [dossier({ organisationId: randomUUID() }), dossier({ offreId: randomUUID() }),
    dossier({ revision: 0 }), dossier({ candidatureId: "" }), { ...a, revision: 2 }]) {
    expect(comparerCandidatures(cadre, [a, mauvais])).toBeNull();
  }
  expect(comparerCandidatures(cadre, [a])).toEqual(comparerCandidatures(cadre, [a]));
  expect(comparerCandidatures(cadre, [])).toEqual({ classes: [], aCompleter: [] });
});
