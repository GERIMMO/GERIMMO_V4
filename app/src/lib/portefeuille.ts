import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Périmètre « mon portefeuille » (RM-18.1.3).
 *
 * Renvoie l'ensemble des lots sur lesquels l'appelant peut travailler, ou
 * `null` quand il voit tout (admin d'agence, propriétaire direct).
 *
 * LA LISTE VIENT DE LA BASE, ET C'EST LE CORRECTIF DU 12/09. Ce helper
 * recomposait la règle en TypeScript — les lots des mandats dont l'agent est
 * titulaire — pendant que la base en appliquait une autre. Deux écritures d'une
 * même règle finissent toujours par diverger, et elles avaient divergé : un
 * bien qu'un agent venait de créer était accepté par la base et masqué par
 * l'écran. `lots_de_mon_portefeuille` est désormais la seule source, ici comme
 * dans les politiques d'accès de la base (`lot_hors_portefeuille`,
 * `bien_hors_portefeuille`).
 *
 * La règle qu'elle applique (migration 20261116083200, audit du 10/12, ESP-18) :
 * le portefeuille d'un agent réunit les lots des mandats dont il est titulaire
 * et les lots qu'il a lui-même créés tant qu'aucun mandat actif ne les couvre —
 * sinon un agent ne pourrait jamais enregistrer un bien, puisqu'un bien tout
 * neuf n'est sous aucun mandat. Un lot sans mandat créé par un collègue n'en
 * fait PAS partie : il reste à son créateur et à l'administrateur.
 *
 * `_accountId` n'est plus lu : la base identifie l'appelant par sa session. Le
 * paramètre reste pour ne pas toucher aux appelants.
 */
export class PortefeuilleIndisponible extends Set<string> {}

export async function lotsDuPortefeuille(
  supabase: SupabaseClient,
  orgId: string,
  role: string,
  _accountId: string
): Promise<Set<string> | null> {
  if (role !== "agent") return null;
  const { data, error } = await supabase.rpc("lots_de_mon_portefeuille", { p_org: orgId });
  // Une lecture qui échoue ne doit PAS ouvrir le parc entier : on rend un
  // ensemble vide, l'écran affiche « aucun lot » et l'encart d'échec dit
  // pourquoi. L'inverse montrerait à un agent le portefeuille de ses collègues.
  if (error) return new PortefeuilleIndisponible();
  return new Set<string>(((data ?? []) as (string | { lots_de_mon_portefeuille: string })[]).map(
    (l) => (typeof l === "string" ? l : l.lots_de_mon_portefeuille)
  ));
}
