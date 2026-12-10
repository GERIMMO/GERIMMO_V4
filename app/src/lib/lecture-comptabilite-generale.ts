import type { SupabaseClient } from "@supabase/supabase-js";
import type { EcritureComptable, ExerciceComptable } from "@/lib/comptabilite-generale";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import type { Retraitements } from "@/lib/etats-comptables";

export async function lireExerciceComptable(db: SupabaseClient, orgId: string, exerciceId: string) {
  const exercice = await db.from("compta_exercices")
    .select("id,person_id,siren,denomination,regime,debut,fin,demarrage,clos_le")
    .eq("organization_id", orgId).eq("id", exerciceId).maybeSingle();
  if (exercice.error) return { erreur: "Impossible de lire l’exercice." };
  if (!exercice.data) return null;
  const ecritures = await lireToutesLesPages<EcritureComptable>(
    (debut, fin) => db.from("compta_ecritures_validees").select(
      "id,numero,journal,jour,jour_piece,reference_piece,document_id,libelle,lignes,valide_le,contre_ecriture_de", { count: "exact" },
    ).eq("organization_id", orgId).eq("exercice_id", exerciceId).order("numero").order("id").range(debut, fin),
    e => e.id,
  );
  if (!ecritures.lignes) return { erreur: "Le journal complet n’a pas pu être lu." };
  return { exercice: exercice.data as ExerciceComptable, ecritures: ecritures.lignes };
}

export async function lireRetraitements(db: SupabaseClient, orgId: string, exercice: ExerciceComptable) {
  if (!exercice.clos_le || exercice.fin.slice(0, 4) !== "2025" || exercice.regime === "agence") return { disponible: false, erreur: false, valeur: null };
  const { data, error } = await db.from("compta_dossiers_fiscaux")
    .select("version,reintegrations,deductions,deficits_imputes,justification")
    .eq("organization_id", orgId).eq("exercice_id", exercice.id).order("version", { ascending: false }).limit(1).maybeSingle();
  return { disponible: true, erreur: Boolean(error), valeur: data as Retraitements | null };
}
