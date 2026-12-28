// Ces types ne chargent pas le registre serveur dans le navigateur.
import type { BrouillonFacture as Brouillon, VisaArtisan as Visa } from "@/socle/brouillons-factures";
export type { Brouillon, Visa };

export function visaArtisan(b: Brouillon, accord: boolean, motif: string): Visa {
  if (accord !== true || b.confirme || !b.mandatId) throw new Error("Confirmation et mandat actif requis.");
  const justification = motif.trim();
  if ((b.devisCentimes !== b.finalCentimes) !== Boolean(justification) || justification.length > 500) {
    throw new Error("Justifiez uniquement un écart, en 500 caractères maximum.");
  }
  return {
    id: b.id, version: b.version, finalCentimes: b.finalCentimes,
    mandatId: b.mandatId, confirme: true, justification,
  };
}

// Retour de la commande adressée à 00 pour la mission de la session.
// Un résultat tardif ou étranger ne peut pas confirmer le devis à l'écran.
export function verifierConfirmation(visa: Visa, copie: Brouillon) {
  if (copie.confirme !== true || copie.id !== visa.id || copie.version !== visa.version
    || copie.finalCentimes !== visa.finalCentimes || copie.mandatId !== visa.mandatId
    || (copie.justification ?? "") !== visa.justification) throw new Error("Confirmation non reconnue.");
}
