import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

type Reference = { organisationId: string; bailId: string; appelId: string };

export type AppelPourPiece = Reference & {
  periode: string;
  montantDuCentimes: number;
};

// Imputation à ce terme seulement. L'ordre vient de l'enregistrement du
// versement par le serveur, indépendamment de l'arrivée des événements.
export type Imputation = Reference & {
  encaissementId: string;
  ordre: number;
  datePaiement: string;
  montantCentimes: number;
};

export type Recu = Reference & {
  nature: "recu";
  periode: string;
  encaissementId: string;
  datePaiement: string;
  montantCentimes: number;
  resteCentimes: number;
};

export function preparerRecus(
  contexte: ContexteBail | null,
  appel: AppelPourPiece,
  imputations: readonly Imputation[],
) {
  if (!autoriseBail(contexte, appel, "lireLoyers") || !appel.appelId.trim()
    || imputations.some((i) => i.organisationId !== appel.organisationId
      || i.bailId !== appel.bailId || i.appelId !== appel.appelId)) {
    throw new Error("Accès refusé.");
  }
  if (dateCivile(appel.periode).getUTCDate() !== 1
    || !Number.isSafeInteger(appel.montantDuCentimes) || appel.montantDuCentimes <= 0) {
    throw new RangeError("Appel invalide.");
  }

  const parVersement = new Map<string, Imputation>();
  for (const part of imputations) {
    dateCivile(part.datePaiement);
    if (!part.encaissementId.trim() || !Number.isSafeInteger(part.ordre) || part.ordre < 1
      || !Number.isSafeInteger(part.montantCentimes) || part.montantCentimes <= 0) {
      throw new RangeError("Imputation invalide.");
    }
    const avant = parVersement.get(part.encaissementId);
    if (avant && (avant.ordre !== part.ordre || avant.datePaiement !== part.datePaiement
      || avant.montantCentimes !== part.montantCentimes)) {
      throw new Error("Imputations contradictoires.");
    }
    parVersement.set(part.encaissementId, part);
  }

  const recus: Recu[] = [];
  let resteCentimes = appel.montantDuCentimes;
  let dernierOrdre = 0;
  for (const part of [...parVersement.values()].sort((a, b) => a.ordre - b.ordre)) {
    if (part.ordre === dernierOrdre) throw new Error("Ordre des versements ambigu.");
    dernierOrdre = part.ordre;
    if (part.montantCentimes > resteCentimes) throw new Error("Imputation supérieure au solde.");
    resteCentimes -= part.montantCentimes;
    // Le versement qui solde le terme ouvre la voie à la quittance.
    // Les reçus précédents gardent chacun leur montant et leur solde d'origine.
    if (resteCentimes > 0) {
      recus.push({
        nature: "recu", organisationId: appel.organisationId, bailId: appel.bailId,
        appelId: appel.appelId, periode: appel.periode, encaissementId: part.encaissementId,
        datePaiement: part.datePaiement, montantCentimes: part.montantCentimes, resteCentimes,
      });
    }
  }
  return { recus, resteCentimes };
}
