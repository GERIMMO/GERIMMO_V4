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
// L'adresse en service vient de `NEXT_PUBLIC_SITE_URL` (lib/site.ts), pour les liens et les PDF.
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
