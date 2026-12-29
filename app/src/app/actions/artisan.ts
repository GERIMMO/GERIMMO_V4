"use server";
import { adresseDuBanc } from "@/socle/interventions/banc";
import { lireVisibiliteInscription } from "@/domaines/08-artisans/visibilite-inscription";
import { estCleSiretValide } from "@/domaines/08-artisans/inscription";
import { resoudreDepotsFormulaire, limiteFichierDepose } from "@/lib/depot-direct";


import { lireLignesDevis, montantEnCentimes } from "@/lib/devis-structure";
import { envoyerDevisValide } from "@/app/artisan/devis/actions-preparation";
import { lireZones } from "@/lib/zone-artisan";
import { erreurDatesAttestation } from "@/lib/dates-attestation";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sansJargon } from "@/lib/erreurs";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { estUuid } from "@/lib/identifiants";
import { libelleAbsence, lireSemaineType } from "@/lib/semaine-type-artisan";
import { cheminInvitationArtisan } from "@/lib/invitations-artisan";
import {
  detecterMimeReel,
  pdfComplet,
  EXTENSIONS,
  type MimeAccepte,
} from "@/lib/file-type";
import { verifierArtisanAction } from "@/app/artisan/acces";
import type { LigneAgenda } from "@/app/artisan/acces";
import { LISTE_METIERS } from "@/app/artisan/libelles";
import {
  demandeDuCreneau,
  notifierCreneauxAChoisir,
  notifierEnCoulisses,
  notifierMissionRefusee,
  notifierMissionAcceptee,
  notifierReponseReportRdv,
} from "@/lib/notifications";
import type { DemandeRdvArtisan } from "@/lib/rendez-vous-locataire";
import { creneauAConfirmer } from "@/lib/rendez-vous-anticipe";
import { MARQUE } from "@/lib/marque";

/**
 * Actions du portail artisan.
 *
 * TOUTES passent par une RPC SECURITY DEFINER : aucune écriture directe n'est
 * possible depuis une session d'artisan (le socle du 2026-09-11 révoque
 * `insert/update/delete` à `authenticated` sur les quatorze tables du module).
 * Les gardes ci-dessous sont donc de la défense en profondeur, jamais la
 * défense elle-même : chaque RPC redéduit l'identité de l'appelant par
 * `mon_artisan_id()` et refuse ce qui ne lui appartient pas.
 *
 * Les messages d'erreur de la base sont rédigés en français à hauteur
 * d'utilisateur et nomment la règle (« Ajoutez la photo du travail réalisé… ») :
 * ils sont affichés TELS QUELS, `sansJargon` ne retirant que la référence
 * interne au référentiel.
 *
 * PRÉVENIR L'AUTRE CÔTÉ (25/09). Un devis déposé, une mission refusée, des
 * créneaux proposés : quelqu'un attend ce geste sans le voir. L'e-mail part
 * par `notifierEnCoulisses`, APRÈS le succès de la RPC (qui a prouvé le lien
 * artisan ↔ dossier) et AVANT toute redirection (`redirect` lève). Son échec
 * ne fait jamais échouer l'action : le geste existe dès que la base l'a écrit.
 */

export type EtatArtisanAction = {
  erreur?: string;
  succes?: string;
  avertissement?: string;
  creneauAnticipe?: string;
  /** Saisie renvoyée en erreur pour que le formulaire la repose (recette 22/08). */
  valeurs?: Record<string, string>;
};

const REFUS: EtatArtisanAction = {
  erreur: "Accès refusé — reconnectez-vous, puis réessayez.",
};

// ══════════════════════════════════════════════════════════════════════════
// Outils communs
// ══════════════════════════════════════════════════════════════════════════

/**
 * Prépare un fichier et le monte au Storage.
 *
 * Deux espaces, deux préfixes — et ce n'est pas un détail de rangement :
 *   · `<organization_id>/…` pour les devis et les photos de chantier : ce sont
 *     des pièces D'AGENCE, sous sa rétention, et la politique storage
 *     `ged_insert_artisan` n'y laisse écrire que pendant une mission vivante ;
 *   · `artisans/<artisan_id>/…` pour les attestations : elles sont GLOBALES
 *     (RM-8.2.8, elles valent pour toutes les agences) et ne doivent donc
 *     franchir aucune frontière d'agence — le premier segment n'étant pas un
 *     UUID d'organisation, la purge des fichiers sans fiche ne les atteint pas.
 * La RPC appelée ensuite revérifie le préfixe ; ici on le construit, on ne le
 * reçoit jamais du navigateur.
 *
 * L'ordre — tout ce qui se vérifie AVANT la montée — n'est pas cosmétique :
 * seul le super admin peut supprimer un objet du Storage (politique
 * `ged_delete`). Un fichier monté qu'une RPC refuse ensuite reste donc en
 * place ; on réduit ce cas à ce qui ne se vérifie pas d'avance.
 */
async function preparerFichierArtisan(
  supabase: SupabaseClient,
  prefixe: string,
  fichier: File,
  mimesAcceptes: readonly MimeAccepte[]
): Promise<
  | { erreur: string }
  | { chemin: string; mime: MimeAccepte; taille: number; empreinte: string }
> {
  if (fichier.size === 0) return { erreur: "Le fichier est vide." };
  if (fichier.size > limiteFichierDepose(fichier)) {
    return { erreur: `Fichier trop volumineux (${limiteFichierDepose(fichier) / 1024 / 1024} Mo maximum).` };
  }
  const octets = new Uint8Array(await fichier.arrayBuffer());

  // RM-A4.9 : le type RÉEL, jamais l'extension ni le Content-Type déclaré.
  const mime = detecterMimeReel(octets);
  if (!mime || !mimesAcceptes.includes(mime)) {
    return {
      erreur:
        mimesAcceptes.length === 1 && mimesAcceptes[0] === "application/pdf"
          ? "Envoyez un PDF."
          : mimesAcceptes.includes("application/pdf")
            ? "Envoyez une photo (JPEG, PNG) ou un PDF."
            : "Envoyez une photo (JPEG ou PNG).",
    };
  }
  if (mime === "application/pdf" && !pdfComplet(octets)) {
    return {
      erreur:
        "Ce PDF est incomplet : il a probablement été coupé pendant l’envoi. Renvoyez-le.",
    };
  }

  const empreinte = createHash("sha256").update(octets).digest("hex");
  const chemin = `${prefixe}/${randomUUID()}.${EXTENSIONS[mime]}`;
  const { error } = await supabase.storage
    .from("documents")
    .upload(chemin, octets, { contentType: mime });
  if (error) {
    return { erreur: `L’envoi du fichier a échoué : ${sansJargon(error.message)}` };
  }
  return { chemin, mime, taille: fichier.size, empreinte };
}

/** La mission demandée, telle que l'agenda la rend — ou rien si elle n'est pas à lui. */
async function maMission(
  supabase: SupabaseClient,
  interventionId: string
): Promise<LigneAgenda | null> {
  const { data } = await supabase.rpc("mon_agenda_artisan", { p_du: null, p_au: null });
  return (
    ((data ?? []) as LigneAgenda[]).find((l) => l.intervention_id === interventionId) ?? null
  );
}

/** Rafraîchit tout ce qui compte un en-cours : badges d'onglets compris. */
function rafraichirMission(interventionId: string) {
  revalidatePath("/artisan");
  revalidatePath("/artisan/agenda");
  revalidatePath("/artisan/facturation");
  revalidatePath(`/artisan/missions/${interventionId}`);
}

/**
 * « 1 234,56 », « 1234.56 », « 1 234 » → centimes.
 * Le clavier d'un téléphone met la virgule, celui d'un ordinateur le point :
 * refuser l'un des deux ferait échouer la saisie une fois sur deux.
 */
function centimes(brut: string): number | null {
  return montantEnCentimes(brut);
}

// ══════════════════════════════════════════════════════════════════════════
// 1. Inscription et fiche (module 8, pivot du 2026-09-04)
// ══════════════════════════════════════════════════════════════════════════

function lireMetiers(formData: FormData): string[] {
  return formData
    .getAll("metiers")
    .map(String)
    .filter((m) => (LISTE_METIERS as readonly string[]).includes(m));
}

/** « 91300, 91 » → ["91300","91"] : codes postaux ou départements (lib/zone-artisan). */
function lireCodesPostaux(brut: string): { codes?: string[]; erreur?: string } {
  const lu = lireZones(brut);
  return lu.erreur ? { erreur: lu.erreur } : { codes: lu.zones };
}

export async function inscrireMonEntreprise(
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (fiche) return { erreur: "Votre compte porte déjà une fiche artisan." };

  const valeurs = valeursDuFormulaire(formData);
  const raisonSociale = String(formData.get("raison_sociale") ?? "").trim();
  const siret = String(formData.get("siret") ?? "").replace(/\s/g, "");
  const telephone = String(formData.get("telephone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const metiers = lireMetiers(formData);
  const zones = lireCodesPostaux(String(formData.get("codes_postaux") ?? ""));

  if (!raisonSociale) return { erreur: "Indiquez le nom de votre entreprise.", valeurs };
  if (!/^\d{14}$/.test(siret)) {
    return { erreur: "Le SIRET compte quatorze chiffres.", valeurs };
  }
  if (!estCleSiretValide(siret)) return { erreur: "La clé de contrôle de ce SIRET est incorrecte.", valeurs };
  if (!telephone) {
    return {
      erreur: "Votre mobile est obligatoire — c’est par lui qu’on vous joint sur le chantier.",
      valeurs,
    };
  }
  if (metiers.length === 0) return { erreur: "Choisissez au moins un métier.", valeurs };
  if (zones.erreur) return { erreur: zones.erreur, valeurs };

  // Le serveur choisit le circuit. Un champ ajouté dans le navigateur
  // ne peut pas activer l'essai sur une prévisualisation ou un site réel.
  const essaiReseau = Boolean(adresseDuBanc());
  const diffusion = essaiReseau ? lireVisibiliteInscription(formData) : null;
  if (essaiReseau && !diffusion) {
    return { erreur: "Acceptez le profil public ou choisissez de garder le profil privé.", valeurs };
  }
  const entreprise = {
    p_raison_sociale: raisonSociale,
    p_siret: siret,
    p_telephone: telephone,
    p_email: email || null,
    p_metiers: metiers,
    p_codes_postaux: zones.codes ?? [],
  };
  const { error } = diffusion
    ? await supabase.rpc("inscrire_entreprise_reseau_essai", {
        ...entreprise, p_diffusion: diffusion, p_accord: diffusion === "publique",
      })
    : await supabase.rpc("inscrire_mon_entreprise_artisan", entreprise);
  if (error) return { erreur: sansJargon(error.message), valeurs };

  revalidatePath("/artisan", "layout");
  // Décision du 15/10/2026 : inscrit depuis une invitation, il y revient pour l'accepter (ses attestations ensuite).
  const invitation = formData.get("invitation");
  if (estUuid(invitation)) redirect(cheminInvitationArtisan(invitation));
  redirect("/artisan/attestations?inscrit=1");
}

export async function mettreAJourMetiersZones(
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const valeurs = valeursDuFormulaire(formData);
  const metiers = lireMetiers(formData);
  const zones = lireCodesPostaux(String(formData.get("codes_postaux") ?? ""));
  if (metiers.length === 0) return { erreur: "Choisissez au moins un métier.", valeurs };
  if (zones.erreur) return { erreur: zones.erreur, valeurs };

  const { error } = await supabase.rpc("artisan_definir_metiers_zones", {
    p_artisan: fiche.artisan_id,
    p_metiers: metiers,
    p_codes_postaux: zones.codes ?? [],
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  revalidatePath("/artisan/entreprise");
  return {
    succes:
      `Métiers et zone d’intervention enregistrés. Le réseau ${MARQUE.nom} vous propose dans cette zone dès que votre inscription est validée et que votre profil est public.`,
  };
}

/**
 * RM-8.4.2 : l'artisan décide SEUL de sa visibilité. Ni l'agence ni le super
 * admin n'ont de porte ici — `definir_ma_visibilite` n'accepte aucun artisan
 * en paramètre.
 */
export async function definirMaVisibilite(
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const visibilite = String(formData.get("visibilite") ?? "");
  if (visibilite !== "privee" && visibilite !== "publique") {
    return { erreur: "Choix de visibilité inconnu." };
  }
  const { error } = await supabase.rpc("definir_ma_visibilite", {
    p_visibilite: visibilite,
  });
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath("/artisan/entreprise");
  return {
    succes:
      visibilite === "publique"
        ? `Votre profil est public : une fois votre inscription validée, le réseau ${MARQUE.nom} vous propose aux propriétaires de votre zone, pour vos métiers. Ils voient le nom de votre entreprise, vos métiers et votre note ; vos coordonnées leur sont transmises avec une demande de devis.`
        : `Votre profil est privé : le réseau ${MARQUE.nom} ne vous propose plus ; seuls les clients qui vous ont ajouté à leur carnet peuvent vous solliciter.`,
  };
}

// ══════════════════════════════════════════════════════════════════════════
// 1 bis. Absences et semaine type (audit palier 1 du 22/11/2026, P2-03)
// ══════════════════════════════════════════════════════════════════════════
// L'artisan seul les déclare : aucune de ces fonctions n'accepte d'artisan en paramètre. Pendant une absence, la base
// refuse toute nouvelle demande (`solliciter_artisan_interne`) ; ce qui est en cours ne change pas.

const JOUR_SAISI = /^\d{4}-\d{2}-\d{2}$/;

export async function declarerMonAbsence(
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;
  const du = String(formData.get("du") ?? "").trim();
  const au = String(formData.get("au") ?? "").trim() || du;
  if (!JOUR_SAISI.test(du) || !JOUR_SAISI.test(au)) {
    return { erreur: "Indiquez le premier et le dernier jour de votre absence." };
  }
  const { error } = await supabase.rpc("declarer_mon_absence", { p_du: du, p_au: au });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath("/artisan/entreprise");
  return { succes: `Absence enregistrée ${libelleAbsence({ du, au })}. Aucune nouvelle demande ne vous sera envoyée pendant cette période ; vos demandes et interventions en cours ne changent pas.` };
}

export async function retirerMonAbsence(
  absenceId: string,
  _etat: EtatArtisanAction,
  _formData: FormData
): Promise<EtatArtisanAction> {
  void _formData;
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;
  if (!estUuid(absenceId)) return { erreur: "Absence introuvable." };
  const { error } = await supabase.rpc("retirer_mon_absence", { p_absence: absenceId });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath("/artisan/entreprise");
  return { succes: "Absence retirée." };
}

export async function enregistrerMaSemaineType(
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;
  const lue = lireSemaineType(formData);
  if ("erreur" in lue) return { erreur: lue.erreur };
  const { error } = await supabase.rpc("enregistrer_ma_semaine_type", { p_jours: lue.jours });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath("/artisan/entreprise");
  return {
    succes: lue.jours.length
      ? "Semaine type enregistrée. Elle vous sert à préremplir vos créneaux ; elle ne réserve rien."
      : "Semaine type effacée.",
  };
}

// ══════════════════════════════════════════════════════════════════════════
// 2. Attestations (RM-8.2.1 : c'est l'artisan qui dépose)
// ══════════════════════════════════════════════════════════════════════════

export async function deposerMaPiece(
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const valeurs = valeursDuFormulaire(formData);
  const type = String(formData.get("type") ?? "");
  const emiseLe = String(formData.get("emise_le") ?? "").trim();
  const expireLe = String(formData.get("expire_le") ?? "").trim();
  const erreurDepotDirect = await resoudreDepotsFormulaire(supabase, formData);
  if (erreurDepotDirect) return { erreur: erreurDepotDirect };
  const fichier = formData.get("fichier");
  const erreurDates = erreurDatesAttestation(emiseLe, expireLe);
  if (erreurDates) return { erreur: erreurDates, valeurs };

  if (!["decennale", "rc_pro", "urssaf", "kbis", "certification"].includes(type)) {
    return { erreur: "Choisissez le type d’attestation.", valeurs };
  }
  if (!(fichier instanceof File) || fichier.size === 0) {
    return { erreur: "Joignez l’attestation (photo ou PDF).", valeurs };
  }
  // Contrôlé ici AVANT la montée du fichier : la RPC le refuserait ensuite, et
  // l'objet monté resterait au Storage sans possibilité de l'en retirer.
  if (type !== "certification" && !expireLe) {
    return {
      erreur: "Indiquez la date de fin de validité — c’est elle qui fait foi.",
      valeurs,
    };
  }

  const prepare = await preparerFichierArtisan(
    supabase,
    `artisans/${fiche.artisan_id}`,
    fichier,
    ["application/pdf", "image/jpeg", "image/png"]
  );
  if ("erreur" in prepare) return { erreur: prepare.erreur, valeurs };

  const { error } = await supabase.rpc("deposer_ma_piece_artisan", {
    p_type: type,
    p_storage_path: prepare.chemin,
    p_mime: prepare.mime,
    p_taille: prepare.taille,
    p_empreinte: prepare.empreinte,
    p_emise_le: emiseLe || null,
    p_expire_le: expireLe || null,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  revalidatePath("/artisan", "layout");
  return {
    succes:
      type === "decennale"
        ? "Décennale enregistrée. Ce dépôt ne vaut pas validation de votre inscription ni ouverture de votre zone d’intervention."
        : "Attestation enregistrée. Elle remplace la précédente du même type.",
  };
}

// ══════════════════════════════════════════════════════════════════════════
// 3. Demandes de devis (9.2)
// ══════════════════════════════════════════════════════════════════════════

export async function declinerMaSollicitation(
  sollicitationId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const valeurs = valeursDuFormulaire(formData);
  const motif = String(formData.get("motif") ?? "").trim();

  const { error } = await supabase.rpc("decliner_sollicitation", {
    p_sollicitation: sollicitationId,
    p_motif: motif || null,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  revalidatePath("/artisan");
  revalidatePath("/artisan/devis");
  redirect("/artisan/devis");
}

export async function deposerMonDevis(
  sollicitationId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  // Compatibilité des anciens onglets : ils doivent eux aussi passer par
  // le PDF relu et validé, jamais envoyer directement un formulaire brut.
  return envoyerDevisValide(sollicitationId, _etat, formData);
}

// ══════════════════════════════════════════════════════════════════════════
// 4. La mission (7.4) et les créneaux (10.1)
// ══════════════════════════════════════════════════════════════════════════

// Ni `etat` ni `formData` ici : accepter ne se saisit pas, cela se décide.
// `useActionState` les passera quand même, la signature les ignore.
export async function accepterMaMission(
  interventionId: string
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const { error } = await supabase.rpc("accepter_mission", {
    p_intervention: interventionId,
  });
  if (error) return { erreur: sansJargon(error.message) };

  const missionAcceptee = await maMission(supabase, interventionId);
  if (missionAcceptee) await notifierEnCoulisses(supabase,{evenement:"mission_acceptee",objet:interventionId,org:missionAcceptee.organization_id},
    service=>notifierMissionAcceptee(service,missionAcceptee.organization_id,interventionId));
  rafraichirMission(interventionId);
  // RM-10.1.1 : l'artisan propose EN PREMIER, et c'est le geste qui suit
  // immédiatement l'acceptation. On l'y conduit plutôt que de le laisser
  // chercher : l'écran suivant est celui dont la mission a besoin.
  redirect(`/artisan/missions/${interventionId}/creneaux`);
}

export async function refuserMaMission(
  interventionId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const valeurs = valeursDuFormulaire(formData);
  const motif = String(formData.get("motif") ?? "").trim();
  if (!motif) {
    return {
      erreur: "Dites pourquoi vous refusez — votre interlocuteur doit réaffecter en connaissance de cause.",
      valeurs,
    };
  }

  // Lue AVANT le refus : une mission refusée sort de l'agenda, et c'est ici
  // qu'on apprend l'organisation à prévenir (jamais du formulaire).
  const mission = await maMission(supabase, interventionId);

  const { error } = await supabase.rpc("refuser_mission", {
    p_intervention: interventionId,
    p_motif: motif,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  if (mission) {
    const org = mission.organization_id;
    await notifierEnCoulisses(supabase, { evenement: "mission_refusee", objet: interventionId, org }, (service) =>
      notifierMissionRefusee(service, org, interventionId)
    );
  }

  rafraichirMission(interventionId);
  redirect("/artisan");
}

/**
 * RM-10.1.1 : trois créneaux au MINIMUM, et ils partent ensemble.
 *
 * Le champ `creneaux` est un tableau JSON construit par le navigateur, en
 * heure ABSOLUE (ISO avec fuseau). C'est volontaire : un « 08:00 » envoyé nu
 * serait interprété dans le fuseau du serveur — l'artisan proposerait 10 h en
 * croyant proposer 8 h. Le seul appareil qui connaisse son fuseau est le sien.
 */
export async function proposerMesCreneaux(
  interventionId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const valeurs = valeursDuFormulaire(formData);
  let creneaux: { debut: string; fin: string }[];
  try {
    const brut: unknown = JSON.parse(String(formData.get("creneaux") ?? "[]"));
    if (!Array.isArray(brut)) throw new Error("forme");
    creneaux = brut.map((c) => ({
      debut: String((c as { debut?: unknown }).debut ?? ""),
      fin: String((c as { fin?: unknown }).fin ?? ""),
    }));
  } catch {
    return { erreur: "Les créneaux saisis n’ont pas pu être lus. Reprenez-les.", valeurs };
  }

  const complets = creneaux.filter((c) => c.debut && c.fin);
  if (complets.length < 3) {
    return {
      erreur: `Proposez au moins trois créneaux : le locataire doit avoir un vrai choix. Vous en avez rempli ${complets.length}.`,
      valeurs,
    };
  }
  const invalide = complets.find(
    (c) =>
      Number.isNaN(Date.parse(c.debut)) ||
      Number.isNaN(Date.parse(c.fin)) ||
      Date.parse(c.fin) <= Date.parse(c.debut)
  );
  if (invalide) {
    return { erreur: "Chaque créneau doit se terminer après avoir commencé.", valeurs };
  }
  const passe = complets.find((c) => Date.parse(c.debut) < Date.now());
  if (passe) {
    return { erreur: "Un créneau ne se propose pas dans le passé.", valeurs };
  }

  const { error } = await supabase.rpc("proposer_creneaux", {
    p_intervention: interventionId,
    p_creneaux: complets,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  const mission = await maMission(supabase, interventionId);
  if (mission) {
    const org = mission.organization_id;
    await notifierEnCoulisses(supabase, { evenement: "creneaux_proposes", objet: interventionId, org }, (service) =>
      notifierCreneauxAChoisir(service, org, interventionId)
    );
  }

  rafraichirMission(interventionId);
  return {
    succes: `${complets.length} créneaux envoyés. Le locataire choisit, ou vous en propose d’autres à son tour.`,
  };
}

export async function demarrerMonIntervention(
  interventionId: string
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const { error } = await supabase.rpc("demarrer_intervention", {
    p_intervention: interventionId,
  });
  if (error) return { erreur: sansJargon(error.message) };

  rafraichirMission(interventionId);
  return { succes: "Intervention démarrée." };
}

// ── P2-04 (audit palier 1, 22/11/2026) : rendez-vous manqué et relance d'une facture ─────────────────────────────
// Deux gestes de l'artisan sur SA mission ; la base tient les règles (heure du rendez-vous passée, délais de relance)
// et répond par une phrase que l'écran affiche telle quelle.

/** « Le locataire était absent » : le rendez-vous tombe, un nouveau est à convenir, le gestionnaire est prévenu. */
export async function consignerMonRendezVousManque(
  interventionId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;
  if (!estUuid(interventionId)) return { erreur: "Mission introuvable." };
  if (formData.get("confirmation") !== "oui") {
    return { erreur: "Cochez la case pour confirmer que vous étiez sur place et que le locataire était absent." };
  }
  const note = String(formData.get("note") ?? "").trim();
  if (note.length > 500) return { erreur: "Raccourcissez votre précision (500 caractères au plus)." };
  const { error } = await supabase.rpc("consigner_rdv_manque_artisan", {
    p_intervention: interventionId,
    p_note: note || null,
  });
  if (error) return { erreur: sansJargon(error.message) };
  rafraichirMission(interventionId);
  return { succes: "Rendez-vous manqué consigné : votre client est prévenu. Proposez de nouvelles dates quand vous le pouvez." };
}

/** Relance d'une facture déposée et pas réglée : une alerte chez le client, une ligne au dossier, aucun e-mail. */
export async function relancerMaFacture(
  factureId: string,
  interventionId: string,
  _etat: EtatArtisanAction,
  _formData: FormData
): Promise<EtatArtisanAction> {
  void _formData;
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;
  if (!estUuid(factureId) || !estUuid(interventionId)) return { erreur: "Facture introuvable." };
  const { error } = await supabase.rpc("relancer_ma_facture", { p_facture: factureId });
  if (error) return { erreur: sansJargon(error.message) };
  rafraichirMission(interventionId);
  revalidatePath("/artisan/facturation");
  return { succes: "Relance enregistrée : votre client la voit dans son espace, sur le dossier de l’intervention. Aucun e-mail n’est envoyé." };
}

/**
 * La contre-proposition du locataire (audit du 27/09).
 *
 * Wiki, Planification d'intervention (machine à états A5) : « contre-proposé
 * → confirmé ou arbitrage (refus artisan) ». L'artisan retient l'une des
 * dates du locataire, ou les refuse toutes en disant pourquoi — le gérant
 * règle alors le rendez-vous par téléphone (RM-10.4.1). La base revérifie que
 * le créneau est bien une date du locataire, sur SA mission.
 */
export async function accepterDateLocataire(
  interventionId: string,
  creneauId: string
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const { error } = await supabase.rpc("accepter_creneau_locataire", {
    p_creneau: creneauId,
  });
  if (error) return { erreur: sansJargon(error.message) };

  // Décision D22 : si cette date répondait à une demande de report du locataire, il apprend que son rendez-vous a
  // changé. Le client de l'artisan ne lit pas la demande : le client de service la retrouve par le créneau, APRÈS le
  // succès de la fonction (qui a vérifié que c'est bien SA mission). Clic répété : même clé d'envoi, pas de second
  // courrier.
  const mission = await maMission(supabase, interventionId);
  if (mission) {
    const org = mission.organization_id;
    await notifierEnCoulisses(supabase, { evenement: "rdv_report_accepte", objet: creneauId, org }, async (service) => {
      const lien = await demandeDuCreneau(service, creneauId);
      if (lien && lien.orgId === org) await notifierReponseReportRdv(service, org, lien.demandeId);
    });
  }

  rafraichirMission(interventionId);
  return { succes: "Rendez-vous confirmé. Le locataire le voit dans son espace." };
}

export async function refuserDatesLocataire(
  interventionId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const valeurs = valeursDuFormulaire(formData);
  const motif = String(formData.get("motif") ?? "").trim();
  if (!motif) {
    return {
      erreur: "Dites pourquoi aucune de ces dates ne vous convient : le gérant arbitrera avec cette information.",
      valeurs,
    };
  }
  // Décision D22 : une demande de report en attente sur cette mission ? Lue AVANT le refus (le refus la close).
  const { data: demandes } = await supabase.rpc("mes_demandes_rdv_artisan");
  const report = ((demandes ?? []) as DemandeRdvArtisan[]).find(
    (d) => d.intervention_id === interventionId && d.type === "report" && d.statut === "en_attente"
  );

  const { error } = await supabase.rpc("refuser_creneaux_locataire", {
    p_intervention: interventionId,
    p_motif: motif.slice(0, 1000),
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  if (report) {
    const mission = await maMission(supabase, interventionId);
    if (mission) {
      const org = mission.organization_id;
      await notifierEnCoulisses(supabase, { evenement: "rdv_report_refuse", objet: report.demande_id, org }, (service) =>
        notifierReponseReportRdv(service, org, report.demande_id)
      );
    }
    rafraichirMission(interventionId);
    return {
      succes: "Report refusé : le rendez-vous actuel est maintenu. Le locataire et le gérant sont prévenus ; le gérant peut fixer une autre date.",
    };
  }

  rafraichirMission(interventionId);
  return {
    succes: "Dates refusées. Le gérant est prévenu : il fixera le rendez-vous avec vous et le locataire.",
  };
}

/**
 * La facture (module 9.7, version simple — wiki : concepts/Devis).
 *
 * « Pré-remplie du devis, écart alerté sans blocage (justifié par l'artisan,
 * tranché par l'agent) ; exige intervention terminée + photo. » Le montant
 * proposé à l'écran est le plafond engagé (devis ou avenant accepté) ; un
 * autre montant passe s'il est expliqué. La pièce (PDF ou photo de la facture)
 * entre dans la GED de l'agence ; la validation et l'écriture comptable
 * restent du côté de l'agence.
 */
export async function deposerMaFacture(
  interventionId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const valeurs = valeursDuFormulaire(formData);
  const numero = String(formData.get("numero") ?? "").trim();
  let montant = centimes(String(formData.get("montant") ?? ""));
  const justification = String(formData.get("justification") ?? "").trim();
  const erreurDepotDirect = await resoudreDepotsFormulaire(supabase, formData);
  if (erreurDepotDirect) return { erreur: erreurDepotDirect };
  let fichier = formData.get("fichier");
  const modeFacture = formData.get("mode_facture");
  const creation = modeFacture === "particulier" || modeFacture === "sci";

  if (!numero) return { erreur: "Indiquez le numéro de votre facture.", valeurs };
  if (numero.length > 60) return { erreur: "Le numéro de facture est trop long.", valeurs };
  // L'agence et l'état viennent de l'agenda, jamais du formulaire.
  const mission = await maMission(supabase, interventionId);
  if (!mission) return { erreur: "Cette intervention ne vous est pas confiée.", valeurs };
  if (mission.statut !== "terminee") {
    return { erreur: "La facture se dépose une fois l’intervention terminée.", valeurs };
  }
  if (mission.facture_deposee) {
    return { erreur: "La facture de cette intervention a déjà été déposée.", valeurs };
  }
  if (creation) {
    let facture;
    try {
      const { factureIntervention } = await import("@/lib/documents/facture-intervention");
      let sci;
      if (modeFacture === "sci") {
        const { lireSirenSociete } = await import("@/lib/qualite-bailleur");
        const siren = lireSirenSociete(formData.get("siren_client"));
        if (!siren) return { erreur: "Indiquez le SIREN de la SCI qui a commandé les travaux.", valeurs };
        const identite = await supabase.rpc("sci_facturable_intervention", {p_intervention: interventionId, p_siren: siren}).maybeSingle();
        if (identite.error || !identite.data) return { erreur: "La SCI facturée n’a pas pu être confirmée pour cette mission. Vérifiez le SIREN et les coordonnées avec le propriétaire.", valeurs };
        sci = identite.data as import("@/lib/documents/facture-intervention").SciFacturee;
      }
      facture = factureIntervention(formData, fiche, mission.incident_numero, sci);
    } catch (erreur) {
      return { erreur: erreur instanceof Error ? erreur.message : "Vérifiez les champs de votre facture.", valeurs };
    }
    montant = facture.montant;
    try {
      const { rendrePdf } = await import("@/lib/documents/rendu");
      const pdf = await rendrePdf(facture.document);
      fichier = new File([new Uint8Array(pdf)], "facture-travaux.pdf", {type:"application/pdf"});
    } catch {
      return { erreur: "Le PDF n’a pas pu être préparé. La facture n’a pas été transmise.", valeurs };
    }
  }
  if (montant === null || montant <= 0) {
    return { erreur: "Indiquez le montant TTC de la facture.", valeurs };
  }
  if (!(fichier instanceof File) || fichier.size === 0) {
    return { erreur: "Joignez votre facture (PDF ou photo).", valeurs };
  }

  const plafond = mission.montant_plafond_cents;
  if (plafond !== null && montant !== plafond && !justification) {
    return {
      erreur: "Le montant diffère du devis retenu : expliquez l’écart, votre interlocuteur le tranchera.",
      valeurs,
    };
  }

  const piece = await preparerFichierArtisan(
    supabase,
    `${mission.organization_id}/factures-artisan/${interventionId}${creation ? "/emises" : ""}`,
    fichier,
    ["application/pdf", "image/jpeg", "image/png"]
  );
  if ("erreur" in piece) return { erreur: piece.erreur, valeurs };

  const { error } = await supabase.rpc("deposer_facture_artisan", {
    p_intervention: interventionId,
    p_numero: numero,
    p_montant_ttc_cents: montant,
    p_justification: justification || null,
    p_storage_path: piece.chemin,
    p_mime: piece.mime,
    p_taille: piece.taille,
    p_empreinte: piece.empreinte,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  rafraichirMission(interventionId);
  redirect(`/artisan/facturation?facture=${interventionId}`);
}

// ══════════════════════════════════════════════════════════════════════════
// 5. Le compte rendu (7.5) — deux écrans, la photo d'abord
// ══════════════════════════════════════════════════════════════════════════

/**
 * La photo part DÈS QU'ELLE EST PRISE, avant le texte.
 *
 * C'est la réponse au réseau faible du chantier : un envoi court qu'on peut
 * recommencer, plutôt qu'un seul gros envoi photo + texte qui échoue en bloc
 * et fait tout ressaisir. Quand l'artisan arrive au second écran, l'essentiel
 * est déjà en sécurité — et `deposer_compte_rendu` exige justement qu'une
 * photo « après » existe déjà (RM-7.5.2).
 */
export async function deposerPhotoChantier(
  interventionId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const moment = String(formData.get("moment") ?? "apres");
  if (!["avant", "pendant", "apres"].includes(moment)) {
    return { erreur: "Moment de la photo inconnu." };
  }
  const erreurDepotDirect = await resoudreDepotsFormulaire(supabase, formData);
  if (erreurDepotDirect) return { erreur: erreurDepotDirect };
  const fichiers = formData
    .getAll("photo")
    .filter((p): p is File => p instanceof File && p.size > 0);
  if (fichiers.length === 0) {
    return { erreur: "Aucune photo sélectionnée." };
  }

  const mission = await maMission(supabase, interventionId);
  if (!mission) return { erreur: "Cette mission ne vous est pas confiée." };

  const echecs: string[] = [];
  let deposees = 0;
  for (const fichier of fichiers) {
    const prepare = await preparerFichierArtisan(
      supabase,
      mission.organization_id,
      fichier,
      ["image/jpeg", "image/png"]
    );
    if ("erreur" in prepare) {
      echecs.push(`« ${fichier.name} » : ${prepare.erreur}`);
      continue;
    }
    const { error } = await supabase.rpc("deposer_photo_intervention", {
      p_intervention: interventionId,
      p_moment: moment,
      p_storage_path: prepare.chemin,
      p_mime: prepare.mime,
      p_taille: prepare.taille,
      p_empreinte: prepare.empreinte,
    });
    if (error) echecs.push(`« ${fichier.name} » : ${sansJargon(error.message)}`);
    else deposees += 1;
  }

  rafraichirMission(interventionId);
  revalidatePath(`/artisan/missions/${interventionId}/compte-rendu`);

  if (deposees === 0) {
    return { erreur: echecs.join(" ; ") || "La photo n’est pas partie. Réessayez." };
  }
  return {
    succes: deposees === 1 ? "Photo envoyée." : `${deposees} photos envoyées.`,
    avertissement: echecs.length > 0 ? `Non envoyées : ${echecs.join(" ; ")}.` : undefined,
  };
}

export async function deposerMonCompteRendu(
  interventionId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;

  const valeurs = valeursDuFormulaire(formData);
  const travaux = String(formData.get("travaux") ?? "").trim();
  const causeReelle = String(formData.get("cause_reelle") ?? "").trim();
  const imputation = String(formData.get("imputation_suggeree") ?? "").trim();
  const montantBrut = String(formData.get("montant_final") ?? "").trim();
  const nouvelleIntervention = formData.get("nouvelle_intervention") === "oui";

  if (!travaux) {
    return {
      erreur: "Dites ce que vous avez fait — le compte rendu conditionne la facturation.",
      valeurs,
    };
  }
  const montant = montantBrut ? centimes(montantBrut) : null;
  if (montantBrut && montant === null) {
    return { erreur: "Le montant final se saisit en euros (ex. : 320,50).", valeurs };
  }
  if (
    imputation &&
    !["locataire", "proprietaire", "degradation_fautive"].includes(imputation)
  ) {
    return { erreur: "Cause suggérée inconnue.", valeurs };
  }
  // RM-7.5.3 : l'artisan SIGNALE, il ne requalifie pas. Une imputation
  // suggérée sans un mot d'explication n'est pas un signalement : c'est un
  // verdict sans motif, que l'agent ne pourra pas arbitrer.
  if (imputation && !causeReelle) {
    return {
      erreur:
        "Expliquez ce que vous avez constaté : c’est votre constat qui permet à votre interlocuteur de trancher, pas la case cochée.",
      valeurs,
    };
  }

  // Le rendez-vous peut avoir été déplacé depuis l'ouverture du formulaire.
  const mission = await maMission(supabase, interventionId);
  if (!mission) return { erreur: "Le rendez-vous n’a pas pu être vérifié. Réessayez.", valeurs };
  const creneauAnticipe = creneauAConfirmer(mission.debut_prevu);
  if (creneauAnticipe && formData.get("confirmation_avant_creneau") !== creneauAnticipe) {
    return { erreur: "Confirmez que l’intervention a eu lieu avant le créneau prévu.", creneauAnticipe, valeurs };
  }

  const { error } = await supabase.rpc("deposer_compte_rendu", {
    p_intervention: interventionId,
    p_travaux: travaux,
    p_cause_reelle: causeReelle || null,
    p_imputation_suggeree: imputation || null,
    p_montant_final_cents: montant,
    p_nouvelle_intervention: nouvelleIntervention,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  rafraichirMission(interventionId);
  redirect(`/artisan/missions/${interventionId}?termine=1`);
}

export async function demanderMonAvenant(
  interventionId: string,
  _etat: EtatArtisanAction,
  formData: FormData
): Promise<EtatArtisanAction> {
  const { supabase, fiche } = await verifierArtisanAction();
  if (!fiche) return REFUS;
  const valeurs = valeursDuFormulaire(formData);
  let calcul: ReturnType<typeof lireLignesDevis>;
  try { calcul = lireLignesDevis(formData.get("lignes_devis")); }
  catch (error) { return { erreur: error instanceof Error ? error.message : "Vérifiez les lignes de l’avenant.", valeurs }; }
  const montant = calcul.montant_ttc_cents;
  const motif = String(formData.get("motif_avenant") ?? "").trim();
  if (montant === null || montant <= 0) {
    return { erreur: "Indiquez le nouveau total TTC en euros.", valeurs };
  }
  if (motif.length < 10) {
    return { erreur: "Expliquez précisément la raison du dépassement.", valeurs };
  }
  const { error } = await supabase.rpc("demander_avenant_devis", {
    p_intervention: interventionId,
    p_montant: montant,
    p_motif: motif,
    p_lignes: calcul.lignes,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  rafraichirMission(interventionId);
  return {
    succes: "Avenant envoyé. Attendez son acceptation avant de terminer l’intervention avec ce montant.",
  };
}
