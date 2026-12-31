"use server";

import { simulerVisite, voirVisites, type DemandeVisite } from "@/domaines/03-mise-en-location/visite";
import type { DemandeDepot } from "@/domaines/03-mise-en-location/dossier";
import type { Confirmation, ReferenceChoix } from "@/domaines/03-mise-en-location/choix";
import { exporterAnnonce, type ActionExport } from "@/domaines/03-mise-en-location/export";
import { recetteDisponible } from "./recette-exemples";
import { annonceFictive, apresVisite, comparaisonExemple, origineFictive,
  planningExemple, publierExemple, type EnvoiFictif } from "./exemple-location";

// Chaque fonction est appelable indépendamment de la page. Contrôler à
// nouveau la destination avant tout calcul. Aucune connexion à une base.
function verifierRecette() {
  if (!recetteDisponible()) throw new Error("Essai indisponible.");
}

export async function commencerLocation(reprendre = false) {
  verifierRecette();
  const { offre, agenda, personne, maintenant } = planningExemple([]);
  return { ...await publierExemple(reprendre === true), visites:voirVisites(offre,agenda,personne,maintenant) };
}

export async function exporterExemple(action: ActionExport) {
  verifierRecette();
  const { lecture } = annonceFictive();
  return exporterAnnonce(lecture.source.fiche,action,origineFictive,async () => lecture);
}

export async function essayerVisite(gestes: DemandeVisite[], demande: DemandeVisite) {
  verifierRecette();
  const { offre, agenda, personne, maintenant } = planningExemple(gestes);
  if (gestes.length >= 32) throw new Error("Recommencez l’essai.");
  return simulerVisite(offre,agenda,personne,demande,maintenant).retour;
}

export async function montrerDepot(gestes: DemandeVisite[]) {
  verifierRecette();
  return apresVisite(gestes).ouvrir();
}

export async function commencerDepot(gestes: DemandeVisite[], demande: DemandeDepot) {
  verifierRecette();
  return apresVisite(gestes).preparer(demande);
}

export async function comparerExemple(envoi: EnvoiFictif) {
  verifierRecette();
  return (await comparaisonExemple(envoi)).vue;
}

export async function ouvrirExemple(envoi: EnvoiFictif, reference: ReferenceChoix) {
  verifierRecette();
  return (await comparaisonExemple(envoi)).consulter(reference);
}

export async function retenirExemple(envoi: EnvoiFictif, demande: Confirmation) {
  verifierRecette();
  return (await comparaisonExemple(envoi)).retenir(demande);
}

export async function relireSuiviExemple(envoi: EnvoiFictif, numero: number, phase: "reprise" | "bail") {
  verifierRecette();
  return (await comparaisonExemple(envoi)).suivre(numero,phase);
}
