// LA MARQUE, ÉCRITE À UN SEUL ENDROIT (passage de Gerimmo à Thira, 06/12/2026).
//
// Tout ce que voit l'utilisateur — écrans, e-mails, PDF, pages publiques, métadonnées, pages légales — lit le nom de
// la marque ici. Changer de nom revient à changer ces quelques lignes.
//
// Ce qui ne change PAS avec la marque, par décision du dirigeant (« seul ce que voit l'utilisateur change ») : le nom du
// dépôt, du projet Vercel, du projet Supabase, des tables, des variables d'environnement (GERIMMO_*), les codes
// techniques (formule « gerimmo », classes CSS, clés de stockage du navigateur) et le nom des fichiers d'images, que
// des e-mails déjà envoyés référencent.
//
// Les liens de l’application suivent l’adresse du déploiement (lib/site.ts). Les PDF impriment le domaine de marque.
// `domaine` définit l'adresse définitive de la marque. La configuration du site ne changera qu'à la bascule.
export const MARQUE = {
  /** Le nom, tel qu'on l'écrit dans une phrase. */
  nom: "Thira",
  /** Le nom en capitales, pour le logo et les intitulés en capitales. */
  nomCapitales: "THIRA",
  /** La devise, conservée à l'identique. */
  devise: "L’immobilier en confiance",
  /** Le domaine principal affiché (thirahome.com redirigera vers lui). */
  domaine: "thirahome.fr",
  /**
   * L'adresse de contact du public. Elle reste celle qui reçoit réellement le courrier tant que la boîte du nouveau
   * domaine n'existe pas : une adresse affichée qui ne reçoit rien ferait perdre des messages.
   */
  emailContact: "contact@gerimmo.app",
} as const;

/**
 * Un texte écrit par la base avant le passage à Thira, montré avec le nom actuel (audit du 10/12, ECR-04, ESP-07,
 * ECR-14). Les fonctions SQL antérieures au 06/12/2026 ont écrit « Gerimmo » dans des lignes déjà enregistrées (suivi
 * des demandes d'assistance, alertes, journaux) : on ne réécrit pas ces lignes, on corrige l'affichage. Seul le mot
 * « Gerimmo » avec sa majuscule est remplacé : une adresse (contact@gerimmo.app) ou un code technique reste intact.
 */
export function nomActuel(texte: string | null | undefined): string {
  return (texte ?? "").replace(/\bGerimmo\b/g, MARQUE.nom);
}
