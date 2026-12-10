import type { SupabaseClient } from "@supabase/supabase-js";
import { assemblerLivreFiscal, lireColonnesImmeubles, lireLivreFiscal, lirePerimetreFiscal } from "@/lib/fiscal-2044/donnees";
import { lireCadreFiscal } from "@/lib/lecture-profils-fiscaux";
import { ANNEE_2072_C, reprendreFoncier2072C } from "./complete";
import { calculerFicheSci } from "./fiche";

export async function lireSociete2072C(db: SupabaseClient, orgId: string, entite: string) {
  const perimetre = await lirePerimetreFiscal(db, orgId, ANNEE_2072_C, undefined, entite);
  if (perimetre.entiteIntrouvable || !perimetre.entite || !perimetre.perimetre) return null;
  const cadre = await lireCadreFiscal(db, orgId, ANNEE_2072_C, perimetre.perimetre);
  if (cadre.erreur || cadre.sciIr?.id !== entite) return null;
  return { nom: perimetre.entite.nom, lots: perimetre.perimetre };
}

export async function proposerFoncier2072C(db: SupabaseClient, orgId: string, entite: string, lots: Set<string>) {
  const livre = await lireLivreFiscal(db, orgId, ANNEE_2072_C, true);
  if (livre.enEchec.length || livre.tronquees.length) return null;
  const preparation = assemblerLivreFiscal(livre, ANNEE_2072_C, lots, undefined, entite);
  if (preparation.taxeFonciereARattacher || preparation.recap.incomplet || preparation.recap.meuble.nbEcritures || preparation.recap.ventile) return null;
  const colonnes = await lireColonnesImmeubles(db, orgId, ANNEE_2072_C, preparation, livre.lotsRows);
  if ("erreur" in colonnes || colonnes.colonnes.length > 30 || colonnes.colonnes.some(c => c.indivision)) return null;
  return reprendreFoncier2072C(calculerFicheSci(ANNEE_2072_C, colonnes.colonnes, false, []));
}
