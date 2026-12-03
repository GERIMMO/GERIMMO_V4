// OUTIL GRATUIT — COMPARATEUR GLI / VISALE (29/09).
//
// Règles Visale vérifiées le 29/09/2026 auprès d'Action Logement, à revérifier
// chaque mois de janvier (les plafonds sont revus en début d'année). La page
// le dit en toutes lettres.
//
// Le coût d'une garantie des loyers impayés (GLI) dépend du contrat de
// l'assureur : le taux est saisi par l'utilisateur (2,7 % en exemple, affiché
// en texte indicatif dans le champ vide). Sa prime se déduit des revenus
// fonciers au régime réel :
// le coût net = brut × (1 − (TMI + prélèvements sociaux)).

import { arrondiCentime } from "./nombres";

export const DATE_VERIFICATION_VISALE = "29/09/2026";

export type ZoneVisale = "ile-de-france" | "grande-agglomeration" | "reste";

export const ZONES_VISALE: { valeur: ZoneVisale; libelle: string }[] = [
  { valeur: "ile-de-france", libelle: "Île-de-France" },
  {
    valeur: "grande-agglomeration",
    libelle: "Agglomération de plus de 100 000 habitants, Corse ou outre-mer",
  },
  { valeur: "reste", libelle: "Reste du territoire" },
];

/** Plafonds de loyer charges comprises, 2026 (Action Logement, vérifiés le 29/09/2026). */
export const PLAFONDS_VISALE_2026: Record<ZoneVisale, { general: number; etudiantSansRevenus: number }> = {
  "ile-de-france": { general: 1940, etudiantSansRevenus: 1000 },
  "grande-agglomeration": { general: 1575, etudiantSansRevenus: 840 },
  reste: { general: 1365, etudiantSansRevenus: 680 },
};

/**
 * Audit Codex du 02/12/2026 (SP-02) : la tranche jeune de Visale va jusqu'à 30 ans INCLUS. L'outil opposait « moins de
 * 30 ans » à « 30 ans ou plus », et un locataire de 30 ans se voyait demander une situation, puis exclure avec « Autre ».
 * Source : service-public.gouv.fr, fiche F33453 (« Vérifié le 23 janvier 2026 », lue le 03/12/2026), sections
 * « Locataire de 30 ans et moins » et « Locataire de 31 ans et plus ».
 */
export type TrancheAgeVisale = "30-ou-moins" | "plus-de-30";

export const TRANCHES_AGE_VISALE: { valeur: TrancheAgeVisale; libelle: string }[] = [
  { valeur: "30-ou-moins", libelle: "30 ans ou moins" },
  { valeur: "plus-de-30", libelle: "Plus de 30 ans" },
];

/** La tranche d'un âge en années révolues : 30 ans appartient à la tranche jeune, 31 ans n'y appartient plus. */
export function trancheAgeVisale(age: number): TrancheAgeVisale {
  return age <= 30 ? "30-ou-moins" : "plus-de-30";
}

/** Au-delà de 30 ans, le motif qui ouvre Visale. */
export type SituationTrentePlus =
  | "salarie-recent"
  | "revenu-modeste"
  | "mobilite"
  | "autre";

// SP-02 : le plafond de 1 710 € vise le salaire d'un salarié du secteur privé (service-public.gouv.fr, actualité A17759
// du 21/01/2026 et fiche F33453, lues le 03/12/2026) ; le libellé d'avant (« Revenu inférieur ou égal à 1 710 € net par
// mois ») l'ouvrait à toute personne.
export const SITUATIONS_TRENTE_PLUS: { valeur: SituationTrentePlus; libelle: string }[] = [
  { valeur: "salarie-recent", libelle: "Salarié du privé embauché depuis moins de 6 mois" },
  { valeur: "revenu-modeste", libelle: "Salarié du privé dont le salaire ne dépasse pas 1 710 € net par mois" },
  { valeur: "mobilite", libelle: "En mobilité professionnelle ou avec une promesse d'embauche" },
  { valeur: "autre", libelle: "Autre situation" },
];

export type EntreeVisale = {
  zone: ZoneVisale;
  tranche: TrancheAgeVisale;
  /** Seulement après 30 ans (`null` jusqu'à 30 ans inclus : elle n'est pas demandée). */
  situation: SituationTrentePlus | null;
  etudiantSansRevenus: boolean;
  loyerCc: number | null;
};

export type ResultatVisale = {
  /**
   * « possible » ou « exclue » : le verdict. « non-evaluable » : une donnée nécessaire manque (après 30 ans, la
   * situation du locataire, seule à ouvrir Visale) ; il n'y a alors ni verdict ni motif, `eligible` vaut false et
   * `manque` dit quoi renseigner.
   */
  statut: "possible" | "exclue" | "non-evaluable";
  eligible: boolean;
  plafond: number;
  motifs: string[];
  /** Ce qui manque pour conclure ; vide sauf pour « non-evaluable ». */
  manque: string[];
};

export function evaluerVisale(e: EntreeVisale): ResultatVisale {
  const p = PLAFONDS_VISALE_2026[e.zone];
  const plafond = e.etudiantSansRevenus ? p.etudiantSansRevenus : p.general;
  // Après 30 ans, Visale n'est ouverte que pour certaines situations : sans situation, rien ne permet de conclure.
  // Avant, l'absence de motif d'exclusion donnait « éligible » sans que la situation ait été dite.
  const apres30Ans = e.tranche === "plus-de-30";
  if (apres30Ans && e.situation == null) {
    return { statut: "non-evaluable", eligible: false, plafond, motifs: [], manque: ["la situation du locataire"] };
  }
  const motifs: string[] = [];
  if (apres30Ans && e.situation === "autre") {
    motifs.push(
      "Au-delà de 30 ans, Visale n'est ouverte qu'aux salariés du privé embauchés depuis moins de 6 mois, aux salariés du privé dont le salaire ne dépasse pas 1 710 € net par mois, ou en mobilité professionnelle ou avec une promesse d'embauche."
    );
  }
  if (e.loyerCc != null && e.loyerCc > plafond) {
    motifs.push(
      `Le loyer charges comprises dépasse le plafond Visale de la zone (${plafond.toLocaleString("fr-FR")} €${
        e.etudiantSansRevenus ? " pour un étudiant sans revenus" : ""
      }).`
    );
  }
  const eligible = motifs.length === 0;
  return { statut: eligible ? "possible" : "exclue", eligible, plafond, motifs, manque: [] };
}

/** Ce que couvre Visale (Action Logement, vérifié le 29/09/2026). */
export const COUVERTURE_VISALE = [
  "Jusqu'à 36 mois d'impayés de loyer et de charges, survenus pendant les 3 premières années du bail.",
  "Les dégradations locatives, jusqu'à 2 mois de loyer charges comprises.",
  "Gratuite pour le bailleur comme pour le locataire.",
  "Pas de cumul avec une assurance loyers impayés (GLI) ni avec une caution personne physique.",
];

/**
 * L'exemple de taux de prime, montré en texte indicatif dans le champ vide : il n'est plus posé d'office (décision du
 * 25/11/2026, Q123). L'utilisateur saisit celui de son contrat.
 */
export const TAUX_GLI_EXEMPLE = 0.027;
export const PRELEVEMENTS_SOCIAUX = 0.172;

export type EntreeGli = {
  loyerCc: number | null;
  /** Taux de la prime, en fraction du loyer charges comprises annuel. */
  taux: number | null;
  /** Tranche marginale d'imposition, en fraction (0,30). */
  tmi: number;
  prelevementsSociaux?: number;
};

export type ResultatGli = { brutAnnuel: number; netAnnuel: number; netMensuel: number };

export function coutGli(e: EntreeGli): ResultatGli | null {
  if (e.loyerCc == null || e.taux == null || e.loyerCc <= 0 || e.taux < 0) return null;
  const brutAnnuel = arrondiCentime(e.loyerCc * 12 * e.taux);
  const ps = e.prelevementsSociaux ?? PRELEVEMENTS_SOCIAUX;
  const netAnnuel = arrondiCentime(brutAnnuel * (1 - (e.tmi + ps)));
  return { brutAnnuel, netAnnuel, netMensuel: arrondiCentime(netAnnuel / 12) };
}

/** Les tranches marginales du barème de l'impôt sur le revenu. */
export const TRANCHES_TMI = [0, 0.11, 0.3, 0.41, 0.45];
