import type { SupabaseClient } from "@supabase/supabase-js";
import { aujourdhuiParis } from "@/lib/ged";
import { estReprisAuDecompte } from "@/lib/loyers-parc-mois";
import { lirePlansApurementEnCours } from "@/lib/rappels-loyers";
import { termeEnRetard } from "@/lib/terme-en-retard";
import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";

/**
 * Phase 3, lot 44 (reprise, C65) : « Loyers & charges » (agence) et les Finances du propriétaire invitaient à « Relancer
 * sur le bail » chaque terme non couvert, même d'un bail sous plan d'apurement en cours, où les relances sont suspendues et
 * où le bail refuse d'enregistrer une relance datée de l'activation ou après. Chaque terme non couvert porte donc l'état du
 * plan de son bail, lu comme le suivi des loyers (lirePlansApurementEnCours, sous la RLS de l'appelant). Les termes couverts
 * ne sont pas touchés ; lecture impossible : « illisible » pour tous les termes non couverts.
 *
 * Baux clôturés (30/11/2026) : un terme repris au décompte de départ n'est ni relancé ni encaissé d'ici — il ne porte
 * aucun geste, donc aucun état de plan n'est lu ni posé pour lui.
 */
export async function marquerPlansApurement(
  supabase: SupabaseClient,
  orgId: string,
  lignes: LigneQuittancement[]
): Promise<LigneQuittancement[]> {
  const nonCouvert = (l: LigneQuittancement) => !estReprisAuDecompte(l) && Number(l.montant_couvert) < Number(l.montant_du);
  const baux = lignes.filter(nonCouvert).map((l) => l.bail_id);
  if (!baux.length) return lignes;
  const { enCours, error } = await lirePlansApurementEnCours(supabase, orgId, baux);
  return lignes.map((l) =>
    nonCouvert(l)
      ? { ...l, plan_apurement: error ? "illisible" : enCours.has(l.bail_id) ? "en_cours" : "aucun" }
      : l
  );
}

/**
 * Pose `en_retard` sur les termes payés en partie dont l'échéance est passée. La fonction de base rend le statut
 * « partiel » dès qu'une part est couverte, sans l'échéance : avec une aide au logement versée au bailleur, la part
 * impayée du locataire n'était jamais proposée à la relance sur cet écran (audit de cohérence du 30/11/2026). Sans
 * lecture de l'échéance, rien n'est affirmé : le terme reste « partiel ». À poser là où les gestes du mois sont proposés,
 * avec `marquerPlansApurement`.
 */
export async function marquerRetards(supabase: SupabaseClient, lignes: LigneQuittancement[]): Promise<LigneQuittancement[]> {
  const partiels = lignes.filter((l) => l.statut === "partiel");
  if (!partiels.length) return lignes;
  const { data, error } = await supabase.from("appels_loyer").select("id, date_echeance").in("id", partiels.map((l) => l.appel_id));
  if (error) return lignes;
  const echeances = new Map(((data ?? []) as { id: string; date_echeance: string | null }[]).map((a) => [a.id, a.date_echeance]));
  const jour = aujourdhuiParis();
  return lignes.map((l) => (l.statut === "partiel" ? { ...l, en_retard: termeEnRetard({ ...l, date_echeance: echeances.get(l.appel_id) }, jour) } : l));
}

/** Vrai si l'un de ces baux est encore en cours (actif ou en préavis) ; `null` si la lecture échoue. Par groupes de 50. */
async function unBailEncoreEnCours(supabase: SupabaseClient, orgId: string, baux: string[]): Promise<boolean | null> {
  const liste = [...new Set(baux)];
  for (let i = 0; i < liste.length; i += 50) {
    const { data, error } = await supabase.from("baux").select("id")
      .eq("organization_id", orgId).in("id", liste.slice(i, i + 50)).in("etat", ["actif", "preavis"]).limit(1);
    if (error) return null;
    if ((data ?? []).length > 0) return true;
  }
  return false;
}

/**
 * Le quittancement du mois : les appels de loyer du mois courant, et à défaut
 * ceux du mois précédent (les premiers jours du mois, le cycle n'a parfois pas
 * encore tourné, et un écran vide ferait croire à un mois sans loyer).
 *
 * Partagé entre « Loyers & charges » (qui porte les gestes) et la comptabilité
 * (qui n'en montre plus que le résumé) — audit du 20/09.
 *
 * Baux clôturés (30/11/2026) : `quittancement_mois` rend désormais aussi les termes des baux clôturés. Le repli sur le
 * mois précédent garde son seul motif — un cycle qui n'a pas encore appelé les loyers des baux EN COURS : il ne joue que
 * si l'un des baux du mois précédent est encore actif ou en préavis. Sans cela, un espace dont tous les baux sont
 * clôturés afficherait tout le mois suivant le quittancement du mois d'avant à la place de « aucun appel ce mois-ci ».
 * Si cette vérification échoue, l'échec se dit (comme une lecture en échec), il ne se contourne pas.
 */
export async function chargerQuittancementDuMois(
  supabase: SupabaseClient,
  orgId: string,
  dansPortefeuille: (lotId: string | null | undefined) => boolean
): Promise<{ mois: string; lignes: LigneQuittancement[]; error: unknown }> {
  const lire = async (mois: string) => {
    const { data, error } = await supabase.rpc("quittancement_mois", {
      p_org: orgId,
      p_mois: `${mois}-01`,
    });
    return {
      lignes: ((data ?? []) as LigneQuittancement[]).filter((l) => dansPortefeuille(l.lot_id)),
      error,
    };
  };
  const moisCourant = aujourdhuiParis().slice(0, 7);
  const courant = await lire(moisCourant);
  if (courant.error || courant.lignes.length > 0) {
    return { mois: moisCourant, lignes: courant.lignes, error: courant.error };
  }
  const precedent = new Date(`${moisCourant}-01T00:00:00Z`);
  precedent.setUTCMonth(precedent.getUTCMonth() - 1);
  const moisPrecedent = precedent.toISOString().slice(0, 7);
  const veille = await lire(moisPrecedent);
  if (veille.error || veille.lignes.length === 0) return { mois: moisCourant, lignes: [], error: veille.error };
  const enCours = await unBailEncoreEnCours(supabase, orgId, veille.lignes.map((l) => l.bail_id));
  if (enCours === null) return { mois: moisCourant, lignes: [], error: new Error("États des baux du mois précédent illisibles") };
  return enCours ? { mois: moisPrecedent, lignes: veille.lignes, error: null } : { mois: moisCourant, lignes: [], error: null };
}
