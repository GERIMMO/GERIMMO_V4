import { RACINE_AGENCE } from "@/lib/racine-espace";
import { LIBELLE_EXAMINER_DEVIS } from "@/lib/prochaine-action-incident";

// Où va-t-on pour TRAITER une alerte — et l'alerte se ferme-t-elle d'elle-même
// une fois le geste fait.
//
// CE QUE CE FICHIER CORRIGE, RAPPORTÉ LE 19/09. Devant « Assurance habitation —
// Moreau : défaut d'assurance persistant », la modale de traitement n'offrait
// que deux gestes : confier l'alerte à quelqu'un, ou écrire ce qu'on a fait
// pour la marquer traitée. Aucun chemin vers l'endroit où l'attestation se
// dépose. L'agent ne pouvait que déléguer ou DÉCLARER — un écran qui apprend à
// fermer les alertes sans faire le travail.
//
// Le plus grave était invisible : DOUZE types d'alerte se ferment TOUT SEULS
// quand le geste réel est accompli (déclencheurs de la base, 29/08 et 11/09 —
// `fermer_alertes_origine`). Pour eux, « marquer traitée » n'est pas le chemin
// normal, c'est l'exception. La modale présentait l'exception comme la règle.
//
// Chaque destination ci-dessous a été vérifiée dans la migration qui POSE
// l'alerte : la charge utile doit porter la clé lue ici, sinon le lien
// fabrique une adresse fausse.

/** Le geste qui traite vraiment l'alerte, et où il se fait. */
export type GesteAlerte = {
  /** L'adresse de l'écran où le geste se fait, ancrée sur la bonne carte. */
  href: string;
  /** Ce qu'on va y faire, à l'infinitif — le libellé du bouton. */
  libelle: string;
  /**
   * L'alerte se referme SEULE quand ce geste est fait (déclencheur de base).
   * Vrai pour les douze types listés par `fermer_alertes_origine` ; pour les
   * autres, l'alerte reste ouverte et c'est bien à l'agent de la fermer.
   */
  seFermeSeule: boolean;
};

// Les alertes qui se traitent SUR LE BAIL, et l'ancre de la carte où le geste
// se fait : la fiche d'un bail dépasse le millier de lignes, y atterrir en
// haut fait recommencer le défilement (relevé du 11/09).
// Chaque entrée a été vérifiée dans la migration qui POSE l'alerte — la charge
// utile doit porter `bail_id`, sinon le lien construit une adresse fausse :
//   · conge_intention / edl_sortie → enregistrer_conge, 20260906101000:81-83
//   · restitution_echeance        → generer_alertes_restitution, 20260830120000:497
//   · decompte / decompte_lrar    → finaliser_decompte, 20260911124500:102
//   · loyer_impaye                → suivre_impayes_bail, 20260911200000:189
// `retenue_sans_justificatif` est DÉLIBÉRÉMENT absente : ses trois définitions
// successives d'`ajouter_retenue` (la vivante en 20260909190000:355-356) posent
// {retenue_id, restitution_id, libelle, montant} — aucun bail_id. La router
// exigerait une lecture restitution → bail que cet écran n'a pas.
const ANCRES_BAIL = new Map<string, string>([
  ["conge_intention", ""],
  ["edl_entree", "#edl"],
  ["edl_sortie", "#edl"],
  ["restitution_echeance", "#restitution"],
  ["decompte", "#restitution"],
  ["decompte_lrar", "#restitution"],
  ["loyer_impaye", "#loyers"],
  // Audit gestion du 29/09 : alerte_zone_tendue_inconnue / enregistrer_conge
  // (20260929130000) posent {bail_id, lot_id[, conge_id]}.
  ["zone_tendue_a_verifier", ""],
  // D40 (CHF-06) : le solde d'une régularisation émise en cours de bail n'est pas appelé ; l'alerte (posée par l'action de régularisation,
  // {bail_id, annee, ecart}) mène à la carte des loyers, où la régularisation se lit.
  ["regularisation_non_appelee", "#loyers"],
  // Plan de conformité du 23/10 (relecture du 24/10) : l'alerte J-30 des pièces d'un bail terminé
  // (generer_alertes_conservation, 20261024140000 : {bail_id, echeance, pieces}) mène à la carte « Conservation des
  // pièces », où se suspend la suppression en cas de litige ; les pièces se téléchargent depuis la fiche.
  ["conservation_echeance", "#conservation"],
  // Plan d'apurement (02/11) : les quatre alertes posent {bail_id, plan_id} (demande du locataire, tranche manquée,
  // plan caduc, plan soldé) et mènent à la carte du plan, sous les loyers du bail.
  ["plan_apurement_demande", "#plan-apurement"],
  ["plan_apurement_defaut", "#plan-apurement"],
  ["plan_apurement_caduc", "#plan-apurement"],
  ["plan_apurement_solde", "#plan-apurement"],
]);

/**
 * Les types dont la base ferme l'alerte d'elle-même dès que l'objet d'origine
 * bouge — relevé exhaustif des appels à `fermer_alertes_origine` :
 * document remplacé, diagnostic archivé, impayé soldé, écart régularisé,
 * état des lieux signé, décompte envoyé, versement rapproché, justificatif
 * déposé. Pour ceux-là, le geste SUFFIT.
 * S'y ajoute `devis_a_decider` (audit du 13/10, D19) : elle ne passe pas par
 * `fermer_alertes_origine` mais par le déclencheur `fermer_alerte_devis_a_decider`,
 * qui la ferme dès que le devis est retenu, écarté, annulé ou expiré.
 */
const SE_FERMENT_SEULES = new Set([
  // Audit palier 1 (P1-05) : fermée par `marquer_echange_intervention_lu` dès qu'un gestionnaire a lu la discussion.
  "message_intervention",
  // Décision D22 (migration 20261014620000) : les trois alertes nées d'un geste du locataire sur son rendez-vous se
  // ferment dès que la mission avance (nouveau rendez-vous fixé, intervention démarrée ou terminée, mission annulée)
  // — déclencheur `demandes_rdv_suivre_mission` — ou par l'arbitrage du rendez-vous.
  "rdv_annule_locataire",
  "rdv_annule_tardif",
  "rdv_demande_sans_reponse",
  // Audit palier 1 (P2-04, migration 20261122235800) : fermée par `fermer_alerte_rdv_manque` dès que la mission avance
  // (nouveau rendez-vous, démarrage, fin, refus, annulation) ; et la relance d'une facture par
  // `fermer_alerte_relance_facture`, dès que la facture est réglée en totalité ou refusée.
  "rdv_manque",
  "facture_artisan_relancee",
  "assurance_expiration",
  "attestation_a_verifier",
  "decompte",
  "decompte_lrar",
  "devis_a_decider",
  "diagnostic_expiration",
  "ecart_versement",
  "edl_entree",
  "edl_sortie",
  "loyer_impaye",
  // Plan d'apurement : la demande se ferme à la proposition, le défaut au rattrapage ou à la caducité.
  "plan_apurement_demande",
  "plan_apurement_defaut",
  "restitution_echeance",
  "retenue_sans_justificatif",
  "versement_proprietaire",
]);

// Ce qu'on va faire là-bas, dit à l'infinitif et sans jargon : le bouton
// annonce LE GESTE, pas la destination (« Déposer l'attestation », pas
// « Ouvrir la fiche de la personne »).
const LIBELLES = new Map<string, string>([
  ["assurance_expiration", "Déposer l’attestation d’assurance"],
  ["attestation_a_verifier", "Contrôler l’attestation déposée"],
  ["conge_intention", "Confirmer le congé sur le bail"],
  ["decompte", "Ouvrir le décompte de restitution"],
  ["decompte_lrar", "Envoyer le décompte en recommandé"],
  ["diagnostic_expiration", "Redéposer le diagnostic"],
  ["edl_entree", "Faire l’état des lieux d’entrée"],
  ["edl_sortie", "Faire l’état des lieux de sortie"],
  ["incident_a_qualifier", "Qualifier l’incident"],
  ["incident_conteste", "Reprendre l’imputation contestée"],
  ["incident_imputation_a_reviser", "Réviser l’imputation"],
  // Audit du 13/10 (PRO2-13, D19) : un devis reçu attend la décision du gérant
  // ou du propriétaire ; la retenir ferme l'alerte (déclencheur de base).
  ["devis_a_decider", LIBELLE_EXAMINER_DEVIS],
  ["plan_apurement_demande", "Étudier la demande de plan d’apurement"],
  ["plan_apurement_defaut", "Reprendre le plan d’apurement"],
  ["plan_apurement_caduc", "Reprendre les relances après le plan caduc"],
  ["plan_apurement_solde", "Voir le plan d’apurement soldé"],
  // Décision D18 du 14/10 (livraison 2) : l'artisan n'a pas répondu à la demande de révision dans le délai ;
  // le gérant retient un autre devis ou sollicite un autre artisan. L'alerte se ferme à la main (ou avec le dossier).
  ["devis_revision_non_affectable", "Vérifier l’artisan ou reprendre la consultation"],
  ["devis_revision_expiree", "Reprendre le dossier après la révision sans réponse"],
  // Audit du 27/09 : les deux alertes nées du cycle artisan ouvrent le
  // dossier d'incident, où se lisent la facture et les créneaux.
  ["facture_artisan_a_valider", "Contrôler la facture de l’artisan"],
  ["creneaux_arbitrage", "Fixer le rendez-vous"],
  // Audit palier 1 (P1-07) : Gerimmo a retiré une évaluation après la contestation de l'artisan
  // (retirer_evaluation_contestee, 20261122150000 : {incident_id, lot_id, intervention_id, source, libelle}).
  // Une information : rien à faire, sinon lire le dossier ; l'alerte se ferme à la main.
  ["evaluation_retiree", "Ouvrir le dossier de l’intervention"],
  // Audit palier 1 (P1-05) : le locataire ou l'artisan a écrit dans la discussion de l'intervention
  // (signaler_message_intervention, 20261122180000 : {incident_id, lot_id, intervention_id, messages, dernier_role,
  // dernier_le, libelle} — jamais le texte). L'alerte se ferme d'elle-même quand un gestionnaire a lu la discussion.
  ["message_intervention", "Lire le message de l’intervention"],
  // Décision D22 : le locataire a annulé (l'artisan repropose des dates ; le gérant peut fixer le rendez-vous), ou
  // l'artisan n'a pas répondu à sa demande de report (le rendez-vous est maintenu ; rappeler le locataire).
  ["rdv_annule_locataire", "Suivre le nouveau rendez-vous"],
  ["rdv_annule_tardif", "Suivre le nouveau rendez-vous"],
  ["rdv_demande_sans_reponse", "Voir le rendez-vous maintenu"],
  // Audit palier 1 (P2-04) : l'artisan a consigné l'absence du locataire à un rendez-vous confirmé
  // ({incident_id, lot_id, intervention_id, rdv_debut, absent, libelle}) ; ou il relance une facture restée sans
  // règlement ({incident_id, lot_id, intervention_id, facture_id, numero, relance, libelle}).
  ["rdv_manque", "Convenir d’un nouveau rendez-vous"],
  ["facture_artisan_relancee", "Voir la facture relancée par l’artisan"],
  ["loyer_impaye", "Ouvrir les loyers du bail"],
  ["zone_tendue_a_verifier", "Vérifier la zone tendue du bail"],
  ["regularisation_non_appelee", "Ouvrir les loyers et régularisations du bail"],
  ["message_locataire", "Lire et répondre au message"],
  ["piece_deposee", "Contrôler la pièce déposée"],
  ["restitution_echeance", "Ouvrir la restitution"],
  ["signature_retournee", "Contrôler le document signé"],
  ["signature_a_reprendre", "Reprendre la demande de signature"],
  // Alertes avant suppression (plan de conformité du 23/10) : le geste est de garder ce qui doit l'être.
  ["conservation_echeance", "Télécharger les pièces ou suspendre leur suppression"],
  ["conservation_sans_bail", "Rattacher la personne à un bail ou télécharger ses pièces"],
  ["conservation_documents", "Télécharger les documents à conserver"],
]);

type Alerte = { type?: string; details: Record<string, unknown> | null };

/** La valeur d'une clé de la charge utile, si elle est bien une chaîne. */
function texte(details: Record<string, unknown> | null, cle: string): string | null {
  const v = details?.[cle];
  return typeof v === "string" && v.length > 0 ? v : null;
}

// « Traiter » emmène là où le geste se fait : un message se lit sur la fiche
// de la personne, une intention de congé se confirme sur le bail.
// `racine` : « /espace » pour le propriétaire direct, « /agence » par défaut (décision D27, lib/racine-espace.ts).
export function cheminFicheAlerte(a: Alerte, orgId: string, racine: string = RACINE_AGENCE): string | null {
  const type = a.type;
  const base = `${racine}/${orgId}`;

  // Une attestation d'assurance — celle qui manque, ou celle qui vient d'être
  // déposée — vit dans les PIÈCES JUSTIFICATIVES de la personne : c'est là
  // qu'on la dépose et qu'on la contrôle, pas dans la GED générale.
  // J-15 d'une personne rattachée à aucun bail ({person_id, echeance}) : ses pièces justificatives.
  if (type === "conservation_sans_bail") {
    const personne = texte(a.details, "person_id");
    return personne ? `${base}/personnes/${personne}#pieces` : null;
  }
  // J-30 des documents rattachés à aucun bail ({echeance, pieces}, une alerte par espace et par date) : les documents
  // de l'espace, où ils se téléchargent.
  if (type === "conservation_documents") return `${base}/documents`;

  if (
    type === "message_locataire" ||
    type === "piece_deposee" ||
    type === "assurance_expiration" ||
    type === "attestation_a_verifier"
  ) {
    const personne = texte(a.details, "person_id");
    if (personne) {
      const ancre = type === "message_locataire" ? "#messages" : "#pieces";
      return `${base}/personnes/${personne}${ancre}`;
    }
    // L'alerte d'assurance porte aussi le document : à défaut de la personne,
    // la fiche GED reste un endroit honnête où le lire.
    const document = texte(a.details, "document_id");
    if (document && type !== "message_locataire" && type !== "piece_deposee") {
      return `${base}/documents?sel=${document}`;
    }
    return null;
  }

  const ancre = type ? ANCRES_BAIL.get(type) : undefined;
  const bail = texte(a.details, "bail_id");
  if (ancre !== undefined && bail) {
    return `${base}/baux/${bail}${ancre}`;
  }

  // Un diagnostic ne dit pas où il est posé : sa charge utile ne porte que son
  // identifiant ({diagnostic_id, type_diagnostic} — 20260830120000:372). Le
  // bien ou le lot se lisent en base ; cette route les résout et redirige, ce
  // qui garde CETTE fonction pure et utilisable depuis le navigateur.
  if (type === "diagnostic_expiration") {
    const diagnostic = texte(a.details, "diagnostic_id");
    if (diagnostic) return `${base}/diagnostics/${diagnostic}`;
    return null;
  }

  // Les incidents s'ouvraient déjà, mais recopiés à la main dans deux écrans.
  if (
    type === "incident_a_qualifier" ||
    type === "incident_conteste" ||
    type === "incident_imputation_a_reviser" ||
    type === "devis_a_decider" ||
    type === "devis_revision_non_affectable" ||
    type === "devis_revision_expiree" ||
    type === "facture_artisan_a_valider" ||
    type === "creneaux_arbitrage" ||
    type === "evaluation_retiree" ||
    type === "message_intervention" ||
    type === "rdv_annule_locataire" ||
    type === "rdv_annule_tardif" ||
    type === "rdv_demande_sans_reponse" ||
    type === "rdv_manque" ||
    type === "facture_artisan_relancee"
  ) {
    const incident = texte(a.details, "incident_id");
    if (incident) return `${base}/incidents?sel=${incident}`;
    return null;
  }

  // Un document signé retourné se contrôle puis se classe sur sa fiche GED
  if (type === "signature_retournee" || type === "signature_a_reprendre") {
    if(type==="signature_a_reprendre"){
      const bail=texte(a.details,"bail_id"),incident=texte(a.details,"incident_id");
      if(bail)return `${base}/baux/${bail}#etape-bail-7`;
      if(incident)return `${base}/incidents?sel=${incident}`;
    }
    const document = texte(a.details, "document_id");
    if (document) return `${base}/documents?sel=${document}`;
  }
  return null;
}

/**
 * Le geste complet : où aller, ce qu'on y fait, et si l'alerte se refermera
 * seule. C'est ce que la modale de traitement met EN PREMIER — avant de
 * confier à quelqu'un, et bien avant de marquer traitée à la main.
 */
export function gesteAlerte(a: Alerte, orgId: string, racine: string = RACINE_AGENCE): GesteAlerte | null {
  const href = cheminFicheAlerte(a, orgId, racine);
  if (!href || !a.type) return null;
  return {
    href,
    libelle: LIBELLES.get(a.type) ?? "Ouvrir le dossier concerné",
    seFermeSeule: SE_FERMENT_SEULES.has(a.type),
  };
}
