import { describe, expect, it } from "vitest";
import { calculerReports2044, csvReports2044 } from "@/lib/fiscal-2044/reports";

function saisir(annee: number, montants: Record<number, string>, confirme = true) {
  const form = new FormData();
  for (let origine = annee - 10; origine < annee; origine++) form.set(String(origine), montants[origine] ?? "");
  if (confirme) form.set("confirme", "oui");
  return form;
}

describe("tableau 450 et reports de la 2044", () => {
  it("impute du plus ancien au plus récent et laisse la 4BA avant imputation", () => {
    const r = calculerReports2044(2025, 610, 0, saisir(2025, { 2015: "400", 2024: "700" }))!;
    expect(r).toMatchObject({ resultat420: 610, total451: 1100, beneficeRestant: 0, montantExpire: 0 });
    expect(r.lignes[0]).toEqual({ origine: 2015, soldeAvant: 400, impute: 400, soldeApres: null });
    expect(r.lignes[9]).toEqual({ origine: 2024, soldeAvant: 700, impute: 210, soldeApres: 490 });
    expect(csvReports2044(r)).toContain("Ligne 451 et case 4BD;1100");
    expect(csvReports2044(r)).toContain("Ligne 420 et case 4BA si bénéfice;610");
  });

  it("indique le solde de l’année qui expire sans le reporter", () => {
    const r = calculerReports2044(2024, 33, 0, saisir(2024, { 2014: "1 000", 2023: "40" }))!;
    expect(r).toMatchObject({ total451: 1040, beneficeRestant: 0, montantExpire: 967 });
    expect(r.lignes[0].soldeApres).toBeNull();
    expect(r.lignes[9].soldeApres).toBe(40);
  });

  it("reporte uniquement la part 4BB du déficit de l’année", () => {
    const r = calculerReports2044(2025, -12_000, 1_300, saisir(2025, { 2024: "300" }))!;
    expect(r).toMatchObject({ total451: 300, beneficeRestant: 0 });
    expect(r.lignes[9]).toEqual({ origine: 2024, soldeAvant: 300, impute: 0, soldeApres: 300 });
    expect(r.lignes[10]).toEqual({ origine: 2025, soldeAvant: null, impute: null, soldeApres: 1300 });
  });

  it("refuse un formulaire non vérifié, des montants incohérents ou une confirmation manquante", () => {
    expect(calculerReports2044(2026, 20, 0, saisir(2026, {}))).toBeNull();
    expect(calculerReports2044(2025, 20, 0, saisir(2025, {}, false))).toBeNull();
    expect(calculerReports2044(2025, 20, 0, saisir(2025, { 2024: "4,20" }))).toBeNull();
    expect(calculerReports2044(2025, -20, 30, saisir(2025, {}))).toBeNull();
  });
});
