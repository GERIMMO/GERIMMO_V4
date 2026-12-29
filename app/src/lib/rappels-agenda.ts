import type { SupabaseClient } from "@supabase/supabase-js";
import type { EcheanceAgenda } from "./echeances-agenda";

const PLAFOND_RAPPELS = 500;

/** Un rappel déjà créé dans « À faire » apparaît au jour de son échéance dans l'agenda. */
export async function chargerRappelsAgenda(
  supabase: SupabaseClient,
  orgId: string,
  utilisateurId: string,
  mois: { premier: string; suivant: string },
  base: string,
  aujourdhui: string,
): Promise<{ liste: EcheanceAgenda[]; erreur: boolean }> {
  const { data, error } = await supabase.from("alerts")
    .select("id, titre, echeance")
    .eq("organization_id", orgId)
    .eq("type", "manuelle")
    .eq("statut", "ouverte")
    .or(`assigned_all.eq.true,assignee_account_id.eq.${utilisateurId}`)
    .gte("echeance", mois.premier)
    .lt("echeance", mois.suivant)
    .order("echeance")
    .order("id")
    .limit(PLAFOND_RAPPELS + 1);
  if (error || !data || data.length > PLAFOND_RAPPELS) return { liste: [], erreur: true };
  return {
    liste: data.map(({ id, titre, echeance }) => ({
      cle: `rappel-${id}`,
      jour: echeance,
      nature: "rappel",
      titre,
      detail: "Rappel manuel",
      etat: null,
      aFaire: echeance <= aujourdhui,
      href: `${base}/alertes?traiter=${id}`,
    })),
    erreur: false,
  };
}
