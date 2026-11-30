// RÉVISION DU LOYER REFUSÉE POUR UN LOGEMENT CLASSÉ F OU G — le message montré au bailleur (30/11/2026).
//
// La base refuse la révision annuelle de tout logement dont le dernier DPE est classé F ou G, quelle que soit la date du
// bail (écart connu : wiki « Bail », « Points à trancher », R01-A1 et R23-A1). Son message — « Révision interdite : logement
// classé DPE G (passoire thermique, depuis 2022) » — laissait croire à une interdiction de la loi dans tous les cas. Or la
// loi ne vise que les baux signés, renouvelés ou reconduits tacitement depuis le 24 août 2022 (1er juillet 2024 dans cinq
// territoires d'outre-mer) : loi Climat et résilience, art. 159 ; fiches service-public F1310 et F1311 lues les 24 et
// 29/11/2026. Réponse du juriste du 30/11/2026 (point 3) : un refus plus large que la loi doit être dit comme une limite du
// service. Le texte est complété ici, à la présentation, sans toucher à la fonction de base : le refus lui-même ne change pas.

const REFUS_BASE = /^Révision interdite : logement classé DPE ([FG])\b/;

/** Le message de refus de la base, complété de la condition de date de la loi et de la limite de Gerimmo ; tout autre message est rendu tel quel. */
export function expliquerRefusRevisionDpe(message: string): string {
  const classe = REFUS_BASE.exec(message)?.[1];
  if (!classe) return message;
  return `Révision refusée : le dernier DPE classe ce logement ${classe}. La loi interdit la révision quand le bail a été signé, renouvelé ou reconduit tacitement depuis le 24 août 2022 (1er juillet 2024 en Guadeloupe, en Guyane, en Martinique, à La Réunion et à Mayotte). Pour un bail plus ancien, ce refus est une limite de Gerimmo et non une interdiction de la loi : faites vérifier le bail avant toute révision.`;
}
