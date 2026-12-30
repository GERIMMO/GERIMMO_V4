import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import type { ActionDuJour } from "@/lib/actions-du-jour";
import { estUuid } from "@/lib/identifiants";
import { ETATS_A_QUALIFIER } from "@/lib/incidents";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { PortefeuilleIndisponible } from "@/lib/portefeuille";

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

const compterParLots = cache(async (
  supabase: SupabaseClient,
  orgId: string,
  lots: string | null,
  aQualifier: boolean,
): Promise<number | null> => {
  const compter = async (lotIds?: string[]) => {
    try {
      let requete = supabase.from("incidents").select("id", { count: "exact", head: true }).eq("organization_id", orgId);
      requete = aQualifier ? requete.in("etat", ETATS_A_QUALIFIER) : requete.neq("etat", "clos");
      if (lotIds) requete = requete.in("lot_id", lotIds);
      const { count, error } = await requete;
      return error ? null : count ?? null;
    } catch {
      return null;
    }
  };
  if (lots === null) return compter();
  // Les lots de chaque tranche sont disjoints et l'URL de filtrage reste courte.
  const ids = lots.split(",");
  let total = 0;
  for (let debut = 0; debut < ids.length; debut += 100) {
    const compte = await compter(ids.slice(debut, debut + 100));
    if (compte === null) return null;
    total += compte;
  }
  return total;
});

/** Un compte exact sans charger les dossiers. Le menu et l’accueil partagent le même périmètre mis en cache. */
export function compterIncidentsOuverts(
  supabase: SupabaseClient,
  orgId: string,
  portefeuille: ReadonlySet<string> | null,
  aQualifier = false,
) {
  if (portefeuille instanceof PortefeuilleIndisponible) return Promise.resolve(null);
  if (portefeuille?.size === 0) return Promise.resolve(0);
  return compterParLots(supabase, orgId, portefeuille ? [...portefeuille].sort().join(",") : null, aQualifier);
}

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
