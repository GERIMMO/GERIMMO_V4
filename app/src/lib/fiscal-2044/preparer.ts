import type { SupabaseClient } from "@supabase/supabase-js";
import { lireCadreFiscal } from "@/lib/lecture-profils-fiscaux";
import { phraseLimiteAtteinte } from "@/lib/lectures-fiscales";
import {
  assemblerLivreFiscal, lireColonnesImmeubles, lireLivreFiscal, lirePerimetreFiscal, verifierProprietairesFiche,
} from "./donnees";
import { calculerFiche2044, raisonFicheIndisponible } from "./fiche";
import { millesime2044 } from "./lignes";

/** Source commune du dossier à recopier et du PDF préparatoire. */
export async function preparerFiche2044(supabase: SupabaseClient, orgId: string, annee: number, entite?: string, foyer = false) {
  const refus = (erreur: string, status = 409, controles?: { alertes: string[]; piecesAQualifier: number }) =>
    ({ erreur, status, ...controles });
  const millesime = millesime2044(annee);
  if (!millesime) return refus("La fiche 2044 n’est pas disponible pour cette année.");
  const perimetre = await lirePerimetreFiscal(supabase, orgId, annee, undefined, entite);
  if (perimetre.entiteIntrouvable) return refus("Le propriétaire sélectionné n’a pas pu être vérifié.", 404);
  const cadre = await lireCadreFiscal(supabase, orgId, annee, perimetre.perimetre ?? undefined);
  if (cadre.erreur) return refus(cadre.erreur, 503);
  if (cadre.blocage2044) return refus(cadre.blocage2044);

  const lecture = await lireLivreFiscal(supabase, orgId, annee, Boolean(entite));
  if (lecture.enEchec.length) return refus(`Aucune fiche n’est produite : ${lecture.enEchec.join(", ")} n’ont pas pu être lus. Réessayez dans un instant.`, 503);
  if (lecture.tronquees.length) return refus(`Aucune fiche n’est produite : ${phraseLimiteAtteinte(lecture.tronquees)}.`, 503);
  const assemblage = assemblerLivreFiscal(lecture, annee, perimetre.perimetre, undefined, entite);
  if (assemblage.taxeFonciereARattacher) return refus("Un avis de taxe foncière du patrimoine reste à rattacher à un bien : la fiche se remplit immeuble par immeuble.");
  const { recap } = assemblage;
  const raison = raisonFicheIndisponible({ annee, anneeCouverte: true, entite, foyer, nbDetenteurs: cadre.detenteurs.length, recap });
  if (raison) return refus(raison, 409, { alertes: recap.alertes, piecesAQualifier: recap.ecrituresAQualifier.length });
  const personnes = new Set(entite ? [entite] : cadre.detenteurs.map(p => p.id));
  const controle = await verifierProprietairesFiche(supabase, orgId, annee, assemblage, personnes);
  if (controle) return refus(controle.erreur, controle.status);

  const lues = await lireColonnesImmeubles(supabase, orgId, annee, assemblage, lecture.lotsRows);
  if ("erreur" in lues) return refus(lues.erreur, lues.status);
  const fiche = calculerFiche2044(annee, lues.colonnes, recap.ventile);
  const noms = cadre.detenteurs.map(p => [p.prenom, p.nom].filter(Boolean).join(" "));
  const proprietaires = perimetre.entite?.nom ?? (foyer ? `foyer de ${noms.join(" et ")}` : noms.join(", "));
  return { fiche, millesime, proprietaires, recap, detenteurs: cadre.detenteurs };
}
