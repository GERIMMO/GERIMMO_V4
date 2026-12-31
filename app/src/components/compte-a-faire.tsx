import type { SupabaseClient } from "@supabase/supabase-js";
import { lireTotalAFaire } from "@/lib/compte-taches-proprietaire";

/**
 * Le nombre à côté de « À faire » (maquette validée le 30/12/2026), le même que l'en-tête de cette page. Il arrive après
 * le menu, sans le retarder. Rien à faire, ou lecture incomplète : pas de pastille.
 */
export async function CompteAFaire({ supabase, orgId, userId, base, aujourdHui }: {
  supabase: SupabaseClient; orgId: string; userId: string; base: string; aujourdHui: string;
}) {
  const total = await lireTotalAFaire(supabase, orgId, { userId, base, aujourdHui }).catch(() => null);
  if (!total) return null;
  return <><span className="coquille-badge" aria-hidden="true">{total > 99 ? "99+" : total}</span><span className="sr-only"> : {total} à traiter</span></>;
}
