import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lireEtatServicesPayants, REFUS_SERVICE_PAYANT, SERVICES_PAYANTS_FERMES, type EtatServicesPayants, type ServicePayant } from "./services-payants";

// LA LECTURE ET LE REFUS CÔTÉ SERVEUR des services payants à l'acte (mission Thira, phase 2). Voir lib/services-payants.ts.
// Une lecture impossible vaut « fermé » : par prudence, rien de payant ne part sans réglage lisible.

type AvecRpc = Pick<SupabaseClient, "rpc">;

/** Le service est-il ouvert par le superviseur ? `db` : la session de la personne, ou le client de service. */
export async function servicePayantOuvert(db: AvecRpc, service: ServicePayant): Promise<boolean> {
  try {
    const lu = await db.rpc("service_payant_ouvert", { p_service: service });
    return !lu.error && lu.data === true;
  } catch {
    return false;
  }
}

/** Les trois services d'un coup, pour un écran. */
export async function servicesPayantsOuverts(db: AvecRpc): Promise<EtatServicesPayants> {
  try {
    const lu = await db.rpc("services_payants_ouverts");
    return lu.error ? SERVICES_PAYANTS_FERMES : lireEtatServicesPayants(lu.data);
  } catch {
    return SERVICES_PAYANTS_FERMES;
  }
}

/** Le refus d'un service fermé : rien n'est parti. Son message dit à la personne quoi faire à la place. */
export class ServicePayantFerme extends Error {
  readonly service: ServicePayant;
  constructor(service: ServicePayant) {
    super(REFUS_SERVICE_PAYANT[service]);
    this.name = "ServicePayantFerme";
    this.service = service;
  }
}

/** À appeler avant tout appel au prestataire : lève `ServicePayantFerme` si le service est fermé (ou illisible). */
export async function exigerServicePayant(db: AvecRpc, service: ServicePayant): Promise<void> {
  if (!(await servicePayantOuvert(db, service))) throw new ServicePayantFerme(service);
}

/**
 * Les aides par IA des espaces : ouvertes à tous si le superviseur les a ouvertes ; sinon au seul superviseur
 * (double vérification), qui peut les essayer. `db` doit être la SESSION de la personne (le client de service n'est
 * jamais superviseur).
 */
export async function iaUtilisateursPermise(db: AvecRpc): Promise<boolean> {
  if (await servicePayantOuvert(db, "ia_utilisateurs")) return true;
  try {
    const lu = await db.rpc("is_super_admin");
    return !lu.error && lu.data === true;
  } catch {
    return false;
  }
}

/** Lève `ServicePayantFerme` si cette personne ne peut pas utiliser les aides par IA. */
export async function exigerIAUtilisateurs(db: AvecRpc): Promise<void> {
  if (!(await iaUtilisateursPermise(db))) throw new ServicePayantFerme("ia_utilisateurs");
}
