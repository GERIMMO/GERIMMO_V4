import type { EtatIncident } from "./incidents";

type Mission = {
  statut?: string | null;
  date?: string | null;
  attendLocataire?: boolean;
  arbitrage?: boolean;
  devis?: "recu" | "attendu";
  facture?: "depot" | "correction";
};

export const LIBELLE_EXAMINER_DEVIS = "Examiner les devis reçus";

const ACTIONS: Record<EtatIncident, string> = {
  declare: "Examiner le signalement",
  qualifie: "Organiser la résolution",
  affecte: "Organiser le rendez-vous",
  en_cours: "Terminer l’intervention",
  termine: "Vérifier l’intervention et clôturer le dossier",
  clos: "Dossier clos",
  rouvert: "Réexaminer le signalement",
};

export function prochaineActionIncident(etat: string, mission?: Mission, bailleur = "Propriétaire", sollicitations: readonly string[] = []) {
  const action = (titre: string, responsable: string | null = bailleur, date: string | null = null, devis?: "recu" | "attendu") =>
    ({ titre, responsable, date, devis });
  const standard = Object.hasOwn(ACTIONS, etat) ? ACTIONS[etat as EtatIncident] : "Vérifier le suivi du dossier";
  if (etat === "clos") return action(standard, null);
  if (etat === "declare" || etat === "rouvert") return action(standard);
  if (!mission?.statut || mission.statut === "refusee" || mission.statut === "annulee") {
    if (mission?.devis === "recu") return action(LIBELLE_EXAMINER_DEVIS, bailleur, null, "recu");
    if (mission?.devis === "attendu" || sollicitations.some(statut => statut === "envoyee" || statut === "revision_demandee")) {
      return action("Remettre un devis", "Artisan", null, "attendu");
    }
  }
  switch (mission?.statut) {
    case "proposee": return action("Répondre à la demande d’intervention", "Artisan");
    case "acceptee":
      if (mission.arbitrage) return action("Fixer le rendez-vous");
      if (mission.attendLocataire) return action("Répondre aux propositions de rendez-vous", "Locataire");
      return action("Organiser le rendez-vous", "Artisan");
    case "planifiee": return action("Intervenir au rendez-vous", "Artisan", mission.date);
    case "en_cours": return action(ACTIONS.en_cours, "Artisan");
    case "terminee":
      if (mission.facture) return action(mission.facture === "correction" ? "Déposer une facture corrigée" : "Déposer ma facture", "Artisan");
      return action(etat === "qualifie" ? standard : ACTIONS.termine);
    case "refusee":
    case "annulee": return action("Trouver un artisan pour reprendre l’intervention");
    default: return action(standard, etat === "en_cours" ? "Artisan" : bailleur);
  }
}
