// RÉNOVATION ÉNERGÉTIQUE ET AIDES — paramètres datés (29/11/2026).
//
// Rien n'est écrit en dur dans les règles : chaque valeur porte sa source officielle et sa date de lecture. Le mémo des
// sources, avec les citations, est livrables/aides-20261129/MEMO-AIDES-RENOVATION.md ; la page du wiki est
// « Rénovation énergétique et aides ». Gerimmo informe à partir de textes lus : il ne dépose aucun dossier et ne promet
// aucun montant (les aides dépendent d'un examen par France Rénov', l'Anah ou la banque).

export type Source = { texte: string; url: string; lu: string };
export type Territoire = "metropole" | "outre_mer";
export type ClasseDpe = "A" | "B" | "C" | "D" | "E" | "F" | "G";

export const LU = "2026-11-29";

export const SOURCES = {
  decence: { texte: "Loi n° 89-462, art. 6 ; décret n° 2002-120, art. 3 bis", url: "https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000037670751/", lu: LU },
  decenceFiche: { texte: "service-public.gouv.fr, fiche F2042 (métropole)", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F2042", lu: LU },
  gel: { texte: "Loi n° 89-462, art. 17, 17-1 et 17-2 ; service-public.gouv.fr, fiche F1310", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F1310", lu: LU },
  dpe: { texte: "service-public.gouv.fr, fiche F16096 ; BOFiP BOI-RFPI-BASE-30-20, § 285", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F16096", lu: LU },
  maPrimeRenov: { texte: "service-public.gouv.fr, fiche F35083 (vérifiée le 01/09/2026) ; décret n° 2020-26", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F35083", lu: LU },
  ecoPtz: { texte: "service-public.gouv.fr, fiche F19905 (vérifiée le 01/09/2026) ; loi n° 2008-1425, art. 99", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F19905", lu: LU },
  deficit: { texte: "Code général des impôts, art. 156, I, 3° ; loi de finances pour 2026, art. 47 ; décret n° 2026-1062 du 17 novembre 2026", url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051765216", lu: LU },
  tva: { texte: "BOFiP BOI-TVA-LIQ-30-20-95 ; code général des impôts, art. 278-0 bis A", url: "https://bofip.impots.gouv.fr/bofip/9417-PGP.html/identifiant=BOI-TVA-LIQ-30-20-95-20251022", lu: LU },
  cee: { texte: "service-public.gouv.fr, fiche F35584", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F35584", lu: LU },
} as const satisfies Record<string, Source>;

/** France Rénov', le service public de la rénovation : point d'entrée officiel (fiche F35083). */
export const FRANCE_RENOV = { telephone: "0 808 800 700", url: "https://france-renov.gouv.fr" } as const;

/**
 * Décence énergétique : à partir de la date, un logement de cette classe n'est plus décent pour un bail signé, renouvelé ou
 * reconduit tacitement. Outre-mer (Guadeloupe, Martinique, Guyane, La Réunion, Mayotte) : calendrier de la LOI ; la fiche
 * F2042 annonce par erreur « A à E » dès 2028 (contradiction relevée au mémo, § 1.6).
 */
export const ECHEANCES_DECENCE: Record<Territoire, { classe: ClasseDpe; depuis: string }[]> = {
  metropole: [{ classe: "G", depuis: "2025-01-01" }, { classe: "F", depuis: "2028-01-01" }, { classe: "E", depuis: "2034-01-01" }],
  outre_mer: [{ classe: "G", depuis: "2028-01-01" }, { classe: "F", depuis: "2031-01-01" }],
};

/** Gel des loyers des logements F et G : baux signés, renouvelés ou reconduits tacitement depuis cette date. */
export const GEL_LOYERS_DEPUIS: Record<Territoire, string> = { metropole: "2022-08-24", outre_mer: "2024-07-01" };

/**
 * Anciens DPE (fiche F16096 ; BOFiP, § 285) : réalisé du 01/01/2013 au 31/12/2017, valable jusqu'au 31/12/2022 ; du 01/01/2018 au
 * 30/06/2021, jusqu'au 31/12/2024. Les DPE réalisés depuis le 01/07/2021 sont valables 10 ans : la date d'expiration est celle du
 * rapport, enregistrée avec le diagnostic.
 */
export const VALIDITE_DPE = {
  anciens: [
    { du: "2013-01-01", au: "2017-12-31", valableJusquAu: "2022-12-31" },
    { du: "2018-01-01", au: "2021-06-30", valableJusquAu: "2024-12-31" },
  ],
} as const;

export type CategorieRevenus = "tres_modeste" | "modeste" | "intermediaire" | "superieur";
export const LIBELLES_CATEGORIE: Record<CategorieRevenus, string> = {
  tres_modeste: "Très modestes (bleu)", modeste: "Modestes (jaune)", intermediaire: "Intermédiaires (violet)", superieur: "Supérieurs (rose)",
};

/**
 * MaPrimeRénov' « Rénovation d'ampleur », barème de la fiche F35083 vérifiée le 01/09/2026 : taux appliqué au montant hors
 * taxes des travaux, plafonné selon le gain de classes ; total des aides plafonné en part du montant toutes taxes comprises.
 * Ce sont les revenus du BAILLEUR qui comptent. Montant indicatif : l'aide est accordée par l'Anah, dans la limite de son budget.
 */
export const MA_PRIME_RENOV_AMPLEUR = {
  baremeDu: "2026-09-01",
  taux: { tres_modeste: 0.8, modeste: 0.6, intermediaire: 0.45, superieur: 0.1 } as Record<CategorieRevenus, number>,
  plafondTravauxHtCents: { deuxClasses: 3_000_000, troisClassesOuPlus: 4_000_000 },
  /** Part maximale du montant TTC couverte par l'ensemble des aides. */
  ecretementTtc: { tres_modeste: 1, modeste: 0.9, intermediaire: 0.8, superieur: 0.5 } as Record<CategorieRevenus, number>,
  classesAvantTravaux: ["E", "F", "G"] as ClasseDpe[],
  gainMinimalClasses: 2,
  ancienneteMinimaleAnnees: 15,
  logementsMaxSurCinqAns: 3,
  dureeLocationAnnees: 6,
} as const;

/** Éco-prêt à taux zéro (fiche F19905) : sans condition de ressources, logement achevé depuis plus de 2 ans. */
export const ECO_PTZ = {
  plafondsCents: { parois_vitrees: 700_000, une_action: 1_500_000, deux_travaux: 2_500_000, trois_travaux_ou_plus: 3_000_000, renovation_globale: 5_000_000 },
  dureeMaxAnnees: { ponctuelle: 15, renovation_globale: 20 },
  offresJusquAu: "2027-12-31",
  /** Rénovation globale : gain minimal de classes démontré par l'audit. */
  gainMinimalRenovationGlobale: 2,
  /** Cumul avec MaPrimeRénov' (fiche F36448) : reste à charge de la notification, plafonné, sur 20 ans au plus. */
  cumulMaPrimeRenov: { plafondCents: 5_000_000, dureeMaxAnnees: 20 },
  ancienneteMinimaleAnnees: 2,
  locationDansLesMois: 6,
} as const;
export type TravauxEcoPtz = keyof typeof ECO_PTZ.plafondsCents;
export const LIBELLES_ECO_PTZ: Record<TravauxEcoPtz, string> = {
  parois_vitrees: "Une action sur les fenêtres (parois vitrées)", une_action: "Une action d’une autre nature", deux_travaux: "Un lot de 2 travaux",
  trois_travaux_ou_plus: "Un lot de 3 travaux ou plus", renovation_globale: "Rénovation globale (gain d’au moins 2 classes)",
};

/**
 * Déficit foncier (location nue au régime réel) : imputation sur le revenu global limitée à 10 700 €, relevée à concurrence des
 * dépenses de rénovation énergétique faisant passer un bien de E, F ou G à A, B, C ou D, sans dépasser 21 400 € par an.
 * Dépenses payées en 2026 et 2027 (loi de finances pour 2026, art. 47 ; décret n° 2026-1062 du 17/11/2026, relus le 30/11) :
 * le DPE de départ doit être « en cours de validité à une date comprise entre le 1er janvier 2026 et la veille de la
 * réalisation des travaux », et les travaux « réalisés au plus tard le 31 décembre 2027 ».
 */
export const DEFICIT_FONCIER = {
  limiteCents: 1_070_000,
  limiteRenovationCents: 2_140_000,
  classesAvant: ["E", "F", "G"] as ClasseDpe[],
  classesApres: ["A", "B", "C", "D"] as ClasseDpe[],
  depensesPayeesJusquAu: "2027-12-31",
  nouvelleClasseJustifieeJusquAu: "2027-12-31",
  dpeDepartValideAPartirDu: "2026-01-01",
  travauxRealisesJusquAu: "2027-12-31",
} as const;
