'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

export type RetourCompteTest = { erreur?: string; succes?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Mission Thira, phase 4 (07/12/2026) : le superviseur permanent marque (ou démarque) un compte « de test ». Un compte de
 * test est retiré des chiffres du bloc « Activité » ; rien n'est supprimé, rien ne change pour le compte lui-même. La base
 * refait le contrôle d'accès, refuse les comptes de supervision et journalise le geste (supervision_operations, action
 * « compte_test »). Aucun compte n'est marqué d'office : c'est toujours ce geste, fait par le dirigeant.
 */
export async function marquerCompteTest(_etat: RetourCompteTest, f: FormData): Promise<RetourCompteTest> {
  const compte = f.get('compte');
  const choix = f.get('test');
  if (typeof compte !== 'string' || !UUID.test(compte) || (choix !== 'oui' && choix !== 'non')) {
    return { erreur: 'Demande incomplète. Rechargez la page et réessayez.' };
  }
  const test = choix === 'oui';
  const db = await createClient();
  const auth = await db.rpc('is_permanent_super_admin');
  if (auth.error || auth.data !== true) return { erreur: 'Cette action demande un superviseur permanent et la double vérification.' };
  const { data, error } = await db.rpc('marquer_compte_test', { p_compte: compte, p_test: test });
  if (error) {
    if (/introuvable/i.test(error.message)) return { erreur: 'Ce compte n’existe plus. Rechargez la page.' };
    if (/compte de supervision/i.test(error.message)) return { erreur: 'Un compte de supervision n’est jamais compté dans l’activité : inutile de le marquer.' };
    return { erreur: 'Le marquage n’a pas pu être enregistré. Réessayez dans un instant.' };
  }
  revalidatePath('/admin/activite');
  if (data === false) return { succes: test ? 'Ce compte était déjà marqué « test ».' : 'Ce compte était déjà compté normalement.' };
  return { succes: test ? 'Compte marqué « test » : il est retiré des chiffres.' : 'Marque « test » retirée : le compte est de nouveau compté.' };
}
