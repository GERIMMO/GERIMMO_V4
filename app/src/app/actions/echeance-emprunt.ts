"use server";

import { revalidatePath } from "next/cache";
import { lireCleEnvoi } from "@/lib/cle-envoi";
import { verifierGerant } from "@/lib/ged-acces";
import { estUuid } from "@/lib/identifiants";
import { baseEspace, versRouteAgence } from "@/lib/racine-espace";
import { erreurDuChamp, lireMontant, lireMontantFacultatif, verifierDateDejaPassee } from "@/lib/saisie-montant";
import { sansJargon } from "@/lib/erreurs";

export async function ajouterEcheanceEmprunt(orgId: string, f: FormData): Promise<{ erreur: string } | { confirme: true }> {
  if (!estUuid(orgId)) return { erreur: "Accès refusé." };
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || role !== "proprietaire_direct") return { erreur: "Accès refusé." };
  const lot = f.get("lot");
  const document = f.get("document");
  if (!estUuid(lot) || !estUuid(document)) return { erreur: "Choisissez le logement et son justificatif." };
  const cle = lireCleEnvoi(f.get("cle_envoi"));
  if ("erreur" in cle) return cle;
  const jour = String(f.get("jour") ?? "").trim();
  const dateInvalide = verifierDateDejaPassee(jour, "La date du prélèvement");
  if (!jour || dateInvalide) return { erreur: dateInvalide ?? "Indiquez la date du prélèvement." };
  if (f.get("confirme") !== "oui") return { erreur: "Confirmez les montants du justificatif et l’affectation du prêt à la location nue." };
  const total = lireMontant(f.get("total"));
  const capital = lireMontantFacultatif(f.get("capital"));
  const interets = lireMontantFacultatif(f.get("interets"));
  const assurance = lireMontantFacultatif(f.get("assurance"));
  if ("erreur" in total) return { erreur: erreurDuChamp("Montant prélevé", total.erreur) };
  if ("erreur" in capital) return { erreur: erreurDuChamp("Capital", capital.erreur) };
  if ("erreur" in interets) return { erreur: erreurDuChamp("Intérêts", interets.erreur) };
  if ("erreur" in assurance) return { erreur: erreurDuChamp("Assurance", assurance.erreur) };
  const reference = String(f.get("reference") ?? "").trim();
  const centimes = (montant: number | null) => Math.round((montant ?? 0) * 100);
  const { error } = await supabase.rpc("enregistrer_echeance_emprunt", {
    p_org: orgId, p_id: cle.cle, p_lot: lot, p_document: document, p_jour: jour,
    p_total: centimes(total.montant), p_capital: centimes(capital.montant), p_interets: centimes(interets.montant),
    p_assurance: centimes(assurance.montant), p_assurance_deductible: f.get("assurance_deductible") === "oui",
    p_reference: reference,
  });
  if (error) return { erreur: sansJargon(error.message) };
  const espace = baseEspace(orgId, true);
  for (const base of [espace, versRouteAgence(espace)]) {
    revalidatePath(`${base}/comptabilite`, "layout");
    revalidatePath(`${base}/loyers`);
  }
  return { confirme: true };
}
