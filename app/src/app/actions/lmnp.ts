"use server";
// LMNP AU RÉEL — enregistrer ou retirer une immobilisation du registre (29/11/2026).
// L'écriture passe par les fonctions de la base (20261129120000), qui revérifient tout : droits, détention, dates,
// terrain sans durée. Ici on lit seulement la saisie et on rend un message clair.
import { lireAnneeExercice } from "@/lib/annee-exercice";
import { revalidatePath } from "next/cache";
import { verifierGerant } from "@/lib/ged-acces";
import { sansJargon } from "@/lib/erreurs";
import { lireConventionJours } from "@/lib/lmnp/lecture";
import { erreurDuChamp, lireDecimal, lireMontantAvecEspaces } from "@/lib/saisie-montant";

export type EtatRegistreLmnp = { erreur?: string; succes?: string };

const NATURES = ["terrain", "structure", "composant", "mobilier", "travaux", "frais_acquisition"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const texte = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function acces(orgId: string) {
  const a = await verifierGerant(orgId);
  return { ...a, autorise: !!a.user && a.role === "proprietaire_direct" };
}

export async function enregistrerImmobilisationLmnp(orgId: string, _etat: EtatRegistreLmnp, f: FormData): Promise<EtatRegistreLmnp> {
  const { supabase, autorise } = await acces(orgId);
  if (!autorise) return { erreur: "Accès refusé." };
  const id = texte(f, "id"), personne = texte(f, "personne"), lot = texte(f, "lot"), nature = texte(f, "nature");
  if (![id, personne, lot].every(v => UUID.test(v))) return { erreur: "Formulaire incomplet : rechargez la page." };
  if (!(NATURES as readonly string[]).includes(nature)) return { erreur: "Choisissez la nature de l'élément." };
  const libelle = texte(f, "libelle");
  if (libelle.length < 2 || libelle.length > 200) return { erreur: "Indiquez une désignation (2 à 200 caractères)." };
  const valeur = lireMontantAvecEspaces(f.get("valeur"));
  if ("erreur" in valeur) return { erreur: erreurDuChamp("Prix de revient", valeur.erreur) };
  const acquis = texte(f, "acquis_le"), service = texte(f, "mise_en_service"), sortie = texte(f, "sortie_le");
  if (!DATE.test(acquis) || !DATE.test(service)) return { erreur: "Indiquez la date d'acquisition et la date de mise en service." };
  if (sortie && !DATE.test(sortie)) return { erreur: "Date de sortie invalide." };
  let duree: number | null = null;
  if (nature !== "terrain") {
    const lue = lireDecimal(f.get("duree"));
    if ("erreur" in lue) return { erreur: erreurDuChamp("Durée d'amortissement (années)", lue.erreur) };
    duree = lue.valeur;
  }
  const { error } = await supabase.rpc("enregistrer_immobilisation_lmnp", {
    p_id: id, p_personne: personne, p_lot: lot, p_nature: nature, p_libelle: libelle,
    p_valeur_cents: Math.round(valeur.montant * 100), p_acquis_le: acquis, p_mise_en_service: service,
    p_duree_annees: duree, p_sortie_le: sortie || null,
  });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/comptabilite/lmnp`);
  return { succes: "Élément enregistré au registre. Le calcul est mis à jour." };
}

export async function retirerImmobilisationLmnp(orgId: string, id: string, _etat: EtatRegistreLmnp, _f: FormData): Promise<EtatRegistreLmnp> {
  const { supabase, autorise } = await acces(orgId);
  if (!autorise) return { erreur: "Accès refusé." };
  if (!UUID.test(id)) return { erreur: "Élément introuvable." };
  const { error } = await supabase.rpc("retirer_immobilisation_lmnp", { p_id: id });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/comptabilite/lmnp`);
  return { succes: "Élément retiré du calcul. Il reste conservé, avec sa trace." };
}

export async function classerDepenseLmnp(orgId: string, ecritureId: string, classement: "charge" | "immobilisation", _etat: EtatRegistreLmnp, _f: FormData): Promise<EtatRegistreLmnp> {
  const { supabase, autorise } = await acces(orgId);
  if (!autorise) return { erreur: "Accès refusé." };
  if (!UUID.test(ecritureId) || !["charge", "immobilisation"].includes(classement)) return { erreur: "Dépense introuvable." };
  const { error } = await supabase.rpc("classer_ecriture_lmnp", { p_ecriture: ecritureId, p_classement: classement });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/comptabilite/lmnp`);
  return { succes: classement === "charge" ? "Comptée en charge de l'année." : "Notée comme élément du registre : elle n'est plus comptée en charge." };
}

/** Un montant facultatif en euros : vide vaut 0, sinon lu comme les autres montants (au centime, sans exposant). */
function centimesFacultatifs(brut: FormDataEntryValue | null): number | { erreur: string } {
  if (!String(brut ?? "").trim()) return 0;
  const lu = lireMontantAvecEspaces(brut);
  return "erreur" in lu ? { erreur: lu.erreur } : Math.round(lu.montant * 100);
}

export async function enregistrerReportsLmnp(orgId: string, personne: string, annee: number, _etat: EtatRegistreLmnp, f: FormData): Promise<EtatRegistreLmnp> {
  const { supabase, autorise } = await acces(orgId);
  if (!autorise) return { erreur: "Accès refusé." };
  if (!UUID.test(personne) || !Number.isInteger(annee)) return { erreur: "Formulaire incomplet : rechargez la page." };
  const differes = centimesFacultatifs(f.get("differes"));
  if (typeof differes !== "number") return { erreur: erreurDuChamp("Amortissements différés", differes.erreur) };
  const deficits: { annee: number; montant_cents: number }[] = [];
  for (let a = annee - 10; a < annee; a++) {
    const montant = centimesFacultatifs(f.get(`deficit_${a}`));
    if (typeof montant !== "number") return { erreur: erreurDuChamp(`Déficit de ${a}`, montant.erreur) };
    if (montant > 0) deficits.push({ annee: a, montant_cents: montant });
  }
  const { error } = await supabase.rpc("enregistrer_reports_lmnp", {
    p_personne: personne, p_annee: annee, p_differes_cents: differes, p_deficits: deficits, p_justification: texte(f, "justification"),
  });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/comptabilite/lmnp`);
  return { succes: "Reports enregistrés dans une nouvelle version. Le calcul est mis à jour." };
}

/**
 * La convention de décompte des jours du détenteur (30/11/2026), enregistrée par la base dans une nouvelle version
 * (20261130120000). Elle remplace le choix d'affichage : l'écran et l'export lisent la convention enregistrée.
 */
export async function enregistrerConventionJoursLmnp(orgId: string, personne: string, _etat: EtatRegistreLmnp, f: FormData): Promise<EtatRegistreLmnp> {
  const { supabase, autorise } = await acces(orgId);
  if (!autorise) return { erreur: "Accès refusé." };
  if (!UUID.test(personne)) return { erreur: "Formulaire incomplet : rechargez la page." };
  const jours = texte(f, "jours");
  if (jours !== "360" && jours !== "exacts") return { erreur: "Choisissez le décompte des jours : année de 360 jours ou jours exacts." };
  const convention = jours === "360" ? "annee_360" : "jours_exacts";
  const libelle = convention === "annee_360" ? "année de 360 jours" : "jours exacts";
  // Le décompte en place avant l'appel : la base n'écrit rien quand il est renvoyé à l'identique, et le message le dit.
  const avant = await lireConventionJours(supabase, orgId, personne);
  const { error } = await supabase.rpc("enregistrer_convention_jours_lmnp", { p_personne: personne, p_convention: convention });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/comptabilite/lmnp`);
  if (avant?.enregistreeLe && avant.convention === convention) return { succes: `Décompte inchangé : ${libelle}, déjà enregistré.` };
  return { succes: `Décompte des jours enregistré : ${libelle}. Le calcul et l’export le suivent.` };
}

export async function enregistrerChargeActiviteLmnp(orgId: string, _etat: EtatRegistreLmnp, f: FormData): Promise<EtatRegistreLmnp> {
  const { supabase, autorise } = await acces(orgId);
  if (!autorise) return { erreur: "Accès refusé." };
  const id = texte(f, "id"), personne = texte(f, "personne"), annee = lireAnneeExercice(texte(f, "annee"));
  if (!UUID.test(id) || !UUID.test(personne) || annee === null) return { erreur: "Formulaire incomplet : rechargez la page." };
  const libelle = texte(f, "libelle");
  if (libelle.length < 2 || libelle.length > 200) return { erreur: "Indiquez une désignation (2 à 200 caractères)." };
  const montant = lireMontantAvecEspaces(f.get("montant"));
  if ("erreur" in montant) return { erreur: erreurDuChamp("Montant", montant.erreur) };
  const { error } = await supabase.rpc("enregistrer_charge_activite_lmnp", {
    p_id: id, p_personne: personne, p_annee: annee, p_libelle: libelle, p_montant_cents: Math.round(montant.montant * 100),
  });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/comptabilite/lmnp`);
  return { succes: "Frais enregistré. Le calcul est mis à jour." };
}

export async function retirerChargeActiviteLmnp(orgId: string, id: string, _etat: EtatRegistreLmnp, _f: FormData): Promise<EtatRegistreLmnp> {
  const { supabase, autorise } = await acces(orgId);
  if (!autorise) return { erreur: "Accès refusé." };
  if (!UUID.test(id)) return { erreur: "Frais introuvable." };
  const { error } = await supabase.rpc("retirer_charge_activite_lmnp", { p_id: id });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/comptabilite/lmnp`);
  return { succes: "Frais retiré du calcul. Il reste conservé, avec sa trace." };
}
