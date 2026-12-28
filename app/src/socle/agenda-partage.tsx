import "server-only";
import { createClient } from "@/lib/supabase/server";
import { DatesPartagees } from "@/domaines/09-rendez-vous/dates-partagees";

type Espace = { role: "artisan" } | { role: "proprietaire_direct" | "locataire"; orgId: string };

// La lecture utilise uniquement la session courante. L’artisan voit ses missions
// de toutes les organisations, les autres lectures sont limitées à l’espace ouvert.
// La page attend la lecture avant de construire son arbre de rendu.
export async function chargerAgendaPartage(props: Espace) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mes_dates_intervention", {
    p_espace: props.role,
    p_org: props.role === "artisan" ? null : props.orgId,
  });
  return <DatesPartagees dates={error ? null : data} />;
}
