import { describe, expect, it } from "vitest";
import { calculer2072C, lire2072C } from "@/lib/fiscal-2072/complete";
import { document2072C } from "@/lib/fiscal-2072/document-complet";

function exemple() {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    confirme: "oui", references: "Statuts fictifs et arrêté de comptes", capital: "100", nombreBiens: "1", nombreAssocies: "3",
    "bien-0": "Bien fictif", "adresse-0": "24 rue de recette", "rf-0-1": "12000", "rf-0-9": "1600", "rf-0-9 bis": "500",
    "rf-0-18": "400", "rf-0-19": "600", "rf-0-20": "700", "rf-0-22": "200", "rf-0-23": "100", "rf-0-25": "-100",
    "associe-0": "Bailleur fictif", "regime-0": "foncier", "pleine-0": "50", "nue-0": "10",
    "associe-1": "Société fictive", "regime-1": "is", "pleine-1": "40", "siren-1": "123456782",
    "associe-2": "Usufruitier fictif", "regime-2": "ba", "usufruit-2": "10", "siren-2": "987654324",
    "pro-01": "14000", "pro-04": "4000", "pro-14": "500", "pro-18": "1000", "pro-21": "600", "pro-28": "100", "pro-33": "400",
    "ba-01": "10000", "ba-04": "5000", "r7": "2000", recettesCrl: "10000", acompteCrl: "100",
  })) f.set(k, v);
  return f;
}

describe("SCI à l’IR, 2072-C", () => {
  it("distingue la base foncière, le résultat BIC/IS et le résultat BA avant les quotes-parts", () => {
    const r = lire2072C(exemple());
    expect(r).toHaveProperty("saisie");
    if ("erreur" in r) throw Error(r.erreur);
    const c = calculer2072C(r.saisie);
    expect(c.foncier).toEqual({ A: 1200000, B: 200000, C: 50000, D: 70000, E: 60000, F: 870000, travaux: 160000 });
    expect(c.bicis).toMatchObject({ "25": 990000, "35": 960000 });
    expect(c.ba).toMatchObject({ "35": 500000 });
    expect(c.repartition.map(a => [a.droits, a.revenus, a.r7])).toEqual([
      [50, { A: 6000, B: 1000, C: 250, D: 350, E: 300, F: 4350 }, 1000],
      [40, { "30": 3840 }, 800], [10, { "30": 500 }, 200],
    ]);
    expect(c.soldeCrl).toBe(150);
    const document = document2072C("SCI de recette <exemple>", r.saisie);
    expect(JSON.stringify(document)).toContain("SCI de recette &lt;exemple&gt;");
    expect(JSON.stringify(document)).toContain("RE35");
  });

  it("bloque une incohérence de droits et un cadre professionnel omis", () => {
    const f = exemple();
    f.set("usufruit-2", "0");
    expect(lire2072C(f)).toMatchObject({ erreur: expect.stringMatching(/usufruit/) });
    f.set("usufruit-2", "10");
    f.delete("ba-01");
    f.delete("ba-04");
    expect(lire2072C(f)).toMatchObject({ erreur: expect.stringMatching(/professionnel/) });
    f.set("baNul", "oui");
    expect(lire2072C(f)).toHaveProperty("saisie");
    f.set("rf-0-9 bis", "1700");
    expect(lire2072C(f)).toHaveProperty("erreur");
  });
});
