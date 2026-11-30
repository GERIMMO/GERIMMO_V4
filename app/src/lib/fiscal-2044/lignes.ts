// FICHE 2044 — lignes et libellés officiels (29/11/2026). Sources lues ce jour (livrables/fiches-20261129/MEMO-2044-2072.md) :
// formulaire n° 2044 millésime 2026 (revenus 2025), https://www.impots.gouv.fr/sites/default/files/formulaires/2044/2026/2044_5483.pdf ;
// notice https://www.impots.gouv.fr/sites/default/files/formulaires/2044/2026/2044_5487.pdf ; millésime 2025 comparé (mêmes numéros
// de lignes, seules les années changent). Les libellés sont recopiés mot pour mot (CRPA, art. L. 322-1 : réutilisation sans
// altération, source et date citées). Aucun logo ni numéro Cerfa n'est reproduit (mentions légales impots.gouv.fr).

export type Millesime2044 = {
  /** Année des revenus déclarés. */
  annee: number;
  /** Millésime du formulaire (année de la déclaration). */
  millesime: number;
  /** Lignes lues sur le formulaire de ce millésime. `false` : formulaire pas encore publié, lignes reprises du dernier lu. */
  verifie: boolean;
  source: string;
};

const SOURCE_2026 = "DGFiP, formulaire n° 2044 et sa notice, millésime 2026 (revenus 2025), impots.gouv.fr, consultés le 29/11/2026";

/** Les années de revenus couvertes. Une autre année est refusée : ses lignes n'ont pas été lues. */
export function millesime2044(annee: number): Millesime2044 | null {
  if (annee === 2025) return { annee, millesime: 2026, verifie: true, source: SOURCE_2026 };
  if (annee === 2024) return { annee, millesime: 2025, verifie: true, source: `${SOURCE_2026} ; millésime 2025 (revenus 2024) comparé le même jour : mêmes numéros de lignes, seules les années changent` };
  if (annee === 2026) return { annee, millesime: 2027, verifie: false, source: `${SOURCE_2026}. Le formulaire de 2027 (revenus 2026) n’était pas publié au 29/11/2026 : lignes et libellés repris du millésime 2026, à recontrôler sur le formulaire 2027 dès sa parution` };
  return null;
}

export type CodeLigneImmeuble = "211" | "212" | "213" | "214" | "215" | "221" | "222" | "223" | "224" | "224bis" | "225" | "226" | "227" | "228" | "229" | "230" | "240" | "250" | "261" | "262" | "263";

/** Lignes 211 à 263 d'une colonne « immeuble » (rubriques 210 à 260), dans l'ordre du formulaire. `total` : calculée par le formulaire. */
export function lignesImmeuble(annee: number): { code: CodeLigneImmeuble; libelle: string; total?: true }[] {
  return [
    { code: "211", libelle: "Loyers (ou fermages) bruts encaissés" },
    { code: "212", libelle: "Dépenses mises par convention à la charge des locataires" },
    { code: "213", libelle: "Recettes brutes diverses (y compris subventions ANAH et indemnités d’assurance)" },
    { code: "214", libelle: "Valeur locative réelle des propriétés dont vous vous réservez la jouissance" },
    { code: "215", libelle: "Total des recettes : lignes 211 à 214", total: true },
    { code: "221", libelle: "Frais d’administration et de gestion (Rémunérations des gardes et concierges ; rémunérations, honoraires et commissions versées à un tiers ; frais de procédure)" },
    { code: "222", libelle: "Autres frais de gestion : 20 € par local" },
    { code: "223", libelle: "Primes d’assurance" },
    { code: "224", libelle: "Dépenses de réparation, d’entretien et d’amélioration et en cas d’option, hors dépenses de travaux de rénovation énergétique reportées ligne ci-dessous (remplir la rubrique 400)" },
    { code: "224bis", libelle: "En cas d’option : dépenses de travaux de rénovation énergétique permettant à un bien de passer d’une classe énergétique E, F ou G à une classe A, B, C ou D (remplir la rubrique 400)" },
    { code: "225", libelle: "Charges récupérables non récupérées au départ du locataire" },
    { code: "226", libelle: "Indemnités d’éviction, frais de relogement" },
    { code: "227", libelle: `Taxes foncières, taxes annexes de ${annee} (Taxe d’enlèvement des ordures ménagères : voir notice)` },
    { code: "228", libelle: "Déductions spécifiques (sous certaines conditions : voir notice) 15 %, 30 %, 40 %, 45 %, 50 %, 60 %, 70 % ou 85 % de la ligne 215" },
    { code: "229", libelle: `Provisions pour charges payées en ${annee}` },
    { code: "230", libelle: `Régularisation des provisions pour charges déduites au titre de ${annee - 1}` },
    { code: "240", libelle: "Total des frais et charges : lignes 221 à 229 – ligne 230", total: true },
    { code: "250", libelle: "Intérêts d’emprunt (remplir également la rubrique 410)" },
    { code: "261", libelle: "Ligne 215 – ligne 240 – ligne 250", total: true },
    { code: "262", libelle: "Réintégration du supplément de déduction (voir notice)" },
    { code: "263", libelle: "Bénéfice (+) ou déficit (–) : ligne 261 + ligne 262", total: true },
  ];
}

/** Lignes du formulaire que le livre de Gerimmo ne suit pas : la fiche les laisse au propriétaire, sans montant. */
export const LIGNES_NON_SUIVIES: ReadonlySet<CodeLigneImmeuble> = new Set(["214", "224bis", "226", "228", "262"]);

/** Libellés de la page 4 (calcul du résultat et répartition du déficit), mot pour mot. */
export const LIBELLES_RESULTAT = {
  "420": "Résultat : Bénéfice ou déficit total : case D + case I",
  "431": "Total des revenus bruts : case A + case E + case H",
  "432": "Total des intérêts d’emprunts : case C + case G",
  "433": "Total des autres frais et charges : case B + case F",
  "434": "Dont dépenses de travaux de rénovation énergétique : case J + case K",
  "436": "Report de la ligne 433 dans la limite de (10700 € (1) + ligne 434) avec un maximum de 21 400 €",
  "437": "Report de la ligne 433 pour son montant supérieur à la ligne 436",
  "438": "Report de la différence : ligne 432 – ligne 431",
  "439": "Total : ligne 437 + ligne 438",
  "441": "Report de la ligne 420 dans la limite de (10700 € (1) + ligne 434) avec un maximum de 21 400 €",
  "442": "Report de la ligne 420 pour son montant supérieur à la ligne 441",
} as const;

/** Cases de la déclaration n° 2042 (millésime 2026), mot pour mot. */
export const CASES_2042 = {
  "4BA": "Revenus fonciers imposables",
  "4BB": "Déficit imputable sur les revenus fonciers",
  "4BC": "Déficit imputable sur le revenu global",
  "4BD": "Déficits antérieurs non encore imputés",
} as const;

/**
 * Plafond d'imputation du déficit foncier sur le revenu global : 10 700 € (CGI, art. 156, I, 3°, lu le 29/11/2026), rehaussé
 * des dépenses de rénovation énergétique (ligne 434) sans dépasser 21 400 €. Le plafond de 15 300 € (dispositif « Cosse »)
 * dépend de la ligne 228, que Gerimmo ne suit pas.
 */
export const PLAFOND_DEFICIT_GLOBAL_CENTS = 1_070_000;
export const PLAFOND_DEFICIT_GLOBAL_MAJORE_CENTS = 2_140_000;
/** Forfait de la ligne 222 : « 20 € par local » (notice 2044, § 222, lue le 29/11/2026). */
export const FORFAIT_222_PAR_LOCAL_CENTS = 2_000;
