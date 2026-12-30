"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sansJargon } from "@/lib/erreurs";
import { envoyerMotifsDecisionArtisan, phraseEnvoiMotifs } from "@/lib/decision-artisan-email";
import { MARQUE } from "@/lib/marque";
import { verifierSiretDansLeRegistre } from "@/domaines/08-artisans/registre-siret";
import { clientDeService } from "@/lib/supabase/service";

export type EtatDecisionArtisan = { erreur?: string; succes?: string };

export async function traiterInscriptionArtisan(
  artisanId: string,
  _etat: EtatDecisionArtisan,
  formData: FormData
): Promise<EtatDecisionArtisan> {
  const supabase = await createClient();
  const { data: autorise, error: erreurAcces } = await supabase.rpc("is_super_admin");
  if (erreurAcces || autorise !== true) return { erreur: `Accès réservé à la supervision ${MARQUE.nom}.` };

  const operation = String(formData.get("operation") ?? "");
  if (!["verifier_siret", "reexaminer_siret", "validation", "refus", "remise_en_attente", "suspension"].includes(operation)) {
    return { erreur: "Choisissez une décision proposée sur cet écran." };
  }
  const { data: artisan, error: erreurArtisan } = await supabase.from("artisans")
    .select("id, statut_plateforme, siret, siret_etat, siret_registre_verifie_le").eq("id", artisanId).maybeSingle();
  if (erreurArtisan) return { erreur: "Impossible de relire cette inscription. Réessayez." };
  if (!artisan) return { erreur: "Inscription introuvable." };
  const attendu = operation === "remise_en_attente" ? "refuse"
    : operation === "suspension" || operation === "reexaminer_siret" ? "valide" : "en_attente";
  if (artisan.statut_plateforme !== attendu) return { erreur: "Cette inscription a déjà changé d’état. Rechargez la page." };

  const motif = String(formData.get("motif") ?? "").trim();
  if (operation === "refus" && !motif) return { erreur: "Indiquez le motif objectif du refus : il sera visible par l’artisan." };
  // Audit console 27/09 : la suspension se motive et se confirme.
  if (operation === "suspension" && (motif.length < 5 || formData.get("confirmation") !== "oui")) {
    return { erreur: "Indiquez le motif de la suspension et confirmez le geste." };
  }
  if (operation === "verifier_siret" && formData.get("verification_effectuee") !== "oui") {
    return { erreur: "Confirmez avoir vérifié le SIRET avant d’enregistrer ce constat." };
  }
  if (operation === "verifier_siret" || operation === "reexaminer_siret") {
    const registre = await verifierSiretDansLeRegistre(artisan.siret);
    if (registre !== "actif") return { erreur: {
      cle_invalide: "La clé de contrôle de ce SIRET est incorrecte.",
      ferme: "L’Annuaire des Entreprises indique que cet établissement est fermé.",
      introuvable: "Ce SIRET exact n’a pas été retrouvé dans l’Annuaire des Entreprises.",
      indisponible: "L’Annuaire des Entreprises n’a pas confirmé le SIRET. Réessayez plus tard.",
    }[registre] };
    if (operation === "reexaminer_siret") {
      return { succes: "SIRET confirmé dans l’Annuaire des Entreprises." };
    }
    // L’action a contrôlé la supervision avec sa session. Seule cette RPC
    // réservée au serveur consigne la réponse officielle pour la fiche relue.
    const service = clientDeService();
    if (!service) return { erreur: "Impossible de conserver le contrôle du SIRET pour le moment." };
    const { error } = await service.rpc("consigner_siret_registre_artisan", {
      p_artisan: artisanId, p_siret: artisan.siret, p_statut: attendu,
    });
    if (error) return { erreur: "Impossible de conserver le contrôle du SIRET. Rechargez la fiche." };
  }
  if (operation === "validation") {
    if (artisan.siret_etat !== "verifie" || !artisan.siret_registre_verifie_le) {
      return { erreur: "Vérifiez d’abord le SIRET dans l’Annuaire des Entreprises." };
    }
    if (formData.get("pieces_relues") !== "oui") return { erreur: "Confirmez avoir relu les justificatifs avant de valider l’inscription." };
  }
  // La lecture ci-dessus sert au retour immédiat. La RPC recontrôle l’état
  // sous verrou et enregistre la trace avec la décision dans sa transaction.
  const { error } = await supabase.rpc("traiter_inscription_artisan_atomique", {
    p_artisan: artisanId,
    p_operation: operation,
    p_motif: motif || null,
    p_verification_effectuee: formData.get("verification_effectuee") === "oui",
    p_pieces_relues: formData.get("pieces_relues") === "oui",
  });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath("/admin/artisans");
  revalidatePath(`/admin/clients/artisans/${artisanId}`);
  revalidatePath("/admin/brief");
  revalidatePath("/admin");
  revalidatePath("/artisan/entreprise");
  const messages: Record<string, string> = {
    verifier_siret: "Vérification du SIRET enregistrée. L’inscription reste à examiner.",
    validation: "Inscription validée. La décision figure dans l’historique de la plateforme.",
    refus: "Inscription refusée avec son motif.",
    remise_en_attente: "Inscription remise en attente pour un nouvel examen.",
    suspension: "Validation suspendue : l’inscription est de nouveau à examiner et n’est plus proposée aux agences.",
  };
  // Audit palier 1 (P1-16) : les conditions de l'espace artisan promettent les motifs par courriel, au plus tard
  // quand la mesure prend effet. La décision est déjà enregistrée : un e-mail qui ne part pas ne l'annule pas, l'écran
  // le dit et la fiche de l'artisan permet de le renvoyer.
  if (operation === "refus" || operation === "suspension") {
    const envoi = await envoyerMotifsDecisionArtisan(supabase, artisanId);
    return { succes: `${messages[operation]} ${phraseEnvoiMotifs(envoi)}` };
  }
  return { succes: messages[operation] };
}

/**
 * Audit palier 1 (P1-16) : renvoyer à l'artisan l'e-mail des motifs de sa dernière décision (refus ou suspension),
 * quand il n'est pas parti. La base refait la preuve avant l'envoi : une décision déjà notifiée, ou remplacée par une
 * plus récente, ne repart pas.
 */
export async function renvoyerMotifsDecisionArtisan(artisanId: string, _etat: EtatDecisionArtisan, _formData: FormData): Promise<EtatDecisionArtisan> {
  const supabase = await createClient();
  const { data: autorise, error: erreurAcces } = await supabase.rpc("is_super_admin");
  if (erreurAcces || autorise !== true) return { erreur: `Accès réservé à la supervision ${MARQUE.nom}.` };
  const envoi = await envoyerMotifsDecisionArtisan(supabase, artisanId);
  revalidatePath(`/admin/clients/artisans/${artisanId}`);
  const phrase = phraseEnvoiMotifs(envoi);
  return envoi.envoye || envoi.raison === "deja_notifiee" ? { succes: phrase } : { erreur: phrase };
}
