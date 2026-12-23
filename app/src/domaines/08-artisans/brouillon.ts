import type { LigneDevisCalculee } from "@/lib/devis-structure";

// Vue privée fournie par le registre de 00. Ni les lignes ni la preuve
// de signature ne sont acceptées en entrée lors de la confirmation.
export type Brouillon = {
  id: string; version: number; lignes: LigneDevisCalculee[];
  devisCentimes: number; finalCentimes: number; mandatId: string | null;
  confirme: boolean; justification: string | null;
};

export type Visa = {
  id: string; version: number; finalCentimes: number; mandatId: string;
  confirme: true; justification: string;
};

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
