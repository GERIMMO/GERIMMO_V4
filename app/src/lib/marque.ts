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
// L'ADRESSE DU SITE n'est pas ici : les liens et le pied de page des documents lisent `NEXT_PUBLIC_SITE_URL`
// (lib/site.ts), l'adresse qui fonctionne réellement. `domaine` est le domaine que la marque AFFICHE ; il ne devient
// l'adresse des liens qu'une fois branché et la variable du site changée (phase 6, sur accord du dirigeant).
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
