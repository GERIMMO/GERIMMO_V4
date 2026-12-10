"use server";

import { sansJargon } from "@/lib/erreurs";
import { revalidatePath } from "next/cache";
import { verifierGerant } from "@/lib/ged-acces";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { erreurDuChamp, lireDecimal, lireMontantFacultatif } from "@/lib/saisie-montant";

export type EtatMandat = {
  erreur?: string;
  succes?: string;
  // Saisie renvoyée en erreur pour que le formulaire la repose (recette 22/08)
  valeurs?: Record<string, string>;
};

// Créer un mandat (brouillon) pour une personne mandante.
export async function creerMandat(
  orgId: string,
  personId: string,
  _etat: EtatMandat,
  formData: FormData
): Promise<EtatMandat> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const dateDebut = String(formData.get("date_debut") ?? "");
  if (!dateMandatValide(dateDebut)) return { erreur: "Renseignez une date de prise d’effet valide.", valeurs };
  const dateRapport = Number(formData.get("date_rapport") ?? 10);
  // Seuil facultatif (vide : le défaut de la base), lu sur le texte tel que tapé : champ en `type="text"` (VFL-07).
  const seuil = lireMontantFacultatif(formData.get("seuil_delegation"));
  if ("erreur" in seuil) return { erreur: seuil.erreur, valeurs };

  const { error } = await supabase.from("mandats").insert({
    organization_id: orgId,
    person_id: personId,
    etat: "brouillon",
    date_debut: dateDebut,
    date_rapport: dateRapport >= 1 && dateRapport <= 28 ? dateRapport : 10,
    seuil_delegation: seuil.montant,
    created_by: user.id,
  });
  if (error) return { erreur: `Création impossible : ${sansJargon(error.message)}`, valeurs };

  revalidatePath(`/agence/${orgId}/personnes/${personId}`);
  return { succes: "Mandat créé (brouillon)." };
}

// Ajouter un lot au mandat, avec son taux d'honoraires (RM-5.1.4). Les règles
// (lot du mandant, un seul mandat actif par lot) sont vérifiées en base.
export async function ajouterLigneMandat(
  orgId: string,
  personId: string,
  mandatId: string,
  _etat: EtatMandat,
  formData: FormData
): Promise<EtatMandat> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const valeurs = valeursDuFormulaire(formData);
  const lotId = String(formData.get("lot_id") ?? "");
  const tauxRaw = String(formData.get("taux_honoraires") ?? "").trim();
  if (!lotId) return { erreur: "Choisissez un lot.", valeurs };
  // Recette 22/08 : le taux est contractuel — pas de valeur posée en silence.
  if (!tauxRaw) return { erreur: "Indiquez le taux d'honoraires du lot.", valeurs };
  // Lu sur le texte tel que tapé (« 7,5 » vaut 7,5) : le champ est en `type="text"`, jamais `type="number"` qui
  // donne 75 à un navigateur non francophone — et 75 passe la borne 0-100 (VER-TS-02).
  const tauxLu = lireDecimal(tauxRaw);
  if ("erreur" in tauxLu) return { erreur: erreurDuChamp("Taux d'honoraires", tauxLu.erreur), valeurs };
  const taux = tauxLu.valeur;
  if (taux < 0 || taux > 100) {
    return { erreur: "Le taux d'honoraires doit être un pourcentage entre 0 et 100.", valeurs };
  }

  // Les lots et taux se composent en brouillon uniquement (recette 21/08) :
  // une fois le mandat parti à la signature, son contenu est celui du contrat.
  const { data: mandat } = await supabase
    .from("mandats")
    .select("etat")
    .eq("id", mandatId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!mandat) return { erreur: "Mandat introuvable.", valeurs };
  if (mandat.etat !== "brouillon") {
    return {
      erreur:
        "Les lots et taux d'un mandat se composent en brouillon — après signature, ils sont ceux du contrat.",
      valeurs,
    };
  }

  const { error } = await supabase.from("mandat_lignes").insert({
    organization_id: orgId,
    mandat_id: mandatId,
    lot_id: lotId,
    taux_honoraires: taux,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };

  revalidatePath(`/agence/${orgId}/personnes/${personId}`);
  return { succes: "Lot ajouté au mandat." };
}

// Retirer un lot d'un mandat en cours de composition — brouillon uniquement,
// pour la même raison que l'ajout.
export async function supprimerLigneMandat(
  orgId: string,
  personId: string,
  mandatId: string,
  ligneId: string
): Promise<EtatMandat> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const { data: mandat } = await supabase
    .from("mandats")
    .select("etat")
    .eq("id", mandatId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!mandat) return { erreur: "Mandat introuvable." };
  if (mandat.etat !== "brouillon") {
    return { erreur: "Seul un mandat en brouillon se recompose." };
  }

  const { error } = await supabase
    .from("mandat_lignes")
    .delete()
    .eq("id", ligneId)
    .eq("mandat_id", mandatId)
    .eq("organization_id", orgId);
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath(`/agence/${orgId}/personnes/${personId}`);
  return { succes: "Lot retiré du mandat." };
}

// Changer l'état du mandat (brouillon → à signer → actif → préavis → résilié).
// Chaque état n'accepte que son suivant ; un mandat résilié est historisé et ne
// bouge plus (recette 13/08 — verrouillé aussi par trigger en base).
const TRANSITIONS_MANDAT: Record<string, string> = {
  brouillon: "a_signer",
  a_signer: "actif",
  actif: "preavis",
  preavis: "resilie",
};

export async function changerEtatMandat(
  orgId: string,
  personId: string,
  mandatId: string,
  nouvelEtat: string,
  _etat: EtatMandat,
  _formData: FormData
): Promise<EtatMandat> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const { data: mandat } = await supabase
    .from("mandats")
    .select("etat")
    .eq("id", mandatId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!mandat) return { erreur: "Mandat introuvable." };
  if (mandat.etat === "resilie") {
    return { erreur: "Ce mandat est résilié : il est historisé et ne se modifie plus." };
  }
  // Porte de sortie (revue 23/08) : un mandat vide qui a quitté le brouillon
  // était une impasse — ni composable, ni résiliable, personne inarchivable.
  // Le retour en brouillon permet de le recomposer, puis d'avancer.
  const retourBrouillon = nouvelEtat === "brouillon" && mandat.etat !== "brouillon";
  if (!retourBrouillon && TRANSITIONS_MANDAT[mandat.etat] !== nouvelEtat) {
    return { erreur: "Ce changement d'état n'est pas permis depuis l'état actuel." };
  }
  // Une lecture commune aux deux directions : l'absence de lot autorise le
  // retour en brouillon, mais empêche de poursuivre le cycle du contrat.
  const { count, error: erreurLignes } = await supabase
    .from("mandat_lignes")
    .select("*", { count: "exact", head: true })
    .eq("mandat_id", mandatId)
    .eq("organization_id", orgId)
    .is("date_fin", null);
  if (erreurLignes || count === null) {
    return { erreur: "Impossible de vérifier les lots de ce mandat. Réessayez." };
  }
  if (retourBrouillon && count > 0) {
    return {
      erreur:
        "Ce mandat porte des lots : signé, son contenu est celui du contrat — il ne repasse pas en brouillon.",
    };
  }
  // Recette 21/08 puis 22/08 : un mandat vide traversait toute la chaîne
  // jusqu'à « résilié » sans jamais avoir porté de lot ni de taux. Le contrat
  // vit avec son contenu, ou pas du tout — sauf le retour prévu ci-dessus,
  // les mandats vides ne peuvent plus avancer, y compris vers la résiliation.
  if (!retourBrouillon && count === 0) {
    return {
      erreur:
        nouvelEtat === "a_signer"
          ? "Un mandat sans lot ne part pas à la signature : ajoutez au moins un lot avec son taux d'honoraires."
          : "Ce mandat ne porte ni lot ni taux : un contrat vide ne change plus d'état.",
    };
  }

  const { data: modifies, error } = await supabase
    .from("mandats")
    .update({ etat: nouvelEtat })
    .eq("id", mandatId)
    .eq("organization_id", orgId)
    .eq("etat", mandat.etat)
    .select("id");
  if (error) return { erreur: `Changement d'état impossible : ${sansJargon(error.message)}` };
  // 0 ligne touchée = l'état a changé entre la lecture et l'écriture
  if ((modifies ?? []).length === 0) {
    revalidatePath(`/agence/${orgId}/personnes/${personId}`);
    return { erreur: "Le mandat a changé entre-temps — l'écran vient d'être rechargé, revérifiez son état." };
  }

  revalidatePath(`/agence/${orgId}/personnes/${personId}`);
  return { succes: "État du mandat mis à jour." };
}

// Confier le mandat à un agent titulaire (RM-18.1.3/18.1.4) — vide : suivi
// par l'administrateur seul (aucun agent ne le voit en base). La réaffectation est libre pour un gérant ; la
// suppléance temporaire (RM-18.1.6/7) viendra avec sa propre mécanique.
export async function changerTitulaireMandat(
  orgId: string,
  personId: string,
  mandatId: string,
  _etat: EtatMandat,
  formData: FormData
): Promise<EtatMandat> {
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };

  const brut = String(formData.get("agent_account_id") ?? "").trim();
  const { error } = await supabase
    .from("mandats")
    .update({ agent_account_id: brut || null })
    .eq("id", mandatId)
    .eq("organization_id", orgId);
  if (error) return { erreur: sansJargon(error.message) };

  revalidatePath(`/agence/${orgId}/personnes/${personId}`);
  revalidatePath(`/agence/${orgId}`);
  revalidatePath(`/agence/${orgId}/parc`);
  return { succes: brut ? "Mandat confié." : "Mandat suivi par l'administrateur : aucun agent ne le voit." };
}

function dateMandatValide(value:string):boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}

export async function modifierDateMandat(orgId:string, personId:string, mandatId:string, _etat:EtatMandat, formData:FormData):Promise<EtatMandat> {
  const {supabase,user}=await verifierGerant(orgId);
  if(!user) return {erreur:"Accès refusé."};
  const valeurs=valeursDuFormulaire(formData);
  const dateDebut=String(formData.get("date_debut")??"");
  if(!dateMandatValide(dateDebut)) return {erreur:"Renseignez une date de prise d’effet valide.",valeurs};
  const {data,error}=await supabase.from("mandats").update({date_debut:dateDebut})
    .eq("id",mandatId).eq("organization_id",orgId).eq("person_id",personId).eq("etat","brouillon").select("id").maybeSingle();
  if(error) return {erreur:sansJargon(error.message),valeurs};
  if(!data) return {erreur:"Seul un mandat en brouillon peut être modifié.",valeurs};
  revalidatePath(`/agence/${orgId}/personnes/${personId}`);
  return {succes:"Date de prise d’effet enregistrée."};
}
