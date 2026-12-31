import type { SupabaseClient } from "@supabase/supabase-js";
import { deElide } from "@/lib/elision";
import { moisEnFrancais } from "@/lib/ged";
import { avecDetenteur, type PerimetreChoisi } from "@/lib/perimetre-detenteur";
import { compterQuittances, phraseQuittances } from "@/lib/quittances-du-mois";
import { chargerQuittancementDuMois } from "@/lib/quittancement-du-mois";
import styles from "./documents-proprietaire.module.css";

/**
 * « Quittances de décembre » (maquette du 30/12/2026). La quittance s'établit d'elle-même quand le loyer est reçu en
 * entier ; ici, son compte et le chemin vers l'écran du mois, où la liste se relit avant tout envoi.
 */
export async function QuittancesDuMois({ supabase, orgId, base, perimetre = null }: { supabase: SupabaseClient; orgId: string; base: string; perimetre?: PerimetreChoisi | null }) {
  const { mois, lignes, error } = await chargerQuittancementDuMois(supabase, orgId, lot => !perimetre || Boolean(lot && perimetre.lots.has(lot)));
  const compte = compterQuittances(lignes);
  if (error || compte.loyers === 0) return null;
  return <section className={styles.quittances} aria-labelledby="quittances-mois">
    <h2 id="quittances-mois">Quittances {deElide(moisEnFrancais(mois))}</h2>
    <p><strong>{phraseQuittances(compte)}</strong></p>
    <p>Une quittance n’est créée que si le loyer est reçu en entier{compte.attendus > 0 && ` : ${compte.attendus} loyer${compte.attendus > 1 ? "s" : ""} ${compte.attendus > 1 ? "ne le sont" : "ne l’est"} pas encore`}.</p>
    {/* Un lien ordinaire : à l'arrivée, GrilleLoyers ouvre la carte repliée du mois. */}
    <a href={`${avecDetenteur(`${base}/loyers`, perimetre)}#quittances-du-mois`} className="btn-secondaire">{compte.aEtablir > 0 ? "Établir les quittances" : compte.etablies > compte.envoyees ? "Relire et envoyer les quittances" : "Voir les loyers du mois"}</a>
  </section>;
}
