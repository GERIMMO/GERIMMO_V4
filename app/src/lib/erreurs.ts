import { MARQUE } from "./marque";
// Les règles métier sont défendues en base : leurs messages d'exception
// remontent tels quels à l'écran. Ils portent une référence interne au
// référentiel — utile dans les journaux, illisible pour un agent qui débute.
//
// On la retire à la présentation plutôt que dans les 13 fonctions SQL
// concernées : la trace reste en base et dans les logs, l'écran reste en
// français courant.
//
//   « Mois clôturé : imputez au mois ouvert… (RM-4.4.1) »
//   → « Mois clôturé : imputez au mois ouvert… »

//   « Un profil ne se publie qu'avec un SIRET vérifié (RM-A1.9) »
//   → « Un profil ne se publie qu'avec un SIRET vérifié »
//
// Audit des gestes du 30/11 (P-4) : la référence commence par un chiffre (« RM-4.4.1 ») OU par la lettre d'une annexe
// (« RM-A1.9 », « RM-A5.1 »). Le motif exigeait un chiffre : les références d'annexe passaient à l'écran.

const CODE_INTERNE = /\s*[([]RM-[0-9a-z][\w.\-/]*[)\]]\s*\.?/gi;

export function sansJargon(message: string | null | undefined): string {
  if (!message) return "Une erreur est survenue.";
  // On ne recolle que le point et la virgule : en français, le deux-points et
  // le point-virgule gardent leur espace insécable devant.
  // Les messages écrits par la base portent encore l'ancien nom de la marque (fonctions SQL antérieures au 06/12/2026,
  // que les migrations additives ne réécrivent pas) : l'utilisateur lit le nom actuel.
  const propre = message.replace(CODE_INTERNE, "").replace(/\s+([.,])/g, "$1").replace(/\bGerimmo\b/g, MARQUE.nom).trim();
  // Les messages renvoyés par la base, le stockage ou un service extérieur
  // peuvent contenir des noms de tables, du SQL, des adresses réseau ou des
  // références réservées au support. Ces détails restent dans les journaux ;
  // l'utilisateur reçoit une consigne utile et compréhensible.
  // Deux décisions simultanées sur le même dossier (interblocage 40P01, sérialisation 40001) : la base en annule une.
  // L'état reste cohérent ; l'utilisateur doit seulement relire l'état à jour.
  if (/deadlock detected|could not serialize access/i.test(propre)) {
    return "Une autre action vient d’être enregistrée en même temps : rechargez la page pour voir l’état à jour.";
  }
  if (
    // Audit des gestes du 30/11 (D5, C-6, C-13) : « invalid input syntax for type uuid: "" » et « null value in column… »
    // sont des refus de la base pour une valeur mal formée ou absente ; ils s'affichaient tels quels, en anglais.
    /(?:SQLSTATE|PostgREST|postgres|supabase|row-level security|RLS|violates|constraint|duplicate key|foreign key|invalid input syntax|null value in column|relation ["']|column ["']|schema cache|JWT|fetch failed|ECONN|ENOTFOUND|permission denied|statement timeout|\b5\d\d\b|\bPGRST\d+\b)/i.test(
      propre
    )
  ) {
    return `${MARQUE.nom} n’a pas pu terminer cette action. Réessayez dans un instant ; si le problème continue, signalez-le depuis Aide et retours.`;
  }
  if (/^[a-z0-9_./:-]+$/i.test(propre) || /[a-f0-9]{8}-[a-f0-9-]{27,}/i.test(propre)) {
    return `${MARQUE.nom} n’a pas pu terminer cette action. Réessayez dans un instant.`;
  }
  // Le message ne doit pas se terminer par une ponctuation orpheline
  return propre.replace(/\s*[—–-]\s*$/, "").trim() || "Une erreur est survenue.";
}
