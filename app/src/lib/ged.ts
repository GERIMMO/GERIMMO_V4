// Référentiel partagé de la GED et des alertes (Sprint 1).
// Le type du document pilote droits, affichage et conservation (module 12).

import { nombreAffiche } from "@/lib/nombre-affiche";

export const TYPES_DOCUMENT: Record<string, string> = {
  piece_identite: "Pièce d’identité",
  justificatif: "Justificatif",
  attestation_assurance: "Attestation d'assurance",
  quittance: "Quittance / reçu",
  bail: "Bail",
  reglement_copropriete: "Règlement de copropriété",
  // Décision du 24/11/2026 (Q46) : la notice d'information que le bailleur dépose lui-même pour un bail.
  notice_information: "Notice d'information (déposée par le bailleur)",
  etat_des_lieux: "État des lieux",
  mandat: "Mandat de gestion",
  diagnostic: "Diagnostic",
  courrier: "Courrier",
  photo_incident: "Photo d’incident",
  rapport_gestion: "Rapport de gestion",
  autre: "Autre",
  // Déposée par l'artisan après l'intervention (audit du 27/09, module 9.7).
  facture_artisan: "Facture d’artisan",
  document_test: "Document de test (purge immédiate)",
};

// Types proposés au dépôt en S1 — les autres arrivent avec leurs modules
// (le bail se dépose au S4, la quittance se génère au S5…)
export const TYPES_DEPOSABLES = [
  "piece_identite",
  "justificatif",
  "attestation_assurance",
  "courrier",
  "autre",
] as const;
// « document_test » (purge immédiate) reste dans TYPES_DOCUMENT pour afficher
// d'anciennes lignes, mais ne se propose plus au dépôt (24/09).

// Le type pilote seul les droits d'accès (module 12) : qui voit la pièce,
// au-delà de l'agence. Affiché sur la fiche de pièce (maquette pageDocument).
export const VISIBILITE_DOCUMENT: Record<string, string> = {
  bail: "Gestionnaire et locataire",
  quittance: "Gestionnaire — et locataire une fois mise à disposition",
  courrier: "Gestionnaire — et locataire une fois mis à disposition",
  etat_des_lieux: "Gestionnaire et locataire",
  reglement_copropriete: "Gestionnaire et locataire",
  attestation_assurance: "Gestionnaire et la personne concernée",
  piece_identite: "Gestionnaire et la personne concernée",
  justificatif: "Gestionnaire et la personne concernée",
};

export function visibiliteDocument(type: string): string {
  return VISIBILITE_DOCUMENT[type] ?? "Gestionnaire seul";
}

// Une durée de conservation en mois, dite en français (maquette : puce de
// conservation sur chaque rang de la GED)
export function dureeConservation(mois: number | null | undefined): string {
  if (mois === null || mois === undefined) return "—";
  if (mois === 0) return "purge immédiate";
  if (mois % 12 === 0) return `${mois / 12} an${mois >= 24 ? "s" : ""}`;
  return `${mois} mois`;
}

// « À renouveler » : échéance passée ou à moins de 30 jours — sur l'horloge
// de Paris (revue 26/08 : la règle vivait en double, sur l'horloge UTC).
// La date seuil sert aussi de paramètre à documents_a_renouveler (SQL).
// C'est AUSSI le seuil J-30 de RM-0b.5.1 côté locataire (wiki/concepts/
// Dossier locataire.md, tableau des seuils) : revue du 11/09 — l'accueil et
// la page Documents de l'espace locataire lisaient chacun leur propre calcul
// et se contredisaient. Réutiliser celui-ci ; ne pas en écrire un quatrième.
export function limiteRenouvellement(): string {
  const limite = new Date(`${aujourdhuiParis()}T00:00:00`);
  limite.setDate(limite.getDate() + 30);
  return limite.toLocaleDateString("en-CA");
}

export function estARenouveler(expireLe: string | null | undefined): boolean {
  return Boolean(expireLe && expireLe <= limiteRenouvellement());
}

// Une échéance passée, toujours sur l'horloge de Paris
export function estExpiree(expireLe: string | null | undefined): boolean {
  return Boolean(expireLe && expireLe < aujourdhuiParis());
}

export const CRITICITES: Record<string, string> = {
  informative: "Informative",
  normale: "Normale",
  critique: "Critique",
};

// Tri d'affichage : critique → normale → informative (spécification pop-up S2)
export const ORDRE_CRITICITE: Record<string, number> = {
  critique: 0,
  normale: 1,
  informative: 2,
};

// Badges de criticité — uniquement des tokens du design system (marque blanche S14)
// Charte 04 — badges de statut : texte coloré, sans pastille ni fond.
export const COULEURS_CRITICITE: Record<string, string> = {
  informative: "text-muted-foreground",
  normale: "text-warning-soft-foreground",
  critique: "text-destructive",
};

export const ROLES_GERANTS = ["admin_agence", "agent", "proprietaire_direct"];

// Le responsable de l'espace : assigne « tout le monde », réattribue les
// dossiers. Trois écrans en avaient chacun leur copie (revue S7) ; une seule
// suffit — la liste SQL (attribuer_incident) doit lui rester alignée.
export const ROLES_RESPONSABLES = ["admin_agence", "proprietaire_direct"];

// Horloge de Paris (audit 09/09) : Vercel tourne en UTC — sans fuseau, un
// horodatage de 23 h s'affichait daté de la veille.
export function formaterDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

// Un montant en euros, à la française : espace insécable avant le symbole,
// virgule décimale, deux décimales toujours. Douze fichiers en avaient chacun
// leur copie ; une seule suffit.
//
// 24/09 : l'espace était une espace ORDINAIRE, donc sécable — au téléphone,
// « € » partait seul en début de ligne (« reste 650,00 » / « €) » sur la fiche
// bail). U+00A0, comme Intl.NumberFormat fr-FR, les tient ensemble.
export function eur(montant: number | string | null | undefined): string {
  if (montant === null || montant === undefined || montant === "") return "—";
  return `${nombreAffiche(Number(montant), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}\u00A0€`;
}

// Un mois comptable arrive en « 2026-06 » ou « 2026-06-01 » selon la table.
// Affiché tel quel, c'est une référence technique ; dit en français, c'est une
// date que l'agent lit sans réfléchir.
export function moisEnFrancais(mois: string | null | undefined): string {
  if (!mois) return "—";
  const [a, m] = mois.slice(0, 7).split("-").map(Number);
  if (!a || !m) return mois;
  return new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

// La date du jour côté serveur (Vercel tourne en UTC) : toISOString donnerait
// la veille avant 2 h du matin, heure de Paris. Sept fichiers avaient chacun
// leur copie de ce contournement ; une seule suffit.
export function aujourdhuiParis(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
}

// Une saisie utilisateur employée dans un motif ilike doit être littérale :
// sans échappement, « 100% » ou « _ » deviennent des jokers SQL.
export function motifLitteral(saisie: string): string {
  return saisie.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function formaterDateHeure(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
}
