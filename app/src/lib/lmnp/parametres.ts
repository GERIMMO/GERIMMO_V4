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

export const SOURCE_REGLE_MICRO_BIC = {
  source: "CGI, article 50-0 et BOFiP BOI-BIC-DECLA-10-10-10, § 30 et 40",
  url: "https://bofip.impots.gouv.fr/bofip/1802-PGP.html/identifiant%3DBOI-BIC-DECLA-10-10-10-20260819",
  lu: "2026-12-03",
} as const;

// Audit visuel du 15/12 : au format des autres dates de lecture (« lus le 29/11/2026 » en rénovation, « relue le … »).
export const DATE_LECTURE_REGLE_MICRO_BIC = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })
  .format(new Date(SOURCE_REGLE_MICRO_BIC.lu));

export type RecettesReferenceMicroBic = {
  precedente?: number | null;
  avantDerniere?: number | null;
};

/** Les deux recettes HT de référence se comparent au seuil de l’année déclarée. */
export function situationPlafondMicroBic(seuil: number, { precedente, avantDerniere }: RecettesReferenceMicroBic) {
  const connues = [precedente, avantDerniere].filter((recettes): recettes is number =>
    recettes != null && Number.isFinite(recettes) && recettes >= 0);
  if (connues.some(recettes => recettes <= seuil)) return "sous-le-seuil";
  return connues.length === 2 ? "deux-depassements" : "a-verifier";
}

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

/**
 * Convention de décompte des jours d'un NOUVEAU plan d'amortissement : année de 360 jours (douze mois de trente jours).
 * Le temps couru « s'apprécie en nombre de jours » (BOI-BIC-AMT-20-10, § 120) sans que le texte fixe le dénominateur : jours
 * exacts ou 360 jours sont admis, la réponse de l'expert-comptable du 30/11/2026 (point 2 a, sans signature) recommande 360
 * jours par défaut. Ce n'est qu'un défaut : la convention du détenteur est enregistrée en base (`lmnp_conventions_jours`)
 * et c'est elle qui sert, pour que deux affichages ou deux exports du même registre donnent les mêmes annuités.
 */
export const CONVENTION_JOURS_PAR_DEFAUT = "annee_360" as const;

/** Durée de report des déficits de location meublée non professionnelle (art. 156, I-1° ter CGI). */
export const ANNEES_REPORT_DEFICIT_LMNP = 10;

/**
 * Repères de durée affichés à l'utilisateur, jamais appliqués d'office : l'administration ne fixe pas de durées
 * uniformes (BOI-BIC-AMT-10-40-10, § 230) et ne donne que des taux « à titre purement indicatif »
 * (BOI-BIC-AMT-10-40-30, § 1 à 7). Le choix reste celui du loueur et de son comptable.
 */
export const REPERES_DUREES = {
  structure: { texte: "Maisons d’habitation ordinaires : taux usuel de 1 à 2 % par an, soit 50 à 100 ans.", source: "BOI-BIC-AMT-10-40-30, § 1 à 7 (indicatif)" },
  composant: { texte: "Composants : durée de vie réelle de l’élément ; installations et agencements : 10 à 20 ans généralement admis.", source: "BOI-BIC-AMT-10-40-10, § 80" },
  mobilier: { texte: "Mobilier : taux usuel de 10 % par an, soit 10 ans.", source: "BOI-BIC-AMT-10-40-30, § 1 à 7 (indicatif)" },
  travaux: { texte: "Travaux immobilisés : durée de vie réelle de l’élément créé ou remplacé.", source: "BOI-BIC-AMT-10-40-10, § 80 ; BOI-BIC-CHG-20-20-20" },
} as const;

export function parametreAnnee<T>(table: Record<number, ParametreDate<T>>, annee: number): ParametreDate<T> | null {
  return table[annee] ?? null;
}

/**
 * Meublés de tourisme NON classés : seuil et abattement propres, hors du simulateur public (location de longue durée).
 * Les meublés de tourisme classés et les chambres d'hôtes relèvent, pour les revenus 2025 et 2026, du même seuil et du
 * même abattement que la location de longue durée (impots.gouv.fr « Les régimes d'imposition », 08/04/2026, pour 2025 ;
 * BOFiP ACTU-2025-00127 du 19/08/2026, § 2, pour 2026 : « l'ensemble des activités de location en meublé relève du
 * seuil de chiffre d'affaires de 83 600 € […] à l'exception des activités de location de meublés touristiques non
 * classés »). Affiché par la page publique du simulateur pour distinguer ces cas.
 */
export const MICRO_BIC_TOURISME_NON_CLASSE: Record<number, ParametreDate<{ seuil: number; taux: number }>> = {
  2025: {
    valeur: { seuil: 15_000, taux: 0.3 },
    source: "BOI-BAREME-000044, § 10 ; impots.gouv.fr « Les régimes d’imposition » (08/04/2026)",
    lu: "2026-11-29",
  },
  2026: {
    valeur: { seuil: 15_000, taux: 0.3 },
    source: "BOFiP ACTU-2025-00127 du 19/08/2026, § 2 ; art. 50-0 CGI, version en vigueur depuis le 01/07/2026",
    lu: "2026-11-29",
  },
};

/** Les paramètres du micro-BIC et des prélèvements sociaux d'une année de revenus (location meublée de longue durée). */
export type ParametresLmnpAnnee = {
  annee: number;
  seuilMicro: ParametreDate<number>;
  abattement: ParametreDate<{ taux: number; minimum: number }>;
  prelevementsSociaux: ParametreDate<number>;
};

/**
 * Audit Codex du 02/12/2026 (SP-01) : le simulateur public et le module privé lisent les MÊMES paramètres datés. Une
 * année n'est proposée que si son seuil ET son taux de prélèvements sociaux sont vérifiés ; une autre renvoie `null`.
 */
export function parametresLmnpAnnee(annee: number): ParametresLmnpAnnee | null {
  const seuilMicro = parametreAnnee(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE, annee);
  const prelevementsSociaux = parametreAnnee(PRELEVEMENTS_SOCIAUX_LMNP, annee);
  if (!seuilMicro || !prelevementsSociaux) return null;
  return { annee, seuilMicro, abattement: ABATTEMENT_MICRO_BIC_MEUBLE, prelevementsSociaux };
}

/** Les années de revenus vérifiées, la plus récente d'abord. */
export const ANNEES_FISCALES_LMNP: readonly number[] = Object.keys(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE)
  .map(Number)
  .filter((a) => parametresLmnpAnnee(a) !== null)
  .sort((a, b) => b - a);

/** L'année proposée d'office : la plus récente dont les paramètres sont vérifiés. */
export const ANNEE_FISCALE_LMNP_PAR_DEFAUT: number = ANNEES_FISCALES_LMNP[0];
