import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assemblerQuittanceDelivree, chargerQuittanceDocument, manquantsQuittance, motifQuittanceIncomplete, parties } from "@/lib/quittance-conforme";
import { adresseDeRetour, MESSAGE_SITE_NON_CONFIGURE } from "@/lib/site";
import type { Quittance } from "@/lib/quittance-email";

export const MESSAGE_QUITTANCE_MODIFIEE = "Le document ou le destinataire a changé. Vérifiez la liste avant de confirmer l’envoi.";

type LectureQuittance =
  | { erreur: string }
  | { envoyeLe: string }
  | { message: Quittance; email: string; nom: string; empreinte: string };

/** La préparation à blanc et l’envoi passent par les mêmes contrôles de bail, d’accord et de document. */
export async function preparerQuittancePourEnvoi(
  supabase: SupabaseClient, orgId: string, bailId: string, quittanceId: string, quittanceAttendue?: boolean, envoiGroupe = false,
): Promise<LectureQuittance> {
  // Les identifiants reçus peuvent être incohérents, même si les boutons
  // habituels transmettent le bon trio. La lecture respecte la RLS et lie
  // le document au bail dont on va chercher le destinataire.
  const { data: document, error: erreurDocument } = await supabase
    .from("quittances")
    .select("id,est_quittance,email_envoye_at")
    .eq("id", quittanceId)
    .eq("bail_id", bailId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (erreurDocument)
    return { erreur: "Impossible de vérifier le document à envoyer. Réessayez." };
  if (!document)
    return { erreur: "Ce document est introuvable ou inaccessible pour ce bail." };

  if (quittanceAttendue !== undefined && document.est_quittance !== quittanceAttendue)
    return { erreur: "Le document a changé. Vérifiez le solde du loyer." };
  if (document.email_envoye_at)
    return { envoyeLe: document.email_envoye_at as string };
  if (envoiGroupe && !document.est_quittance) {
    const { data: decompte, error } = await supabase.from("restitutions").select("id")
      .eq("organization_id", orgId).eq("bail_id", bailId).eq("statut", "finalise").limit(1).maybeSingle();
    if (error) return { erreur: "Le décompte de départ ne peut pas être vérifié." };
    if (decompte) return { erreur: "Ce reçu a été repris au décompte de départ." };
  }

  const { data: bail, error: erreurBail } = await supabase
    .from("baux")
    .select("locataire_principal")
    .eq("id", bailId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (erreurBail) return { erreur: "Le destinataire ne peut pas être vérifié. Réessayez." };
  if (!bail?.locataire_principal) return { erreur: "Le locataire n'a pas d'email renseigné." };
  const { data: loc, error: erreurLocataire } = await supabase.from("persons").select("email, nom, prenom")
    .eq("id", bail.locataire_principal).maybeSingle();
  if (erreurLocataire) return { erreur: "Le destinataire ne peut pas être vérifié. Réessayez." };
  if (!loc?.email) return { erreur: "Le locataire n'a pas d'email renseigné." };
  const accord = await supabase.rpc("quittance_envoi_autorise", { p_org: orgId, p_bail: bailId });
  if (accord.error) return { erreur: "L’accord du locataire pour l’envoi électronique ne peut pas être vérifié. Aucun envoi effectué." };
  if (accord.data !== true) return { erreur: "Le locataire n’a pas accepté les quittances électroniques. Il peut choisir ce mode dans ses documents ; en attendant, remettez-lui un exemplaire papier." };

  const { data, error: erreurDetail } = await supabase.rpc("quittance_detail", { p_quittance: quittanceId });
  if (erreurDetail)
    return { erreur: "Impossible de lire le document à envoyer. Réessayez." };
  const q = ((data ?? []) as {
    emetteur: string;
    periode: string;
    loyer_hc: number;
    charges: number;
    montant: number;
    est_quittance: boolean;
  }[])[0];
  if (!q) return { erreur: "Document de paiement introuvable." };

  // La même barrière que le PDF (audit du 27/09, [[Quittance conforme]]) :
  // le lien de l'e-mail ouvre le document conforme ; s'il lui manque
  // l'identité ou l'adresse de l'émetteur, on ne l'envoie pas — on dit quoi
  // compléter.
  const conforme = await chargerQuittanceDocument(supabase, quittanceId);
  if (!conforme) return { erreur: "Impossible de lire le document à envoyer. Réessayez." };
  if (quittanceAttendue !== undefined && (q.est_quittance !== quittanceAttendue || conforme.est_quittance !== quittanceAttendue || Number(q.montant) !== Number(conforme.montant)))
    return { erreur: "Le document a changé. Vérifiez le solde du loyer." };
  const manquants = manquantsQuittance(assemblerQuittanceDelivree(conforme));
  if (manquants.length > 0) return { erreur: motifQuittanceIncomplete(manquants, q.est_quittance) };

  // Audit du 30/09 (B4) : sans adresse configurée, le lien de la quittance
  // serait relatif — mort dans un e-mail. On ne l'envoie pas, on dit quoi
  // configurer.
  const origine = adresseDeRetour();
  if (!origine) return { erreur: MESSAGE_SITE_NON_CONFIGURE };
  // Le corps vit dans lib/quittance-email : la tâche planifiée envoie le même
  // document, et deux mises en forme pour une même quittance ne s'expliquent
  // pas au locataire qui la conserve.
  const message = {
    estQuittance: q.est_quittance,
    periode: q.periode,
    loyerHc: q.loyer_hc,
    charges: q.charges,
    montant: q.montant,
    // Chez un propriétaire direct, le bailleur signe : pas le nom du « parc ».
    emetteur: parties(conforme).emetteur ?? q.emetteur,
    prenom: loc.prenom,
    lien: `${origine}/quittance/${quittanceId}`,
  };
  const nom = [loc.prenom, loc.nom].filter(Boolean).join(" ");
  const empreinte = createHash("sha256")
    .update(JSON.stringify([bailId, quittanceId, bail.locataire_principal, loc.email, nom, message, conforme]))
    .digest("hex");
  return { message, email: loc.email, nom, empreinte };
}
