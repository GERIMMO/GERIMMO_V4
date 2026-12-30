import type { InterlocuteurLocataire } from "./interlocuteur-locataire";

// Référentiel des incidents (Sprint 7, module 7 + registre A5) — une seule
// source pour tous les écrans, sur le modèle de lib/baux.ts. La machine à
// états est défendue en base (fonctions SECURITY DEFINER) ; ici on la décrit
// pour l'affichage et pour les contrôles de formulaire.

export type EtatIncident =
  | "declare"
  | "qualifie"
  | "affecte"
  | "en_cours"
  | "termine"
  | "clos"
  | "rouvert";

export type ImputationIncident = "locataire" | "proprietaire" | "degradation_fautive";

// Registre A5 (7 états). Les transitions non listées sont interdites —
// notamment déclaré → affecté (RM-7.2.7), en cours → clos (RM-7.5.1) et
// clos → déclaré (la réouverture repasse par la qualification).
export const TRANSITIONS_INCIDENT: Record<EtatIncident, EtatIncident[]> = {
  declare: ["qualifie", "clos"],
  // qualifie → qualifie : la requalification (base du 23/08) — la réponse de
  // l'agence à une contestation ; maintenir l'imputation vaut aussi réponse.
  qualifie: ["qualifie", "affecte", "clos"],
  affecte: ["en_cours", "qualifie"],
  en_cours: ["termine"],
  termine: ["clos"],
  clos: ["rouvert"],
  rouvert: ["qualifie"],
};

export function transitionIncidentPossible(de: string, vers: string): boolean {
  return (TRANSITIONS_INCIDENT[de as EtatIncident] ?? []).includes(vers as EtatIncident);
}

// Lot A de l'audit visuel (15/12/2026) : l'état `en_cours` s'affichait « En cours », le mot du filtre « En cours » de la
// liste, de la tuile « Incidents en cours » et de la pastille du menu, qui comptent TOUS les dossiers non clos. Un
// dossier « Qualifié » tombait ainsi dans « En cours 2 » à côté d'un dossier dont la puce disait « En cours ». L'état
// dit maintenant ce qu'il est : l'artisan a démarré l'intervention.
export const ETATS_INCIDENT: Record<string, string> = {
  declare: "À qualifier",
  qualifie: "Qualifié",
  affecte: "Affecté",
  en_cours: "Intervention en cours",
  termine: "Terminé — à clôturer",
  clos: "Clos",
  rouvert: "Rouvert — à requalifier",
};

// Libellés COURTS de la frise d'avancement de la fiche (lot A, 15/12/2026 : ils vivaient dans la fiche, à part des
// puces — « Artisan » dans la frise, « En cours » sur la puce, pour le même dossier). Mêmes mots que ETATS_INCIDENT,
// sans la consigne de travail (« — à clôturer », « — à requalifier ») : à cinq étapes, la frise doit tenir dans une
// colonne de la vue scindée sur téléphone. La puce, en haut du dossier, garde le libellé entier.
export const ETAPES_INCIDENT: Record<EtatIncident, string> = {
  declare: "À qualifier",
  rouvert: "Rouvert",
  qualifie: "Qualifié",
  affecte: "Affecté",
  en_cours: "Intervention",
  termine: "Terminé",
  clos: "Clos",
};

// Phase 3, reprise du lot 36 : l'état d'un incident tel qu'un DOCUMENT l'imprime (ordre d'intervention adressé à l'entreprise,
// compte rendu, comparatif, récapitulatif, rapport de gestion du mandant). Les libellés ci-dessus portent la consigne de travail
// du gestionnaire (« — à clôturer », « À qualifier ») : à l'écran elle guide, sur un document remis à un tiers elle n'a pas sa
// place. Mêmes mots que l'écran, sans la consigne ; « Signalé » comme la navigation du dossier.
export const ETATS_INCIDENT_DOCUMENT: Record<EtatIncident, string> = {
  declare: "Signalé",
  qualifie: "Qualifié",
  affecte: "Affecté",
  en_cours: "En cours",
  termine: "Terminé",
  clos: "Clos",
  rouvert: "Rouvert",
};

// Grammaire maquette : rouge = action attendue de l'agence, encre = en cours,
// vert = clos.
export const COULEURS_ETAT_INCIDENT: Record<string, string> = {
  declare: "puce puce-rouge",
  qualifie: "puce puce-encre",
  affecte: "puce puce-encre",
  en_cours: "puce puce-encre",
  termine: "puce puce-rouge",
  clos: "puce puce-loue",
  rouvert: "puce puce-rouge",
};

// Le locataire lit son statut dans ses mots (maquette, traduction LIB_LOC) —
// jamais le vocabulaire interne. Lot 47 : celui qui examine est nommé selon
// l'espace (`interlocuteurLocataire`) : « votre gestionnaire » en agence,
// « votre bailleur » chez un propriétaire, qui n'a pas de gestionnaire.
export function libelleEtatLocataire(
  etat: string,
  imputation: string | null,
  interlocuteur: InterlocuteurLocataire
): string {
  switch (etat) {
    case "declare":
      return `Reçu — votre ${interlocuteur} l’examine`;
    case "rouvert":
      return `Rouvert — votre ${interlocuteur} le réexamine`;
    case "qualifie":
      return imputation === "proprietaire"
        ? "Pris en charge par le propriétaire"
        : imputation
          ? "À votre charge"
          : "En cours d’examen";
    case "affecte":
    case "en_cours":
      return "Un artisan s’en occupe";
    case "termine":
      return "Intervention terminée";
    case "clos":
      return "Clos";
    default:
      return etat;
  }
}

// Les états dont la puce dit « À qualifier » ou « Rouvert — à requalifier » : la décision de prise en charge attend
// l'agence. La tuile du tableau de bord les compte (lot A, 15/12/2026 : elle comptait les dossiers sans imputation et
// disait « Tous qualifiés » au-dessus d'une liste dont les puces disaient autre chose).
export const ETATS_A_QUALIFIER: readonly string[] = ["declare", "rouvert"];

// Les états qui attendent une action de l'agence — la file de travail « À traiter ».
export const ETATS_A_TRAITER: readonly string[] = [...ETATS_A_QUALIFIER, "termine"];

/**
 * La file « À traiter » (audit du 13/10, PRO2-13, décision D19) : un incident y est compté dès que son état
 * attend l'agence, ET tant qu'un devis reçu attend sa décision. Un incident « qualifié » dont un artisan vient de
 * chiffrer les travaux dormait jusque-là hors de la file : seul un e-mail le signalait.
 *
 * `idsAvecDevisADecider` : les incidents ayant au moins un devis déposé, non expiré et pas encore retenu.
 * Un incident clos n'est jamais à traiter.
 */
export function incidentsATraiter<T extends { id: string; etat: string }>(
  incidents: readonly T[],
  idsAvecDevisADecider: ReadonlySet<string>
): T[] {
  return incidents.filter(
    (i) => i.etat !== "clos" && (ETATS_A_TRAITER.includes(i.etat) || idsAvecDevisADecider.has(i.id))
  );
}

export const COULEURS_ETAT_LOCATAIRE: Record<string, string> = {
  declare: "puce puce-encre",
  qualifie: "puce puce-prep",
  affecte: "puce puce-encre",
  en_cours: "puce puce-encre",
  termine: "puce puce-prep",
  clos: "puce puce-loue",
  rouvert: "puce puce-encre",
};

export const IMPUTATIONS_INCIDENT: Record<string, string> = {
  locataire: "Charge locataire",
  proprietaire: "Charge propriétaire",
  degradation_fautive: "Dégradation fautive — charge locataire",
};

export const COULEURS_IMPUTATION: Record<string, string> = {
  locataire: "puce puce-prep",
  proprietaire: "puce puce-encre",
  degradation_fautive: "puce puce-rouge",
};

export const CANAUX_INCIDENT: Record<string, string> = {
  espace_locataire: "Espace locataire",
  agence: "Gestionnaire",
};

export const MOTIFS_CLOTURE: Record<string, string> = {
  resolu: "Résolu",
  sans_suite: "Classé sans suite",
  transmis_syndic: "Transmis au syndic (parties communes)",
};

// Quels motifs selon l'état — miroir des règles de cloturer_incident : un
// déclaré se classe (jamais « résolu » sans qualification), un qualifié ou
// terminé se résout (jamais « sans suite » une fois jugé ou intervenu).
export const MOTIFS_CLOTURE_PAR_ETAT: Partial<Record<EtatIncident, string[]>> = {
  declare: ["sans_suite", "transmis_syndic"],
  qualifie: ["resolu", "transmis_syndic"],
  termine: ["resolu", "transmis_syndic"],
};

/**
 * Bornes du motif d'une décision sur un devis reçu (refus, puis demande de révision) : celles de la base, contrainte
 * `incident_devis_decision_coherente` (décision D18 du 14/10). Le motif est transmis à l'artisan.
 */
export const MOTIF_DECISION_DEVIS = { min: 10, max: 4000 } as const;

// Chronologie de la fiche : libellés des événements tracés en base
export const TYPES_EVENEMENT_INCIDENT: Record<string, string> = {
  declaration: "Déclaration",
  qualification: "Qualification",
  contestation: "Contestation du locataire",
  cloture: "Clôture",
  reouverture: "Réouverture",
  attribution: "Attribution",
  photo: "Photo ajoutée",
  // Gestes de l'artisan et de sa mission (socle module 8, migration
  // 20260911170000). Sans ces libellés, le fil d'activité afficherait les
  // identifiants bruts de la base dès la première sollicitation d'artisan.
  consultation: "Mise en concurrence ouverte",
  sollicitation: "Artisan sollicité",
  devis: "Devis déposé",
  selection_devis: "Devis retenu",
  mission_confiee: "Mission confiée",
  mission_acceptee: "Mission acceptée",
  mission_refusee: "Mission refusée",
  creneaux_proposes: "Créneaux proposés",
  creneau_retenu: "Rendez-vous retenu",
  arbitrage_creneau: "Rendez-vous arbitré par le gérant",
  intervention_demarree: "Intervention démarrée",
  compte_rendu: "Compte rendu de l’artisan",
  revision_imputation: "Imputation révisée après diagnostic",
  // Audit palier 1 du 22/11/2026, P1-04 (migration 20261122140000) : la correction de l'urgence se lit au fil.
  urgence_corrigee: "Urgence corrigée par le gestionnaire",
  evaluation: "Artisan évalué",
  // Audit du 27/09 (migrations 20260927122000 et 20260927123000).
  creneaux_refuses: "Dates du locataire refusées par l’artisan",
  facture_deposee: "Facture de l’artisan déposée",
  facture_validee: "Facture contrôlée et validée",
  // Audit palier 1 (P1-03, migration 20261122170000) : refus motivé, l'artisan en dépose une autre.
  facture_refusee: "Facture refusée, à corriger par l'artisan",
  // Audit du 13/10 (migration 20261013120000) : l'annulation se lit au fil.
  mission_annulee: "Mission annulée",
  // Décision D18 du 14/10 (migration 20261014600000, livraison 1) : le refus motivé d'un devis.
  devis_refuse: "Devis refusé",
  // Décision D18 du 14/10 (migration 20261014601000, livraison 2) : la révision et ses versions.
  devis_revision_demandee: "Révision de devis demandée",
  devis_revise: "Nouvelle version du devis",
  devis_revision_expiree: "Révision de devis sans réponse dans le délai",
  // D23 (migration 20261014610000) : le règlement déclaré de la facture, et son retrait, se lisent au fil.
  facture_reglee: "Règlement de facture enregistré",
  reglement_retire: "Règlement de facture retiré",
  // Décision D22 (migration 20261014620000) : le report ou l'annulation du rendez-vous par le locataire.
  rdv_report_demande: "Report du rendez-vous demandé par le locataire",
  rdv_report_accepte: "Report accepté par l’artisan",
  rdv_report_refuse: "Report refusé par l’artisan",
  rdv_report_retire: "Demande de report retirée",
  rdv_report_expire: "Demande de report sans réponse de l'artisan",
  rdv_annule_par_locataire: "Rendez-vous annulé par le locataire",
  // Audit palier 1 (P2-04, migration 20261122235800) : un rendez-vous confirmé manqué, et la relance d'une facture.
  rdv_manque: "Rendez-vous manqué",
  facture_relancee: "Facture relancée par l'artisan",
};

/**
 * Le libellé d'un événement de la chronologie. Lot A de l'audit visuel (15/12/2026) : une consultation ouverte en
 * devis unique se lisait « Mise en concurrence ouverte … devis unique assumé », au-dessus de l'encadré « ce dossier ne
 * met pas les artisans en concurrence ». La base garde le même type d'événement (`consultation`) ; seul l'affichage suit
 * le mode choisi, que l'événement porte dans ses détails.
 */
export function libelleEvenementIncident(evenement: { type: string; details?: Record<string, unknown> | null }): string {
  if (evenement.type === "consultation" && evenement.details?.devis_unique_assume === true) return "Demande de devis envoyée";
  return TYPES_EVENEMENT_INCIDENT[evenement.type] ?? evenement.type;
}

export const PIECES_INCIDENT = [
  "Cuisine",
  "Salle d'eau",
  "Séjour",
  "Chambre",
  "Entrée ou couloir",
  "Parties communes",
] as const;

/**
 * Pièces proposées au gérant qui déclare un incident sur un lot (FL-01, audit PR #264). Les pièces enregistrées du lot
 * le décrivent : elles sont proposées avec ses chambres. Sans elles, la liste générique reste : une colocation préparée
 * chambre par chambre n'enregistre souvent que ses chambres, et sa cuisine ou sa salle d'eau partagées doivent rester
 * désignables (relecture du 27/10) ; ses chambres nommées y prennent la place de « Chambre ».
 */
export function piecesIncidentDuLot(chambres: readonly string[], pieces: readonly string[]): string[] {
  const liste =
    pieces.length > 0
      ? [...chambres, ...pieces, "Parties communes"]
      : PIECES_INCIDENT.flatMap((p) => (p === "Chambre" && chambres.length > 0 ? chambres : [p]));
  return [...new Set(liste)];
}

// Repère juridique d'une catégorie : qui prend EN GÉNÉRAL la réparation en
// charge, et sur quel fondement. C'est une INFORMATION, jamais une
// pré-sélection : « la cause ne se déduit pas de la catégorie » (RM-7.2.1,
// décision actée — une canalisation bouchée par négligence est locative, par
// vétusté non). L'agent tranche et justifie.
export type CategorieIncident = {
  slug: string;
  libelle: string;
  court: string;
  metierSuggere?: string;
  repere: { charge: "locataire" | "proprietaire"; fondement: string } | null;
};

export const CATEGORIES_INCIDENT: CategorieIncident[] = [
  {
    slug: "plomberie_joint",
    libelle: "Plomberie — joint, siphon, robinetterie",
    court: "Fuite / robinetterie",
    metierSuggere: "plomberie",
    repere: { charge: "locataire", fondement: "Décret 87-712 · Réparations locatives" },
  },
  {
    slug: "plomberie_canalisation",
    libelle: "Plomberie — canalisation encastrée, colonne",
    court: "Canalisation / colonne",
    metierSuggere: "plomberie",
    repere: { charge: "proprietaire", fondement: "Gros entretien · Hors décret 87-712" },
  },
  {
    slug: "chauffage_entretien",
    libelle: "Chauffage — entretien annuel de la chaudière",
    court: "Entretien chaudière",
    metierSuggere: "chauffage",
    repere: { charge: "locataire", fondement: "Décret 87-712 · Réparations locatives" },
  },
  {
    slug: "chauffage_remplacement",
    libelle: "Chauffage — remplacement de l'appareil",
    court: "Remplacement chauffage",
    metierSuggere: "chauffage",
    repere: { charge: "proprietaire", fondement: "Vétusté · Charge du bailleur" },
  },
  {
    slug: "chauffage_panne",
    libelle: "Chauffage — radiateur ou eau chaude en panne",
    court: "Panne de chauffage",
    metierSuggere: "chauffage",
    repere: null,
  },
  {
    slug: "electricite_courant",
    libelle: "Électricité — interrupteur, prise, ampoule",
    court: "Prise / interrupteur",
    metierSuggere: "electricite",
    repere: { charge: "locataire", fondement: "Décret 87-712 · Réparations locatives" },
  },
  {
    slug: "electricite_tableau",
    libelle: "Électricité — mise aux normes du tableau",
    court: "Tableau électrique",
    metierSuggere: "electricite",
    repere: { charge: "proprietaire", fondement: "Décence du logement" },
  },
  {
    slug: "menuiserie_vitre",
    libelle: "Menuiserie — vitre brisée",
    court: "Vitre brisée",
    metierSuggere: "menuiserie",
    repere: { charge: "locataire", fondement: "Décret 87-712, sauf cause extérieure" },
  },
  {
    slug: "humidite_infiltration",
    libelle: "Humidité — infiltration, tache au plafond",
    court: "Infiltration / humidité",
    repere: { charge: "proprietaire", fondement: "Obligation de clos et couvert" },
  },
  {
    slug: "serrurerie_cle",
    libelle: "Serrurerie — clé perdue, cylindre",
    court: "Clé / cylindre",
    metierSuggere: "serrurerie",
    repere: { charge: "locataire", fondement: "Décret 87-712 · Réparations locatives" },
  },
  {
    slug: "serrurerie_porte",
    libelle: "Serrurerie — serrure de porte palière grippée",
    court: "Serrure grippée",
    metierSuggere: "serrurerie",
    repere: null,
  },
  {
    slug: "nuisibles",
    libelle: "Nuisibles — punaises, cafards, rongeurs",
    court: "Nuisibles",
    metierSuggere: "nuisibles",
    repere: { charge: "proprietaire", fondement: "Décence à la remise des clés" },
  },
  {
    slug: "autre",
    libelle: "Autre problème",
    court: "Autre",
    repere: null,
  },
];

export function categorieIncident(slug: string | null | undefined): CategorieIncident | undefined {
  return CATEGORIES_INCIDENT.find((c) => c.slug === slug);
}

// Titre d'un incident dans les listes : le libellé court de sa catégorie
export function titreIncident(categorie: string): string {
  return categorieIncident(categorie)?.court ?? categorie;
}

/** Phase 3, lot 61 : le nom d'une demande pour le locataire, là où il faut la désigner hors de sa carte (en-tête de la
 *  discussion de l'intervention) — sa catégorie, puis la première ligne de ses propres mots, coupée à 80 caractères. */
export function nomDemande(incident: { categorie: string; description?: string | null }): string {
  const mots = incident.description?.trim().split(/\r?\n/)[0]?.trim() ?? "";
  const extrait = mots.length > 80 ? `${mots.slice(0, 77).trimEnd()}…` : mots;
  return extrait ? `${titreIncident(incident.categorie)} — ${extrait}` : titreIncident(incident.categorie);
}

/**
 * L'intitulé d'un incident dans la liste de l'agence (lot A de l'audit visuel, 15/12/2026) : le titre saisi, sinon la
 * première ligne de ce que le déclarant a écrit (coupée à 90 caractères), sinon le libellé court de la catégorie. Deux
 * fuites du même lot s'appelaient toutes deux « Fuite / robinetterie » : seule la référence les distinguait.
 */
export function intituleIncident(incident: { titre?: string | null; categorie: string; description?: string | null }): string {
  if (incident.titre?.trim()) return incident.titre.trim();
  const description = incident.description?.trim().split(/\r?\n/)[0]?.trim();
  if (description) return description.length > 90 ? `${description.slice(0, 87).trimEnd()}…` : description;
  return titreIncident(incident.categorie);
}

/** Un propriétaire identifie le problème par son intitulé, plutôt que par « Autre ». */
export function titreIncidentProprietaire(incident: { titre?: string | null; categorie: string; description?: string | null }): string {
  if (incident.titre?.trim()) return incident.titre.trim();
  const description = incident.description?.trim().split(/\r?\n/)[0];
  if (incident.categorie === "autre" && description) return description.length > 90 ? `${description.slice(0, 87).trimEnd()}…` : description;
  return titreIncident(incident.categorie);
}

// Audit palier 1 du 22/11/2026, P1-04 : la correction de l'urgence par le gestionnaire. Bornes du motif : celles de
// la base (corriger_urgence_incident). Le motif reste au fil du dossier.
export const URGENCES_INCIDENT: Record<string, string> = { normale: "Normale", urgente: "Urgente" };
export const MOTIF_CORRECTION_URGENCE = { min: 5, max: 500 } as const;

// Audit palier 1 du 22/11/2026, P2-02 : disponibilités du locataire données au signalement. Borne de la base
// (contrainte incidents_disponibilites_locataire_bornees).
export const DISPONIBILITES_LOCATAIRE_MAX = 300;
