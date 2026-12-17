// Référentiel d'affichage du portail artisan (sprint 7, modules 8/9/10/11/19).
//
// Interface en français, identifiants en anglais : les clés sont les valeurs
// des énumérations de la base (artisan_metier, nature_travaux, …), les valeurs
// sont ce que l'artisan lit. Une seule source pour tous les écrans du portail —
// aucun écran n'affiche jamais « remplacement_equipement » brut.

import { nombreAffiche } from "@/lib/nombre-affiche";

export const METIERS: Record<string, string> = {
  plomberie: "Plomberie",
  chauffage: "Chauffage",
  electricite: "Électricité",
  menuiserie: "Menuiserie",
  serrurerie: "Serrurerie",
  nuisibles: "Nuisibles",
  autre: "Autre",
};

// L'ordre de l'énumération artisan_metier — l'écran d'inscription le suit.
export const LISTE_METIERS = [
  "plomberie",
  "chauffage",
  "electricite",
  "menuiserie",
  "serrurerie",
  "nuisibles",
  "autre",
] as const;

// Les cinq natures de RM-8.2.9. La décennale est exigée pour les quatre
// dernières ; la base le calcule (colonne decennale_requise), l'écran ne fait
// que le dire.
export const NATURES_TRAVAUX: Record<string, string> = {
  entretien_courant: "Entretien courant",
  remplacement_equipement: "Remplacement d’équipement",
  clos_et_couvert: "Clos et couvert",
  reseaux_encastres: "Réseaux encastrés",
  gros_oeuvre: "Gros œuvre",
};

export const PIECES_ARTISAN: Record<string, string> = {
  decennale: "Assurance décennale",
  rc_pro: "Responsabilité civile professionnelle",
  urssaf: "Attestation de vigilance URSSAF",
  kbis: "Extrait Kbis",
  certification: "Certification (Qualibat, RGE…)",
};

// Ce que chaque pièce engage — dit à l'artisan pourquoi on la lui demande.
// Seule la décennale bloque, et selon la NATURE des travaux (RM-8.2.9) : les
// autres pièces alertent sans jamais retirer des listes (module 8).
export const PORTEE_PIECES: Record<string, string> = {
  decennale:
    "Sans elle à jour, vous n’êtes plus proposé pour les travaux qui l’exigent : remplacement d’équipement, clos et couvert, réseaux encastrés, gros œuvre. L’entretien courant reste ouvert, et une intervention en cours n’est jamais interrompue.",
  rc_pro: "Demandée à l’inscription. Son expiration ne vous retire d’aucune liste.",
  urssaf: "Renouvelée tous les 6 mois. Son expiration ne vous retire d’aucune liste.",
  kbis: "Renouvelé tous les 3 mois. Son expiration ne vous retire d’aucune liste.",
  certification: "Facultative, et sans date de fin obligatoire.",
};

// L'ordre d'affichage : la décennale d'abord, c'est la seule qui bloque.
export const LISTE_PIECES = ["decennale", "rc_pro", "urssaf", "kbis", "certification"] as const;

export const STATUTS_MISSION: Record<string, string> = {
  proposee: "À accepter",
  // « Rendez-vous à fixer » partout pour cet état (tour du 24/09) : l'accueil,
  // l'agenda et la fiche disaient « à planifier », « à caler », « à fixer ».
  acceptee: "Acceptée — rendez-vous à fixer",
  planifiee: "Rendez-vous fixé",
  en_cours: "En cours",
  terminee: "Terminée",
  refusee: "Refusée",
  annulee: "Annulée",
};

export const STATUTS_SOLLICITATION: Record<string, string> = {
  envoyee: "À chiffrer",
  declinee: "Déclinée",
  devis_depose: "Devis envoyé",
  retenue: "Devis retenu",
  non_retenue: "Devis non retenu",
  expiree: "Expirée",
  annulee: "Annulée",
  // Décision D18 du 14/10 (livraison 1) : le client a refusé le devis, le motif est lisible sur la demande.
  refusee: "Devis refusé",
  // Décision D18 du 14/10 (livraison 2) : le client attend une version suivante.
  revision_demandee: "Révision demandée",
};

/**
 * La couleur de chaque statut de demande, pour la liste (/artisan, /artisan/devis) comme pour la fiche de la demande :
 * une seule table (lot A du visuel, 15/12/2026 : « À chiffrer » était rouge dans les listes, ambre sur la fiche).
 * « À chiffrer » est une attente (ambre) : le rouge reste à « Urgent » et à la révision demandée, qui a une échéance
 * (D18, livraison 2).
 */
export type TonStatut = "neutre" | "encre" | "attente" | "alerte" | "ok";

export const TONS_STATUT_SOLLICITATION: Record<string, TonStatut> = {
  envoyee: "attente",
  revision_demandee: "alerte",
  retenue: "ok",
  devis_depose: "encre",
  declinee: "neutre",
  non_retenue: "neutre",
  expiree: "neutre",
  annulee: "neutre",
  refusee: "neutre",
};

export function tonStatutSollicitation(statut: string | null | undefined): TonStatut {
  return (statut && TONS_STATUT_SOLLICITATION[statut]) || "neutre";
}

/**
 * La demande attend-elle un devis de l'artisan ? Oui quand elle vient d'arriver, et de nouveau quand le client a
 * demandé une révision (décision D18, livraison 2) : dans les deux cas le formulaire de devis est ouvert.
 */
export function demandeAChiffrer(statut: string | null | undefined): boolean {
  return statut === "envoyee" || statut === "revision_demandee";
}

export const IMPUTATIONS: Record<string, string> = {
  locataire: "Le locataire",
  proprietaire: "Le propriétaire",
  degradation_fautive: "Une dégradation fautive",
};

export const MOMENTS_PHOTO: Record<string, string> = {
  avant: "Avant",
  pendant: "Pendant",
  apres: "Après",
};

export function libelle(table: Record<string, string>, cle: string | null | undefined): string {
  if (!cle) return "—";
  return table[cle] ?? "Non précisé";
}

// ── Formats ────────────────────────────────────────────────────────────────
// Plein soleil, gants, coup d'œil : les dates s'écrivent en toutes lettres
// courtes (« lun. 15 sept. »), jamais en 15/09 — deux chiffres se confondent.
//
// LE FUSEAU EST EXPLICITE, ET CE N'EST PAS UN DÉTAIL. Ces rendus sont des
// composants serveur : sans `timeZone`, c'est l'heure du SERVEUR qui s'affiche
// — UTC sur Vercel. Constat du 11/09 : pour un créneau stocké à 06:00 UTC,
// l'artisan lisait « 06:00 » et le locataire, dont l'écran passe bien
// Europe/Paris, « 08:00 ». Deux heures d'écart sur le même rendez-vous. Un
// artisan qui se présente deux heures trop tôt repart : c'est un rendez-vous
// manqué, et le module 11 le compte contre lui.
const FUSEAU = "Europe/Paris";

export function jourCourt(iso: string | null | undefined): string {
  if (!iso) return "Rendez-vous à fixer";
  return new Date(iso).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: FUSEAU,
  });
}

export function jourLong(iso: string | null | undefined): string {
  if (!iso) return "Rendez-vous à fixer";
  return new Date(iso).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: FUSEAU,
  });
}

/**
 * « 9 h », « 14 h 30 » : l'heure à la française, avec des espaces insécables (« h » ne part pas seul à la ligne).
 * Audit visuel du 15/12 : « 09:00 – 11:00 » se lisait à l'anglaise, à côté de dates écrites en toutes lettres.
 */
export function heureEnFrancais(heures: number | string, minutes: number | string): string {
  // Chiffres écrits, sans conversion en nombre : « 09 » → « 9 », « 00 » → pas de minutes.
  const h = String(heures).replace(/^0(?=\d)/, "");
  const mn = String(minutes).padStart(2, "0");
  return mn === "00" ? `${h}\u00A0h` : `${h}\u00A0h\u00A0${mn}`;
}

/** « 09:00 » ou « 14:30 » (la valeur d'un champ horaire) → « 9 h », « 14 h 30 » ; tel quel s'il est illisible. */
export function heureSaisieEnFrancais(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  return m ? heureEnFrancais(m[1], m[2]) : hhmm;
}

export function heure(iso: string | null | undefined): string {
  if (!iso) return "";
  const parties = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: FUSEAU,
  }).formatToParts(new Date(iso));
  const valeur = (type: "hour" | "minute") => parties.find((p) => p.type === type)?.value ?? "00";
  return heureEnFrancais(valeur("hour"), valeur("minute"));
}

export function creneauTexte(debut: string | null, fin: string | null): string {
  if (!debut) return "Rendez-vous à fixer";
  return fin ? `${jourCourt(debut)} · ${heure(debut)} – ${heure(fin)}` : `${jourCourt(debut)} · ${heure(debut)}`;
}

export function dateSimple(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: FUSEAU,
  });
}

/**
 * Le jour civil d'un instant, en France — clé de regroupement de l'agenda.
 *
 * `toISOString().slice(0,10)` donnait le jour UTC : un rendez-vous de fin de
 * soirée était rangé la veille, et « Aujourd'hui » se trompait de journée
 * entre minuit et 2 h du matin.
 */
export function jourCivil(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleDateString("en-CA", { timeZone: FUSEAU });
}

/**
 * SIRET lisible : SIREN en trois groupes de trois, puis le NIC (« 482 917 635
 * 00017 »). Quatorze chiffres collés ne se vérifient pas d'un coup d'œil.
 * Une valeur qui n'a pas quatorze chiffres est rendue telle quelle.
 */
export function formaterSiret(siret: string | null | undefined): string {
  if (!siret) return "—";
  const chiffres = siret.replace(/\s/g, "");
  if (!/^\d{14}$/.test(chiffres)) return siret;
  return `${chiffres.slice(0, 3)} ${chiffres.slice(3, 6)} ${chiffres.slice(6, 9)} ${chiffres.slice(9)}`;
}

/**
 * Numéro de téléphone français par paires (« 06 01 02 03 04 »). Un numéro
 * international ou d'une autre longueur est rendu tel quel.
 */
export function formaterTelephone(telephone: string | null | undefined): string {
  if (!telephone) return "—";
  const chiffres = telephone.replace(/[\s.-]/g, "");
  if (!/^0\d{9}$/.test(chiffres)) return telephone;
  return chiffres.replace(/(\d{2})(?=\d)/g, "$1 ");
}

export function euros(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  return nombreAffiche(cents / 100, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  });
}

/**
 * Les initiales d'une agence — le repère visuel qui tient lieu de logo.
 *
 * RM-19.3.3 / RM-17.3.2 veulent LE LOGO DE L'AGENCE sur chaque intervention.
 * Constat du 2026-09-11 : les modules 17/18 ne sont pas construits, il
 * n'existe aucune table de charte et `organizations` n'a pas de colonne logo —
 * `mon_agenda_artisan` rend `organization_id` et `agence_nom`, rien de plus.
 * On pose donc le monogramme, comme /espaces le fait déjà pour les
 * organisations, et le vrai logo se branchera ici sans toucher au reste :
 * l'identifiant de l'agence est déjà là.
 */
export function initialesAgence(nom: string | null | undefined): string {
  if (!nom) return "··";
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .map((m) => m[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Seuils d'échéance de RM-8.2.5 (J-60 / J-30 / J-7 / J+0), traduits en un
 * degré d'urgence pour l'écran. `jours` vient de la base
 * (mes_pieces_artisan.jours_avant_echeance) : on ne recalcule pas une date
 * d'expiration côté client, on lit celle qui fait foi.
 */
export type DegreEcheance = "expiree" | "critique" | "proche" | "a_venir" | "ok" | "sans_date";

export function degreEcheance(jours: number | null, expiree: boolean): DegreEcheance {
  if (expiree) return "expiree";
  if (jours === null || jours === undefined) return "sans_date";
  if (jours <= 7) return "critique";
  if (jours <= 30) return "proche";
  if (jours <= 60) return "a_venir";
  return "ok";
}

export function texteEcheance(jours: number | null, expiree: boolean): string {
  if (expiree) return "Expirée";
  if (jours === null || jours === undefined) return "Sans date de fin";
  if (jours === 0) return "Expire aujourd’hui";
  if (jours === 1) return "Expire demain";
  return `Expire dans ${jours} jours`;
}
