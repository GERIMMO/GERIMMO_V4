import { MARQUE } from "./marque";
// LOYER D'UN LOGEMENT CLASSÉ F OU G — ce que Gerimmo dit quand il refuse une révision ou une hausse (30/11/2026).
//
// La base refuse la révision annuelle et la hausse du loyer de tout logement dont le dernier DPE est classé F ou G, quelle que
// soit la date du bail (écart connu : wiki « Bail », « Points à trancher », R01-A1 et R23-A1). Ses messages — « Révision
// interdite : logement classé DPE G (passoire thermique, depuis 2022) », « Hausse du loyer refusée […] Si votre situation relève
// d'une exception […] » — laissaient croire à une interdiction de la loi dans tous les cas. Or la loi ne vise que les baux
// signés, renouvelés ou reconduits tacitement depuis le 24 août 2022 (1er juillet 2024 dans cinq territoires d'outre-mer) :
// loi Climat et résilience, art. 159 ; fiches service-public F1310 et F1311 lues les 24 et 29/11/2026.
// Réponse du juriste du 30/11/2026 (point 3) : un refus plus large que la loi doit être dit comme une limite du service.
// Relecture indépendante du même jour : la date d'outre-mer partout où la métropole est citée ; « bail plus ancien » ne
// suffit pas (un bail de trois ans signé avant 2022 a normalement été reconduit depuis) ; ne pas laisser croire que la loi
// autorise la révision (les autres conditions restent à vérifier).
// Les textes sont complétés ici, à la présentation, sans toucher aux fonctions de base : les refus eux-mêmes ne changent pas.

/** La condition de date du gel, métropole et outre-mer, telle que les fiches officielles la donnent. */
export const CONDITION_GEL_DPE =
  "quand le bail a été signé, renouvelé ou reconduit tacitement depuis le 24 août 2022 (depuis le 1er juillet 2024 en Guadeloupe, en Guyane, en Martinique, à La Réunion et à Mayotte)";

/** Ce qu'il reste à faire vérifier, et par qui. */
export const VERIFICATION_BAIL_ANCIEN = "Faites vérifier par un professionnel du droit la date de son dernier renouvellement ou de sa dernière reconduction.";

/** Bail plus ancien, jamais renouvelé ni reconduit : le refus vient de Gerimmo. `objet` : « de la révision », « d'une hausse ». */
export const limiteGerimmoBailAncien = (objet: string) =>
  `Si le bail est plus ancien et n'a été ni renouvelé ni reconduit tacitement depuis, ce refus vient de ${MARQUE.nom}, pas du gel des loyers prévu par la loi ; les autres conditions ${objet} restent à vérifier. ${VERIFICATION_BAIL_ANCIEN}`;

const REFUS_REVISION = /^Révision interdite : logement classé DPE ([FG])\b/;
const REFUS_HAUSSE = /^Hausse du loyer refusée : le dernier diagnostic classe ce logement ([FG])\b/;

/** Le refus de la révision annuelle par la base, complété de la condition de date de la loi ; tout autre message est rendu tel quel. */
export function expliquerRefusRevisionDpe(message: string): string {
  const classe = REFUS_REVISION.exec(message)?.[1];
  if (!classe) return message;
  return `Révision refusée : le dernier DPE classe ce logement ${classe}. La loi interdit la révision ${CONDITION_GEL_DPE}. ${limiteGerimmoBailAncien("de la révision")}`;
}

/** Le refus d'une hausse par avenant, même traitement ; tout autre message est rendu tel quel. */
export function expliquerRefusHausseDpe(message: string): string {
  const classe = REFUS_HAUSSE.exec(message)?.[1];
  if (!classe) return message;
  return `Hausse du loyer refusée : le dernier DPE classe ce logement ${classe}. La loi interdit d'augmenter le loyer d'un logement classé F ou G ${CONDITION_GEL_DPE}. ${limiteGerimmoBailAncien("d'une hausse")}`;
}
