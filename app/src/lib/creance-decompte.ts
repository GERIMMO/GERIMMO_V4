import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Audit du 10/12 (FIN-03) : après un décompte de sortie NÉGATIF (le locataire parti doit encore de l'argent), son
 * règlement ne pouvait plus être enregistré. La fiche du bail cachait la saisie d'encaissement dès le décompte finalisé,
 * et la créance restait affichée à son montant figé, même une fois payée.
 *
 * LA CRÉANCE. C'est `restitutions.solde` quand il est négatif, figé par `finaliser_decompte` :
 * dépôt − impayés + trop-perçu − retenues. Les impayés y entrent tels qu'ils ont été ARRÊTÉS, à
 * `restitutions.montants_arretes_le` (instantané de `montants_reels_bail`, qui retranche TOUS les encaissements du bail
 * présents à cet instant, quelle que soit leur date de paiement).
 *
 * CE QUI EN RESTE. La créance moins les encaissements du bail ENREGISTRÉS APRÈS cet arrêté (`encaissements.created_at`
 * postérieur à `montants_arretes_le`). C'est le seul calcul qui ne compte aucun versement deux fois ni n'en oublie :
 *  · un versement enregistré avant l'arrêté est déjà retranché des impayés du décompte ;
 *  · un versement enregistré après l'arrêté, même daté d'avant (chèque reçu la veille, saisi le lendemain), n'y est pas :
 *    il réduit ce qui reste dû. Compter par `date_paiement` à partir de `date_emission` l'oublierait, et compterait deux
 *    fois un versement du jour même déjà pris dans l'arrêté ;
 *  · un versement saisi entre l'arrêté et la finalisation, sans nouvel arrêté, n'est pas dans le solde : il le réduit
 *    aussi.
 * Le reste n'est jamais négatif, et jamais supérieur à la créance : un versement retiré après coup qui datait d'avant
 * l'arrêté ne la fait pas grossir (aucun décompte rectificatif n'existe ; RM-2.7.3).
 * Hors calcul, volontairement : les sommes reçues par un échéancier de charges après l'arrêté (elles ne sont pas des
 * encaissements de loyer).
 */
export type CreanceDecompte = {
  /** La créance arrêtée au décompte (euros, positive) ; 0 si le décompte ne laisse rien dû par le locataire. */
  creance: number;
  /** Les encaissements enregistrés depuis l'arrêté des montants. */
  recuDepuis: number;
  /** Ce que le locataire doit encore : créance − reçu depuis, jamais négatif. */
  reste: number;
};

type RestitutionLue = { statut?: unknown; solde?: number | string | null; montants_arretes_le?: string | null };
type EncaissementLu = { montant: number | string; created_at?: string | null };

const centimes = (v: number | string | null | undefined) => Math.round(Number(v ?? 0) * 100);

/** La créance d'un décompte finalisé et ce qu'il en reste ; null tant que le décompte n'est pas finalisé. */
export function creanceDecompte(
  restitution: RestitutionLue | null | undefined,
  encaissements: readonly EncaissementLu[]
): CreanceDecompte | null {
  if (restitution?.statut !== "finalise") return null;
  const creance = Math.max(0, -centimes(restitution.solde));
  const arrete = restitution.montants_arretes_le ? Date.parse(restitution.montants_arretes_le) : NaN;
  const recu = Number.isNaN(arrete)
    ? 0
    : encaissements
        .filter((e) => e.created_at && Date.parse(e.created_at) > arrete)
        .reduce((s, e) => s + centimes(e.montant), 0);
  return { creance: creance / 100, recuDepuis: recu / 100, reste: Math.max(0, creance - recu) / 100 };
}

export const ERREUR_LECTURE_DECOMPTE =
  "Le décompte de sortie de ce bail n’a pas pu être vérifié : rien n’est enregistré. Réessayez.";

/**
 * Lit, pour un encaissement, ce qui reste dû après le décompte de sortie du bail. `creance` à null : aucun décompte
 * finalisé, l'encaissement suit les règles habituelles.
 */
export async function lireCreanceDecompte(
  supabase: SupabaseClient,
  orgId: string,
  bailId: string
): Promise<{ creance: CreanceDecompte | null } | { erreur: string }> {
  const { data: restitution, error } = await supabase
    .from("restitutions")
    .select("statut, solde, montants_arretes_le")
    .eq("organization_id", orgId)
    .eq("bail_id", bailId)
    .maybeSingle();
  if (error) return { erreur: ERREUR_LECTURE_DECOMPTE };
  const lue = restitution as RestitutionLue | null;
  if (lue?.statut !== "finalise") return { creance: null };
  if (centimes(lue.solde) >= 0 || !lue.montants_arretes_le) return { creance: creanceDecompte(lue, []) };
  const { data: encaissements, error: erreurEncaissements } = await supabase
    .from("encaissements")
    .select("montant, created_at")
    .eq("organization_id", orgId)
    .eq("bail_id", bailId)
    .gte("created_at", lue.montants_arretes_le);
  if (erreurEncaissements) return { erreur: ERREUR_LECTURE_DECOMPTE };
  return { creance: creanceDecompte(lue, (encaissements ?? []) as EncaissementLu[]) };
}

/** Le refus d'un encaissement après le décompte de sortie, ou null s'il peut être enregistré. */
export function refusApresDecompte(montant: number, creance: CreanceDecompte, eur: (n: number) => string): string | null {
  if (creance.reste <= 0) {
    return creance.creance > 0
      ? `Le décompte de sortie de ce bail est finalisé et sa créance de ${eur(creance.creance)} est déjà réglée : aucun encaissement de plus ne s’enregistre ici.`
      : "Le décompte de sortie de ce bail est finalisé et ne laisse rien à régler par le locataire : aucun encaissement ne s’enregistre plus ici. Un versement reçu après coup se traite hors de l’application.";
  }
  if (centimes(montant) > centimes(creance.reste)) {
    return `Ce montant dépasse ce que le locataire doit encore après le décompte de sortie : ${eur(creance.reste)} au plus.`;
  }
  return null;
}
