import "server-only";
import { estUuid } from "@/lib/identifiants";

type Portee = { organisationId: string; candidatureId: string; revision: number };

// Instantané fictif d'une seule candidature et des conditions renseignées.
// Les deux situations peuvent se cumuler. Une valeur inconnue reste distincte de « non ».
export type DonneesGli = Portee & {
  etudiant: boolean | null;
  salarieEnCdd: boolean | null;
  assietteAnnuelleCentimes: number | null;
  tauxPointsDeBase: number | null;
};

const comparaisonReelleOuverte = false; // En attente de Q127 et du raccordement par 00.

function primeBrute(assiette: number | null, taux: number | null) {
  if (assiette === null || !Number.isSafeInteger(assiette) || assiette <= 0 ||
      taux === null || !Number.isSafeInteger(taux) || taux < 0) return null;

  // 250 points de base correspondent à 2,5 %. Arrondir une seule fois
  // au centime le plus proche, vers le haut à partir du demi-centime.
  const produit = BigInt(assiette) * BigInt(taux);
  const prime = Number((produit + BigInt(5000)) / BigInt(10000));
  return Number.isSafeInteger(prime) ? prime : null;
}

// Information sur un contrat, sans classement ni décision sur la candidature.
export function examinerGli(cible: Portee & { usage: "essai" | "reel" }, donnees: DonneesGli) {
  if (cible.usage !== "essai" && !(comparaisonReelleOuverte && cible.usage === "reel")) return null;
  if (!estUuid(cible.organisationId) || !estUuid(cible.candidatureId) ||
      !Number.isSafeInteger(cible.revision) || cible.revision < 1 ||
      donnees.organisationId !== cible.organisationId || donnees.candidatureId !== cible.candidatureId ||
      donnees.revision !== cible.revision) return null;

  const aVerifier = ["Franchise", "Délai de carence", "Plafond de garantie"];
  if (donnees.etudiant === true) aVerifier.push("Justificatif étudiant");
  else if (donnees.etudiant !== false) aVerifier.push("Statut étudiant");
  if (donnees.salarieEnCdd === true) aVerifier.push("Durée restante du CDD");
  else if (donnees.salarieEnCdd !== false) aVerifier.push("Type de contrat de travail");

  return {
    primeBruteAnnuelleCentimes: primeBrute(donnees.assietteAnnuelleCentimes, donnees.tauxPointsDeBase),
    aVerifier,
  };
}

export type IndicationGli = NonNullable<ReturnType<typeof examinerGli>>;
