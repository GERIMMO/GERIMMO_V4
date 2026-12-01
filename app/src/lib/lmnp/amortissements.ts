// LMNP AU RÉEL — plan d'amortissement et résultat d'un exercice (29/11/2026).
//
// Calcul mécanique, à partir des choix saisis par le loueur (valeurs, dates, durées, ventilation du terrain). Aucun
// choix fiscal n'est fait à sa place. Montants en centimes entiers, exercice = année civile.
//
// Règles appliquées (sources lues le 29/11/2026, détail dans le wiki « Location meublée au réel (LMNP) ») :
// - linéaire : annuité = prix de revient / durée ; point de départ à la mise en service ; première annuité au
//   prorata, « le temps couru s'apprécie en nombre de jours » (BOI-BIC-AMT-20-10, § 120, § 190, § 240) ;
// - terrain non amortissable (BOI-BIC-AMT-10-20, § 10 ; BOI-BIC-CHAMP-40-20, § 58) ;
// - amortissement comptabilisé chaque année, même s'il n'est pas déductible (art. 39 B ; BOI-BIC-AMT-10-50-30) ;
// - plafond de l'art. 39 C, II : amortissement déductible ≤ loyers acquis − charges afférentes au bien, immeuble et
//   meubles ensemble (BOI-BIC-AMT-20-40-10-20, § 40 à 70 ; BOI-BIC-CHAMP-40-20, § 57) ; l'excédent est reporté sans
//   limite de durée, en sus de l'annuité normale (BOI-BIC-AMT-20-40-10-30, § 10) ;
// - les charges liées à l'activité mais pas au bien (frais de comptabilité…) ne diminuent pas le plafond et peuvent
//   créer un déficit (BOI-BIC-AMT-20-40-10-20, § 70) ;
// - déficit LMNP imputable sur les seuls revenus LMNP des dix années suivantes (art. 156, I-1° ter CGI ;
//   BOI-BIC-CHAMP-40-20, § 240-250).
//
// Le décompte des jours (jours exacts ou année de 360 jours) est toujours fourni par l'appelant : c'est celui que le
// détenteur a enregistré, ou le défaut d'un nouveau plan (./parametres, 30/11/2026). Aucune fonction d'ici n'en choisit un.
// Année de 360 jours : mois de trente jours, le 31 compté comme un 30 ; la fin de février n'est PAS ramenée à 30 (un
// élément sorti le 28 février compte 58 jours, un mois de février entier 28) — écart d'au plus 2/360 d'annuité, à faire
// valider par un expert-comptable (relecture indépendante du 30/11/2026).

import { ANNEES_REPORT_DEFICIT_LMNP } from "./parametres";

export type NatureImmobilisation = "terrain" | "structure" | "composant" | "mobilier" | "travaux" | "frais_acquisition";

/** Jours exacts sur 365 ou 366 jours, ou année commerciale de 360 jours (12 mois de 30 jours). */
export type ConventionJours = "jours_exacts" | "annee_360";

export type Immobilisation = {
  id: string;
  nature: NatureImmobilisation;
  libelle: string;
  /** Prix de revient en centimes (frais incorporés selon l'option du loueur). */
  valeurCents: number;
  /** Date de mise en service effective, AAAA-MM-JJ. */
  miseEnService: string;
  /** Durée d'amortissement en années ; null pour le terrain. */
  dureeAnnees: number | null;
  /** Date de cession ou de mise au rebut, AAAA-MM-JJ. */
  sortieLe?: string | null;
};

export type LignePlan = {
  annee: number;
  dotationCents: number;
  cumulCents: number;
  valeurNetteCents: number;
};

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function lireDate(texte: string): { a: number; m: number; j: number; utc: number } | null {
  const r = DATE.exec(texte);
  if (!r) return null;
  const a = Number(r[1]), m = Number(r[2]), j = Number(r[3]);
  const utc = Date.UTC(a, m - 1, j);
  const d = new Date(utc);
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  return { a, m, j, utc };
}

export function estAmortissable(nature: NatureImmobilisation): boolean {
  return nature !== "terrain";
}

/** Message d'erreur en français, ou null si l'immobilisation est utilisable pour un calcul. */
export function verifierImmobilisation(immo: Immobilisation): string | null {
  if (!Number.isSafeInteger(immo.valeurCents) || immo.valeurCents < 0) return "Le prix de revient doit être un montant positif.";
  const debut = lireDate(immo.miseEnService);
  if (!debut) return "La date de mise en service est invalide.";
  if (immo.sortieLe != null) {
    const fin = lireDate(immo.sortieLe);
    if (!fin) return "La date de sortie est invalide.";
    if (fin.utc < debut.utc) return "La date de sortie précède la mise en service.";
  }
  if (!estAmortissable(immo.nature)) return immo.dureeAnnees == null ? null : "Le terrain ne s'amortit pas : il n'a pas de durée.";
  if (immo.dureeAnnees == null || !Number.isFinite(immo.dureeAnnees) || immo.dureeAnnees <= 0 || immo.dureeAnnees > 200) {
    return "La durée d'amortissement doit être un nombre d'années positif.";
  }
  return null;
}

const JOUR = 86_400_000;

function joursDansAnnee(a: number): number {
  return (Date.UTC(a + 1, 0, 1) - Date.UTC(a, 0, 1)) / JOUR;
}

/** Fraction d'année couverte entre deux dates de la même année, bornes incluses. */
function fractionDansAnnee(debut: string, fin: string, convention: ConventionJours): number {
  const d = lireDate(debut)!, f = lireDate(fin)!;
  if (convention === "annee_360") {
    const jours = (f.m - d.m) * 30 + (Math.min(f.j, 30) - Math.min(d.j, 30)) + 1;
    return Math.max(0, Math.min(360, jours)) / 360;
  }
  return ((f.utc - d.utc) / JOUR + 1) / joursDansAnnee(d.a);
}

/** Nombre d'années d'utilisation écoulées à la fin de l'exercice `annee` (ou à la sortie si elle est antérieure). */
function anneesEcoulees(immo: Immobilisation, annee: number, convention: ConventionJours): number {
  const debut = lireDate(immo.miseEnService)!;
  if (annee < debut.a) return 0;
  const sortie = immo.sortieLe ? lireDate(immo.sortieLe) : null;
  const fin = sortie && sortie.a <= annee ? immo.sortieLe! : `${annee}-12-31`;
  const anneeFin = lireDate(fin)!.a;
  if (anneeFin === debut.a) return fractionDansAnnee(immo.miseEnService, fin, convention);
  return fractionDansAnnee(immo.miseEnService, `${debut.a}-12-31`, convention)
    + (anneeFin - debut.a - 1)
    + fractionDansAnnee(`${anneeFin}-01-01`, fin, convention);
}

/** Cumul des amortissements à la fin de l'exercice, arrondi au centime ; le total ne dépasse jamais le prix de revient. */
function cumulFinExercice(immo: Immobilisation, annee: number, convention: ConventionJours): number {
  if (!estAmortissable(immo.nature) || immo.dureeAnnees == null) return 0;
  const part = Math.min(1, anneesEcoulees(immo, annee, convention) / immo.dureeAnnees);
  return Math.round(immo.valeurCents * part);
}

/** Dotation de l'exercice : différence des cumuls, ce qui évite toute dérive d'arrondi d'une année sur l'autre. */
export function dotationExercice(immo: Immobilisation, annee: number, convention: ConventionJours): number | null {
  if (verifierImmobilisation(immo)) return null;
  return cumulFinExercice(immo, annee, convention) - cumulFinExercice(immo, annee - 1, convention);
}

/** Plan complet, de l'année de mise en service jusqu'à l'amortissement total ou la sortie. */
export function planAmortissement(immo: Immobilisation, convention: ConventionJours): LignePlan[] | null {
  if (verifierImmobilisation(immo)) return null;
  const debut = lireDate(immo.miseEnService)!.a;
  const plan: LignePlan[] = [];
  if (!estAmortissable(immo.nature)) {
    return [{ annee: debut, dotationCents: 0, cumulCents: 0, valeurNetteCents: immo.valeurCents }];
  }
  const sortie = immo.sortieLe ? lireDate(immo.sortieLe)!.a : null;
  const derniere = sortie ?? debut + Math.ceil(immo.dureeAnnees!) + 1;
  for (let annee = debut; annee <= derniere; annee++) {
    const cumul = cumulFinExercice(immo, annee, convention);
    const dotation = cumul - cumulFinExercice(immo, annee - 1, convention);
    if (dotation === 0 && cumul === immo.valeurCents && annee > debut) break;
    plan.push({ annee, dotationCents: dotation, cumulCents: cumul, valeurNetteCents: immo.valeurCents - cumul });
  }
  return plan;
}

export type DeficitReporte = { annee: number; montantCents: number };

export type EntreeExercice = {
  annee: number;
  /** Loyers acquis (courus) de l'exercice, majorés des dépenses du propriétaire mises à la charge du locataire. */
  loyersAcquisCents: number;
  /** Charges afférentes au bien loué, hors amortissement (gestion, entretien, assurance, intérêts, taxe foncière…). */
  chargesBienCents: number;
  /** Charges liées à l'activité mais pas au bien (frais de comptabilité…) : elles ne réduisent pas le plafond. */
  chargesActiviteCents: number;
  /** Somme des dotations comptabilisées de l'exercice, toutes immobilisations du périmètre plafonné. */
  dotationsCents: number;
  /** Stock d'amortissements différés des exercices antérieurs (art. 39 C), reportable sans limite de durée. */
  amortissementsDifferesCents: number;
  /** Déficits LMNP antérieurs non encore imputés, par année d'origine. */
  deficitsAnterieurs: DeficitReporte[];
};

export type ResultatExercice = {
  /** Loyers acquis − charges afférentes au bien, jamais négatif. */
  plafondAmortissementCents: number;
  amortissementDeductibleCents: number;
  /** Stock d'amortissements différés reporté à l'exercice suivant. */
  amortissementsDifferesFinCents: number;
  /** Résultat de l'exercice avant imputation des déficits antérieurs. */
  resultatExerciceCents: number;
  /** Déficits antérieurs imputés cet exercice, les plus anciens d'abord. */
  deficitsImputes: DeficitReporte[];
  /** Déficits devenus inutilisables (plus de dix ans). */
  deficitsExpires: DeficitReporte[];
  /** Bénéfice imposable après imputation (0 en cas de déficit). */
  beneficeImposableCents: number;
  /** Déficit de l'exercice (0 en cas de bénéfice). */
  deficitExerciceCents: number;
  /** Déficits reportables à l'exercice suivant, y compris celui de l'exercice. */
  deficitsReportesFin: DeficitReporte[];
};

function centimesValides(...valeurs: number[]): boolean {
  return valeurs.every(v => Number.isSafeInteger(v) && v >= 0);
}

export function resultatExercice(e: EntreeExercice): ResultatExercice | null {
  if (!Number.isInteger(e.annee)) return null;
  if (!centimesValides(e.loyersAcquisCents, e.chargesBienCents, e.chargesActiviteCents, e.dotationsCents, e.amortissementsDifferesCents)) return null;
  if (!e.deficitsAnterieurs.every(d => Number.isInteger(d.annee) && d.annee < e.annee && centimesValides(d.montantCents))) return null;

  const plafond = Math.max(0, e.loyersAcquisCents - e.chargesBienCents);
  const disponible = e.dotationsCents + e.amortissementsDifferesCents;
  const deductible = Math.min(plafond, disponible);
  const resultat = e.loyersAcquisCents - e.chargesBienCents - e.chargesActiviteCents - deductible;

  const tries = [...e.deficitsAnterieurs].filter(d => d.montantCents > 0).sort((a, b) => a.annee - b.annee);
  const expires = tries.filter(d => e.annee - d.annee > ANNEES_REPORT_DEFICIT_LMNP);
  const utilisables = tries.filter(d => e.annee - d.annee <= ANNEES_REPORT_DEFICIT_LMNP);

  const imputes: DeficitReporte[] = [];
  const restants: DeficitReporte[] = [];
  let aImputer = Math.max(0, resultat);
  for (const d of utilisables) {
    const part = Math.min(aImputer, d.montantCents);
    if (part > 0) imputes.push({ annee: d.annee, montantCents: part });
    aImputer -= part;
    if (d.montantCents - part > 0) restants.push({ annee: d.annee, montantCents: d.montantCents - part });
  }
  const deficitExercice = Math.max(0, -resultat);
  if (deficitExercice > 0) restants.push({ annee: e.annee, montantCents: deficitExercice });

  return {
    plafondAmortissementCents: plafond,
    amortissementDeductibleCents: deductible,
    amortissementsDifferesFinCents: disponible - deductible,
    resultatExerciceCents: resultat,
    deficitsImputes: imputes,
    deficitsExpires: expires,
    beneficeImposableCents: aImputer,
    deficitExerciceCents: deficitExercice,
    deficitsReportesFin: restants,
  };
}

/** Comparaison indicative avec le micro-BIC : recettes × (1 − abattement), avec le minimum d'abattement. */
export function baseMicroBicCents(recettesCents: number, taux: number, minimumEuros: number): number | null {
  if (!centimesValides(recettesCents) || !(taux >= 0 && taux < 1)) return null;
  const abattement = Math.min(recettesCents, Math.max(Math.round(recettesCents * taux), minimumEuros * 100));
  return recettesCents - abattement;
}

export type GroupeTableau = "Terrains" | "Constructions" | "Autres immobilisations corporelles (mobilier)";
export type LigneTableauImmobilisations = {
  groupe: GroupeTableau;
  valeurDebutCents: number; augmentationsCents: number; diminutionsCents: number; valeurFinCents: number;
  amortissementsDebutCents: number; dotationsCents: number; amortissementsSortisCents: number; amortissementsFinCents: number;
};

/** Regroupement indicatif des natures du registre, proche des rubriques du tableau des immobilisations : à vérifier. */
export function groupeDe(nature: NatureImmobilisation): GroupeTableau {
  if (nature === "terrain") return "Terrains";
  if (nature === "mobilier") return "Autres immobilisations corporelles (mobilier)";
  return "Constructions";
}

/**
 * Mouvements de l'année par groupe, pour aider à remplir le tableau des immobilisations et des amortissements (2033-C) :
 * valeurs brutes (entrées à l'acquisition, sorties à la cession) et amortissements (début, dotations, sortis, fin).
 * Aucun numéro de case : les formulaires de l'année sont à recontrôler (mémo, § 4 et § 7.13). Le décompte des jours est
 * toujours fourni par l'appelant (celui que le détenteur a enregistré) : aucun défaut silencieux ici (30/11/2026).
 */
export function tableauImmobilisations(immobilisations: (Immobilisation & { acquisLe: string })[], annee: number, convention: ConventionJours): LigneTableauImmobilisations[] | null {
  const debutAnnee = `${annee}-01-01`, finAnnee = `${annee}-12-31`;
  const groupes = new Map<GroupeTableau, LigneTableauImmobilisations>();
  for (const immo of immobilisations) {
    if (verifierImmobilisation(immo)) return null;
    const groupe = groupeDe(immo.nature);
    const l = groupes.get(groupe) ?? { groupe, valeurDebutCents: 0, augmentationsCents: 0, diminutionsCents: 0, valeurFinCents: 0, amortissementsDebutCents: 0, dotationsCents: 0, amortissementsSortisCents: 0, amortissementsFinCents: 0 };
    const presentDebut = immo.acquisLe < debutAnnee && !(immo.sortieLe && immo.sortieLe < debutAnnee);
    const entreeAnnee = immo.acquisLe >= debutAnnee && immo.acquisLe <= finAnnee;
    const sortieAnnee = Boolean(immo.sortieLe && immo.sortieLe >= debutAnnee && immo.sortieLe <= finAnnee);
    if (!presentDebut && !entreeAnnee) continue;
    const cumulAvant = cumulFinExercice(immo, annee - 1, convention);
    const cumulFin = cumulFinExercice(immo, annee, convention);
    if (presentDebut) { l.valeurDebutCents += immo.valeurCents; l.amortissementsDebutCents += cumulAvant; }
    if (entreeAnnee) l.augmentationsCents += immo.valeurCents;
    l.dotationsCents += cumulFin - cumulAvant;
    if (sortieAnnee) { l.diminutionsCents += immo.valeurCents; l.amortissementsSortisCents += cumulFin; }
    else { l.valeurFinCents += immo.valeurCents; l.amortissementsFinCents += cumulFin; }
    groupes.set(groupe, l);
  }
  const ordre: GroupeTableau[] = ["Terrains", "Constructions", "Autres immobilisations corporelles (mobilier)"];
  return ordre.flatMap(g => groupes.get(g) ?? []);
}
