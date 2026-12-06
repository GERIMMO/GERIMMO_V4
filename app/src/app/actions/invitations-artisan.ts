"use server";

import { revalidatePath } from "next/cache";
import { envoyerEmail } from "@/lib/email";
import { sansJargon } from "@/lib/erreurs";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { verifierGerant } from "@/lib/ged-acces";
import { estUuid } from "@/lib/identifiants";
import {
  ADRESSE_EMAIL,
  LONGUEUR_MAX_EMAIL,
  LONGUEUR_MAX_NOM_MEMO,
  cheminInvitationArtisan,
  lienInvitationArtisan,
  valableJusquAu,
} from "@/lib/invitations-artisan";
import { messageInvitationArtisan } from "@/lib/notifications";
import { adresseDuSite } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { METIERS_ARTISAN } from "@/app/agence/[orgId]/artisans/referentiel";
import { MARQUE } from "@/lib/marque";

// Les gestes de l'invitation d'un artisan (décision du dirigeant du 15/10/2026).
//
// Côté PROPRIÉTAIRE : inviter, renvoyer, annuler. Toutes les règles sont en base (migration 20261014840000) : seul le
// propriétaire de l'organisation invite, une invitation en attente par adresse, 30 envois par organisation et 3 par
// adresse sur une heure, comptés AVANT l'e-mail. Ici : la session, la mise en forme de la saisie, l'e-mail, et la trace
// de son envoi. L'e-mail part avec la marque Gerimmo (c'est Gerimmo qui validera l'artisan) ; sans clé d'envoi
// configurée, l'invitation reste enregistrée et l'écran le dit : on peut la renvoyer.
//
// Côté ARTISAN : accepter ou refuser. La base n'accepte que la session dont l'adresse CONFIRMÉE est celle de
// l'invitation, et ne rattache jamais un artisan sur liste noire.

export type EtatInvitationArtisan = { erreur?: string; succes?: string; valeurs?: Record<string, string> };

const REFUS_PROPRIETAIRE = "L’invitation d’un artisan est réservée au propriétaire de cet espace.";

type Preparee = { id: string; email: string; organisation: string; expire_le: string; envoi_precedent?: string | null };

/** Envoie l'e-mail d'une invitation préparée, note l'issue, et rend le message de l'écran. */
async function envoyerEtNoter(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  invitation: Preparee,
  succes: string,
  acteur: string
): Promise<EtatInvitationArtisan> {
  const cleInitiale = `invitation-artisan-${invitation.id}`;
  const cleEnvoi = invitation.envoi_precedent ? `${cleInitiale}-apres-${invitation.envoi_precedent}` : cleInitiale;
  const origine = adresseDuSite();
  const message = origine
    ? messageInvitationArtisan({
        organisation: invitation.organisation,
        lien: lienInvitationArtisan(origine, invitation.id, invitation.email),
        expireLe: invitation.expire_le,
      })
    : null;
  const envoi = message
    ? await envoyerEmail({ circuit:"app/actions/invitations-artisan", organisation:{db:supabase,id:orgId}, contexteMetier:{type:"invitation_artisan",id:invitation.id,acteur}, cleIdempotence:cleEnvoi, to: invitation.email, subject: message.sujet, html: message.html })
    : { erreur: "L’adresse du site n’est pas configurée. Contactez l’administrateur." };

  revalidatePath(`/agence/${orgId}/artisans`);
  if (envoi.erreur) {
    return {
      erreur: `Invitation à ${invitation.email} enregistrée. Envoi non confirmé : ${envoi.erreur} Consultez le suivi avant de recommencer.`,
    };
  }
  if ("finalisationEnAttente" in envoi && envoi.finalisationEnAttente) return {erreur:"E-mail accepté par le prestataire ; suivi en cours de finalisation. Ne le renvoyez pas."};
  return { succes };
}

export async function inviterArtisan(
  orgId: string,
  _etat: EtatInvitationArtisan,
  formData: FormData
): Promise<EtatInvitationArtisan> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || role !== "proprietaire_direct") return { erreur: REFUS_PROPRIETAIRE };

  const valeurs = valeursDuFormulaire(formData);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const nom = String(formData.get("nom") ?? "").trim();
  const metier = String(formData.get("metier") ?? "");
  if (!email) return { erreur: "Indiquez l’adresse e-mail de l’artisan.", valeurs };
  if (email.length > LONGUEUR_MAX_EMAIL || !ADRESSE_EMAIL.test(email)) {
    return { erreur: "Cette adresse e-mail n’est pas valide. Vérifiez-la.", valeurs };
  }
  if (nom.length > LONGUEUR_MAX_NOM_MEMO) {
    return { erreur: `Le nom pour mémoire compte ${LONGUEUR_MAX_NOM_MEMO} caractères au plus.`, valeurs };
  }
  if (metier && !Object.hasOwn(METIERS_ARTISAN, metier)) return { erreur: "Choisissez un métier de la liste.", valeurs };

  const { data, error } = await supabase.rpc("preparer_invitation_artisan", {
    p_org: orgId,
    p_email: email,
    p_nom: nom || null,
    p_metier: metier || null,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  const invitation = data as Preparee | null;
  if (!invitation?.id || !invitation.email) return { erreur: "L’invitation n’a pas pu être préparée. Réessayez.", valeurs };
  return envoyerEtNoter(
    supabase,
    orgId,
    invitation,
    `Invitation envoyée à ${invitation.email}, valable jusqu’au ${valableJusquAu(invitation.expire_le)} inclus. L’artisan crée son compte et inscrit son entreprise ; ${MARQUE.nom} vérifie son inscription avant que vous puissiez le solliciter.`,
    user.id
  );
}

export async function renvoyerInvitationArtisan(
  orgId: string,
  invitationId: string,
  _etat: EtatInvitationArtisan,
  formData: FormData
): Promise<EtatInvitationArtisan> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || role !== "proprietaire_direct" || !estUuid(invitationId)) return { erreur: REFUS_PROPRIETAIRE };
  const { data, error } = await supabase.rpc("preparer_renvoi_invitation_artisan", {
    p_org: orgId, p_id: invitationId, p_dernier_envoi: String(formData.get("dernier_envoi") ?? "") || null,
  });
  if (error) return { erreur: sansJargon(error.message) };
  if (data?.erreur) {
    revalidatePath(`/agence/${orgId}/artisans`);
    return { erreur: sansJargon(String(data.erreur)) };
  }
  const invitation = data as Preparee | null;
  if (!invitation?.id || !invitation.email) return { erreur: "L’invitation n’a pas pu être renvoyée. Réessayez." };
  return envoyerEtNoter(supabase, orgId, invitation, `Invitation traitée pour ${invitation.email}.`, user.id);
}

export async function annulerInvitationArtisan(
  orgId: string,
  invitationId: string,
  _etat: EtatInvitationArtisan,
  formData: FormData
): Promise<EtatInvitationArtisan> {
  const { supabase, user, role } = await verifierGerant(orgId);
  if (!user || role !== "proprietaire_direct" || !estUuid(invitationId)) return { erreur: REFUS_PROPRIETAIRE };
  const { error } = await supabase.rpc("annuler_invitation_artisan", { p_id: invitationId });
  revalidatePath(`/agence/${orgId}/artisans`);
  if (error) return { erreur: sansJargon(error.message) };
  // L'adresse ne sert qu'au message : il s'affiche hors de la ligne, qui change sous le bouton (relecture du 15/10).
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const qui = email.length <= LONGUEUR_MAX_EMAIL && ADRESSE_EMAIL.test(email) ? ` à ${email}` : "";
  return { succes: `Invitation${qui} annulée : l’artisan ne pourra plus l’accepter.` };
}

/**
 * Les gestes d'une ligne du carnet (renvoyer, annuler, inviter de nouveau) passent par cette seule action, dont l'état
 * vit au niveau de la liste « Mes artisans » (relecture du 15/10, accessibilité). Le geste change la ligne sous le
 * bouton — ses gestes disparaissent après une annulation, la nouvelle invitation remplace l'ancienne — : un message
 * tenu par la ligne disparaissait avec elle, sans être lu. Chaque geste garde ses propres contrôles.
 */
export async function agirSurInvitationArtisan(
  orgId: string,
  _etat: EtatInvitationArtisan,
  formData: FormData
): Promise<EtatInvitationArtisan> {
  const geste = formData.get("geste");
  const invitationId = String(formData.get("invitation") ?? "");
  if (geste === "renvoyer") return renvoyerInvitationArtisan(orgId, invitationId, {}, formData);
  if (geste === "annuler") return annulerInvitationArtisan(orgId, invitationId, {}, formData);
  if (geste === "reinviter") {
    const { erreur, succes } = await inviterArtisan(orgId, {}, formData);
    return { erreur, succes };
  }
  return { erreur: "Ce geste n’est pas reconnu. Rechargez la page, puis recommencez." };
}

export async function repondreInvitationArtisan(
  invitationId: string,
  _etat: EtatInvitationArtisan,
  formData: FormData
): Promise<EtatInvitationArtisan> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !estUuid(invitationId)) return { erreur: "Reconnectez-vous pour répondre à cette invitation." };
  const decision = formData.get("decision");
  if (decision !== "accepter" && decision !== "refuser") return { erreur: "Choisissez d’accepter ou de refuser l’invitation." };
  const { data, error } = await supabase.rpc("repondre_invitation_artisan", {
    p_id: invitationId,
    p_accepter: decision === "accepter",
  });
  revalidatePath(cheminInvitationArtisan(invitationId));
  if (error || data?.erreur) return { erreur: sansJargon(error?.message ?? String(data.erreur)) };
  if (data?.etat === "acceptee") return { succes: "Invitation acceptée : vous êtes dans son carnet d’artisans." };
  return { succes: "Invitation refusée. Rien n’a été partagé avec la personne qui vous a invité." };
}
