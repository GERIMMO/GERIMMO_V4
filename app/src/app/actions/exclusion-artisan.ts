"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { estUuid } from "@/lib/identifiants";
import { adresseDuBanc } from "@/socle/interventions/banc";
import type { DecisionExclusion, ResultatExclusion } from "@/domaines/08-artisans/exclusion";

// La fiche et la commande restent limitées au banc. La base vérifie de nouveau
// le second facteur, la dernière décision affichée et les missions en cours.
export async function deciderExclusionArtisan(d: DecisionExclusion): Promise<ResultatExclusion> {
  if (!adresseDuBanc() || !d || d.confirme !== true || typeof d.exclure !== "boolean"
    || !estUuid(d.artisanId) || (d.precedente !== null && !estUuid(d.precedente))
    || typeof d.motif !== "string" || !d.motif.trim() || d.motif.trim().length > 1000) return "refusee";

  const client = await createClient();
  const droit = await client.rpc("is_super_admin");
  if (droit.error || droit.data !== true) return "refusee";
  const { error } = await client.rpc("decider_exclusion_artisan", {
    p_artisan: d.artisanId, p_exclure: d.exclure, p_motif: d.motif.trim(), p_precedente: d.precedente,
  });
  if (error) {
    // Ne jamais renvoyer le message de la base ni le motif au navigateur.
    if (/intervention.*en cours/i.test(error.message)) return "en_cours";
    if (/décision a changé|rechargez la fiche/i.test(error.message)) return "obsolete";
    if (error.code === "P0001" || error.code === "42501") return "refusee";
    return "incertaine";
  }
  revalidatePath(`/admin/clients/artisans/${d.artisanId}`);
  revalidatePath("/admin/couverture");
  return "enregistree";
}
