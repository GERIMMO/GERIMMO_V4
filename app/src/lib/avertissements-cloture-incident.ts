import type { SupabaseClient } from "@supabase/supabase-js";
import { TYPES_EVENEMENT_INCIDENT } from "@/lib/incidents";
import { mentionEcartChronologie } from "@/lib/rendez-vous-anticipe";

/**
 * Audit du 10/12 (INC-08) : clôturer un incident ne prévenait de rien. Le gérant pouvait clore un dossier dont la
 * facture de l'artisan attendait encore sa décision (ni validée ni refusée), ou dont l'artisan avait déclaré les
 * travaux faits avant le rendez-vous confirmé avec le locataire (décision D20, ART-21 : l'écart est écrit à la
 * chronologie, `details.avant_rendez_vous`). Rien ne change à la règle : la clôture reste possible, l'écran le DIT
 * avant le geste. Aucune donnée nouvelle : la facture se lit comme dans le bloc des factures du dossier
 * (factures-incident.tsx), l'écart comme dans la chronologie (`mentionEcartChronologie`).
 */

/** Une facture déposée par l'artisan sur une mission de l'incident, ni validée ni refusée. */
export type FactureEnAttente = { numero: string | null };

type EvenementLu = { type: string; details: Record<string, unknown> | null };

/** Les événements de la chronologie qui portent l'écart avec le rendez-vous (migration 20261014301000). */
const GESTES_AVANT_RENDEZ_VOUS = ["intervention_demarree", "compte_rendu", "facture_deposee"] as const;

export const AVERTISSEMENT_FACTURES_ILLISIBLES =
  "Les factures de l’artisan n’ont pas pu être vérifiées : consultez-les avant de clôturer.";

const numeroDe = (f: FactureEnAttente) => (f.numero?.trim() ? `n° ${f.numero.trim()}` : null);

/**
 * Les avertissements à montrer au-dessus du bouton de clôture, dans l'ordre : factures en attente, puis travaux
 * déclarés avant le rendez-vous. `facturesEnAttente` à null : la lecture a échoué (on le dit, sans rien affirmer) ;
 * `evenements` à null : la chronologie n'a pas pu être lue (elle se signale déjà en tête du dossier).
 */
export function avertissementsCloture({
  facturesEnAttente,
  evenements,
  formaterDateHeure,
}: {
  facturesEnAttente: FactureEnAttente[] | null;
  evenements: EvenementLu[] | null;
  formaterDateHeure: (iso: string) => string;
}): string[] {
  const avertissements: string[] = [];

  if (facturesEnAttente === null) {
    avertissements.push(AVERTISSEMENT_FACTURES_ILLISIBLES);
  } else if (facturesEnAttente.length === 1) {
    const numero = numeroDe(facturesEnAttente[0]);
    avertissements.push(
      `La facture${numero ? ` ${numero}` : ""} de l’artisan attend votre décision : elle n’est ni validée ni refusée.`
    );
  } else if (facturesEnAttente.length > 1) {
    const numeros = facturesEnAttente.map(numeroDe).filter((n): n is string => n !== null);
    avertissements.push(
      `${facturesEnAttente.length} factures de l’artisan attendent votre décision${numeros.length ? ` (${numeros.join(", ")})` : ""} : elles ne sont ni validées ni refusées.`
    );
  }

  const ecarts = (evenements ?? []).flatMap((e) => {
    if (!(GESTES_AVANT_RENDEZ_VOUS as readonly string[]).includes(e.type)) return [];
    const mention = mentionEcartChronologie(e.details, formaterDateHeure);
    if (!mention) return [];
    const libelle = TYPES_EVENEMENT_INCIDENT[e.type] ?? e.type;
    return [`${libelle.charAt(0).toLocaleLowerCase("fr-FR")}${libelle.slice(1)} ${mention}`];
  });
  const distincts = [...new Set(ecarts)];
  if (distincts.length > 0) {
    avertissements.push(
      `L’artisan a déclaré des travaux avant le rendez-vous confirmé avec le locataire (${distincts.join(" ; ")}) : vérifiez que le travail a bien été fait.`
    );
  }
  return avertissements;
}

/**
 * Les factures en attente de décision d'un incident : mêmes tables et mêmes filtres d'organisation que le bloc des
 * factures du dossier. Rend null si la lecture échoue (l'écran le dit, il n'affirme pas « aucune facture »).
 */
export async function lireFacturesEnAttente(
  supabase: SupabaseClient,
  orgId: string,
  incidentId: string
): Promise<FactureEnAttente[] | null> {
  try {
    const { data: missions, error } = await supabase
      .from("incident_interventions")
      .select("id")
      .eq("organization_id", orgId)
      .eq("incident_id", incidentId);
    if (error) return null;
    if (!missions?.length) return [];
    const { data: factures, error: erreurFactures } = await supabase
      .from("intervention_factures")
      .select("numero")
      .eq("organization_id", orgId)
      .in("intervention_id", (missions as { id: string }[]).map((m) => m.id))
      .is("validee_le", null)
      .is("refusee_le", null);
    if (erreurFactures) return null;
    return (factures ?? []) as FactureEnAttente[];
  } catch {
    return null;
  }
}
