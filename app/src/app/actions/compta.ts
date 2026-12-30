"use server";

import { ventilerTeom } from "@/lib/ventilation-teom";
import { sansJargon } from "@/lib/erreurs";
import { revalidatePath } from "next/cache";
import { verifierGerant } from "@/lib/ged-acces";
import { remettreRapportMensuel } from "@/lib/rapports-mensuels";
import { aujourdhuiParis } from "@/lib/ged";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { erreurDuChamp, lireMontant, lireMontantFacultatif } from "@/lib/saisie-montant";
import { estRejeuCleEnvoi, lireCleEnvoi, messageDejaEnregistre } from "@/lib/cle-envoi";
import { categorieDepenseDeSaisie } from "@/lib/fiscal";

export type EtatCompta = {
  erreur?: string;
  champErreur?: "categorie" | "montant" | "teom" | "bien_id" | "lot_id";
  succes?: string;
  // Saisie renvoyée en erreur pour que le formulaire la repose (recette 22/08)
  valeurs?: Record<string, string>;
  documentId?: string;
  // D05, PR178-B-06 : cet envoi (même clé) était déjà enregistré. `succes` le dit ; rien n'a été écrit de plus.
  dejaEnregistre?: boolean;
};

// Audit des gestes du 30/11 (D5) : le champ « mois » (`<input type="month">`) est un champ de texte libre dans les
// navigateurs qui ne connaissent pas ce type. Une saisie comme « 10/2026 » partait telle quelle à la base, qui répondait
// par son message brut (« invalid input syntax for type date »). On la refuse ici, en disant quoi écrire.
// Années 1900 à 2099 : tout ce que le motif admet est une date que la base sait lire.
const MOIS_SAISI = /^(19|20)\d{2}-(0[1-9]|1[0-2])$/;
const MOIS_MAL_ECRIT = "Écrivez le mois sous la forme AAAA-MM, par exemple 2026-10 pour octobre 2026.";
const CHOISIR_CATEGORIE = "Choisissez une catégorie de dépense dans la liste.";

// Générer le rapport de gestion d'un mandat pour un mois (clôture requise).
export async function genererRapport(
  orgId: string,
  mandatId: string,
  _etat: EtatCompta,
  formData: FormData
): Promise<EtatCompta> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "generation_rapport", cible: mandatId });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const mois = String(formData.get("mois") ?? "").trim();
  if (!mois) return { erreur: "Choisissez le mois.", valeurs };
  if (!MOIS_SAISI.test(mois)) return { erreur: MOIS_MAL_ECRIT, valeurs };
  const { error } = await supabase.rpc("generer_rapport", { p_mandat: mandatId, p_mois: `${mois}-01` });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  revalidatePath(`/agence/${orgId}/mandats`);
  return { succes: "Rapport généré (à valider)." };
}

// Valider et envoyer le rapport au mandant (fige + email + alerte versement J+15).
export async function envoyerRapport(
  orgId: string,
  rapportId: string,
  _etat: EtatCompta,
  formData: FormData
): Promise<EtatCompta> {
  const { supabase, user, role } = await verifierGerant(orgId, { geste: "envoi_rapport", cible: rapportId });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const commentaire = String(formData.get("commentaire") ?? "").trim() || null;
  const resultat = await remettreRapportMensuel(supabase, user, orgId, rapportId, commentaire, role ?? "");
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  revalidatePath(`/agence/${orgId}/mandats`);
  revalidatePath(`/agence/${orgId}/documents`);
  return { ...resultat, ...(resultat.erreur ? { valeurs } : {}) };
}

export async function enregistrerVersement(
  orgId: string,
  rapportId: string,
  _etat: EtatCompta,
  formData: FormData
): Promise<EtatCompta> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "versement_proprietaire", cible: rapportId });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const montantSaisi = String(formData.get("montant") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim();
  if (!montantSaisi || !date) return { erreur: "Montant et date du versement obligatoires.", valeurs };
  // Lu sur le texte tel que tapé (« 840,00 » vaut 840) : le champ est en `type="text"`, jamais `type="number"`
  // qui donne 84000 à un navigateur non francophone (VFL-07).
  const lu = lireMontant(montantSaisi);
  if ("erreur" in lu) return { erreur: lu.erreur, valeurs };
  const { error } = await supabase.rpc("enregistrer_versement", {
    p_rapport: rapportId,
    p_montant: lu.montant,
    p_date: date,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  revalidatePath(`/agence/${orgId}/mandats`);
  return { succes: "Versement enregistré." };
}

export async function ajouterEcriture(
  orgId: string,
  _etat: EtatCompta,
  formData: FormData
): Promise<EtatCompta> {
  const { supabase, user, role } = await verifierGerant(orgId, { geste: "ecriture_comptable" });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const categorie = String(formData.get("categorie") ?? "").trim();
  const sens = String(formData.get("sens") ?? "");
  const lu = lireMontant(formData.get("montant"));
  if (sens !== "recette" && sens !== "depense") return { erreur: "Sens invalide.", valeurs };
  if (!categorie) return { erreur: sens === "depense" ? CHOISIR_CATEGORIE : "Indiquez la catégorie de la recette.", champErreur: "categorie", valeurs };
  if ("erreur" in lu) return { erreur: lu.erreur, champErreur: "montant", valeurs };
  const montant = lu.montant;
  // La part de TEOM se lit sur le texte tel que tapé (« 168,50 » vaut 168,5) : champ en `type="text"` (VER-TS-02).
  // Vide : pas de TEOM, zéro. Un texte illisible est refusé en disant quoi écrire.
  const teomLue = lireMontantFacultatif(formData.get("teom"));
  if ("erreur" in teomLue) return { erreur: erreurDuChamp("Part de TEOM", teomLue.erreur), champErreur: "teom", valeurs };
  let parts;
  try {
    parts = ventilerTeom(montant, teomLue.montant ?? 0, categorie, sens);
  } catch (erreur) {
    return { erreur: (erreur as Error).message, champErreur: "teom", valeurs };
  }
  // D05 (PR178-B-06) : la même saisie ne s'écrit qu'une fois. La clé du formulaire est posée sur la PREMIÈRE ligne
  // (une saisie ventilée en écrit deux, dans une seule instruction : le rejeu est refusé tout entier).
  const cleLue = lireCleEnvoi(formData.get("cle_envoi"));
  if ("erreur" in cleLue) return { erreur: cleLue.erreur, valeurs };
  const cle = cleLue.cle;
  const dejaEnregistree = async (): Promise<EtatCompta> => {
    const { data: ligne } = await supabase
      .from("ecritures")
      .select("montant, date_piece")
      .eq("organization_id", orgId)
      .eq("cle_envoi", cle)
      .maybeSingle();
    revalidatePath(`/agence/${orgId}/comptabilite`);
    revalidatePath(`/agence/${orgId}/loyers`);
    return {
      succes: messageDejaEnregistre({
        objet: "Cette écriture",
        feminin: true,
        // Une saisie ventilée porte la clé sur sa première ligne seulement : son montant n'est pas celui de la saisie.
        montant: ligne && parts.length === 1 ? Number(ligne.montant) : null,
        date: ligne && parts.length === 1 ? ligne.date_piece : null,
      }),
      dejaEnregistre: true,
    };
  };
  const { data: connue, error: erreurLecture } = await supabase
    .from("ecritures")
    .select("montant")
    .eq("organization_id", orgId)
    .eq("cle_envoi", cle)
    .maybeSingle();
  if (erreurLecture) {
    return { erreur: "Impossible de vérifier que cette écriture n’est pas déjà enregistrée. Réessayez.", valeurs };
  }
  if (connue) return dejaEnregistree();
  // Un ancien envoi déjà enregistré doit encore être reconnu même si sa catégorie était libre.
  if (sens === "depense" && !categorieDepenseDeSaisie(categorie)) {
    return { erreur: CHOISIR_CATEGORIE, champErreur: "categorie", valeurs };
  }
  const lotId = String(formData.get("lot_id") ?? "").trim();
  if (role === "agent" && !lotId) return { erreur: "Choisissez un lot.", champErreur: "lot_id", valeurs };
  const { error } = await supabase.from("ecritures").insert(parts.map((part, rang) => ({
    organization_id: orgId,
    ...part,
    sens,
    date_piece: String(formData.get("date_piece") ?? "").trim() || undefined,
    date_imputation: String(formData.get("date_imputation") ?? "").trim() || undefined,
    libelle: String(formData.get("libelle") ?? "").trim() || null,
    lot_id: lotId || null,
    cle_envoi: rang === 0 ? cle : null,
  })));
  if (error) {
    // Deux envois de la même clé se sont croisés : l'autre a gagné, celui-ci n'a rien écrit.
    if (estRejeuCleEnvoi(error)) return dejaEnregistree();
    return { erreur: sansJargon(error.message), valeurs };
  }
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  // Le journal alimente aussi le récapitulatif fiscal du propriétaire direct.
  revalidatePath(`/agence/${orgId}/comptabilite/fiscal`);
  return { succes: "Écriture enregistrée." };
}

/** Violation de l'index unique `ecritures_une_contre_ecriture_par_origine` : l'écriture d'origine a déjà sa contre-écriture. */
function estContreEcritureDejaPassee(erreur: { code?: string | null; message?: string | null; details?: string | null }): boolean {
  return erreur.code === "23505" && /ecritures_une_contre_ecriture_par_origine/.test(`${erreur.message ?? ""} ${erreur.details ?? ""}`);
}

export async function passerContreEcriture(
  orgId: string,
  ecritureId: string,
  _etat: EtatCompta,
  formData: FormData
): Promise<EtatCompta> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "contre_ecriture", cible: ecritureId });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const motif = String(formData.get("motif") ?? "").trim();
  const { error } = await supabase.rpc("contre_ecriture", { p_ecriture: ecritureId, p_motif: motif });
  // Audit des gestes du 30/11 (D3) : second envoi de la même annulation (double clic, deux onglets). La base n'écrit
  // rien (une seule contre-écriture par écriture d'origine), mais son refus d'unicité passait pour une panne à réessayer.
  if (error && estContreEcritureDejaPassee(error)) {
    revalidatePath(`/agence/${orgId}/comptabilite`);
    return { erreur: "Cette écriture est déjà annulée : sa contre-écriture figure au journal. Rien n’a été écrit une seconde fois.", valeurs };
  }
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  revalidatePath(`/agence/${orgId}/comptabilite/fiscal`);
  return { succes: "Contre-écriture passée." };
}

// Ventiler une dépense au niveau du bien : une écriture par lot via la clé.
export async function ventilerDepense(
  orgId: string,
  _etat: EtatCompta,
  formData: FormData
): Promise<EtatCompta> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "ventilation_depense" });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const bienId = String(formData.get("bien_id") ?? "");
  const categorie = categorieDepenseDeSaisie(String(formData.get("categorie") ?? "").trim());
  const lu = lireMontant(formData.get("montant"));
  if (!bienId) return { erreur: "Choisissez le bien.", champErreur: "bien_id", valeurs };
  if (!categorie) return { erreur: CHOISIR_CATEGORIE, champErreur: "categorie", valeurs };
  if ("erreur" in lu) return { erreur: lu.erreur, champErreur: "montant", valeurs };
  const montant = lu.montant;
  const { data, error } = await supabase.rpc("ventiler_depense_bien", {
    p_bien: bienId,
    p_categorie: categorie.valeur,
    p_montant: montant,
    p_date_piece: String(formData.get("date_piece") ?? "").trim() || aujourdhuiParis(),
    p_date_imputation: String(formData.get("date_imputation") ?? "").trim() || aujourdhuiParis(),
    p_libelle: String(formData.get("libelle") ?? "").trim() || categorie.valeur,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  revalidatePath(`/agence/${orgId}/comptabilite/fiscal`);
  return { succes: `Dépense ventilée en ${data ?? 0} écriture(s).` };
}

export async function cloturerMois(
  orgId: string,
  _etat: EtatCompta,
  formData: FormData
): Promise<EtatCompta> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "cloture_mois" });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const mois = String(formData.get("mois") ?? "").trim();
  if (!mois) return { erreur: "Mois obligatoire.", valeurs };
  if (!MOIS_SAISI.test(mois)) return { erreur: MOIS_MAL_ECRIT, valeurs };
  const { error } = await supabase.rpc("cloturer_mois", { p_org: orgId, p_mois: `${mois}-01` });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  return { succes: "Mois clôturé." };
}
