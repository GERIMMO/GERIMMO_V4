import type { SupabaseClient } from "@supabase/supabase-js";
import { alerteDansPerimetre, type PerimetreChoisi } from "./perimetre-detenteur";
import type { EcheanceAgenda } from "./echeances-agenda";
import { chargerCiblesRappels, lierRattachementRappel, rattachementDeRappel, valeurRattachement } from "./rattachements-rappels";

const PLAFOND_RAPPELS = 500;
export type LectureRappelsAgenda = { liste: EcheanceAgenda[]; erreur: boolean; erreurRattachements?: boolean };

/** Un rappel déjà créé dans « À faire » apparaît au jour de son échéance dans l'agenda. */
export async function chargerRappelsAgenda(
  supabase: SupabaseClient,
  orgId: string,
  utilisateurId: string,
  mois: { premier: string; suivant: string },
  base: string,
  aujourdhui: string,
  avecRattachements = false,
  /** Le détenteur choisi : un rappel rattaché à un autre bien se tait, un rappel libre reste. */
  perimetre: PerimetreChoisi | null = null,
): Promise<LectureRappelsAgenda> {
  const { data, error } = await supabase.from("alerts")
    .select("id, titre, echeance, details")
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
  const cibles = avecRattachements && data.some((ligne) => rattachementDeRappel(ligne.details))
    ? await chargerCiblesRappels(supabase, orgId, base)
    : [];
  const ciblesParChoix = new Map(cibles?.map((cible) => [valeurRattachement(cible), cible]));
  return {
    liste: data.filter(({ details }) => alerteDansPerimetre(details, perimetre)).map(({ id, titre, echeance, details }) => ({
      cle: `rappel-${id}`,
      jour: echeance,
      nature: "rappel",
      titre,
      detail: "Rappel manuel",
      etat: null,
      aFaire: echeance <= aujourdhui,
      href: `${base}/alertes?traiter=${id}`,
      ...(ciblesParChoix.size > 0 ? { rattachementRappel: lierRattachementRappel(details, ciblesParChoix) } : {}),
    })),
    erreur: false,
    ...(cibles === null ? { erreurRattachements: true } : {}),
  };
}
