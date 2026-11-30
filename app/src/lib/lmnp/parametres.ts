// LMNP AU RÉEL — paramètres datés (29/11/2026).
//
// Rien n'est écrit en dur dans les calculs : chaque valeur porte son année, sa source officielle et sa date de
// lecture. Une année absente renvoie `null` : l'écran affiche alors « paramètre à vérifier » au lieu d'un montant.
// Mémo des sources : wiki/regles-metier/Location meublée au réel (LMNP).

export type ParametreDate<T> = {
  valeur: T;
  source: string;
  lu: string;
};

/** Seuil du micro-BIC pour la location meublée de longue durée (recettes HT de l'année N-1 ou N-2), par année de revenus. */
export const SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE: Record<number, ParametreDate<number>> = {
  2025: {
    valeur: 77_700,
    source: "BOFiP BOI-BIC-CHAMP-40-10, art. 50-0 CGI (période 2023-2025)",
    lu: "2026-11-29",
  },
  2026: {
    valeur: 83_600,
    source: "BOFiP, mise à jour du 19/08/2026 des seuils du régime micro (période 2026-2028), art. 50-0 CGI",
    lu: "2026-11-29",
  },
};

/** Abattement du micro-BIC pour la location meublée de longue durée, et son minimum en euros. */
export const ABATTEMENT_MICRO_BIC_MEUBLE: ParametreDate<{ taux: number; minimum: number }> = {
  valeur: { taux: 0.5, minimum: 305 },
  source: "art. 50-0 CGI ; BOFiP BOI-BIC-CHAMP-40-10",
  lu: "2026-11-29",
};

/** Taux global des prélèvements sociaux sur les revenus de location meublée non professionnelle, par année de revenus. */
export const PRELEVEMENTS_SOCIAUX_LMNP: Record<number, ParametreDate<number>> = {
  2025: {
    valeur: 0.186,
    source: "LFSS 2026 (loi n° 2025-1403), art. 12 ; impots.gouv.fr « Je donne un bien en location… » (17/07/2026)",
    lu: "2026-11-29",
  },
  2026: {
    valeur: 0.186,
    source: "LFSS 2026 (loi n° 2025-1403), art. 12 ; impots.gouv.fr « Je donne un bien en location… » (17/07/2026)",
    lu: "2026-11-29",
  },
};

/** Durée de report des déficits de location meublée non professionnelle (art. 156, I-1° ter CGI). */
export const ANNEES_REPORT_DEFICIT_LMNP = 10;

/**
 * Repères de durée affichés à l'utilisateur, jamais appliqués d'office : l'administration ne fixe pas de durées
 * uniformes (BOI-BIC-AMT-10-40-10, § 230) et ne donne que des taux « à titre purement indicatif »
 * (BOI-BIC-AMT-10-40-30, § 1 à 7). Le choix reste celui du loueur et de son comptable.
 */
export const REPERES_DUREES = {
  structure: { texte: "Maisons d'habitation ordinaires : taux usuel de 1 à 2 % par an, soit 50 à 100 ans.", source: "BOI-BIC-AMT-10-40-30, § 1 à 7 (indicatif)" },
  composant: { texte: "Composants : durée de vie réelle de l'élément ; installations et agencements : 10 à 20 ans généralement admis.", source: "BOI-BIC-AMT-10-40-10, § 80" },
  mobilier: { texte: "Mobilier : taux usuel de 10 % par an, soit 10 ans.", source: "BOI-BIC-AMT-10-40-30, § 1 à 7 (indicatif)" },
  travaux: { texte: "Travaux immobilisés : durée de vie réelle de l'élément créé ou remplacé.", source: "BOI-BIC-AMT-10-40-10, § 80 ; BOI-BIC-CHG-20-20-20" },
} as const;

export function parametreAnnee<T>(table: Record<number, ParametreDate<T>>, annee: number): ParametreDate<T> | null {
  return table[annee] ?? null;
}
