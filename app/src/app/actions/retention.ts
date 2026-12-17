"use server";

import { sansJargon } from "@/lib/erreurs";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { verifierAvantEffet } from "@/lib/controle-effets";

export async function modifierDureeConservation(input: { categorie: string; mois: number; revision: number; motif: string; confirme: boolean }): Promise<{ erreur?: string }> {
  const db = await createClient();
  const droit = await db.rpc("is_permanent_super_admin");
  if (droit.error || droit.data !== true) return { erreur: "Réservé au compte de supervision permanent, avec son second facteur." };
  if (!input || input.confirme !== true || typeof input.categorie !== "string" || !/^[a-z_]+:[a-z_]+$/.test(input.categorie)
      || !Number.isInteger(input.mois) || input.mois < 0 || input.mois > 240
      || !Number.isSafeInteger(input.revision) || input.revision < 0
      || typeof input.motif !== "string" || input.motif.trim().length < 10 || input.motif.trim().length > 1000) {
    return { erreur: "Vérifiez la durée, le motif et la confirmation." };
  }
  const r = await db.rpc("modifier_duree_conservation", { p_categorie: input.categorie, p_duree_mois: input.mois, p_revision: input.revision, p_motif: input.motif.trim() });
  if (r.error) return { erreur: r.error.code === "40001" ? "Cette durée a changé dans une autre session. Rechargez la page." : r.error.code === "22023" ? sansJargon(r.error.message) : "Enregistrement refusé. Aucune durée n’a été modifiée." };
  if (!r.data || typeof r.data.modifiee !== "boolean") return { erreur: "Enregistrement non confirmé. Rechargez la page avant de réessayer." };
  for (const path of ["/admin/conservation", "/admin/journaux", "/admin/donnees", "/confidentialite"]) revalidatePath(path);
  return {};
}

export type BilanConservation = {
  erreur?: string;
  /** `echus` vaut null pour une catégorie du catalogue dont le nettoyage n'est pas encore écrit (plan du 23/10, lot 2). */
  categories?: { categorie: string; libelle: string; duree_mois: number; actif: boolean; echus: number | null }[];
  preuves_protegees?: number;
  /**
   * Les catégories du catalogue que ce bilan ne compte pas (audit « concurrent hostile » du 02/12/2026, complément de
   * Codex : 46 catégories listées pour 58 au catalogue, sans explication). Ce sont les registres techniques
   * (`journal:*` hors journaux d'audit et d'abonnement) : `simuler_conservation_contacts` les écarte, et leur
   * nettoyage s'applique chaque nuit par `appliquer_retention`. `null` si le catalogue n'a pas pu être relu.
   */
  hors_bilan?: { categorie: string; libelle: string }[] | null;
};
export async function simulerConservation(): Promise<BilanConservation> {
  const db = await createClient();
  const droit = await db.rpc("is_permanent_super_admin");
  if (droit.error || droit.data !== true) return { erreur: "Réservé au compte de supervision, avec la vérification de sécurité." };
  const resultat = await db.rpc("simuler_conservation_contacts");
  if (resultat.error || !resultat.data || resultat.data.suppressions !== 0 || !Array.isArray(resultat.data.categories)) {
    return { erreur: "Le bilan est indisponible. Aucun nettoyage n’a été lancé." };
  }
  const catalogue = await db.from("retention_rules").select("data_type,libelle").order("libelle");
  const comptees = new Set((resultat.data.categories as { categorie: string }[]).map((c) => c.categorie));
  const horsBilan = catalogue.error || !catalogue.data ? null
    : (catalogue.data as { data_type: string; libelle: string }[]).filter((r) => !comptees.has(r.data_type)).map((r) => ({ categorie: r.data_type, libelle: r.libelle }));
  return { categories: resultat.data.categories, preuves_protegees: resultat.data.preuves_protegees, hors_bilan: horsBilan };
}

export type ResultatPurge = {
  erreur?: string;
  journaux?: Record<string, number>;
  documents_purges?: number;
  fichiers_supprimes?: number;
};

// Lancement manuel de la purge (Super Admin) : applique les règles de
// conservation en base puis vide la file de suppression physique via
// l'API Storage (le SQL ne peut pas supprimer dans storage.objects).
// La même purge tourne chaque nuit à 03h00 via pg_cron ; depuis le 27/09, les
// fichiers mis en file la nuit sont supprimés physiquement par la tâche
// planifiée `purge` (/api/cron/equipes?mission=purge, 03:40 UTC). Ce bouton
// reste le moyen de lancer les deux sans attendre.
export async function lancerPurge(): Promise<ResultatPurge> {
  const supabase = await createClient();
  const { data: estSuperAdmin } = await supabase.rpc("is_super_admin");
  if (!estSuperAdmin) return { erreur: "Réservé au super admin." };

  const { data, error } = await supabase.rpc("appliquer_retention");
  if (error) return { erreur: `Purge en échec : ${sansJargon(error.message)}` };

  // D06 : un arrêt d'urgence couvre la purge, aussi quand on la lance à la main. La base n'a rien supprimé ;
  // les fichiers en attente ne doivent pas l'être non plus, sans quoi l'arrêt ne retiendrait que la moitié du geste.
  if (data?.arret_en_cours === true) {
    return { erreur: "Un arrêt d’urgence est en cours : rien n’a été supprimé. Levez l’arrêt dans « Relais et arrêts » avant de relancer le nettoyage." };
  }

  // Suppression physique des fichiers en file. On ne marque « supprimé » que
  // ce que l'API a réellement supprimé : un chemin resté en file sera retenté
  // au prochain passage plutôt que perdu de vue.
  let fichiersSupprimes = 0;
  const { data: enAttente } = await supabase
    .from("purge_fichiers")
    .select("id, storage_path")
    .is("deleted_at", null)
    .order("queued_at", { ascending: true })
    .limit(500);
  if (enAttente && enAttente.length > 0) {
    const { data: autorises, error: erreurReservation } = await supabase.rpc("reserver_fichiers_purge", { p_ids: enAttente.map(f => f.id) });
    if (erreurReservation || !Array.isArray(autorises)) return { erreur: "Aucun fichier supprimé : la vérification de ses références est indisponible." };
    if (autorises.length === 0) return { erreur: "Les fichiers restent protégés : leurs références doivent être vérifiées. La file est conservée." };
    const lignes = autorises as { id: string; storage_path: string; objet_present: boolean }[];
    const presents = lignes.filter((f) => f.objet_present === true);
    try {
      await verifierAvantEffet(supabase, "purge");
    } catch {
      return { erreur: "La suppression des fichiers est suspendue. La file est conservée." };
    }
    const { data: supprimes } = presents.length
      ? await supabase.storage.from("documents").remove(presents.map((f) => f.storage_path))
      : { data: [] };
    const cheminsSupprimes = new Set((supprimes ?? []).map((o) => o.name));
    const idsSupprimes = lignes.filter((f) => f.objet_present === false || cheminsSupprimes.has(f.storage_path)).map((f) => f.id);
    if (idsSupprimes.length > 0) {
      const { error: erreurMarque } = await supabase
        .from("purge_fichiers")
        .update({ deleted_at: new Date().toISOString() })
        .in("id", idsSupprimes);
      if (!erreurMarque) fichiersSupprimes = idsSupprimes.length;
    }
  }

  revalidatePath("/admin/journaux");
  return {
    journaux: data?.journaux ?? {},
    documents_purges: data?.documents_purges ?? 0,
    fichiers_supprimes: fichiersSupprimes,
  };
}
