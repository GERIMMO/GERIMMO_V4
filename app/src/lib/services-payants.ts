// LES SERVICES PAYANTS À L'ACTE, FERMÉS PAR DÉFAUT (mission Thira, phase 2, 06/12/2026).
//
// Pour le lancement gratuit, trois services qui coûtent à chaque usage ne partent qu'avec l'accord du superviseur,
// qui les ouvre ou les ferme dans la console (Paramètres) sans nouvelle mise en ligne :
//  · la signature électronique (Zoho Sign, Yousign) ;
//  · les aides par IA des espaces propriétaire, locataire et artisan (le superviseur, lui, peut toujours les essayer) ;
//  · la lettre recommandée électronique (AR24).
// Les e-mails ne sont pas concernés (décision du dirigeant).
//
// Ce fichier ne lit aucun réglage : le navigateur peut l'importer. La lecture et le refus côté serveur sont dans
// lib/services-payants-serveur.ts ; le réglage lui-même dans la table `services_payants_reglage`
// (migration 20261206200000).

export const SERVICES_PAYANTS = ["signature_electronique", "ia_utilisateurs", "recommande_electronique"] as const;
export type ServicePayant = (typeof SERVICES_PAYANTS)[number];
export type EtatServicesPayants = Record<ServicePayant, boolean>;

/** Sans réglage lisible : tout est fermé. */
export const SERVICES_PAYANTS_FERMES: EtatServicesPayants = {
  signature_electronique: false, ia_utilisateurs: false, recommande_electronique: false,
};

/** Le badge montré à la place d'un service fermé. */
export const BADGE_BIENTOT = "Disponible prochainement";

/** Ce que le serveur répond quand on tente d'utiliser un service fermé. Rien n'est parti, et l'écran dit quoi faire. */
export const REFUS_SERVICE_PAYANT: Record<ServicePayant, string> = {
  signature_electronique:
    "La signature électronique sera disponible prochainement. Rien n’a été envoyé : faites signer le document sur papier, puis déposez-le signé.",
  ia_utilisateurs:
    "Cette aide sera disponible prochainement. Aucune donnée n’a été transmise : vous pouvez saisir les informations vous-même.",
  recommande_electronique:
    "La lettre recommandée électronique sera disponible prochainement. Rien n’a été envoyé : téléchargez la lettre en PDF et envoyez-la par La Poste.",
};

/** Le bandeau du panneau de signature, service fermé (aucun envoi tenté : il ne dit donc pas « rien n'a été envoyé »). */
export const ANNONCE_SIGNATURE_BIENTOT =
  "La signature électronique sera disponible prochainement. En attendant, faites signer le document sur papier, puis déposez-le signé.";

/** Les libellés de la console du superviseur. */
export const LIBELLES_SERVICES_PAYANTS: Record<ServicePayant, { titre: string; detail: string; ferme: string }> = {
  signature_electronique: {
    titre: "Signature électronique",
    detail: "Envoi d’un bail, d’un état des lieux, d’un avenant, d’un acte de cautionnement ou d’un devis en signature électronique.",
    ferme: "Fermé : le bouton affiche « Disponible prochainement ». Le dépôt d’un document signé sur papier reste possible ; un envoi déjà parti continue d’être suivi.",
  },
  ia_utilisateurs: {
    titre: "Aides par IA des espaces",
    detail: "Assistant des propriétaires et des locataires, lecture d’une facture ou d’une photo de compteur, proposition de devis pour les artisans.",
    ferme: "Fermé : seul un superviseur peut les essayer. Les autres voient « Disponible prochainement » et la saisie manuelle. Les fonctions de la console ne changent pas.",
  },
  recommande_electronique: {
    titre: "Lettre recommandée électronique",
    detail: "Envoi d’une mise en demeure ou d’un courrier en lettre recommandée électronique (AR24).",
    ferme: "Fermé : le bouton affiche « Disponible prochainement ». La lettre reste téléchargeable en PDF ; une lettre déjà envoyée continue d’être suivie.",
  },
};

/** Lit la réponse de la base : seul un `true` explicite ouvre un service. */
export function lireEtatServicesPayants(brut: unknown): EtatServicesPayants {
  const lu = brut && typeof brut === "object" ? brut as Record<string, unknown> : {};
  return Object.fromEntries(SERVICES_PAYANTS.map((s) => [s, lu[s] === true])) as EtatServicesPayants;
}
