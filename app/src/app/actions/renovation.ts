"use server";
// RÉNOVATION — vérifier un DPE auprès de l'ADEME (29/11/2026, décision du dirigeant). À la demande du propriétaire, le serveur
// transmet le seul numéro du DPE aux données ouvertes de l'ADEME (lib/renovation/ademe.ts), puis compare la réponse au DPE
// enregistré pour le logement choisi. Le diagnostic retrouvé n'est ni enregistré ni recopié : la fiche du logement reste la seule
// saisie. Seul un compteur d'usage par compte, gardé sous forme d'empreinte (une heure glissante, effacé après un jour), borne le
// nombre de vérifications.

import { verifierAccesEspace } from "@/lib/espace";
import { clientDeService } from "@/lib/supabase/service";
import { estUuid } from "@/lib/identifiants";
import { aujourdhuiParis } from "@/lib/ged";
import { LIMITE_VERIFICATIONS_DPE_PAR_HEURE, lireDpeAdeme, normaliserNumeroDpe, type DpeAdeme } from "@/lib/renovation/ademe";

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
  resultat?: {
    dpe: DpeAdeme;
    /** Le numéro demandé, quand l'ADEME ne le publie plus et que `dpe` est le DPE qui le remplace ; `null` sinon. */
    ancienNumero: string | null;
    remplacePar: string | null | undefined; valable: boolean | null; comparaison: ComparaisonDpe | null;
    /** Jour de la dernière mise à jour des données de l'ADEME (AAAA-MM-JJ), `null` si le service ne le dit pas. */
    donneesAu: string | null;
  };
};

const INDISPONIBLE = "La vérification n’est pas disponible pour l’instant. Réessayez dans quelques minutes ; rien n’est modifié.";
const jourFr = (iso: string) => iso.split("-").reverse().join("/");

type DpeEnregistre = { id: string; classe_dpe: string | null; date_realisation: string; created_at: string };

export async function verifierDpeAdeme(orgId: string, _etat: EtatVerificationDpe, f: FormData): Promise<EtatVerificationDpe> {
  const { supabase, user, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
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

  const service = clientDeService();
  if (!service) return { saisie, numero, erreur: INDISPONIBLE };
  const limite = await service.rpc("autoriser_lien_mot_de_passe_cle", { p_cle: `verification-dpe-ademe:compte:${user.id}`, p_max: LIMITE_VERIFICATIONS_DPE_PAR_HEURE });
  if (limite.error) return { saisie, numero, erreur: INDISPONIBLE };
  if (limite.data !== true) return { saisie, numero, erreur: `Vous avez atteint ${LIMITE_VERIFICATIONS_DPE_PAR_HEURE} vérifications en une heure. Réessayez plus tard ; rien n’est modifié.` };

  const lecture = await lireDpeAdeme(numero);
  if (lecture.etat === "indisponible") return { saisie, numero, erreur: "Le service de l’ADEME n’a pas répondu. Réessayez dans quelques minutes ; rien n’est modifié." };
  if (lecture.etat === "introuvable") return {
    saisie, numero,
    erreur: `Aucun DPE ne porte le numéro ${numero} dans les données publiées par l’ADEME${lecture.donneesAu ? `, mises à jour le ${jourFr(lecture.donneesAu)}` : ""}. Vérifiez le numéro sur le rapport. Un DPE établi ces derniers jours peut ne pas être encore publié (mise à jour chaque semaine) ; un DPE d’avant juillet 2021 n’y figure pas et n’est plus valable.`,
  };
  // Remplacé : l'ADEME ne publie plus le numéro demandé ; le résultat est le DPE qui déclare le remplacer.
  const dpe = lecture.etat === "remplace" ? lecture.par : lecture.dpe;
  // Sans classe enregistrée, rien à comparer : l'écran le dit au lieu d'annoncer une différence (relecture du 29/11).
  const classeEnregistree = enregistre?.classe_dpe || null;
  return {
    saisie: { ...saisie, numero },
    numero,
    resultat: {
      dpe,
      ancienNumero: lecture.etat === "remplace" ? numero : null,
      remplacePar: lecture.etat === "remplace" ? null : lecture.remplacePar,
      valable: dpe.finValidite ? aujourdhuiParis() <= dpe.finValidite : null,
      comparaison: logement ? {
        logementId: logement,
        enregistre: enregistre ? { classe: classeEnregistree, etabliLe: enregistre.date_realisation } : null,
        memeClasse: classeEnregistree && dpe.classe ? classeEnregistree === dpe.classe : null,
        memeDate: enregistre && dpe.etabliLe ? enregistre.date_realisation.slice(0, 10) === dpe.etabliLe : null,
      } : null,
      donneesAu: lecture.donneesAu,
    },
  };
}
