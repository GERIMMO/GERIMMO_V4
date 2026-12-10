import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Audit du 10/12 (FIN-09) : un bail activé en cours de mois n'avait aucun appel de loyer avant le 1er du mois suivant.
 * `activer_bail_papier` et `activer_bail_signature_electronique` activent le bail sans rien appeler ; seul le cycle
 * mensuel du 1er (ou le bouton « Générer l'échéancier ») créait les appels. Le loyer du mois d'entrée n'existait donc
 * nulle part : ni avis d'échéance, ni quittance, ni impayé détectable pendant deux à quatre semaines.
 *
 * Maintenant, juste après une activation réussie, on appelle la MÊME fonction que le bouton (`generer_appels_loyer`,
 * garde de rôle puis `generer_appels_loyer_interne`). Elle ne crée que les mois absents (contrôle « n'existe pas » et
 * contrainte d'unicité bail + période) : le cycle du 1er, qui passe ensuite par le même générateur, ne crée aucun
 * doublon. Elle appelle les mois du premier mois suivi (entrée, ou date de bascule d'un bail repris) jusqu'au mois en
 * cours (jour de Paris), bornés à la fin du bail ; un bail dont l'entrée est dans un mois à venir n'a rien d'appelé ici.
 *
 * Un échec ne défait pas l'activation, qui a déjà eu lieu : il est écrit au journal du serveur et rendu à l'appelant
 * (une phrase à ajouter au message de succès), pour qu'il se voie à l'écran comme dans les tests. Le cycle du 1er
 * rattrape le mois manquant.
 */
export const APPELS_DIFFERES_APRES_ACTIVATION =
  "Le loyer du mois n’a pas pu être appelé tout de suite : il le sera au cycle du 1er du mois, ou dès maintenant avec « Générer l'échéancier » dans les loyers du bail.";

/** Appelle les loyers dus d'un bail qui vient d'être activé. Rend null si c'est fait, sinon la phrase à afficher. */
export async function appelerLoyersApresActivation(
  supabase: Pick<SupabaseClient, "rpc">,
  bailId: string
): Promise<string | null> {
  try {
    const { error } = await supabase.rpc("generer_appels_loyer", { p_bail: bailId });
    if (!error) return null;
    console.error("[activation du bail] appels de loyer non générés", error.message);
  } catch (e) {
    console.error("[activation du bail] appels de loyer non générés", e instanceof Error ? e.message : e);
  }
  return APPELS_DIFFERES_APRES_ACTIVATION;
}
