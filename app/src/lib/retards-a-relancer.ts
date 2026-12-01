import type { SupabaseClient } from "@supabase/supabase-js";
import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";
import { estReprisAuDecompte } from "@/lib/loyers-parc-mois";
import type { PlanApurementLigne } from "@/lib/paliers-reception-loyer";
import { lirePlansApurementEnCours } from "@/lib/rappels-loyers";
import { termeEnRetard } from "@/lib/terme-en-retard";

/**
 * RETARDS À RELANCER — audit « concurrent hostile » du 01/12/2026.
 *
 * Constat : sur « Loyers & charges » (agence), la tuile rouge du mois associait « 700 € restant dus » à « 1 locataire à
 * relancer », alors que le tableau classait ces 700 € « À échoir » (échéance pas encore passée) et que la dette à relancer
 * (400 € de novembre, déjà échus) n'apparaissait que plus bas, en « dette antérieure ». La tuile comptait comme « à
 * relancer » tout terme non couvert du mois, échu ou non.
 *
 * Désormais, seuls les termes échus et non couverts (`termeEnRetard`, la règle de la dette échue en base) sont « à
 * relancer », tous mois confondus, pour les baux du mois affiché. L'échéancier de chaque bail concerné est relu
 * (`etat_loyers_bail`, sous la garde d'appartenance et de portefeuille de la base) : la dette antérieure rendue par
 * `quittancement_mois` additionne tous les termes précédents, y compris, pour un bail payable à terme échu, un terme dont
 * l'échéance tombe dans le mois en cours et n'est pas encore passée.
 *
 * Ne sont pas relancés : un bail dont le décompte de départ est finalisé (« repris au décompte », 30/11/2026) ; et, comme
 * avant, un bail sous plan d'apurement en cours (relances suspendues) ou dont le plan n'a pas pu être lu.
 * Une lecture en échec est dite : jamais un « aucun retard » rassurant à sa place.
 */

/** Un terme échu et non couvert. Montants en centimes. */
export type TermeEchuImpaye = { appel_id: string; periode: string; date_echeance: string; reste: number };

export type RetardBail = {
  bail_id: string;
  locataire: string | null;
  lot_nom: string;
  /** Du plus ancien au plus récent. */
  termes: TermeEchuImpaye[];
  /** Somme des restes, en centimes. */
  reste: number;
  plan_apurement: PlanApurementLigne;
};

export type RetardsARelancer =
  | { erreur: true }
  | { erreur: false; baux: RetardBail[]; total: number };

/** Une ligne de `etat_loyers_bail`. */
type TermeBail = {
  appel_id: string;
  periode: string;
  date_echeance: string | null;
  montant_du: number | string;
  montant_couvert: number | string;
  statut: string;
};

const centimes = (montant: number | string) => Math.round(Number(montant) * 100);

/** Les termes échus et non couverts d'un échéancier, du plus ancien au plus récent. */
export function termesEchusImpayes(termes: readonly TermeBail[], aujourdhui: string): TermeEchuImpaye[] {
  return termes
    .filter((t) => termeEnRetard(t, aujourdhui))
    .map((t) => ({
      appel_id: t.appel_id,
      periode: String(t.periode).slice(0, 10),
      date_echeance: String(t.date_echeance ?? "").slice(0, 10),
      reste: centimes(t.montant_du) - centimes(t.montant_couvert),
    }))
    .filter((t) => t.reste > 0)
    .sort((a, b) => a.periode.localeCompare(b.periode) || a.appel_id.localeCompare(b.appel_id));
}

/**
 * Les baux du mois dont l'échéancier peut porter un retard : un terme du mois impayé ou payé en partie, ou une dette
 * antérieure. Un bail dont un terme du mois est repris au décompte de départ n'est pas relancé.
 */
export function bauxARelire(lignes: readonly LigneQuittancement[]): string[] {
  const repris = new Set(lignes.filter(estReprisAuDecompte).map((l) => l.bail_id));
  const baux = lignes
    .filter((l) => !repris.has(l.bail_id))
    .filter((l) => l.statut === "impaye" || l.statut === "partiel" || Number(l.dette_anterieure_reste ?? 0) > 0)
    .map((l) => l.bail_id);
  return [...new Set(baux)];
}

/** Lit les retards à relancer des baux du mois affiché. Lecture en échec : `{ erreur: true }`. */
export async function chargerRetardsARelancer(
  supabase: SupabaseClient,
  orgId: string,
  lignes: readonly LigneQuittancement[],
  aujourdhui: string,
): Promise<RetardsARelancer> {
  const candidats = bauxARelire(lignes);
  if (!candidats.length) return { erreur: false, baux: [], total: 0 };
  try {
    // Un décompte de départ finalisé reprend tout ce qui reste dû : même règle que `quittancement_mois`.
    const finalises = new Set<string>();
    for (let i = 0; i < candidats.length; i += 50) {
      const { data, error } = await supabase.from("restitutions").select("bail_id")
        .eq("organization_id", orgId).in("bail_id", candidats.slice(i, i + 50)).eq("statut", "finalise");
      if (error) return { erreur: true };
      for (const r of (data ?? []) as { bail_id: string }[]) finalises.add(r.bail_id);
    }
    const aLire = candidats.filter((b) => !finalises.has(b));
    const retards = new Map<string, TermeEchuImpaye[]>();
    // Par groupes de 10 lectures simultanées : un portefeuille chargé ne lance pas des centaines d'appels d'un coup.
    for (let i = 0; i < aLire.length; i += 10) {
      const lectures = await Promise.all(aLire.slice(i, i + 10).map(async (bail) => {
        const { data, error } = await supabase.rpc("etat_loyers_bail", { p_bail: bail });
        return { bail, data: (data ?? []) as TermeBail[], error };
      }));
      for (const { bail, data, error } of lectures) {
        if (error) return { erreur: true };
        const termes = termesEchusImpayes(data, aujourdhui);
        if (termes.length) retards.set(bail, termes);
      }
    }
    if (!retards.size) return { erreur: false, baux: [], total: 0 };
    // L'état du plan déjà posé sur les termes non couverts du mois (marquerPlansApurement) sert tel quel ; seuls les
    // baux dont le terme du mois est couvert (aide au logement fléchée sur ce mois) sont lus ici.
    const parBail = new Map(lignes.map((l) => [l.bail_id, l]));
    const planConnu = (bail: string) => parBail.get(bail)?.plan_apurement;
    const aLirePlans = [...retards.keys()].filter((b) => !planConnu(b));
    const plans = aLirePlans.length
      ? await lirePlansApurementEnCours(supabase, orgId, aLirePlans)
      : { enCours: new Set<string>(), error: null };
    const baux: RetardBail[] = [...retards].map(([bail, termes]) => ({
      bail_id: bail,
      locataire: parBail.get(bail)?.locataire ?? null,
      lot_nom: parBail.get(bail)?.lot_nom ?? "",
      termes,
      reste: termes.reduce((total, t) => total + t.reste, 0),
      plan_apurement: planConnu(bail) ?? (plans.error ? "illisible" : plans.enCours.has(bail) ? "en_cours" : "aucun"),
    }));
    // Le plus ancien retard d'abord.
    baux.sort((a, b) => a.termes[0].date_echeance.localeCompare(b.termes[0].date_echeance) || a.bail_id.localeCompare(b.bail_id));
    return { erreur: false, baux, total: baux.reduce((total, b) => total + b.reste, 0) };
  } catch {
    return { erreur: true };
  }
}

/**
 * Ce qui reste dû sur les termes du MOIS, ventilé : pas encore échu (« à échoir »), échu (déjà compté dans les retards),
 * repris au décompte de départ, ou d'échéance illisible (terme payé en partie dont l'échéance n'a pas pu être lue :
 * rien n'est affirmé). Montants en centimes.
 */
export function resteDuMois(lignes: readonly LigneQuittancement[]) {
  const reste = { aEchoir: 0, termesAEchoir: 0, echu: 0, repris: 0, aVerifier: 0 };
  for (const l of lignes) {
    const du = centimes(l.montant_du) - centimes(l.montant_couvert);
    if (!(du > 0) || l.statut === "non_du") continue;
    if (estReprisAuDecompte(l)) reste.repris += du;
    else if (l.statut === "impaye" || l.en_retard === true) reste.echu += du;
    else if (l.statut === "attendu" || (l.statut === "partiel" && l.en_retard === false)) {
      reste.aEchoir += du;
      reste.termesAEchoir += 1;
    } else reste.aVerifier += du;
  }
  return reste;
}
