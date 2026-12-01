import type { InterlocuteurLocataire } from "@/lib/interlocuteur-locataire";
// Ligne du RPC mon_bail_locataire (v4 — migration espace_locataire_v10)
export type BailLocataire = {
  bail_id: string;
  type: string;
  etat: string;
  loyer_hc: number | null;
  charges: number | null;
  date_debut: string | null;
  date_fin: string | null;
  lot_nom: string;
  document_signe: string | null;
  charges_mode: string | null;
  jour_echeance: number | null;
  surface_m2: number | null;
  pieces: number | null;
  etage: string | null;
  meuble: boolean | null;
  adresse: string | null;
  ville: string | null;
  zone_tendue: boolean | null;
};

// Recette 03/10 : un locataire dont le bail est encore en brouillon (le
// gestionnaire n'a pas déposé le contrat signé) voyait partout « Signaler un
// problème », et la page de signalement le renvoyait à son gestionnaire. La
// base n'accepte une déclaration que sur un bail actif ou en préavis
// (RM-7.1) : c'est ici que les écrans le lisent, une fois pour tous.
export function signalementOuvert(baux: { etat: string }[] | null | undefined): boolean {
  return (baux ?? []).some((b) => b.etat === "actif" || b.etat === "preavis");
}

/**
 * Où en est le locataire dans cet espace : la lecture de l'accueil, partagée avec « Mes demandes » et « Signaler un
 * problème » (audit « concurrent hostile » du 01/12/2026 : « Mes demandes » disait à une personne partie que le
 * signalement s'ouvrirait « une fois le contrat signé déposé », comme pour un bail en préparation).
 *  - `peutSignaler` : adhésion active et bail actif ou en préavis où elle occupe le logement (mon_bail_locataire) ;
 *  - `historique` : elle a quitté le logement — départ d'une colocation qui continue (`departIndividuel`), adhésion
 *    désactivée à la clôture du bail, ou bail terminé ;
 *  - `enAttente` : adhésion active, aucun bail actif encore (dossier en préparation) — lectures abouties seulement.
 * Une lecture en échec n'affirme ni l'un ni l'autre.
 */
export function situationLocataire(lecture: {
  adhesionActive: boolean;
  baux: { etat: string }[] | null | undefined;
  erreurBaux?: unknown;
  depart: unknown;
  erreurDepart?: unknown;
}) {
  const bail = (lecture.baux ?? [])[0];
  const peutSignaler = lecture.adhesionActive && signalementOuvert(lecture.baux);
  const departIndividuel = lecture.depart === true;
  const historique = departIndividuel || !lecture.adhesionActive || (!lecture.erreurBaux && bail?.etat === "termine" && !peutSignaler);
  const enAttente = !lecture.erreurBaux && !lecture.erreurDepart && lecture.adhesionActive
    && (!bail || bail.etat === "brouillon") && !peutSignaler;
  return { peutSignaler, departIndividuel, historique, enAttente };
}

/**
 * Ce qui se lit à la place du bouton tant que le bail n'est pas actif. Lot 47 : le contrat signé est déposé par le
 * gestionnaire dans un espace d'agence, par le bailleur chez un propriétaire.
 */
export function noteSignalementFerme(interlocuteur: InterlocuteurLocataire): string {
  return `Le signalement s'ouvrira dès que votre bail sera actif, c'est-à-dire une fois le contrat signé déposé par votre ${interlocuteur}.`;
}

/** Ni bail actif lisible, ni départ affirmé (une lecture a échoué) : rien n'est promis. */
export function noteSignalementInverifiable(interlocuteur: InterlocuteurLocataire): string {
  return `Votre bail n’a pas pu être vérifié pour le moment : le signalement n’est pas proposé. Réessayez dans un instant, ou contactez votre ${interlocuteur}.`;
}
