import type { SupabaseClient } from "@supabase/supabase-js";
import { CarteTachesProprietaire } from "@/components/carte-taches-proprietaire";
import { chargerVerificationsProprietaire } from "@/lib/lecture-verifications-proprietaire";
import { construireTachesAccueil } from "@/lib/taches-accueil-proprietaire";
import type { PerimetreChoisi } from "@/lib/perimetre-detenteur";
import styles from "./documents-proprietaire.module.css";

/** Les pièces que « À faire » réclame déjà : diagnostics, attestations d'assurance, documents périmés. */
const PIECES = new Set(["dpe", "erp", "assurance", "piece", "assurance_expiration"]);

/**
 * « Il vous manque » (maquette du 30/12/2026), à côté de la bibliothèque. Même lecture et mêmes mots que « À faire »,
 * une ligne par obligation. Rien à ajouter, ou lecture en échec : la colonne se tait, « À faire » porte déjà l'alerte.
 */
export async function ManquantsProprietaire({ supabase, orgId, userId, base, perimetre = null }: { supabase: SupabaseClient; orgId: string; userId: string; base: string; perimetre?: PerimetreChoisi | null }) {
  const { verifications } = await chargerVerificationsProprietaire(supabase, orgId, { userId, portefeuille: null, perimetre });
  const taches = construireTachesAccueil({ base, actions: verifications.actions, lots: [], lotsSansBail: [], preparation: [], diagnostics: [] })
    .filter(t => PIECES.has(t.type));
  if (taches.length === 0) return null;
  return <aside className={styles.manquants}>
    <CarteTachesProprietaire id="documents-manquants" titre="Il vous manque" taches={taches} base={base} indisponible={false} surAccueil seuil={1}
      prioritesPresentes limite={taches.length} lienToutes={false} compteur={false} />
  </aside>;
}
