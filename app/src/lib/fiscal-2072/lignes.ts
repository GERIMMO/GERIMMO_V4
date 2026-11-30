// FICHE SCI (2072-S) — lignes et libellés officiels (29/11/2026). Sources lues ce jour (livrables/fiches-20261129/MEMO-2044-2072.md,
// § B) : formulaire 2072-S-SD, annexes 2072-S-A1-SD et 2072-S-A2-SD et notice 2072-S-NOT-SD, millésime 2026 (revenus 2025),
// https://www.impots.gouv.fr/formulaire/2072-s-sd/declaration-des-societes-immobilieres-non-soumises-limpot-sur-les-societes.
// Libellés recopiés mot pour mot ; ni logo ni numéro Cerfa. La 2072-S se dépose obligatoirement en ligne (CGI, art. 1649 quater
// B quater, VI) : la fiche est un guide de saisie, jamais un formulaire à envoyer.

import type { CodeLigneImmeuble } from "@/lib/fiscal-2044/lignes";

export type Millesime2072 = { annee: number; millesime: number; verifie: boolean; source: string };

const SOURCE_2026 = "DGFiP, déclaration n° 2072-S-SD, annexes 2072-S-A1-SD et 2072-S-A2-SD et leur notice, millésime 2026 (revenus 2025), impots.gouv.fr, consultés le 29/11/2026";

/** Années couvertes : 2025 (lue) et 2026 (formulaire 2027 pas encore publié : lignes du millésime 2026, à recontrôler). */
export function millesime2072(annee: number): Millesime2072 | null {
  if (annee === 2025) return { annee, millesime: 2026, verifie: true, source: SOURCE_2026 };
  if (annee === 2026) return { annee, millesime: 2027, verifie: false, source: `${SOURCE_2026}. La déclaration de 2027 (revenus 2026) n’était pas publiée au 29/11/2026 : lignes et libellés repris du millésime 2026, à recontrôler dès sa parution` };
  return null;
}

export type CodeLigneA1 = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "9 bis" | "10" | "11" | "12" | "13" | "14" | "15" | "16" | "17" | "18" | "19" | "20" | "21" | "22";

/**
 * Annexe 2072-S-A1, cadre VII, lignes 1 à 22 d'une colonne « immeuble », dans l'ordre de l'annexe. `source` : la ligne de la
 * 2044 dont le montant est repris (même définition : notice 2072-S rapprochée de la notice 2044) ; `total` : calculée par l'annexe ;
 * `nonSuivie` : Gerimmo ne la suit pas. La ligne 23 (total de toutes les colonnes) est donnée à part.
 */
export const LIGNES_A1: { code: CodeLigneA1; libelle: string; source?: CodeLigneImmeuble; total?: true; nonSuivie?: true }[] = [
  { code: "1", libelle: "Montant brut des fermages ou des loyers encaissés", source: "211" },
  { code: "2", libelle: "Dépenses par nature déductibles incombant normalement à la société immobilière et mises par convention à la charge des locataires", source: "212" },
  { code: "3", libelle: "Recettes brutes diverses. Subventions ANAH, indemnités d’assurance", source: "213" },
  { code: "4", libelle: "Recettes qu’aurait pu produire la location des propriétés qui ne sont pas affectées à l’habitation dont la société se réserve la jouissance ou qu’elle met gratuitement à la disposition des associés ou des tiers", nonSuivie: true },
  { code: "5", libelle: "TOTAL DES RECETTES (lignes 1 + 2 + 3 + 4)", total: true },
  { code: "6", libelle: "Frais d’administration et de gestion", source: "221" },
  { code: "7", libelle: "Autres frais de gestion non déductibles pour leur montant réel (montant forfaitaire fixé à 20 € par local)", source: "222" },
  { code: "8", libelle: "Primes d’assurance", source: "223" },
  { code: "9", libelle: "Dépenses de réparation, d’entretien et d’amélioration", source: "224" },
  { code: "9 bis", libelle: "Dont dépenses de travaux de rénovation énergétique permettant à un bien de passer d’une classe énergétique E, F ou G à une classe A, B, C ou D.", nonSuivie: true },
  { code: "10", libelle: "Charges récupérables non récupérées au départ du locataire", source: "225" },
  { code: "11", libelle: "Indemnités d’éviction, frais de relogement", nonSuivie: true },
  { code: "12", libelle: "Impositions (y compris la CRL payée au titre de l’année considérée)", source: "227" },
  { code: "13", libelle: "Provisions pour charges de copropriété payées au titre de l’année considérée", source: "229" },
  { code: "14", libelle: "Régularisation des provisions pour charges de copropriété déduites au titre de l’année antérieure par les copropriétaires bailleurs", source: "230" },
  { code: "15", libelle: "Montant de la déduction spécifique", nonSuivie: true },
  { code: "16", libelle: "TOTAL DES DÉDUCTIONS, FRAIS ET CHARGES (lignes 6+7+8+9+10+11+12+13−14+15)", total: true },
  { code: "17", libelle: "Intérêts des emprunts contractés pour l’acquisition, la reconstruction, l’agrandissement, la réparation, l’amélioration ou la conservation des immeubles", source: "250" },
  { code: "18", libelle: "REVENU (+) OU DÉFICIT (-) DE L’IMMEUBLE (lignes 5-16-17)", total: true },
  { code: "19", libelle: "Réintégration du supplément de déduction", nonSuivie: true },
  { code: "20", libelle: "Rémunérations et avantages en nature attribués aux associés", nonSuivie: true },
  { code: "21", libelle: "REVENU NET (+) OU DÉFICIT (-) (lignes 18+19-20)", total: true },
  { code: "22", libelle: "Revenus ou déficits relatifs aux parts détenues dans d’autres sociétés immobilières non passibles de l’impôt sur les sociétés", nonSuivie: true },
];
export const LIBELLE_A1_23 = "REVENU NET (+) OU DÉFICIT (-) À RÉPARTIR ENTRE LES ASSOCIÉS Total de l’ensemble des colonnes de la (lignes 21 + 22)";

/** Déclaration 2072-S-SD, cadre I, cases R1 à R5 (libellés abrégés à la parenthèse près ; le renvoi complet est au mémo). */
export const CASES_R = {
  R1: "Revenus bruts (total des lignes 5+19-20+22 de l’ensemble des immeubles)",
  R2: "Paiement sur travaux (total de la ligne 9 de l’ensemble des immeubles)",
  R3: "Frais et charges autres qu’intérêts d’emprunts (total des lignes 16 de l’ensemble des immeubles)",
  R4: "Intérêts d’emprunts (total des lignes 17 de l’ensemble des immeubles)",
  R5: "Revenu net (+) ou déficit net (-) (total des lignes 23 de l’ensemble des immeubles)",
} as const;

/** Annexe 2072-S-A2, cadre IX, page 2 : la quote-part de chaque associé, et la ligne de sa 2044 où elle se reporte (notice 2072-S, p. 16-17). */
export const LIGNES_A2 = [
  { code: "A", libelle: "Quote-part des revenus bruts", report: "111" },
  { code: "B", libelle: "Quote-part des frais et charges déductibles", report: "112" },
  { code: "C", libelle: "Dont quote-part des dépenses de travaux de rénovation énergétique", report: "112 bis" },
  { code: "D", libelle: "Quote-part des intérêts d’emprunt", report: "113" },
  { code: "E", libelle: "Quote-part du revenu net ou déficit (A – B – D)", report: "114" },
] as const;
