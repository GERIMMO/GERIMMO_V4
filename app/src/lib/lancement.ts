// LA PÉRIODE DE LANCEMENT GRATUITE (mission Thira du dirigeant, phase 5, 06/12/2026).
//
// Ce que le dirigeant a demandé, mot pour mot : afficher, bien visible, sur la page d'inscription, le texte
// ci-dessous ; n'afficher aucun prix ni aucune date de fin ; « Pendant le lancement, aucun paiement ne doit pouvoir être
// déclenché (Stripe ou autre). Les inscriptions gratuites ne doivent pas être bridées à un seul logement. » ;
// enregistrer la date d'inscription de chaque compte ; « Ne code pas encore le contenu de l'avantage fondateur, il
// n'est pas décidé. »
//
// DEUX MOITIÉS, À FINIR ENSEMBLE.
//  - Ici, dans l'application : `LANCEMENT_GRATUIT` refuse tout geste qui ferait payer (souscrire, augmenter sa formule,
//    changer de périodicité, ouvrir le portail de paiement), AVANT tout appel au prestataire de paiement, et remplace
//    l'écran « Mon abonnement » par ce texte pour qui n'a pas d'abonnement en cours.
//  - Dans la base : la table `lancement_gratuit` (migration 20261207300000) garde l'écriture ouverte après la fin de
//    l'essai (`org_ecriture_ouverte`). Sans elle, un espace passerait en lecture seule au bout de deux mois.
// Finir le lancement est une décision du dirigeant : nouvelle offre, conditions générales, préavis aux inscrits
// (« Vous serez toujours prévenu à l'avance »), puis ces deux réglages, dans le même lot.
//
// Ce qui reste permis pendant le lancement : résilier, se rétracter, être remboursé, fermer son compte — aucun ne fait
// payer. La date d'inscription est `accounts.created_at` (posée par la base, non modifiable par l'application), visible
// dans la console, rubrique « Activité ».
//
// LE SITE PUBLIC SUIT LE MÊME INTERRUPTEUR (décision du dirigeant du 07/12/2026 : « Oui, aligne le site »). Pendant le
// lancement, l'accueil, /tarifs, les outils, le journal, les questions fréquentes, le parrainage et les textes proposés
// pour Facebook disent « gratuit pendant le lancement » au lieu des prix et de l'essai de deux mois. Les prix et l'essai
// restent dans le code : ils reviennent tels quels quand `LANCEMENT_GRATUIT` repasse à `false`.
import { MARQUE } from "./marque";
import { badgeEssai, dureeEssai } from "./tarifs";

export const LANCEMENT_GRATUIT = true;

/** Le texte du dirigeant, phrase par phrase (la première est mise en avant à l'écran). Texte exact : ne pas reformuler. */
export const PHRASES_LANCEMENT = [
  `${MARQUE.nom} est gratuit pendant toute sa période de lancement, sans limite de logements.`,
  "Les premiers inscrits garderont un avantage à vie quand l'offre évoluera.",
  "Vous serez toujours prévenu à l'avance, et rien ne sera jamais prélevé sans votre accord.",
] as const;

export const TEXTE_LANCEMENT = PHRASES_LANCEMENT.join(" ");

/** Le refus d'un geste qui ferait payer, pendant le lancement. Aucun prix, aucune date. */
export const MOTIF_LANCEMENT_GRATUIT =
  `Pendant sa période de lancement, ${MARQUE.nom} est gratuit : aucun abonnement ni paiement n'est possible pour l'instant, et rien ne vous est prélevé.`;

/** La courte mention des pages publiques et des espaces, à la place de « 2 mois d'essai ». */
export const MENTION_LANCEMENT = "Gratuit pendant le lancement";

/**
 * La pastille de la console de supervision pour un espace « en essai » pendant le lancement (audit du 10/12, ECR-02,
 * CON-15). La fin d'essai ne ferme rien pendant le lancement (table `lancement_gratuit`) : « Essai gratuit », « Essai
 * terminé » et « fin d'essai sous 7 jours » décrivaient un état qui n'existe plus. Le statut en base reste `essai`.
 */
export const STATUT_LANCEMENT = "Lancement gratuit";

/** La pastille des pages publiques (accueil, outils) : le lancement, ou l'essai une fois le lancement fini. */
export function badgeOffre(lancement: boolean = LANCEMENT_GRATUIT): string {
  return lancement ? MENTION_LANCEMENT : badgeEssai();
}

/** Le bouton d'inscription des outils et du journal. */
export function appelInscription(lancement: boolean = LANCEMENT_GRATUIT): string {
  return lancement ? `Créer mon compte — ${MENTION_LANCEMENT.toLowerCase()}` : `Créer mon compte — ${dureeEssai()} d'essai`;
}

/**
 * Le parrainage pendant le lancement (décision du dirigeant du 07/12/2026). Sa récompense (« 1 mois offert ») naît de la
 * première facture d'un filleul : aucune n'existe pendant le lancement. La carte du profil ne promet donc rien ; le code
 * et le lien restent valables, et le lien entre parrain et filleul reste enregistré à l'inscription.
 */
export const PROMESSE_PARRAIN_LANCEMENT = "Invitez d'autres propriétaires";
export const PARRAINAGE_LANCEMENT =
  `Pendant le lancement, ${MARQUE.nom} est gratuit pour tous : le parrainage ne donne lieu à aucun mois offert. Partagez votre code ou votre lien : il reste enregistré avec l'inscription de la personne invitée.`;

/** Le refus serveur, ou `null` hors lancement. Un seul point de décision pour toutes les actions qui feraient payer. */
export function refusPaiementLancement(lancement: boolean = LANCEMENT_GRATUIT): string | null {
  return lancement ? MOTIF_LANCEMENT_GRATUIT : null;
}
