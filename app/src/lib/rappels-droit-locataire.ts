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
 */
export const MOTIFS_PREAVIS_REDUIT: readonly string[] = [
  "logement situé en zone tendue",
  "obtention d'un premier emploi, mutation, perte d'emploi, ou nouvel emploi après une perte d'emploi",
  "état de santé, constaté par un certificat médical, qui justifie un changement de domicile",
  "ordonnance de protection à votre bénéfice, ou poursuites, procédure alternative aux poursuites ou condamnation (même non définitive) de votre conjoint, partenaire de PACS ou concubin pour des violences au sein du couple ou sur un enfant qui vit habituellement avec vous",
  "bénéficiaire du revenu de solidarité active (RSA) ou de l'allocation aux adultes handicapés (AAH)",
  "attribution d'un logement social",
];

/** La condition commune à ces cas (art. 15 I : « précise le motif invoqué et le justifie au moment de l'envoi de la
 * lettre de congé. A défaut, le délai de préavis applicable à ce congé est de trois mois »). */
export const CONDITION_PREAVIS_REDUIT =
  "Pour en bénéficier, précisez le motif dans votre lettre de congé et justifiez-le au moment de son envoi (joignez le justificatif) ; à défaut, le préavis est de 3 mois.";
