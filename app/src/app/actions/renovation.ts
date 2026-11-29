"use server";
// RÉNOVATION — vérifier un DPE auprès de l'ADEME (29/11/2026, décision du dirigeant). À la demande du propriétaire, le serveur
// transmet le seul numéro du DPE aux données ouvertes de l'ADEME (lib/renovation/ademe.ts), puis compare la réponse au DPE
// enregistré pour le logement choisi. Rien n'est enregistré ni modifié : la fiche du logement reste la seule saisie.

import { verifierAccesEspace } from "@/lib/espace";
import { estUuid } from "@/lib/identifiants";
import { aujourdhuiParis } from "@/lib/ged";
import { lireDpeAdeme, normaliserNumeroDpe, type DpeAdeme } from "@/lib/renovation/ademe";

export type ComparaisonDpe = {
  logementId: string;
  /** Classe et date d'établissement du DPE retenu par Gerimmo pour ce logement ; `null` : aucun DPE enregistré. */
  enregistre: { classe: string | null; etabliLe: string } | null;
  memeClasse: boolean | null;
  memeDate: boolean | null;
};

export type EtatVerificationDpe = {
  /** Ce qui a été saisi, rendu au formulaire : un envoi le vide, et une faute de frappe obligerait à tout retaper. */
  saisie?: { numero: string; logement: string };
  erreur?: string;
  /** Le numéro tel qu'il a été recherché. */
  numero?: string;
  resultat?: { dpe: DpeAdeme; remplacePar: string | null | undefined; valable: boolean | null; comparaison: ComparaisonDpe | null };
};

type DpeEnregistre = { id: string; classe_dpe: string | null; date_realisation: string; created_at: string };

export async function verifierDpeAdeme(orgId: string, _etat: EtatVerificationDpe, f: FormData): Promise<EtatVerificationDpe> {
  const { supabase, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || traverseeLectureSeule) return { erreur: "Accès refusé." };
  const logement = String(f.get("logement") ?? "");
  const saisie = { numero: String(f.get("numero") ?? "").slice(0, 20), logement: estUuid(logement) ? logement : "" };
  const numero = normaliserNumeroDpe(f.get("numero"));
  if (!numero) return { saisie, erreur: "Le numéro d’un DPE compte 13 caractères : quatre chiffres, une lettre, sept chiffres, une lettre (exemple : 2669E0081199X). Il figure en haut du rapport." };
  if (logement && !estUuid(logement)) return { saisie, erreur: "Logement inconnu : rechargez la page." };

  // Le DPE enregistré pour le logement choisi, lu AVANT l'appel extérieur : un logement d'un autre espace n'envoie rien.
  let enregistre: DpeEnregistre | null = null;
  if (logement) {
    const lot = await supabase.from("lots").select("id").eq("organization_id", orgId).eq("id", logement).maybeSingle();
    if (lot.error) return { saisie, erreur: "Le logement n’a pas pu être lu. Réessayez dans un instant." };
    if (!lot.data) return { saisie: { ...saisie, logement: "" }, erreur: "Logement inconnu : rechargez la page." };
    const dpe = await supabase.from("diagnostics").select("id,classe_dpe,date_realisation,created_at").eq("organization_id", orgId).eq("lot_id", logement).eq("type", "dpe").is("archived_at", null).limit(50);
    if (dpe.error) return { saisie, erreur: "Le DPE enregistré n’a pas pu être lu. Réessayez dans un instant." };
    // Même choix que le bail et le pilotage : le plus récent par date d'établissement.
    enregistre = ((dpe.data ?? []) as DpeEnregistre[]).sort((a, b) => b.date_realisation.localeCompare(a.date_realisation) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))[0] ?? null;
  }

  const lecture = await lireDpeAdeme(numero);
  if (lecture.etat === "indisponible") return { saisie, numero, erreur: "Le service de l’ADEME n’a pas répondu. Réessayez dans quelques minutes ; rien n’est modifié." };
  if (lecture.etat === "introuvable") return { saisie, numero, erreur: `Aucun DPE ne porte le numéro ${numero} dans les données de l’ADEME (DPE réalisés depuis juillet 2021). Vérifiez le numéro sur le rapport ; un DPE plus ancien n’y figure pas et n’est plus valable.` };
  const { dpe } = lecture;
  return {
    saisie: { ...saisie, numero },
    numero,
    resultat: {
      dpe, remplacePar: lecture.remplacePar,
      valable: dpe.finValidite ? aujourdhuiParis() <= dpe.finValidite : null,
      comparaison: logement ? {
        logementId: logement,
        enregistre: enregistre ? { classe: enregistre.classe_dpe, etabliLe: enregistre.date_realisation } : null,
        memeClasse: enregistre && dpe.classe ? enregistre.classe_dpe === dpe.classe : null,
        memeDate: enregistre && dpe.etabliLe ? enregistre.date_realisation.slice(0, 10) === dpe.etabliLe : null,
      } : null,
    },
  };
}
