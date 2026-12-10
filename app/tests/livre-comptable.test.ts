import { describe, expect, it } from "vitest";
import {
  calculerBalance, calculerResultatComptable, csvBalanceComptable, decrireFec, fabriquerFec, lireCollageComptable, lireLignesComptables,
  type EcritureComptable, type ExerciceComptable,
} from "@/lib/comptabilite-generale";
import { calculerPassageFiscal, csvDossierExercice, preparerEtats, reperesLiasseSimplifiee } from "@/lib/etats-comptables";
import { preparerDotationComptable } from "@/lib/lmnp/dotation-comptable";

const exercice: ExerciceComptable = {
  id: "exercice", person_id: null, siren: "123456782", denomination: "Recette",
  regime: "agence", debut: "2025-01-01", fin: "2025-12-31", demarrage: "creation", clos_le: "2026-01-01T10:00:00Z",
};
const ecriture: EcritureComptable = {
  id: "ecriture", numero: 1, journal: "BQ", jour: "2025-05-01", jour_piece: "2025-05-01",
  reference_piece: "L-1", document_id: null, libelle: "Loyer reçu", contre_ecriture_de: null, valide_le: "2025-05-01T22:30:00Z",
  lignes: [{ compte: "512", intitule: "Banque", debit: 12345, credit: 0 }, { compte: "706", intitule: "Recettes", debit: 0, credit: 12345 }],
};

describe("Comptabilité générale", () => {
  it("lit les centimes des deux côtés et refuse les demi-centimes et les montants déséquilibrés", () => {
    const tableau = lireCollageComptable("Compte;Intitulé;Débit;Crédit\n512;Banque;123,45;\n706;Recettes;;123,45");
    expect(lireLignesComptables(tableau!)).toEqual({ lignes: ecriture.lignes });
    expect(lireLignesComptables([["512", "Banque", "123,455", ""], ["706", "Recettes", "", "123,45"]])).toHaveProperty("erreur");
    expect(lireLignesComptables([["51B", "Banque", "123,45", ""], ["706", "Recettes", "", "123,45"]])).toHaveProperty("erreur");
    expect(lireLignesComptables([["512", "Banque", "123,44", ""], ["706", "Recettes", "", "123,45"]])).toHaveProperty("erreur");
  });

  it("restitue le résultat sans arrondis en cours de calcul et produit la balance", () => {
    const balance = calculerBalance([ecriture]);
    expect(calculerResultatComptable(balance)).toEqual({ charges: BigInt(0), produits: BigInt(12345), resultat: BigInt(12345) });
    expect(csvBalanceComptable(balance)).toContain('"512";"Banque";123,45;0,00;123,45;0,00');
  });

  it("exporte les 18 champs du FEC avec les dates de Paris et refuse un numéro manquant", () => {
    const fec = fabriquerFec(exercice, [ecriture]);
    expect(fec.nom).toBe("123456782FEC20251231.txt");
    const [entete, debit, credit] = fec.contenu.trimEnd().split("\r\n");
    expect(entete.split("|")).toHaveLength(18);
    expect(debit.split("|")).toHaveLength(18);
    expect(credit.split("|")).toHaveLength(18);
    expect(debit).toContain("|123,45|0,00|||20250502||");
    expect(() => fabriquerFec(exercice, [{ ...ecriture, numero: 2 }])).toThrow("incohérent");
    expect(() => fabriquerFec({ ...exercice, clos_le: null }, [ecriture])).toThrow("clôturer");
    const description = decrireFec(exercice);
    expect(description.nom).toBe("123456782FEC20251231-description.txt");
    expect(entete.split("|").every(nom => description.contenu.includes(`\r\n${nom} · `))).toBe(true);
  });

  it("montre un actif et un passif équilibrés et conserve les montants de passage au fiscal", () => {
    const balance = calculerBalance([ecriture]);
    const etats = preparerEtats(balance);
    expect(etats).toMatchObject({ controle: true, totalActif: BigInt(12345), totalPassif: BigInt(12345), resultatTotal: BigInt(12345) });
    const r = { version: 1, reintegrations: 1000, deductions: 500, deficits_imputes: 1200, justification: "Pièce fictive" };
    expect(calculerPassageFiscal(etats.resultatTotal, r)).toEqual({ avantDeficits: BigInt(12845), apresDeficits: BigInt(11645) });
    const csv = csvDossierExercice(balance, r, "is");
    expect(csv).toContain('"Après imputation";116,45');
    expect(csv).toContain('"112 · Total actif net";123,45');
    expect(csv).toContain('"2065-SD C1 · Bénéfice à répartir selon les taux applicables";116,45');
    const lmnp = reperesLiasseSimplifiee({ ...etats, resultatTotal: BigInt(-20000) }, { ...r, deficits_imputes: 0 }, "bic_reel");
    expect(lmnp.resultat).toContainEqual({ libelle: "314 · Déficit comptable", montant: BigInt(20000) });
    expect(lmnp.resultat.some(l => l.libelle.startsWith("360"))).toBe(false);
    expect(lmnp.report).toEqual({ libelle: "2031-SD C1 · Déficit, colonne 2", montant: BigInt(19500) });
  });

  it("signale un compte d’attente au lieu de l’intégrer aux créances", () => {
    const balance = calculerBalance([{ ...ecriture, lignes: [{ ...ecriture.lignes[0], compte: "471", intitule: "À analyser" }, ecriture.lignes[1]] }]);
    expect(preparerEtats(balance)).toMatchObject({ controle: false, aAffecter: [{ compte: "471" }] });
  });

  it("reprend les dotations du registre LMNP au centime, exige le compte des éléments ambigus et exclut le terrain", () => {
    const base = { miseEnService: "2025-01-01", dureeAnnees: 10, valeurCents: 5000000 };
    const lecture = preparerDotationComptable([
      { ...base, id: "construction", nature: "structure", libelle: "Construction" },
      { ...base, id: "travaux", nature: "travaux", libelle: "Rénovation", valeurCents: 1000000 },
      { ...base, id: "terrain", nature: "terrain", libelle: "Terrain", dureeAnnees: null },
    ], 2025, "jours_exacts");
    expect(lecture).toMatchObject({ total: BigInt(600000), aAffecter: [{ id: "travaux", montant: 100000 }] });
    expect("lignes" in lecture && lecture.lignes).toContain("2813;Amortissement des constructions;;5000,00");
    expect("lignes" in lecture && lireLignesComptables(lireCollageComptable(lecture.lignes)!)).toHaveProperty("erreur");
  });
});
