import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";

// Le serveur fournit les dates civiles de Paris déjà établies pour ce bail.
// La fin des jours dus peut différer du départ physique du locataire.
export type BailPourTerme = {
  organisationId: string;
  bailId: string;
  premierJourDu: string;
  dernierJourDu: string | null;
  loyerHcCentimes: number;
  chargesCentimes: number;
};

function dateCivile(iso: string): Date {
  // Utiliser UTC comme calendrier évite de perdre un jour au changement d'heure.
  const date = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso
    || iso.startsWith("0000-")) {
    throw new RangeError("Date civile invalide.");
  }
  return date;
}

function partMensuelle(centimes: number, joursDus: number, joursMois: number): number {
  // Division entière avec arrondi au plus proche, demi-centime vers le haut.
  // Le produit intermédiaire peut dépasser la précision des entiers JavaScript.
  const produit = BigInt(centimes) * BigInt(joursDus);
  return Number((produit + BigInt(Math.floor(joursMois / 2))) / BigInt(joursMois));
}

export function calculerTerme(contexte: ContexteBail | null, bail: BailPourTerme, periode: string) {
  if (!autoriseBail(contexte, bail, "lireLoyers")) throw new Error("Accès refusé.");

  const { premierJourDu, dernierJourDu, loyerHcCentimes, chargesCentimes } = bail;
  const mois = dateCivile(periode);
  if (mois.getUTCDate() !== 1) throw new RangeError("La période doit commencer le premier du mois.");
  dateCivile(premierJourDu);
  if (dernierJourDu !== null) {
    dateCivile(dernierJourDu);
    if (dernierJourDu < premierJourDu) throw new RangeError("Dates du bail inversées.");
  }
  if (![loyerHcCentimes, chargesCentimes].every((n) => Number.isSafeInteger(n) && n >= 0)
    || !Number.isSafeInteger(loyerHcCentimes + chargesCentimes)) {
    throw new RangeError("Montants mensuels invalides en centimes.");
  }

  // Intersection des deux intervalles, premier et dernier jour compris.
  mois.setUTCMonth(mois.getUTCMonth() + 1, 0);
  const joursMois = mois.getUTCDate();
  const finMois = mois.toISOString().slice(0, 10);
  const du = premierJourDu > periode ? premierJourDu : periode;
  const au = dernierJourDu !== null && dernierJourDu < finMois ? dernierJourDu : finMois;
  if (du > au) return null;

  const joursDus = Number(au.slice(-2)) - Number(du.slice(-2)) + 1;
  const loyerHc = partMensuelle(loyerHcCentimes, joursDus, joursMois);
  const charges = partMensuelle(chargesCentimes, joursDus, joursMois);
  return {
    periode, du, au, joursDus, joursMois,
    loyerHcCentimes: loyerHc,
    chargesCentimes: charges,
    montantDuCentimes: loyerHc + charges,
  };
}
