'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { LIBELLES_SERVICES_PAYANTS, SERVICES_PAYANTS, type ServicePayant } from '@/lib/services-payants';

export type RetourServicePayant = { erreur?: string; succes?: string; service?: ServicePayant };

/**
 * Mission Thira, phase 2 (06/12/2026) : le superviseur permanent ouvre ou ferme, un par un, les services payants à
 * l'acte (signature électronique, aides par IA des espaces, recommandé électronique). Tout est fermé à la livraison.
 * La base refait le contrôle d'accès et journalise le geste (supervision_operations, action « service_payant »).
 * Ouvrir engage des frais à chaque usage : l'ouverture demande une confirmation explicite ; la fermeture, jamais.
 * Le changement vaut tout de suite, sans nouvelle mise en ligne : toutes les pages sont recalculées.
 */
export async function reglerServicePayant(_etat: RetourServicePayant, f: FormData): Promise<RetourServicePayant> {
  const brut = f.get('service');
  const choix = f.get('choix');
  if (typeof brut !== 'string' || !(SERVICES_PAYANTS as readonly string[]).includes(brut) || (choix !== 'ouvrir' && choix !== 'fermer')) {
    return { erreur: 'Rechargez la page avant de modifier ce réglage.' };
  }
  const service = brut as ServicePayant;
  if (choix === 'ouvrir' && f.get('confirmation') !== 'oui') {
    return { service, erreur: 'Cochez la confirmation avant d’ouvrir ce service : chaque usage sera facturé par le prestataire.' };
  }
  const db = await createClient();
  const auth = await db.rpc('is_permanent_super_admin');
  if (auth.error || auth.data !== true) return { service, erreur: 'Cette action demande un superviseur permanent et la double vérification.' };
  const { error } = await db.rpc('regler_service_payant', { p_service: service, p_ouvert: choix === 'ouvrir' });
  if (error) return { service, erreur: 'Le réglage n’a pas pu être enregistré. Réessayez dans un instant.' };
  revalidatePath('/', 'layout');
  const titre = LIBELLES_SERVICES_PAYANTS[service].titre;
  return choix === 'ouvrir'
    ? { service, succes: `Ouvert : « ${titre} » est proposé à tous les comptes, dès maintenant.` }
    : { service, succes: `Fermé : « ${titre} » affiche « Disponible prochainement » et le serveur refuse tout nouvel usage.` };
}
