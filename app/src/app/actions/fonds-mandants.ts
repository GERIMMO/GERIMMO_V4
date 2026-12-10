"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lireCleEnvoi } from "@/lib/cle-envoi";
import { montantComptable } from "@/lib/comptabilite-generale";
import { TYPES_FONDS, TITULAIRES_FONDS } from "@/lib/fonds-mandants";
import { sansJargon } from "@/lib/erreurs";
import { verifierGerant } from "@/lib/ged-acces";
import { estUuid } from "@/lib/identifiants";
import { baseDepuisRacine } from "@/lib/racine-espace";
import { MOIS_BANCAIRE, moisSuivant, type MouvementRapproche } from "@/lib/rapprochement-bancaire";
import { lireDateReleve, OPERATIONS_MAX_RELEVE } from "@/lib/releve-bancaire";
import { verifierDateDejaPassee } from "@/lib/saisie-montant";

export type EtatFonds = { erreur?: string; succes?: string };
const texte = (f: FormData, nom: string) => String(f.get(nom) ?? "").trim();
const message = (erreur: { code?: string; message: string }) =>
  erreur.code === "P0001" ? sansJargon(erreur.message) : "Impossible d’enregistrer ce mouvement. Vérifiez la saisie ou réessayez.";
const valide = (montant: unknown) => Number.isSafeInteger(montant) && Math.abs(montant as number) <= 999999999999;

async function acces(orgId: string) {
  if (!estUuid(orgId)) return null;
  const { supabase, user, role } = await verifierGerant(orgId);
  return user && role === "admin_agence" ? { supabase, adresse: `${baseDepuisRacine(orgId)}/comptabilite/fonds-mandants` } : null;
}

export async function ouvrirCompteFonds(orgId: string, _etat: EtatFonds, f: FormData): Promise<EtatFonds> {
  const a = await acces(orgId);
  if (!a) return { erreur: "Accès refusé." };
  const debut = texte(f, "debut");
  if (!MOIS_BANCAIRE.test(debut) || verifierDateDejaPassee(debut)) return { erreur: "Choisissez le premier jour du mois où commence le suivi." };
  const { data, error } = await a.supabase.rpc("ouvrir_compte_fonds_mandants", { p_org: orgId, p_libelle: texte(f, "compte"), p_debut: debut });
  if (error || !estUuid(data)) return { erreur: error ? message(error) : "Impossible d’ouvrir ce compte." };
  revalidatePath(a.adresse);
  redirect(`${a.adresse}?compte=${data}&mois=${debut.slice(0, 7)}`);
}

export async function noterMouvementFonds(orgId: string, compte: string, annule: string | null, f: FormData): Promise<EtatFonds> {
  const a = await acces(orgId);
  if (!a || !estUuid(compte) || (annule !== null && !estUuid(annule))) return { erreur: "Accès refusé." };
  const cle = lireCleEnvoi(f.get("cle_envoi"));
  if ("erreur" in cle) return cle;
  const mandat = texte(f, "mandat");
  const jour = texte(f, "jour");
  const type = texte(f, "type");
  const titulaire = texte(f, "titulaire");
  const titulaireLibre = type === "solde_ouverture" || type === "transfert_entrant" || type === "transfert_sortant";
  const montant = montantComptable(texte(f, "montant"));
  const tva = montantComptable(texte(f, "tva"));
  if (!annule && (!estUuid(mandat) || !jour || verifierDateDejaPassee(jour) || !Object.hasOwn(TYPES_FONDS, type) ||
      (titulaireLibre && !Object.hasOwn(TITULAIRES_FONDS, titulaire)) || !montant || tva === null)) {
    return { erreur: "Vérifiez le mandat, la date et les montants du mouvement." };
  }
  const { error } = await a.supabase.rpc("enregistrer_mouvement_fonds", {
    p_org: orgId, p_compte: compte, p_id: cle.cle, p_mandat: annule ? null : mandat, p_jour: annule ? null : jour,
    p_type: annule ? null : type, p_titulaire: annule || !titulaireLibre ? null : titulaire, p_montant: montant, p_tva: tva,
    p_piece: texte(f, "piece"), p_annule: annule,
  });
  if (error) return { erreur: message(error) };
  revalidatePath(a.adresse);
  return { succes: annule ? "Contre-écriture enregistrée." : "Mouvement enregistré." };
}

export async function confirmerRapprochementFonds(orgId: string, compte: string, demande: {
  mois: string; version: number; ouverture: number; cloture: number; mouvements: MouvementRapproche[]; horsReleve: string[];
}): Promise<{ erreur: string } | { confirme: true }> {
  const a = await acces(orgId);
  if (!a || !estUuid(compte)) return { erreur: "Accès refusé." };
  if (!demande || typeof demande.mois !== "string" || !MOIS_BANCAIRE.test(demande.mois) ||
      !Number.isSafeInteger(demande.version) || demande.version < 0 || demande.version >= 2147483647 ||
      !valide(demande.ouverture) || !valide(demande.cloture) || !Array.isArray(demande.mouvements) ||
      demande.mouvements.length > OPERATIONS_MAX_RELEVE || !Array.isArray(demande.horsReleve) || demande.horsReleve.length) {
    return { erreur: "Vérifiez le mois et les deux soldes du compte." };
  }
  const limite = moisSuivant(demande.mois);
  if (demande.mouvements.some(m => !m || typeof m.jour !== "string" || lireDateReleve(m.jour) !== m.jour ||
      m.jour < demande.mois || m.jour >= limite || !valide(m.centimes) || !m.centimes || m.motif !== null ||
      !Array.isArray(m.ecritures) || !m.ecritures.length || m.ecritures.length > 60 || !m.ecritures.every(estUuid))) {
    return { erreur: "Rapprochez toutes les opérations de ce relevé." };
  }
  const { error } = await a.supabase.rpc("rapprocher_fonds_mandants", {
    p_org: orgId, p_compte: compte, p_mois: demande.mois, p_version: demande.version, p_ouverture: demande.ouverture,
    p_cloture: demande.cloture, p_mouvements: demande.mouvements.map(({ jour, centimes, ecritures }) => ({ jour, centimes, ecritures })),
  });
  if (error) return { erreur: message(error) };
  revalidatePath(a.adresse);
  return { confirme: true };
}
