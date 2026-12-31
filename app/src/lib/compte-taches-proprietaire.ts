import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionDuJour } from "@/lib/actions-du-jour";
import { chargerPilotageProprietaire, type LotPilotage } from "@/lib/pilotage-proprietaire";
import { chargerTachesConsommations } from "@/lib/taches-consommations";
import { tacheDansPerimetre, type PerimetreChoisi } from "@/lib/perimetre-detenteur";
import { chargerVerificationsProprietaire } from "@/lib/lecture-verifications-proprietaire";
import { construireTachesAccueil, type TacheAccueil } from "@/lib/taches-accueil-proprietaire";

/**
 * Un seul chiffre de tâches pour le propriétaire (audit des écrans du 05/12/2026, P-20, point 5 du plan) : l'accueil
 * annonçait « 23 tâches dans vos logements » et « À faire » « 26 à traiter » sur le même compte. L'accueil comptait la
 * ligne des loyers pour 1 (huit échéances) et quatre tâches que « À faire » ne listait pas (location à préparer, avis
 * de taxe foncière) ; « À faire » comptait chaque échéance et chaque demande. Les deux écrans lisent maintenant ce
 * calcul, et « À faire » liste aussi ces autres tâches.
 */

type Pilotage = Awaited<ReturnType<typeof chargerPilotageProprietaire>>;

/** Les blocages de mise en location des trois premiers logements sans bail, comme sur l'accueil. */
export async function lirePreparationLocations(supabase: SupabaseClient, lotsSansBail: LotPilotage[]) {
  return Promise.all(lotsSansBail.slice(0, 3).map(async lot => {
    try {
      const { data, error } = await supabase.rpc("lot_blocages_location", { p_lot: lot.id });
      return { lot, blocages: error || !Array.isArray(data) ? null : data as string[] };
    } catch { return { lot, blocages: null }; }
  }));
}

/** La liste de l'accueil hors priorités et loyers : les actions courantes, puis ce que seul le parc ou les consommations disent. */
export function listerTachesAccueil({ base, actions, pilotage, consommations, preparation }: {
  base: string; actions: ActionDuJour[]; pilotage: Pilotage; consommations: TacheAccueil[];
  preparation: Awaited<ReturnType<typeof lirePreparationLocations>>;
}): TacheAccueil[] {
  const { patrimoine, diagnostics } = pilotage;
  const taches = construireTachesAccueil({ base, actions, lots: patrimoine?.lots ?? [], lotsSansBail: patrimoine?.lotsSansBail ?? [],
    lotsEnPreparation: patrimoine?.lotsEnPreparation ?? [], preparation, diagnostics: diagnostics ?? [] });
  if (pilotage.coordonneesACompleter) taches.unshift({
    cle: "coordonnees-courriers", type: "coordonnees", titre: "Compléter les coordonnées pour vos courriers",
    detail: null, contexte: null, lieu: null, echeance: null, href: `${base}/profil`, geste: "Compléter le profil", nature: "demande",
  });
  taches.push(...consommations);
  return taches;
}

/** Les tâches qui ne sont ni une action de « À faire » (location, rapport, alerte) ni un loyer. */
export function autresTaches(taches: TacheAccueil[], actions: ActionDuJour[]) {
  const cles = new Set(actions.map(a => a.cle));
  return taches.filter(t => !cles.has(t.cle));
}

/** Pour « À faire » : les mêmes lectures que l'accueil, lancées en même temps que celles de la page. */
export async function lireSourcesTachesProprietaire(supabase: SupabaseClient, orgId: string, base: string, aujourdHui: string, perimetre: PerimetreChoisi | null = null) {
  const [pilotage, consommationsLues] = await Promise.all([
    chargerPilotageProprietaire(supabase, orgId, aujourdHui, perimetre),
    chargerTachesConsommations(supabase, orgId, base, aujourdHui),
  ]);
  const consommations = { ...consommationsLues, taches: consommationsLues.taches.filter(t => tacheDansPerimetre(t, perimetre)) };
  const preparation = await lirePreparationLocations(supabase, pilotage.patrimoine?.lotsSansBail ?? []);
  return { pilotage, consommations, preparation };
}

/** …réduites aux autres tâches, une fois les actions de la page connues. */
export function autresTachesProprietaire(sources: Awaited<ReturnType<typeof lireSourcesTachesProprietaire>>, base: string, actions: ActionDuJour[]) {
  const { pilotage, consommations, preparation } = sources;
  const taches = listerTachesAccueil({ base, actions, pilotage, consommations: consommations.taches, preparation });
  return {
    /** Tout, actions comprises : « À faire » les réunit par obligation. */
    toutes: taches,
    autres: autresTaches(taches, actions),
    indisponible: consommations.indisponible || pilotage.patrimoine === null || pilotage.diagnostics === null,
  };
}

export type CompteTachesProprietaire = { total: number; loyers: number; locations: number; rapports: number; alertes: number; autres: number };

/** Le chiffre des deux écrans : chaque échéance due, chaque action (location, rapport, alerte), chaque autre tâche. */
export function compterTachesProprietaire(
  verifications: { actions: ActionDuJour[]; rappels: { totalEcheancesDues: number } },
  autres: TacheAccueil[],
): CompteTachesProprietaire {
  const { actions, rappels } = verifications;
  const locations = actions.filter(a => a.source === "bail").length;
  const rapports = actions.filter(a => a.source === "rapport").length;
  const loyers = rappels.totalEcheancesDues;
  return { total: loyers + actions.length + autres.length, loyers, locations, rapports, alertes: actions.length - locations - rapports, autres: autres.length };
}

/**
 * Le nombre à côté de « À faire » dans le menu : le total de cette page, tout le patrimoine réuni. `null` : une lecture
 * manque, et un chiffre partiel passerait pour le bon.
 */
export async function lireTotalAFaire(supabase: SupabaseClient, orgId: string, { userId, base, aujourdHui }: { userId: string; base: string; aujourdHui: string }): Promise<number | null> {
  const [{ verifications, lectureLoyers, erreurs }, sources] = await Promise.all([
    chargerVerificationsProprietaire(supabase, orgId, { userId, portefeuille: null }),
    lireSourcesTachesProprietaire(supabase, orgId, base, aujourdHui, null),
  ]);
  const { autres, indisponible } = autresTachesProprietaire(sources, base, verifications.actions);
  if (indisponible || lectureLoyers.error || Object.values(erreurs).some(Boolean)) return null;
  return compterTachesProprietaire(verifications, autres).total;
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

/** « 8 échéances de loyer · 12 sur les locations · 6 alertes · 4 autres tâches », dans l'ordre de la page ; les zéros se taisent. */
export function detaillerCompteTaches(compte: CompteTachesProprietaire) {
  const parties = [
    compte.loyers && pluriel(compte.loyers, "échéance de loyer", "échéances de loyer"),
    compte.locations && `${compte.locations} sur les locations`,
    compte.rapports && pluriel(compte.rapports, "rapport à valider", "rapports à valider"),
    compte.autres && pluriel(compte.autres, "autre tâche", "autres tâches"),
    compte.alertes && pluriel(compte.alertes, "alerte", "alertes"),
  ].filter(Boolean);
  // Audit visuel du 15/12 : une seule partie redit le total de l'en-tête (« 2 à traiter », puis « 2 autres tâches. ») —
  // le détail ne s'écrit que s'il partage le chiffre en plusieurs.
  return parties.length > 1 ? parties.join(" · ") : "";
}
