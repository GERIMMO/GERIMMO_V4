// RAPPELS DE DROIT AFFICHÉS AU LOCATAIRE — une seule formulation par règle (audit « droit visible » du 01/12/2026,
// défauts 3 et 4). La FAQ, la carte « Mon logement » et la carte du congé les reprennent telles quelles.
//
// Sources : loi n° 89-462 du 6 juillet 1989, article 22 (dépôt de garantie), article 15 I (préavis du locataire d'un
// logement loué vide) et article 25-8 I (location meublée : un mois), lus sur Légifrance le 01/12/2026 (versions en
// vigueur à cette date), identiques au recueil des textes officiels fourni par le dirigeant (v6, références 02, 11
// et 20). Les intitulés courts des cas de préavis réduit suivent la notice d'information du bail (arrêté du 29 mai 2015,
// partie 3.1.1, même recueil, référence 06) ; le 5° (« logement défini à l'article L. 831-1 du code de la construction
// et de l'habitation ») y est résumé « attribution d'un logement social ».

/**
 * Le délai de restitution du dépôt de garantie. Il court à compter de la remise des clés ; l'état des lieux de sortie
 * n'en fixe que la durée (art. 22 : « un délai maximal de deux mois à compter de la remise […] des clés », « un mois à
 * compter de la remise des clés par le locataire lorsque l'état des lieux de sortie est conforme à l'état des lieux
 * d'entrée »). S'écrit après « restitué ».
 */
export const DELAI_RESTITUTION_DEPOT =
  "dans un délai maximal d'un mois à compter de la remise des clés si l'état des lieux de sortie est conforme à celui d'entrée, de deux mois sinon";

/**
 * Les cas où le préavis du locataire d'un logement loué VIDE est d'un mois au lieu de trois (art. 15 I, 1° à 5°, dont
 * 3° bis), dans l'ordre du texte. Le premier est la zone tendue : les écrans qui la connaissent l'annotent.
 *
 * Audit Codex du 02/12/2026 (LA-01) : la même liste sert à l'espace du locataire (« votre conjoint ») et au formulaire
 * de congé de la gestion (« son conjoint »), qui finissait par une liste partielle et « … ». Seul le 3° bis change de
 * personne.
 */
export function motifsPreavisReduit(destinataire: "locataire" | "gestion"): readonly string[] {
  return [
    "logement situé en zone tendue",
    "obtention d'un premier emploi, mutation, perte d'emploi, ou nouvel emploi après une perte d'emploi",
    "état de santé, constaté par un certificat médical, qui justifie un changement de domicile",
    destinataire === "locataire"
      ? "ordonnance de protection à votre bénéfice, ou poursuites, procédure alternative aux poursuites ou condamnation (même non définitive) de votre conjoint, partenaire de PACS ou concubin pour des violences au sein du couple ou sur un enfant qui vit habituellement avec vous"
      : "ordonnance de protection au bénéfice du locataire, ou poursuites, procédure alternative aux poursuites ou condamnation (même non définitive) de son conjoint, partenaire de PACS ou concubin pour des violences au sein du couple ou sur un enfant qui vit habituellement avec lui",
    "bénéficiaire du revenu de solidarité active (RSA) ou de l'allocation aux adultes handicapés (AAH)",
    "attribution d'un logement social",
  ];
}

/** La liste telle que le locataire la lit. */
export const MOTIFS_PREAVIS_REDUIT: readonly string[] = motifsPreavisReduit("locataire");

/**
 * Audit Codex du 02/12/2026 (LA-01) : les trois façons de donner congé et le jour où le préavis commence. La FAQ et la
 * carte du congé présentaient la lettre recommandée comme la seule. Art. 15 I (location vide) et 25-8 (meublé) de la loi
 * du 6 juillet 1989, lus sur Légifrance le 03/12/2026 (art. 15, version en vigueur depuis le 29/07/2023) : « Le congé
 * doit être notifié par lettre recommandée avec demande d'avis de réception, signifié par acte d'un commissaire de justice
 * ou remis en main propre contre récépissé ou émargement. Ce délai court à compter du jour de la réception de la lettre
 * recommandée, de la signification de l'acte du commissaire de justice ou de la remise en main propre. » La lettre non
 * retirée : service-public.gouv.fr, fiche F1168 (« Vérifié le 16 avril 2026 », lue le 03/12/2026).
 */
export const MODES_NOTIFICATION_CONGE: readonly string[] = [
  "par lettre recommandée avec avis de réception : le préavis court à compter du jour de sa réception (une lettre non retirée ne le fait pas courir) ;",
  "par acte de commissaire de justice : à compter du jour de la signification ;",
  "remis en main propre contre récépissé ou émargement : à compter du jour de la remise.",
];

/**
 * LA-01 : la base refuse une seconde annonce de départ avec « Votre demande est déjà transmise — votre gestionnaire la
 * confirmera à réception de votre lettre recommandée » (mon_conge_locataire, migration 20260906140000). Ce texte ne
 * change pas sans migration ; l'écran le reformule sans citer la seule lettre recommandée. Appliquée après
 * messageDeLaBasePourLocataire, elle garde l'interlocuteur déjà choisi (« gestionnaire » ou « bailleur »). Tout autre
 * message passe tel quel.
 */
export function reformulerRefusAnnonceDepart(message: string): string {
  return message.replace(
    /Votre demande est déjà transmise — votre (gestionnaire|bailleur) la confirmera à réception de votre lettre recommandée/,
    "Votre départ est déjà annoncé — votre $1 confirmera la date de fin de bail à réception de votre congé",
  );
}

/** Les trois modes en une incise, pour une phrase courte (« donnez-lui votre congé : … »). */
export const MODES_CONGE_EN_BREF =
  "lettre recommandée avec avis de réception, acte de commissaire de justice ou remise en main propre contre récépissé ou émargement";

/** La condition commune à ces cas (art. 15 I : « précise le motif invoqué et le justifie au moment de l'envoi de la
 * lettre de congé. A défaut, le délai de préavis applicable à ce congé est de trois mois »). */
export const CONDITION_PREAVIS_REDUIT =
  "Pour en bénéficier, précisez le motif dans votre lettre de congé et justifiez-le au moment de son envoi (joignez le justificatif) ; à défaut, le préavis est de 3 mois.";
