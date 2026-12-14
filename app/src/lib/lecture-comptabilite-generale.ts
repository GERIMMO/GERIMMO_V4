import type { SupabaseClient } from "@supabase/supabase-js";
import type { EcritureComptable, ExerciceComptable } from "@/lib/comptabilite-generale";
import { lireToutesLesPages, type LectureComplete } from "@/lib/lecture-complete";
import type { Retraitements } from "@/lib/etats-comptables";
import type { SortieComptable } from "@/lib/immobilisations-comptables";
import { lireAnnexesComptables } from "@/lib/annexes-comptables";
import { millesimeLiasse, type MillesimeLiasse } from "@/lib/millesimes-liasse";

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
  const millesime = millesimeLiasse(exercice.fin);
  if (!exercice.clos_le || !millesime || exercice.regime === "agence") return { disponible: false, erreur: false, valeur: null, millesime };
  const { data, error } = await db.from("compta_dossiers_fiscaux")
    .select("version,reintegrations,deductions,deficits_imputes,justification")
    .eq("organization_id", orgId).eq("exercice_id", exercice.id).order("version", { ascending: false }).limit(1).maybeSingle();
  return { disponible: true, erreur: Boolean(error), valeur: data as Retraitements | null, millesime };
}

export async function lireSortiesComptables(db: SupabaseClient, orgId: string, exerciceId: string): Promise<LectureComplete<SortieComptable>> {
  const resultat = await lireToutesLesPages<SortieComptable>((debut, fin) => db.from("compta_sorties_immobilisations")
    .select("ecriture_id,reference_actif,nature,compte,valeur_brute,amortissements,depreciation,prix_ht,tva", { count: "exact" })
    .eq("organization_id", orgId).eq("exercice_id", exerciceId).order("ecriture_id").range(debut, fin), s => s.ecriture_id);
  if (!resultat.lignes) return resultat;
  const lignes = resultat.lignes.map(s => ({
    ...s, valeur_brute: Number(s.valeur_brute), amortissements: Number(s.amortissements),
    depreciation: Number(s.depreciation), prix_ht: Number(s.prix_ht), tva: Number(s.tva),
  }));
  if (lignes.some(s => [s.valeur_brute, s.amortissements, s.depreciation, s.prix_ht, s.tva].some(n => !Number.isSafeInteger(n)))) {
    return { lignes: null, echec: { motif: "erreur", message: "Montant de sortie illisible." } };
  }
  return { lignes, echec: null };
}

export async function lireAnnexesSimplifiees(db: SupabaseClient, orgId: string, exerciceId: string, millesime: MillesimeLiasse) {
  const { data, error } = await db.from("compta_annexes_simplifiees").select("version,donnees")
    .eq("organization_id", orgId).eq("exercice_id", exerciceId).order("version", { ascending: false }).limit(1).maybeSingle();
  const annexes = data ? lireAnnexesComptables(data.donnees, millesime) : null;
  return { version: data?.version ?? 0, annexes, erreur: Boolean(error || (data && !annexes)), inaccessible: Boolean(error) };
}
