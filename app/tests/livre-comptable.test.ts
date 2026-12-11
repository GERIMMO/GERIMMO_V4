import { describe, expect, it } from "vitest";
import {
  calculerBalance, calculerResultatComptable, csvBalanceComptable, decrireFec, fabriquerFec, lireCollageComptable, lireLignesComptables,
  type EcritureComptable, type ExerciceComptable,
} from "@/lib/comptabilite-generale";
import { calculerPassageFiscal, csvDossierExercice, preparerEtats, reperesLiasseSimplifiee } from "@/lib/etats-comptables";
import { preparerDotationComptable } from "@/lib/lmnp/dotation-comptable";
import { calculerSortie, etatImmobilisations, lignesCsvImmobilisations, type SortieComptable } from "@/lib/immobilisations-comptables";
import { preparerBilanSimplifie } from "@/lib/bilan-simplifie";
import { preparerCompteResultatSimplifie } from "@/lib/compte-resultat-simplifie";
import { preparerProvisionsSimplifiees } from "@/lib/provisions-comptables";
import { csvCessionsProfessionnelles, qualifierCessionProfessionnelle } from "@/lib/cession-fiscale-professionnelle";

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

  it("laisse les biens sortis à leur dotation de sortie, séparée de la dotation annuelle", () => {
    const base = { nature: "structure" as const, miseEnService: "2025-01-01", dureeAnnees: 10, valeurCents: 5000000 };
    const lecture = preparerDotationComptable([
      { ...base, id: "sortie", libelle: "Construction cédée", sortieLe: "2025-06-30" },
      { ...base, id: "conserve", libelle: "Construction conservée" },
    ], 2025, "jours_exacts");
    expect(lecture).toMatchObject({ total: BigInt(500000), sorties: ["Construction cédée"] });
  });

  it("établit les mouvements de la 2033-C et ignore les paires corrigées sans les effacer du journal", () => {
    const construire = (id: string, journal: EcritureComptable["journal"], lignes: EcritureComptable["lignes"]): EcritureComptable =>
      ({ ...ecriture, id, numero: 1, journal, lignes });
    const ouverture = construire("an", "AN", [
      { compte: "2184", intitule: "Mobilier", debit: 100000, credit: 0 },
      { compte: "28184", intitule: "Amortissement", debit: 0, credit: 40000 },
    ]);
    const sortie = construire("sortie", "OD", [
      { compte: "2184", intitule: "Mobilier", credit: 100000, debit: 0 },
      { compte: "28184", intitule: "Amortissement", credit: 0, debit: 40000 },
    ]);
    const fiche: SortieComptable = {
      ecriture_id: sortie.id, reference_actif: "MOB-1", nature: "cession", compte: "2184",
      valeur_brute: 100000, amortissements: 40000, depreciation: 5000, prix_ht: 80000, tva: 16000,
    };
    const etat = etatImmobilisations([ouverture, sortie], [fiche]);
    expect(etat.controle).toBe(true);
    expect(etat.brut[0]).toMatchObject({ cases: [470, 472, 474, 476], debut: BigInt(100000), baisses: BigInt(100000), fin: BigInt(0) });
    expect(etat.amorti[0]).toMatchObject({ cases: [560, 562, 564, 566], debut: BigInt(40000), baisses: BigInt(40000), fin: BigInt(0) });
    expect(etat.sorties[0]).toMatchObject({ nette: 55000, ecart: 25000, creance: 96000 });
    const inverse = { ...sortie, id: "inverse", contre_ecriture_de: sortie.id };
    expect(etatImmobilisations([ouverture, sortie, inverse], [fiche]).sorties).toHaveLength(0);
    expect(calculerSortie({ ...fiche, depreciation: 60001 })).toBe(null);
    const dossier = csvDossierExercice([], null, "is", lignesCsvImmobilisations(etat));
    expect(dossier).toContain('"Cases";"470";"472";"474";"476"');
    expect(dossier).toContain('"MOB-1";"L-1";1000,00;400,00;50,00;550,00;800,00;160,00;250,00');
    const f = new FormData();
    f.set("base", "900");
    f.set("amortissement", "300");
    f.set("amortissable", "oui");
    f.set("confirme", "oui");
    f.set("duree", "longue");
    f.set("reference-fiscale", "Inventaire fictif");
    const qualification = qualifierCessionProfessionnelle(etat.sorties[0], "is", f);
    if ("erreur" in qualification) throw Error(qualification.erreur);
    expect(qualification).toMatchObject({ courtTerme: 20000, longTerme: 0, differenceBrute: -5000 });
    expect(csvCessionsProfessionnelles([{ sortie: etat.sorties[0], fiscal: qualification }], 1)).toContain('"MOB-1";"Inventaire fictif"');
    const sortiePlusValue = { ...etat.sorties[0], prix_ht: 120000 };
    expect(qualifierCessionProfessionnelle(sortiePlusValue, "bic_reel", f)).toMatchObject({ courtTerme: 30000, longTerme: 30000 });
    const sortieMoinsValue = { ...etat.sorties[0], prix_ht: 50000 };
    expect(qualifierCessionProfessionnelle(sortieMoinsValue, "bic_reel", f)).toMatchObject({ courtTerme: -10000, longTerme: 0 });
    const compteAmbigu = construire("attente", "AC", [{ compte: "231", intitule: "Travaux en cours", debit: 1000, credit: 0 }]);
    expect(etatImmobilisations([ouverture, compteAmbigu], [])).toMatchObject({ controle: false, nonClasses: ["231"] });
  });

  it("répartit l’actif en brut et net et les résultats dans les lignes usuelles des 2033-A et B", () => {
    const b = calculerBalance([{ ...ecriture, lignes: [
      { compte: "213", intitule: "Constructions", debit: 1000000, credit: 0 },
      { compte: "2813", intitule: "Amortissements", debit: 0, credit: 250000 },
      { compte: "491", intitule: "Dépréciation créance", debit: 0, credit: 2000 },
      { compte: "411", intitule: "Créance locative", debit: 50000, credit: 0 },
      { compte: "101", intitule: "Capital", debit: 0, credit: 700000 },
      { compte: "401", intitule: "Fournisseurs", debit: 0, credit: 58000 },
      { compte: "706", intitule: "Locations", debit: 0, credit: 100000 },
      { compte: "615", intitule: "Entretien", debit: 60000, credit: 0 },
    ] }]);
    const bilan = preparerBilanSimplifie(b);
    expect(bilan.controle).toBe(true);
    expect(bilan.actif).toContainEqual(expect.objectContaining({ caseBrut: "028", caseNet: "030", brut: BigInt(1000000), correction: BigInt(250000), net: BigInt(750000) }));
    expect(bilan.actif).toContainEqual(expect.objectContaining({ caseNet: "070", net: BigInt(48000) }));
    expect(bilan.passif).toContainEqual(expect.objectContaining({ code: "166", montant: BigInt(58000) }));
    expect(bilan.passif).toContainEqual(expect.objectContaining({ code: "180", montant: BigInt(798000) }));
    const resultat = preparerCompteResultatSimplifie(b);
    expect(resultat.controle).toBe(true);
    expect(resultat.lignes).toContainEqual(expect.objectContaining({ code: "218", montant: BigInt(100000) }));
    expect(resultat.lignes).toContainEqual(expect.objectContaining({ code: "242", montant: BigInt(60000) }));
    expect(resultat.lignes).toContainEqual(expect.objectContaining({ code: "310", montant: BigInt(40000) }));
    const inconnu = { compte: "471", intitule: "Attente", debit: BigInt(100), credit: BigInt(0) };
    expect(preparerBilanSimplifie([...b, inconnu])).toMatchObject({ controle: false, nonClasses: [inconnu] });
  });

  it("prépare la reprise des provisions sur la 2033-D et distingue les déficits à l’IS", () => {
    const ouverture = { ...ecriture, id: "ouverture", journal: "AN" as const, lignes: [
      { compte: "151", intitule: "Provision", debit: 0, credit: 15000 },
    ] };
    const reprise = { ...ecriture, lignes: [{ compte: "151", intitule: "Provision", debit: 5000, credit: 0 }] };
    const saisie = { version: 1, reintegrations: 1000, deductions: 500, deficits_imputes: 0, justification: "Pièce fictive" };
    const etat = preparerProvisionsSimplifiees([ouverture, reprise], saisie, BigInt(-10000), true);
    expect(etat.controle).toBe(true);
    expect(etat.mouvements).toContainEqual(expect.objectContaining({
      cases: [620, 622, 624, 626], debut: BigInt(15000), baisses: BigInt(5000), fin: BigInt(10000),
    }));
    expect(etat.deficits).toContainEqual(expect.objectContaining({ code: "860", montant: BigInt(9500) }));
    expect(preparerProvisionsSimplifiees([ouverture, reprise], saisie, BigInt(-10000), false).deficits).toEqual([]);
  });
});
