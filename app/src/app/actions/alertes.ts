"use server";

import { sansJargon } from "@/lib/erreurs";
import { revalidatePath } from "next/cache";
import { verifierGerant } from "@/lib/ged-acces";
import { ASSIGNATION_TOUS } from "@/lib/alertes";
import { ROLES_RESPONSABLES } from "@/lib/ged";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { lireChoixRattachement, verifierRattachementRappel } from "@/lib/rattachements-rappels";

export type EtatAlerte = {
  erreur?: string;
  erreurRattachement?: string;
  succes?: string;
  // Saisie renvoyée en erreur pour que le formulaire la repose (recette 22/08)
  valeurs?: Record<string, string>;
};

// Une alerte se traite si elle est à moi ou à tout le monde ; le responsable
// garde la main sur toutes (sinon une alerte confiée à un absent est bloquée).
function peutAgir(
  alerte: { assignee_account_id: string | null; assigned_all: boolean },
  userId: string,
  role: string
) {
  return (
    alerte.assigned_all ||
    alerte.assignee_account_id === userId ||
    ROLES_RESPONSABLES.includes(role)
  );
}

// Audit des gestes du 30/11 (A-3) : une alerte ne se confie qu'à une personne qui gère cet espace. Le destinataire vient
// du formulaire : sans ce contrôle, un compte étranger à l'espace (ou un locataire) recevait une alerte qu'il ne verrait
// jamais. La liste est celle que l'écran propose (`org_membres_gerants` : adhésions actives de gestion), lisible par
// tout membre de gestion — un agent ne lit pas directement les adhésions de ses collègues.
async function refusDestinataire(
  supabase: Awaited<ReturnType<typeof verifierGerant>>["supabase"],
  orgId: string,
  destinataire: string
): Promise<string | null> {
  const { data, error } = await supabase.rpc("org_membres_gerants", { org: orgId });
  if (error) return "Impossible de lire les membres de votre espace. Réessayez dans un instant.";
  const membres = (data ?? []) as { account_id: string }[];
  return membres.some((m) => m.account_id === destinataire)
    ? null
    : "Cette personne ne fait pas partie de votre espace : choisissez un destinataire dans la liste.";
}

export async function creerAlerte(
  orgId: string,
  _etat: EtatAlerte,
  formData: FormData
): Promise<EtatAlerte> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || !role) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const titre = String(formData.get("titre") ?? "").trim();
  const criticite = String(formData.get("criticite") ?? "normale");
  const echeance = String(formData.get("echeance") ?? "");
  const assignee = String(formData.get("assignee") ?? "");
  const rattachement = formData.get("rattachement");

  if (!titre) return { erreur: "Le titre est obligatoire.", valeurs };
  if (!["informative", "normale", "critique"].includes(criticite)) {
    return { erreur: "Criticité invalide.", valeurs };
  }
  // Règle générale : une alerte est forcément assignée à au moins une personne
  if (!assignee) return { erreur: "Choisir à qui l’alerte est assignée.", valeurs };
  if (assignee === ASSIGNATION_TOUS && !ROLES_RESPONSABLES.includes(role)) {
    return {
      erreur: "Seul le responsable de l’agence peut assigner à tout le monde.",
      valeurs,
    };
  }
  if (assignee !== ASSIGNATION_TOUS) {
    const refus = await refusDestinataire(supabase, orgId, assignee);
    if (refus) return { erreur: refus, valeurs };
  }

  const cible = rattachement ? lireChoixRattachement(String(rattachement)) : null;
  if (rattachement) {
    if (!cible || role !== "proprietaire_direct") {
      return { erreurRattachement: "Choisissez un bien ou un lot de votre espace.", valeurs };
    }
    const controle = await verifierRattachementRappel(supabase, orgId, cible);
    if (!controle.accessible) {
      return {
        erreurRattachement: controle.erreur
          ? "Impossible de vérifier le bien ou le lot. Réessayez dans un instant."
          : "Ce bien ou ce lot n’est pas disponible dans votre espace.",
        valeurs,
      };
    }
  }

  const { error } = await supabase.from("alerts").insert({
    organization_id: orgId,
    type: "manuelle",
    titre,
    criticite,
    echeance: echeance || null,
    assignee_account_id: assignee === ASSIGNATION_TOUS ? null : assignee,
    assigned_all: assignee === ASSIGNATION_TOUS,
    ...(cible ? { details: { rattachement_rappel: cible } } : {}),
  });
  if (error) return { erreur: `Création impossible : ${sansJargon(error.message)}`, valeurs };

  revalidatePath(`/agence/${orgId}/alertes`);
  revalidatePath(`/agence/${orgId}/agenda`);
  return { succes: "Alerte créée." };
}

// Confier (escalade nominative, module 14) : l'alerte se DÉPLACE vers
// quelqu'un — ou vers tout le monde (responsable uniquement) — elle ne se
// duplique jamais ; l'historique des escalades est conservé.
export async function escaladerAlerte(
  orgId: string,
  alerteId: string,
  _etat: EtatAlerte,
  formData: FormData
): Promise<EtatAlerte> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || !role) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const vers = String(formData.get("vers") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  if (!vers) return { erreur: "Choisir à qui confier l’alerte.", valeurs };
  // Recette 13/08 : on ne confie jamais une alerte sans un mot — le
  // destinataire doit savoir pourquoi elle lui arrive.
  if (!message) return { erreur: "Le message au destinataire est obligatoire.", valeurs };
  if (vers === ASSIGNATION_TOUS && !ROLES_RESPONSABLES.includes(role)) {
    return {
      erreur: "Seul le responsable de l’agence peut assigner à tout le monde.",
      valeurs,
    };
  }

  const { data: alerte } = await supabase
    .from("alerts")
    .select("assignee_account_id, assigned_all, escalades, statut, criticite")
    .eq("id", alerteId)
    .eq("organization_id", orgId)
    .maybeSingle();
  // Une alerte informative ne s'escalade jamais (module 14)
  if (!alerte || alerte.statut !== "ouverte" || alerte.criticite === "informative") {
    return { erreur: "Cette alerte ne peut pas être confiée.", valeurs };
  }
  // Une alerte confiée à quelqu'un d'autre est intouchable (hors responsable)
  if (!peutAgir(alerte, user.id, role)) {
    return { erreur: "Cette alerte est confiée à quelqu’un d’autre.", valeurs };
  }
  // Audit des gestes du 30/11 (A-4) : confier à qui l'a déjà (second clic, formulaire renvoyé) ne déplace rien et
  // ajoutait une ligne « de X vers X » à l'historique des transmissions.
  if (vers === ASSIGNATION_TOUS ? alerte.assigned_all : !alerte.assigned_all && alerte.assignee_account_id === vers) {
    return {
      erreur: vers === ASSIGNATION_TOUS
        ? "Cette alerte est déjà confiée à tout le monde."
        : "Cette alerte est déjà confiée à cette personne.",
      valeurs,
    };
  }
  if (vers !== ASSIGNATION_TOUS) {
    const refus = await refusDestinataire(supabase, orgId, vers);
    if (refus) return { erreur: refus, valeurs };
  }

  const escalades = Array.isArray(alerte.escalades) ? alerte.escalades : [];
  escalades.push({
    de: alerte.assigned_all ? ASSIGNATION_TOUS : alerte.assignee_account_id,
    vers,
    par: user.id,
    le: new Date().toISOString(),
    message,
  });

  // L'écriture n'aboutit que si l'assignation n'a pas bougé depuis la lecture
  // (revue 13/08) : deux « Confier » simultanés écraseraient l'historique.
  let requete = supabase
    .from("alerts")
    .update({
      assignee_account_id: vers === ASSIGNATION_TOUS ? null : vers,
      assigned_all: vers === ASSIGNATION_TOUS,
      escalades,
    })
    .eq("id", alerteId)
    .eq("organization_id", orgId)
    .eq("statut", "ouverte")
    .eq("assigned_all", alerte.assigned_all);
  requete =
    alerte.assignee_account_id === null
      ? requete.is("assignee_account_id", null)
      : requete.eq("assignee_account_id", alerte.assignee_account_id);
  const { data: modifiees, error } = await requete.select("id");
  if (error) return { erreur: sansJargon(error.message), valeurs };
  if ((modifiees ?? []).length === 0) {
    revalidatePath(`/agence/${orgId}/alertes`);
    return {
      erreur: "L’alerte a changé entre-temps — la liste vient d’être rechargée, revérifiez.",
      valeurs,
    };
  }

  revalidatePath(`/agence/${orgId}/alertes`);
  revalidatePath(`/agence/${orgId}/agenda`);
  revalidatePath(`/agence/${orgId}`);
  return { succes: "Alerte confiée." };
}

// Marquer traitée (module 14) : on enregistre CE QUI a fermé l'alerte.
export async function fermerAlerte(
  orgId: string,
  alerteId: string,
  _etat: EtatAlerte,
  formData: FormData
): Promise<EtatAlerte> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || !role) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const action = String(formData.get("action_effectuee") ?? "").trim();
  if (!action) return { erreur: "Dire ce qui a été fait est obligatoire.", valeurs };

  const { data: alerte } = await supabase
    .from("alerts")
    .select("assignee_account_id, assigned_all, statut, type")
    .eq("id", alerteId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!alerte || alerte.statut !== "ouverte") {
    return { erreur: "Cette alerte n’est plus ouverte.", valeurs };
  }
  // Une alerte confiée à quelqu'un d'autre est grisée : on ne la ferme pas
  if (!peutAgir(alerte, user.id, role)) {
    return { erreur: "Cette alerte est confiée à quelqu’un d’autre.", valeurs };
  }

  const { data: ecrites, error } = await supabase
    .from("alerts")
    .update({
      statut: "fermee",
      closed_at: new Date().toISOString(),
      closed_by: user.id,
      closed_action: action,
    })
    .eq("id", alerteId)
    .eq("organization_id", orgId)
    .eq("statut", "ouverte")
    .select("id, statut");
  if (error) return { erreur: sansJargon(error.message), valeurs };
  // Audit des gestes du 30/11 (A-2) : on relit ce qui est RÉELLEMENT fermé. La base garde ouverte l'alerte d'une facture
  // d'artisan tant que la facture n'est ni validée ni refusée (déclencheur `garder_alerte_facture_ouverte`, qui rend
  // l'ancienne ligne sans erreur) : l'action répondait « Alerte traitée. » et l'alerte restait là.
  const fermee = ((ecrites ?? []) as { statut: string }[]).some((ligne) => ligne.statut === "fermee");
  if (!fermee) {
    revalidatePath(`/agence/${orgId}/alertes`);
    return {
      erreur: alerte.type === "facture_artisan_a_valider"
        ? "Cette alerte ne se ferme pas à la main : contrôlez la facture de l’artisan depuis le dossier de l’incident. La valider ou la refuser ferme l’alerte."
        : "L’alerte a changé entre-temps — la liste vient d’être rechargée, revérifiez.",
      valeurs,
    };
  }

  revalidatePath(`/agence/${orgId}/alertes`);
  revalidatePath(`/agence/${orgId}/agenda`);
  revalidatePath(`/agence/${orgId}`);
  return { succes: "Alerte traitée." };
}
