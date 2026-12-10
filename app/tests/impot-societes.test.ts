import { describe, expect, it } from "vitest";
import { calculerImpotSocietes, csvImpotSocietes, dureeFiscaleIS } from "@/lib/impot-societes";

function saisir(ca: string, capital = "oui", acomptes = "0") {
  const form = new FormData();
  form.set("ca", ca);
  form.set("capital", capital);
  form.set("acomptes", acomptes);
  form.set("confirme", "oui");
  return form;
}

describe("estimation de l’IS de droit commun", () => {
  it("ventile la base après déficits au seuil annuel et calcule le solde", () => {
    const r = calculerImpotSocietes(BigInt(5_000_000), 360, saisir("10000000", "oui", "7000"))!;
    expect(r).toMatchObject({ eligible: true, baseReduite: BigInt(42500), baseNormale: BigInt(7500), isBrut: BigInt(8250), solde: BigInt(1250) });
    expect(csvImpotSocietes(r)).toContain("2065 C1 · Bénéfice au taux de 25 % (€);7500");
  });

  it("applique le prorata officiel sur les mois civils et jours résiduels", () => {
    expect(dureeFiscaleIS("2024-01-01", "2024-12-31")).toBe(360);
    expect(dureeFiscaleIS("2024-07-14", "2025-07-13")).toBe(360);
    const jours = dureeFiscaleIS("2025-01-01", "2025-09-15")!;
    expect(jours).toBe(255);
    const r = calculerImpotSocietes(BigInt(5_000_000), jours, saisir("40000"))!;
    expect(r).toMatchObject({ plafond: BigInt(30104), baseReduite: BigInt(30104), baseNormale: BigInt(19896) });
    expect(calculerImpotSocietes(BigInt(5_000_000), 180, saisir("5000000,01"))?.eligible).toBe(false);
    expect(calculerImpotSocietes(BigInt(5_000_000), 180, saisir("5000000"))?.eligible).toBe(true);
  });

  it("applique uniquement le taux normal si le capital ne remplit pas les conditions", () => {
    expect(calculerImpotSocietes(BigInt(199), 360, saisir("2000", "non", "10"))).toMatchObject({
      eligible: false, baseReduite: BigInt(0), baseNormale: BigInt(2), isBrut: BigInt(1), solde: BigInt(-9),
    });
  });

  it("écarte les dates impossibles, périodes multiples et données incomplètes", () => {
    expect(dureeFiscaleIS("2024-01-01", "2025-01-01")).toBeNull();
    expect(dureeFiscaleIS("2025-02-29", "2025-05-01")).toBeNull();
    expect(calculerImpotSocietes(BigInt(1), 360, saisir(""))).toBeNull();
    expect(calculerImpotSocietes(BigInt(1), 360, saisir("2000", "oui", "1,50"))).toBeNull();
  });
});
