import { MISSIONS, estMission } from "@/lib/missions";

/** Le nom, en français, de ce qu'un arrêt d'urgence suspend. */
export function nomArret(cle: string): string {
  // D06 : la clé « purge » arrête aussi la rétention quotidienne de la base (suppressions de lignes), pas seulement les fichiers.
  // Finitions du 24/10 (M1) : elle arrête aussi les fermetures de comptes (pg_cron) et leurs suites (mission « purge »).
  if (cle === "purge") return "Purge des données échues, suppression des fichiers et fermetures de comptes";
  // Les remboursements et suppressions de clients Stripe des fermetures s'arrêtent aussi avec cette clé.
  if (cle === "abonnements") return "Abonnements (y compris les gestes Stripe des fermetures de comptes)";
  if (estMission(cle)) return MISSIONS[cle].nom;
  return ({ global: "Tous les traitements contrôlés", consignes: "Lectures de consignes", orchestrateur: "Suivi des dossiers", sauvegarde: "Sauvegarde" } as Record<string, string>)[cle] ?? "Traitement contrôlé";
}

/**
 * Les clés d'arrêt qu'aucun traitement ne lit (D46, IA-06 / SUP-07). La clé « sauvegarde » est acceptée par la base,
 * mais ni le chantier de sauvegarde ni ses programmes ne la consultent : l'enregistrer ne suspendrait rien.
 * Elle n'est plus proposée à l'écran ; une ligne déjà enregistrée reste visible, marquée, pour pouvoir être levée.
 */
export const ARRETS_SANS_EFFET: ReadonlySet<string> = new Set(["sauvegarde"]);
export function arretSansEffet(cle: string): boolean {
  return ARRETS_SANS_EFFET.has(cle);
}

/**
 * Les tâches de la base de données (pg_cron) qu'arrête chaque clé, en plus de l'arrêt « global » qui les arrête toutes
 * (D06). Miroir de la table `supervision_taches_arret` (migrations 20261014200000, pour la caducité des devis
 * 20261014211000, pour la fermeture des comptes 20261024130000) : un test compare les deux.
 */
export const TACHES_SQL: Record<string, { libelle: string; cles: readonly string[] }> = {
  "retention-quotidienne": { libelle: "Purge quotidienne des données dont la durée de conservation est échue", cles: ["purge"] },
  "cycle-mensuel": { libelle: "Cycle mensuel : appels de loyer et quittances du mois", cles: ["appels", "quittances"] },
  "alertes-impayes-quotidiennes": { libelle: "Alertes d’impayés", cles: ["relances"] },
  "alertes-diagnostics-quotidiennes": { libelle: "Alertes d’expiration des diagnostics", cles: ["rappels"] },
  "alertes-assurance-quotidiennes": { libelle: "Alertes d’expiration des assurances", cles: ["rappels"] },
  "alertes-restitutions-quotidiennes": { libelle: "Alertes de restitution du dépôt de garantie", cles: ["rappels"] },
  "propositions-publication-hebdo": { libelle: "Propositions hebdomadaires de publication", cles: ["marketing"] },
  "marketing-declencheur": { libelle: "Déclenchement des publications programmées", cles: ["marketing"] },
  "thira-promotions-declencheur": { libelle: "Déclenchement des promotions Facebook", cles: ["marketing"] },
  "maintenance-artisans": { libelle: "Expiration des devis d’artisans et alertes sur les justificatifs à renouveler", cles: ["rappels"] },
  // 24/10/2026, plan de conformité (lot 1E, R14/R15) : migration 20261024130000.
  "fermetures-comptes": { libelle: "Fermeture des comptes arrivés à leur date d’effacement (demandes et comptes inactifs prévenus)", cles: ["purge"] },
  // 02/11/2026, plan d'apurement : migration 20261102224000 (clé « relances », comme l'alerte d'impayé).
  "plans-apurement-quotidiens": { libelle: "Suivi quotidien des plans d’apurement (tranches, défaut, caducité)", cles: ["relances"] },
};

/**
 * Les tâches de la base de données (pg_cron) que l'arrêt d'urgence ne couvre PAS, à dessein. Miroir de la table
 * `supervision_taches_hors_arret` (migration 20261014812000) : un test compare les deux. Le passage des urgences du relais
 * est une alerte au dirigeant, sans effet sur les utilisateurs, et l'arrêt fait partie de ce qu'elle signale : l'arrêt
 * « global » ne le coupe pas (il n'est pas dans `supervision_taches_arret`, que lit le prédicat des tâches arrêtées).
 */
export const TACHES_SQL_HORS_ARRET: Record<string, { libelle: string }> = {
  "relais-urgences": { libelle: "Vérification des urgences du relais (toutes les 10 minutes)" },
};

/** Les libellés des tâches de la base de données qu'arrête cette clé (« global » : toutes). */
export function tachesSqlArretees(cle: string): string[] {
  return Object.values(TACHES_SQL)
    .filter((t) => cle === "global" || t.cles.includes(cle))
    .map((t) => t.libelle);
}
