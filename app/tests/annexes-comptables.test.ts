import { describe, expect, it } from "vitest";
import {
  calculerAnnexesComptables, COLONNES_CAPITAL, lignesCsvAnnexes, lireAnnexesComptables, lireSaisieAnnexes,
} from "@/lib/annexes-comptables";

function dossier() {
  const f = new FormData();
  f.set("mode", "mono");
  f.set("societe", "oui");
  f.set("justification", "Registre des titres fictif");
  f.set("debut", "2025-01-01");
  f.set("fin", "2025-12-31");
  f.set("108", "210000");
  f.set("115", "100,25");
  f.set("125", "40000");
  f.set("310", "60,25");
  f.set("117", "170040");
  f.set("022", "210000");
  f.set("023", "2");
  f.set("376", "2");
  f.set("657", "1");
  const titulaire = { nature: "physique", nom: "Fictif", prenoms: "Camille", titre: "MME",
    naissance: "1980-02-29", communeNaissance: "Paris", departementNaissance: "75", paysNaissance: "France",
    adresse: "Rue de test", codePostal: "75001", commune: "Paris", pays: "France" };
  const ligne = (r: Record<string, string>) => COLONNES_CAPITAL.map(([k]) => r[k] ?? "").join("\t");
  f.set("capital", [
    { ...titulaire, nom: "Fictif 81", parts: "81" }, { ...titulaire, nom: "Fictif 10", parts: "10" },
    { ...titulaire, nom: "Fictif 9", parts: "9" },
  ].map(ligne).join("\r\n"));
  f.set("filiales", "Autre SCI de recette\tSCI\t10\tRue de test\t75002\tParis\tFrance\t123456782");
  return f;
}

describe("Annexes 2033-E, F et G du millésime 2026", () => {
  it("totalise les cases, vérifie les dates et ne détaille les associés qu’à partir de 10 %", () => {
    const valeur = lireSaisieAnnexes(dossier());
    expect(valeur).toBeTruthy();
    const calcule = calculerAnnexesComptables(valeur!);
    expect(calcule.totaux.map(c => [c.code, c.montant])).toEqual([["106", 21000000], ["144", 10025], ["152", 4006025]]);
    expect(calcule.valeurAjoutee).toBe(17004000);
    expect(calcule.total).toBe(100);
    expect(calcule.physiques.map(c => [c.nom, c.taux])).toEqual([["Fictif 81", 8100], ["Fictif 10", 1000]]);
    expect(calcule.effectifsCapital).toContainEqual(["903", 3]);
    const csv = lignesCsvAnnexes(valeur!);
    expect(csv).toContainEqual(["905", "1"]);
    expect(csv).toContainEqual(["137", "Valeur ajoutée produite", BigInt(17004000)]);
    expect(csv.flat()).toContain("10.00 %");
    expect(csv.flat()).not.toContain("Fictif 9");
    expect(lireAnnexesComptables(valeur)).toEqual(valeur);
  });

  it("refuse les cases illisibles, les personnes en double et les dispenses incomplètes", () => {
    const f = dossier();
    f.delete("023");
    expect(lireSaisieAnnexes(f)).toBeNull();
    f.set("023", "2");
    f.set("657", "3");
    expect(lireSaisieAnnexes(f)).toBeNull();
    f.set("657", "1");
    f.set("filiales", String(f.get("filiales")).replace("\t10\t", "\t9,99\t"));
    expect(lireSaisieAnnexes(f)).toBeNull();
    f.delete("filiales");
    f.set("capital", String(f.get("capital")) + "\n" + String(f.get("capital")).split("\r\n")[0]);
    expect(lireSaisieAnnexes(f)).toBeNull();
    const negatif = dossier();
    negatif.set("117", "-200,25");
    expect(lireSaisieAnnexes(negatif)?.cvae.cases["117"]).toBe(-20025);
  });
});
