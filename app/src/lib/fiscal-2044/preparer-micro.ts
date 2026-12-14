import type { SupabaseClient } from "@supabase/supabase-js";
import { recapitulatifFiscal } from "@/lib/fiscal";
import { lireCadreFiscal } from "@/lib/lecture-profils-fiscaux";
import { dernierProfilFiscal } from "@/lib/profil-fiscal";
import { normaliserQualiteBailleur } from "@/lib/qualite-bailleur";
import { assemblerLivreFiscal, lireLivreFiscal, verifierProprietairesFiche } from "./donnees";
import { versEuros } from "./fiche";

// Brochure IR DGFiP 2026, revenus 2025, régime micro-foncier et case 4BE.
// Chaque nouveau millésime est à contrôler à partir de sa brochure et de ses exclusions.
const PLAFONDS_MICRO_CENTS: Readonly<Record<number, number>> = { 2025: 1_500_000 };

export async function preparerMicroFoncier(supabase: SupabaseClient, orgId: string, annee: number):
  Promise<{ erreur: string } | { montant: number } | null> {
  const cadre = await lireCadreFiscal(supabase, orgId, annee);
  const personne = cadre.detenteurs[0];
  if (cadre.erreur || cadre.detenteurs.length !== 1 || normaliserQualiteBailleur(personne?.qualite) !== "Personne physique") return null;
  const profil = dernierProfilFiscal(cadre.profils, personne.id, annee);
  if (profil?.imposition !== "ir" || profil.location_nue !== "micro") return null;

  const plafond = PLAFONDS_MICRO_CENTS[annee];
  if (!plafond) return { erreur: "Vérifiez le millésime micro-foncier avec la notice officielle de cette année." };
  if (profil.location_meublee !== "non_concerne") return { erreur: "Ce parcours guidé concerne la location nue seule. Vérifiez séparément le traitement du meublé." };
  const lecture = await lireLivreFiscal(supabase, orgId, annee, false);
  if (lecture.enEchec.length || lecture.tronquees.length) return { erreur: "Le livre fiscal n’a pas pu être lu intégralement." };
  const assemble = assemblerLivreFiscal(lecture, annee, null);
  const controle = await verifierProprietairesFiche(supabase, orgId, annee, assemble, new Set([personne.id]));
  if (controle) return { erreur: controle.erreur };
  const periodes = [...assemble.exercices.values()].flatMap(x => x.periodes);
  if (periodes.some(p => p.regime === "meuble" || (p.regime === "nu" && Number(p.quote_part) !== 100))) {
    return { erreur: "Le dossier micro-foncier guidé couvre la location nue en pleine propriété uniquement." };
  }
  const recap = recapitulatifFiscal(assemble.pieces, annee, {
    qualifications: assemble.qualifications, composantes: assemble.composantes, exercices: assemble.exercices,
    recettesSeules: true, exigerPerimetre: true,
  });
  if (recap.incomplet) return { erreur: "Vérifiez les périodes et qualifiez les encaissements dans le récapitulatif avant de reporter vos recettes." };
  if (!recap.nbRetenues) return { erreur: "Aucune recette qualifiée pour cette année. Vérifiez les données du portefeuille." };
  const montantCents = Math.round(recap.totalRecettes * 100);
  if (montantCents < 0 || montantCents > plafond) {
    return { erreur: "Les recettes du journal sortent du périmètre du micro-foncier. Vérifiez le régime fiscal pour cet exercice." };
  }
  return { montant: versEuros(montantCents) };
}
