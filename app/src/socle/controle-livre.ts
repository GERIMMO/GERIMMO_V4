import "server-only";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { verifierAccesEspace } from "@/lib/espace";
import { controlerRepartitions, type Repartition } from "@/domaines/05-fiscalite/controle-fiscal";
import type { LigneJournal, Rapprochement } from "@/domaines/05-fiscalite/rapprochement";

export type LigneLivre = {
  organization_id: string; id: string; encaissement_id: string | null;
  bail_id: string | null; lot_id: string | null; categorie: string;
  sens: "recette" | "depense"; contre_ecriture_de: string | null;
  date_piece: string; date_imputation: string; centimes: string;
  hors_charges: string | null; charges: string | null; reste: string | null;
};

// Ne pas arrondir un écart ni remplacer une donnée absente par zéro.
function entier(brut: string | null) {
  return typeof brut === "string" && /^\d+(?:\.0+)?$/.test(brut) ? Number(brut) : NaN;
}

export function assemblerControles(organisationId: string, lignes: readonly LigneLivre[]) {
  const liens: Rapprochement[] = [];
  const corrections: LigneJournal[] = [];
  const parts: Repartition[] = [];
  for (const l of lignes) {
    if (l.organization_id !== organisationId) throw new Error("Accès refusé.");
    const commun = { organisationId, ecritureId: l.id, dateImputation: l.date_imputation, montantCentimes: entier(l.centimes) };
    if (l.contre_ecriture_de !== null) {
      corrections.push({ ...commun, encaissementId: l.encaissement_id, lotId: l.lot_id, bailId: l.bail_id,
        categorie: l.categorie, sens: l.sens, contreEcritureDe: l.contre_ecriture_de, datePiece: l.date_piece });
    } else {
      if (!l.encaissement_id || !l.bail_id || !l.lot_id || l.sens !== "recette" || l.categorie !== "loyer") {
        throw new Error("Pièce du livre à vérifier.");
      }
      liens.push({ ...commun, encaissementId: l.encaissement_id, lotId: l.lot_id, bailId: l.bail_id,
        datePaiement: l.date_piece });
    }
    if (l.hors_charges !== null || l.charges !== null || l.reste !== null) {
      parts.push({ organisationId, ecritureId: l.id, loyerHcCentimes: entier(l.hors_charges),
        chargesCentimes: entier(l.charges), nonVentileCentimes: entier(l.reste) });
    }
  }
  return controlerRepartitions(organisationId, liens, corrections, parts);
}

export async function lireControlesLivre(organisationId: string) {
  const { supabase, estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(organisationId);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule) throw new Error("Accès refusé.");
  const lecture = await lireToutEnReponse<LigneLivre>((debut, fin) =>
    supabase.from("fiscal_controles_livre").select("*", { count: "exact" })
      .eq("organization_id", organisationId).order("id").range(debut, fin), l => l.id);
  if (!lecture.data) throw new Error("Lecture du livre incomplète.");
  return assemblerControles(organisationId, lecture.data);
}
