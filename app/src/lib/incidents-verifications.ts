import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionDuJour } from "@/lib/actions-du-jour";
import { estUuid } from "@/lib/identifiants";
import { lireToutEnReponse } from "@/lib/lecture-complete";

export type IncidentVerification = {
  id: string;
  etat: string;
  categorie: string;
  description: string | null;
  imputation: string | null;
  imputation_justification: string | null;
  imputation_contestation: string | null;
  declarant_person_id: string | null;
  /** Bail rattaché : son locataire voit la décision, même sans déclarant (FL-01). */
  bail_id: string | null;
  /** null signifie que les devis du dossier n’ont pas pu être vérifiés. */
  devisADecider: boolean | null;
};

/** Les mêmes devis déposés et encore valables alimentent « À traiter » et l’accueil. */
export function lireDevisADecider(supabase: SupabaseClient, orgId: string, jour: string, incidents?: string[]) {
  return lireToutEnReponse<{ id: string; incident_id: string }>((debut, fin) => {
    let requete = supabase.from("incident_devis").select("id,incident_id", { count: "exact" })
      .eq("organization_id", orgId).eq("statut", "depose").gte("valide_jusqu_au", jour);
    if (incidents) requete = requete.in("incident_id", incidents);
    return requete.order("id").range(debut, fin);
  }, devis => devis.id);
}

/** Relit l'état réel avant de proposer un geste depuis une alerte qui peut dater. */
export async function chargerIncidentsVerifications(
  supabase: SupabaseClient,
  orgId: string,
  actions: ActionDuJour[],
  jour: string,
): Promise<{ incidents: Map<string, IncidentVerification>; indisponible: boolean }> {
  const ids = [...new Set(actions.flatMap(action => {
    const id = action.source === "alerte" ? action.alerte.details?.incident_id : null;
    return estUuid(id) ? [id] : [];
  }))];
  const incidents = new Map<string, IncidentVerification>();
  if (!ids.length) return { incidents, indisponible: false };

  let devisIllisibles = false;
  try {
    // Une liste bornée évite une URL PostgREST trop longue et reste en dessous
    // du plafond de lignes de l'API, même pour un grand portefeuille.
    for (let debut = 0; debut < ids.length; debut += 100) {
      const lot = ids.slice(debut, debut + 100);
      const [{ data, error }, devis] = await Promise.all([
        supabase.from("incidents")
          .select("id,etat,categorie,description,imputation,imputation_justification,imputation_contestation,declarant_person_id,bail_id")
          .eq("organization_id", orgId).in("id", lot),
        lireDevisADecider(supabase, orgId, jour, lot),
      ]);
      if (error || !data) return { incidents: new Map(), indisponible: true };
      const attendus = new Set(lot);
      const incidentsAvecDevis = devis.data ? new Set(devis.data.map(d => d.incident_id)) : null;
      devisIllisibles ||= incidentsAvecDevis === null;
      for (const incident of data as Omit<IncidentVerification, "devisADecider">[]) {
        if (attendus.has(incident.id)) incidents.set(incident.id, {
          ...incident,
          devisADecider: incidentsAvecDevis?.has(incident.id) ?? null,
        });
      }
    }
  } catch {
    return { incidents: new Map(), indisponible: true };
  }
  // Un dossier supprimé ou devenu inaccessible ne fournit jamais un faux état
  // permettant une action ; l'écran conserve son lien de consultation.
  return { incidents, indisponible: devisIllisibles || incidents.size !== ids.length };
}
