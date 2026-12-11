"use server";

import { revalidatePath } from "next/cache";
import { verifierGerant } from "@/lib/ged-acces";
import { estUuid } from "@/lib/identifiants";
import { baseEspace, versRouteAgence } from "@/lib/racine-espace";
import { lireDateReleve, OPERATIONS_MAX_RELEVE } from "@/lib/releve-bancaire";
import { MOIS_BANCAIRE, MOTIFS_HORS_JOURNAL, moisSuivant, type MouvementRapproche } from "@/lib/rapprochement-bancaire";

type Demande = {
  mois: string;
  version: number;
  ouverture: number;
  cloture: number;
  mouvements: MouvementRapproche[];
  horsReleve: string[];
};

const montantValide = (valeur: unknown) => Number.isSafeInteger(valeur) && Math.abs(valeur as number) <= 999_999_999;

const ERREURS_CONNUES = new Set([
  "Accès refusé",
  "Choisissez un mois terminé",
  "Vérifiez les deux soldes",
  "Contrôle bancaire invalide",
  "Le relevé contient trop de lignes",
  "Vérifiez toutes les lignes du relevé",
  "Les opérations ne justifient pas le solde de fin",
  "Le journal a changé ou des écritures restent à vérifier",
  "Un montant lié ne correspond pas au relevé",
  "Un autre pointage a été enregistré. Rechargez la page",
]);

export async function confirmerRapprochement(orgId: string, demande: Demande): Promise<{ erreur: string } | { confirme: true }> {
  if (!estUuid(orgId)) return { erreur: "Accès refusé." };
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || role !== "proprietaire_direct") return { erreur: "Accès refusé." };
  if (!demande || typeof demande.mois !== "string" || !MOIS_BANCAIRE.test(demande.mois)
      || !Number.isSafeInteger(demande.version) || demande.version < 0 || demande.version >= 2_147_483_647
      || !montantValide(demande.ouverture) || !montantValide(demande.cloture)
      || !Array.isArray(demande.mouvements) || demande.mouvements.length > OPERATIONS_MAX_RELEVE
      || !Array.isArray(demande.horsReleve) || demande.horsReleve.length > 6000 || !demande.horsReleve.every(estUuid)) {
    return { erreur: "Vérifiez le mois, le relevé et les deux soldes." };
  }
  const borne = moisSuivant(demande.mois);
  if (demande.mouvements.some(m => !m || typeof m.jour !== "string" || lireDateReleve(m.jour) !== m.jour
      || m.jour < demande.mois || m.jour >= borne || !montantValide(m.centimes) || m.centimes === 0
      || !Array.isArray(m.ecritures) || m.ecritures.length > 60 || !m.ecritures.every(estUuid)
      || (m.motif !== null && !Object.hasOwn(MOTIFS_HORS_JOURNAL, m.motif)))) {
    return { erreur: "Vérifiez toutes les lignes du relevé." };
  }
  const { error } = await supabase.rpc("enregistrer_rapprochement_bancaire", {
    p_org: orgId,
    p_mois: demande.mois,
    p_version: demande.version,
    p_ouverture: demande.ouverture,
    p_cloture: demande.cloture,
    p_mouvements: demande.mouvements.map(({ jour, centimes, ecritures, motif }) => ({ jour, centimes, ecritures, motif })),
    p_hors_releve: demande.horsReleve,
  });
  if (error) {
    return { erreur: ERREURS_CONNUES.has(error.message) ? `${error.message}.` : "Le pointage n’a pas pu être enregistré. Réessayez." };
  }
  const espace = baseEspace(orgId, true);
  for (const base of [espace, versRouteAgence(espace)]) {
    revalidatePath(`${base}/comptabilite/rapprochement`);
    revalidatePath(`${base}/comptabilite/fiscal`);
  }
  return { confirme: true };
}
