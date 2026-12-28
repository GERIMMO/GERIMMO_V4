import { TACHES_SUIVIES } from "./missions";
import { ACTIONS_SUPERVISION } from "./journal-supervision";
import { GESTES_TRACE } from "./gestes-trace";
import { MARQUE } from "./marque";

const ACTIONS: Record<string, string> = {
  conservation_regle_modifiee: "Durée de conservation modifiée",
  signature_preparation_abandonnee: "Préparation de signature interrompue avant envoi",
  consultation_organisation: "Consultation d’une organisation",
  traversee_espace: "Consultation d’un espace client par la supervision",
  // D08 (audit du 13/10, SA-01) : la ligne dit la page, l'objet et la décision d'accès ; elle ne part plus qu'à un geste.
  traversee_action: "Action dans un espace client par la supervision (écriture possible)",
  consultation_piece_artisan: "Consultation d’un justificatif artisan",
  consultation_document: "Consultation d’un document",
  telechargement_document: "Téléchargement d’un document",
  purge_retention: "Nettoyage des données arrivées à échéance",
  // Plan de conformité du 23/10 (migration 20261024140000) : gel en cas de litige et « Stop » d'un prospect.
  conservation_gel_pose: "Suppression des pièces d’un bail suspendue (litige)",
  conservation_gel_leve: "Suspension de la suppression des pièces d’un bail levée",
  prospect_opposition_enregistree: "Opposition d’un prospect enregistrée, fiche supprimée",
  purge_fichier: "Suppression définitive d’un fichier arrivé à échéance",
  connexion: `Connexion à ${MARQUE.nom}`,
  deconnexion: `Déconnexion de ${MARQUE.nom}`,
  // Les codes que l'application écrit sans libellé jusqu'au 24/09 : ils
  // tombaient sur le libellé de repli, qui ne disait pas ce qui s'était passé
  // (migrations `…rouvrir_detention`, `…s6_ecritures_fondation`,
  // `…s9a_proprietaire_direct` et suivantes).
  detention_rouverte: "Détention d’un lot rouverte",
  // Audit du 13/10 (migration 20261013120000) : ces deux gestes laissent désormais une trace.
  detention_supprimee: "Détention d’un lot supprimée",
  // Audit du 13/10 (SA-08) : neuf codes écrits au journal n'avaient aucun libellé, dont l'octroi d'un accès et la
  // suppression d'un encaissement, que le repli par expression régulière présentait comme un nettoyage de données.
  adhesion_creee: "Accès à une organisation accordé (le rôle est indiqué)",
  adhesion_retiree: "Accès à une organisation retiré",
  decision_retour: "Décision sur un retour d’utilisateur",
  // Audit palier 1 (P1-07, migration 20261122150000) : contestation d'une évaluation par un artisan (RM-11.4.6).
  consultation_evaluations_contestation: "Consultation des évaluations d’un artisan (contestation)",
  support_evaluation_retiree: "Retrait d’une évaluation d’artisan après contestation",
  bien_retabli: "Bien rétabli après son retrait",
  bien_retire: "Bien retiré du parc",
  invitation_locataire: "Invitation d’un locataire envoyée",
  invitation_locataire_acceptee: "Invitation d’un locataire acceptée",
  invitation_locataire_envoi_echec: "Envoi d’une invitation de locataire en échec",
  // Décision du 15/10/2026 : l'invitation d'un artisan par un propriétaire direct.
  invitation_artisan: "Invitation d’un artisan préparée par un propriétaire",
  invitation_artisan_envoyee: "Invitation d’un artisan envoyée",
  invitation_artisan_envoi_echec: "Envoi d’une invitation d’artisan en échec",
  invitation_artisan_annulee: "Invitation d’un artisan annulée",
  invitation_artisan_expiree: "Invitation d’un artisan expirée",
  invitation_artisan_refusee: "Invitation refusée par l’artisan",
  invitation_artisan_acceptee: "Invitation acceptée : artisan ajouté au carnet du propriétaire",
  invitation_artisan_bloquee: "Invitation d’un artisan non aboutie (liste noire)",
  // Décision X16 (15/10/2026) : relances automatiques J+3 et J+10, écrites par la mission « rappels » (sans compte).
  invitation_locataire_relancee: "Relance automatique d’une invitation de locataire envoyée",
  invitation_locataire_relance_echec: "Relance automatique d’une invitation de locataire non partie (reprise plus tard)",
  invitation_locataire_relance_incertaine: "Relance automatique d’une invitation de locataire non confirmée (jamais renvoyée)",
  suppression_encaissement: "Encaissement supprimé, contre-écritures passées",
  suppression_encaissement_depot: "Encaissement de dépôt de garantie supprimé",
  contre_ecriture: "Écriture comptable annulée par une contre-écriture",
  // D23 (14/10, PRO2-21 et CHN-02) : la validation d'une facture d'artisan et son règlement déclaré laissent une trace.
  facture_validee: "Facture d’artisan contrôlée et validée",
  facture_refusee: "Facture d’artisan refusée, à corriger",
  // Audit palier 1, P1-14 (migration 20261122190000) : l'avenant signé, son application au bail, son annulation.
  avenant_bail_enregistre: "Avenant signé enregistré sur un bail",
  avenant_bail_applique: "Avenant appliqué : loyer et charges du bail mis à jour",
  forfait_charges_revise: "Forfait de charges révisé selon le bail signé",
  avenant_bail_annule: "Avenant annulé avant son application",
  reglement_facture_enregistre: "Règlement d’une facture d’artisan déclaré (écriture de dépense liée)",
  reglement_facture_retire: "Règlement d’une facture d’artisan retiré (contre-écriture passée)",
  facture_part_locataire_confirmee: "Part du locataire confirmée sur une facture d’artisan",
  facture_reglement_locataire_enregistre: "Paiement direct ou remboursement du locataire enregistré",
  reprise_essai_premier_bien: "Réouverture de 7 jours pour ajouter un premier bien",
  mois_abonnement_offerts: "Mois d’abonnement offerts",
  mois_offerts_credit_applique: "Crédit de mois offerts appliqué",
  mois_reouvert: "Mois comptable rouvert",
  inscription_proprietaire: "Inscription d’un propriétaire bailleur",
  organisation_ouverte: "Ouverture d’une organisation",
  abonnement_statut: "Changement de statut d’abonnement",
  // Défaut A02 (23/10/2026) : une hausse refusée qui a touché à l'échéancier programmé (issue et étapes Stripe).
  abonnement_hausse_non_appliquee: "Hausse d’abonnement non appliquée : changement programmé vérifié",
  paiement_en_defaut: "Paiement d’abonnement en défaut",
  paiement_regularise: "Paiement d’abonnement régularisé",
  avantage_parrainage: "Avantage de parrainage accordé",
  devis_document_consulte: "Consultation d’un document de devis",
  ouverture_session_artisan: "Entrée dans la session d’un artisan",
  fermeture_session_artisan: "Sortie de la session d’un artisan",
  relais_supervision_cree: "Relais de supervision ouvert",
  relais_supervision_revoque: "Relais de supervision retiré",
  developpement_decide: "Décision sur une amélioration du logiciel",
  // Les gestes de la console (audit console du 27/09) : chacun a sa ligne.
  point_du_matin_decide: "Décision prise depuis le point du matin",
  examen_inscription_artisan: "Examen d’une inscription d’artisan",
  // D13 (SUP-05, 14/10) : les faits de direction traversent toutes les organisations, chaque traversée est tracée.
  preparation_faits_direction: "Préparation des faits de direction",
  consultation_faits_direction: "Consultation des faits de direction (une ligne par organisation citée)",
  effacement_instantanes_faits_direction: "Effacement des anciens faits de direction, qui pouvaient contenir des noms",
  // X18 (SA-09, 14/10) : écrite par `rechercher_reference_supervision` dans sa transaction (jamais le texte d'un nom).
  recherche_reference: "Recherche d’un bien, d’un lot ou d’un incident par sa référence",
  // Réseau d'artisans choisi par l'artisan (23/10/2026, 20261023180000) : zone et métiers décident seuls de sa présence.
  artisan_zone_modifiee: "Zone d’intervention d’un artisan modifiée (réseau d’artisans)",
  artisan_metiers_modifies: "Métiers d’un artisan modifiés (réseau d’artisans)",
  // Audit Codex du 02/12/2026 (SP-05) : codes écrits par les migrations sans libellé, relevés par
  // tests/libelles-journaux-couverture.test.ts (qui échoue désormais dès qu'une trace nouvelle n'a pas le sien).
  // Abonnement Gerimmo, souscription, résiliation, rétractation.
  abonnement_avis_reconduction: "Avis de reconduction de l’abonnement envoyé",
  abonnement_capacite: "Capacité de l’abonnement modifiée",
  abonnement_capacite_insuffisante: "Capacité de l’abonnement dépassée : hausse à confirmer",
  abonnement_client_remplace: "Client de paiement de l’abonnement remplacé",
  abonnement_commande_confirmee: "Commande de l’abonnement confirmée",
  abonnement_confirmation_envoyee: "Confirmation de souscription envoyée au client",
  abonnement_non_reconduit_conditions: "Abonnement non reconduit : conditions clients non acceptées",
  abonnement_periodicite_demandee: "Changement de périodicité de l’abonnement demandé",
  abonnement_premiere_facture_payee: "Première facture de l’abonnement payée",
  abonnement_resiliation_notifiee: "Résiliation de l’abonnement notifiée",
  abonnement_resiliation_accusee: "Accusé de résiliation de l’abonnement envoyé",
  abonnement_resiliation_levee: "Résiliation de l’abonnement levée",
  abonnement_resiliation_impaye_notifiee: "Résiliation de l’abonnement pour impayé notifiée",
  abonnement_retractation: "Rétractation de l’abonnement déclarée",
  abonnement_retractation_accusee: "Accusé de réception de la rétractation envoyé",
  avantage_fondateur_accorde: "Avantage fondateur accordé",
  grille_tarifaire_basculee: "Passage à la grille tarifaire en vigueur",
  relance_paiement_envoyee: "Mise en demeure de payer l’abonnement envoyée",
  regularisation_facture_confirmee: "Règlement d’une facture d’abonnement impayée confirmé",
  consultation_factures_abonnement: "Consultation des factures d’abonnement d’un client",
  // Accès aux organisations et équipes.
  adhesion_modifiee: "Accès à une organisation modifié",
  role_modifie: "Rôle d’un accès à une organisation modifié",
  mandat_reattribue: "Mandat confié à un autre collaborateur de l’agence",
  // Fermeture des comptes, exports et effacements.
  fermeture_programmee: "Fermeture d’un compte programmée",
  fermeture_annulee: "Fermeture d’un compte annulée",
  fermeture_gelee: "Fermeture d’un compte suspendue (litige ou créance)",
  fermeture_degelee: "Suspension de la fermeture d’un compte levée",
  fermeture_bilan_enregistre: "Bilan avant fermeture d’un compte enregistré",
  compte_ferme: "Compte fermé, données effacées",
  effacements_reappliques: "Effacements des comptes fermés appliqués de nouveau",
  export_complet_demande: "Export complet des données demandé",
  export_complet_pret: "Export complet des données prêt",
  export_complet_echec: "Préparation d’un export complet des données en échec",
  export_complet_telecharge: "Export complet des données téléchargé",
  export_artisan: "Export de ses données par un artisan",
  purge_provenance_refusee: "Suppression d’un fichier refusée : il n’appartient pas à cet espace",
  // Baux, documents, accords du locataire.
  bail_brouillon_supprime: "Bail en préparation supprimé",
  representation_bail: "Représentant désigné pour un bail",
  document_reclasse_diagnostic: "Document reclassé en rapport de diagnostic",
  consentement_document_modifie: "Accord du locataire pour l’envoi de documents modifié",
  invitation_locataire_envoyee: "Envoi d’une invitation de locataire confirmé",
  invitation_locataire_remplacee: "Invitation d’un locataire remplacée par une nouvelle",
  invitation_locataire_annulee: "Invitation d’un locataire annulée",
  invitation_locataire_expiree: "Invitation d’un locataire expirée",
  invitation_locataire_refusee: "Invitation refusée par le locataire",
  // Loyers, aide au logement, impayés.
  loyer_reception_confirmee: "Réception d’un loyer confirmée par le bailleur",
  loyer_non_recu_signale: "Loyer signalé non reçu par le bailleur",
  mois_aide_logement_rattache: "Versement d’aide au logement rattaché à un mois",
  repartition_aide_quittances_a_verifier: "Quittances déjà transmises à vérifier après un versement d’aide au logement",
  support_encaissement_prepare: "Encaissement préparé par le support",
  support_encaissement_execute: "Encaissement enregistré par le support",
  plan_apurement_demande: "Plan d’apurement demandé par le locataire",
  plan_apurement_propose: "Plan d’apurement proposé au locataire",
  plan_apurement_document: "Document joint à un plan d’apurement",
  plan_apurement_active: "Plan d’apurement activé",
  plan_apurement_annule: "Plan d’apurement annulé",
  // Charges et fournitures (eau, énergie) : les quatre codes relevés par l'audit, puis l'échéancier de régularisation.
  facture_fourniture_payee: "Facture de fourniture payée et ventilée",
  paiement_fourniture_ventile: "Paiement d’une facture de fourniture réparti entre les logements",
  regularisation_fourniture_emise: "Régularisation de fourniture émise pour un bail",
  repartition_fourniture_rouverte: "Répartition d’une facture de fourniture rouverte pour correction",
  echeancier_charges_prepare: "Échéancier de régularisation de charges préparé",
  echeancier_charges_propose: "Échéancier de régularisation de charges proposé au locataire",
  echeancier_charges_accepter: "Échéancier de régularisation de charges accepté par le locataire",
  echeancier_charges_declarer: "Paiement d’une échéance de charges signalé par le locataire",
  echeancier_charges_confirmer: "Réception d’une échéance de charges confirmée",
  // Fiscalité et meublé au réel (LMNP).
  qualification_fiscale: "Écriture qualifiée pour la déclaration fiscale",
  exercice_fiscal_qualifie: "Exercice fiscal d’un lot qualifié",
  ventilation_historique_retrouvee: "Ventilation fiscale d’un ancien encaissement retrouvée",
  profil_fiscal_detenteur: "Profil fiscal d’un détenteur enregistré",
  lmnp_immobilisation: "Élément inscrit au registre des immobilisations (meublé au réel)",
  lmnp_classement_ecriture: "Dépense classée pour le meublé au réel",
  lmnp_charge_activite: "Frais de l’activité de meublé au réel enregistré",
  lmnp_reports_initiaux: "Reports d’ouverture du meublé au réel enregistrés",
  lmnp_convention_jours: "Décompte des jours du meublé au réel modifié",
  // Lettres recommandées électroniques et signatures.
  recommande_ar24_suivi: "Suivi d’une lettre recommandée électronique mis à jour",
  recommande_ar24_confirme: "Envoi d’une lettre recommandée électronique confirmé",
  recommande_ar24_echec_definitif: "Échec définitif d’une lettre recommandée électronique attesté",
  signature_rattachement_modifie: "Rattachement d’une signature électronique modifié",
  signature_bail_envoi_demande: "Envoi d’un bail en signature électronique demandé",
  signature_bail_archivee: "Bail signé électroniquement archivé",
  signature_budget_modifie: "Budget des signatures électroniques modifié",
  signature_alerte_suivi: "Alerte sur une signature électronique sans réponse",
  signature_brouillon_rapproche: "Signature électronique en préparation retrouvée chez le prestataire",
  signature_caution_mobile_demande: "Confirmation du téléphone d’un garant demandée",
  signature_caution_mobile_confirme: "Téléphone d’un garant confirmé pour la signature",
  signature_garant_bail_mobile_repris: "Téléphones des garants repris pour la signature d’un bail",
  signature_edl_confirmation_sur_place: "Signature d’un état des lieux confirmée sur place",
  // Artisans, réseau, idées et publications.
  discussion_intervention: "Discussion d’une intervention fermée ou rouverte",
  maintenance_artisans_console: "Maintenance des devis et motifs d’artisans lancée depuis la console",
  reseau_artisan_zones: "Communes d’un artisan rattachées au réseau",
  reseau_ouverture: "Ouverture du réseau d’artisans réglée pour une commune",
  regroupement_idees: "Rapprochement de deux idées d’utilisateurs enregistré",
  revue_mensuelle_idees: "Revue mensuelle des idées enregistrée",
  publication_marketing_valider: "Publication marketing validée",
  publication_marketing_publier_maintenant: "Publication marketing diffusée sans attendre",
  publication_marketing_reporter: "Publication marketing reportée",
  publication_marketing_refuser: "Publication marketing refusée",
  resolution_diffusion_facebook: "Issue d’une diffusion sur Facebook tranchée",
  ...ACTIONS_SUPERVISION,
};

// Les noms des tâches viennent de la table partagée (lib/missions.ts, 25/09) :
// Santé, Équipes et Journaux disaient trois noms pour la même mission.
const TACHES: Record<string, string> = Object.fromEntries(
  Object.entries(TACHES_SUIVIES).map(([cle, t]) => [cle, t.nom])
);

/** Traduit une trace interne sans jamais exposer son code brut à l'écran. */
export function libelleActionAudit(action: string | null | undefined): string {
  if (!action) return "Action de supervision";
  if (Object.hasOwn(ACTIONS, action)) return ACTIONS[action];
  // Plus de repli sur « suppression » : un geste humain de suppression n'est pas un nettoyage automatique (audit du 13/10, SA-08).
  if (/purge|retention/i.test(action)) return "Nettoyage de données arrivé à échéance";
  if (/consult|lecture|voir|open/i.test(action)) return "Consultation d’une information protégée";
  if (/modif|update|change/i.test(action)) return "Modification d’une information protégée";
  if (/creat|ajout|insert/i.test(action)) return "Création d’une information protégée";
  // Un code inconnu se DIT inconnu (24/09) : « Action de supervision
  // enregistrée » laissait croire à un libellé voulu.
  return "Action enregistrée (libellé manquant)";
}

// Les événements que l'application écrit elle-même (audit console 27/09) :
// « Événement du service enregistré · depuis : compte » ne disait rien.
const EVENEMENTS: Record<string, string> = {
  changement_mot_de_passe: "Changement de mot de passe",
  erreur_ecran: "Problème d’affichage",
  remise_rapport_mensuel: "Envoi d’un compte rendu mensuel",
  veille_analyse_rejetee: "Étude non retenue par le contrôle des sources",
  veille_analyse_echec: "Étude d’une information de veille à reprendre",
  rendez_vous_fixe: "Rendez-vous d’intervention fixé",
  mission_refusee: "Mission refusée par un artisan",
  mission_confiee: "Mission confiée à un artisan",
  mission_annulee: "Mission annulée",
  devis_recu: "Devis reçu",
  devis_demande: "Devis demandé",
  creneaux_proposes: "Créneaux proposés",
  creneaux_contre_proposes: "Autres créneaux proposés",
  creneau_choisi: "Créneau choisi",
  signature_demandee: "Signature électronique demandée",
  reponse_gestionnaire: "Réponse du gestionnaire",
  notification_rappel: "Rappel envoyé",
  incident_urgent: "Incident urgent signalé",
  facture_reglee: "Règlement de facture déclaré à l’artisan",
  // D48 (IA-11, 14/10) : le nettoyage des registres d'exécution ne garde que des nombres.
  purge_registres_execution: "Nettoyage des registres d’exécution arrivés à échéance",
};

export function libelleEvenement(evenement: string | null | undefined): string {
  if (!evenement) return "Événement du service";
  if (Object.hasOwn(EVENEMENTS, evenement)) return EVENEMENTS[evenement];
  const tache = evenement.match(/^tache_([^_]+)/)?.[1];
  if (tache) return Object.hasOwn(TACHES, tache) ? TACHES[tache] : `Travail automatique de ${MARQUE.nom}`;
  if (/erreur|exception|echec/i.test(evenement)) return "Une action n’a pas pu être terminée";
  if (/connexion|auth|session|mfa/i.test(evenement)) return "Événement de connexion ou de sécurité";
  if (/stripe|paiement|abonnement/i.test(evenement)) return "Événement de paiement ou d’abonnement";
  if (/facebook|marketing|publication/i.test(evenement)) return "Événement de publication";
  if (/signature/i.test(evenement)) return "Événement de signature électronique";
  return "Événement du service enregistré";
}

export function libelleAccesDocument(action: string | null | undefined): string {
  if (/telecharg|download/i.test(action ?? "")) return "Téléchargement";
  if (/consult|lecture|view|open/i.test(action ?? "")) return "Consultation";
  return "Accès au document";
}

/**
 * Les codes que les journaux écrivent, pour proposer un filtre par type
 * (25/09). Une liste indicative : les liens vers un code inconnu restent valables.
 */
export function codesConnusJournaux(): { audit: string[]; technique: string[] } {
  return {
    audit: Object.keys(ACTIONS),
    technique: [...Object.keys(TACHES).map((t) => `tache_${t}`), "erreur_ecran", "remise_rapport_mensuel", "changement_mot_de_passe"],
  };
}

/**
 * Le détail d'un événement, expurgé (25/09) : nombres, oui/non, codes courts
 * et tailles de listes — jamais un texte libre, une adresse ni un identifiant
 * long. « Événement du service enregistré » sans rien d'autre ne permettait
 * pas de déboguer.
 */
// Clés internes jamais présentées (audit console 27/09) : l'empreinte d'une
// erreur (« digest : 101828213 ») et l'origine technique d'un appel.
// « action_ref » (D08) : l'empreinte technique d'une action serveur, utile au développeur, pas à l'écran.
const CLES_MASQUEES = new Set(["digest", "depuis", "empreinte", "action_ref"]);
const CLES_LIBELLES: Record<string, string> = {
  espace: "espace", ecran: "écran", avant: "état précédent", apres: "nouvel état", avant_active: "active avant", jours: "jours", essai_fin: "fin d’essai",
  // Traversée d'un espace client par la supervision (D08) : décision d'accès, nature de la requête, geste, rubrique
  // ouverte. « accès » et non « résultat » : la ligne est posée AVANT le geste, elle ne dit pas qu'il a réussi.
  resultat: "accès", requete: "requête", geste: "geste", rubrique: "rubrique", motif: "motif", org_demandee: "organisation demandée",
  // Recherche par référence de la console (X18) : la forme de la saisie, le nombre d'objets trouvés, les identifiants relevés.
  forme: "recherche par", reference: "référence", resultats: "objets trouvés", organisations: "organisations concernées", objets: "identifiants relevés",
  // Lot L1 (26/11/2026) : l'échec de la fermeture des autres sessions, noté dans le détail d'un changement de mot de passe
  // (lib/compte.ts, traceFermetureAutresSessions).
  fermeture_autres_sessions: "fermeture des autres sessions",
  role: "rôle", ajoutes: "ajoutés", retires: "retirés",
  siret_etat: "SIRET", visibilite: "visibilité de la fiche", statut_plateforme: "inscription de l’artisan",
};
// Liste d'attente des agences (20/10/2026) : les quatre statuts d'une inscription, posés sous « avant » / « apres » par
// liste_attente_statut_modifie. Aucune autre trace ne met ces codes sous ces clés (états d'organisation : essai, active,
// suspendue, archivee ; états Stripe) : ceux-là continuent de s'afficher tels quels.
const STATUTS_LISTE_ATTENTE_TRACE: Record<string, string> = {
  en_attente: "en attente", contactee: "contactée", convertie: "devenue cliente", retiree: "retirée à sa demande",
};
// Ces trois états sont indépendants. Une valeur inconnue ne vaut ni validation ni refus.
const ETATS_ARTISAN = {
  siret_etat: { non_verifie: "non vérifié", verifie: "vérifié", invalide: "invalide" },
  visibilite: { privee: "privée", publique: "publique" },
  statut_plateforme: { en_attente: "en attente de validation", valide: "validée", refuse: "refusée" },
};

// Les valeurs de ces clés se disent en français ; les autres s'affichent telles quelles (codes courts).
const VALEURS_LIBELLES: Record<string, Record<string, string>> = {
  ...ETATS_ARTISAN,
  resultat: { autorise: "autorisé", refuse: "refusé" },
  requete: { page: "page", action_serveur: "action", formulaire: "formulaire" },
  geste: GESTES_TRACE,
  motif: { organisation_introuvable: "organisation introuvable" },
  forme: { identifiant: "identifiant", numero: "numéro d’incident", libelle: "nom ou référence interne" },
  avant: STATUTS_LISTE_ATTENTE_TRACE,
  apres: STATUTS_LISTE_ATTENTE_TRACE,
  fermeture_autres_sessions: { echec: "échec" },
};

export function detailsExpurges(details: unknown): string | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const morceaux: string[] = [];
  for (const [cle, valeur] of Object.entries(details as Record<string, unknown>)) {
    if (!/^[a-z][a-z0-9_]{0,40}$/i.test(cle) || CLES_MASQUEES.has(cle)) continue;
    const etatArtisan = Object.hasOwn(ETATS_ARTISAN, cle);
    if (etatArtisan && typeof valeur !== "string") continue;
    const libelle = CLES_LIBELLES[cle] ?? cle.replace(/_/g, " ");
    if (typeof valeur === "number" && Number.isFinite(valeur)) morceaux.push(`${libelle} : ${valeur}`);
    else if (typeof valeur === "boolean") morceaux.push(`${libelle} : ${valeur ? "oui" : "non"}`);
    else if (Array.isArray(valeur)) morceaux.push(`${libelle} : ${valeur.length} élément${valeur.length > 1 ? "s" : ""}`);
    else if (typeof valeur === "string" && /^[a-z0-9_.-]{1,40}$/i.test(valeur) && !/^[0-9a-f-]{32,}$/i.test(valeur)) {
      const repli = etatArtisan ? "état inconnu" : valeur;
      const dit = Object.hasOwn(VALEURS_LIBELLES, cle) && Object.hasOwn(VALEURS_LIBELLES[cle], valeur)
        ? VALEURS_LIBELLES[cle][valeur] : repli;
      morceaux.push(`${libelle} : ${dit}`);
    }
    if (morceaux.length >= 8) break;
  }
  return morceaux.length > 0 ? morceaux.join(" · ") : null;
}
