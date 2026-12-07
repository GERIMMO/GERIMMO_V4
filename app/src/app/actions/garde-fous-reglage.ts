'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { PLAFOND_COURRIELS_MAX, PLAFOND_COURRIELS_MIN } from '@/lib/garde-fous';
import { TAILLE_FICHIER_MAX_MO, TAILLE_FICHIER_MIN_MO } from '@/lib/taille-fichiers';

export type RetourGardeFous = { erreur?: string; succes?: string };

function entier(valeur: FormDataEntryValue | null): number | null {
  if (typeof valeur !== 'string' || !/^\s*\d{1,4}\s*$/.test(valeur)) return null;
  return Number.parseInt(valeur, 10);
}

/**
 * Mission Thira, phase 3 (06/12/2026) : le superviseur permanent règle le plafond d'e-mails par espace et par jour et la
 * taille maximale d'un fichier. La base refait le contrôle d'accès et les bornes, puis journalise le geste
 * (supervision_operations, action « garde_fous »). Le changement vaut tout de suite : un plafond relevé laisse repartir
 * les e-mails retenus dès le passage suivant de la tâche planifiée (chaque minute).
 */
export async function reglerGardeFous(_etat: RetourGardeFous, f: FormData): Promise<RetourGardeFous> {
  const plafond = entier(f.get('plafond_courriels_jour'));
  const taille = entier(f.get('taille_max_fichier_mo'));
  if (plafond === null || plafond < PLAFOND_COURRIELS_MIN || plafond > PLAFOND_COURRIELS_MAX) {
    return { erreur: `Indiquez un plafond d’e-mails entre ${PLAFOND_COURRIELS_MIN} et ${PLAFOND_COURRIELS_MAX} par jour.` };
  }
  if (taille === null || taille < TAILLE_FICHIER_MIN_MO || taille > TAILLE_FICHIER_MAX_MO) {
    return { erreur: `Indiquez une taille de fichier entre ${TAILLE_FICHIER_MIN_MO} et ${TAILLE_FICHIER_MAX_MO} Mo.` };
  }
  const db = await createClient();
  const auth = await db.rpc('is_permanent_super_admin');
  if (auth.error || auth.data !== true) return { erreur: 'Cette action demande un superviseur permanent et la double vérification.' };
  const { error } = await db.rpc('regler_garde_fous', { p_plafond_courriels_jour: plafond, p_taille_max_fichier_mo: taille });
  if (error) return { erreur: 'Le réglage n’a pas pu être enregistré. Réessayez dans un instant.' };
  revalidatePath('/admin/parametres');
  return { succes: `Enregistré : ${plafond} e-mail${plafond > 1 ? 's' : ''} par espace et par jour, ${taille} Mo par fichier. Valable dès maintenant.` };
}
