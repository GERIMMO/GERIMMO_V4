import "server-only";
import { isDeepStrictEqual } from "node:util";
import { estUuid } from "@/lib/identifiants";
import { jourValide } from "@/lib/presentation-document";

type Cible = {
  organisationId: string;
  bailId: string;
  locataireId: string;
  garantId: string;
  acteId: string;
};

// Chaque révision est une photographie complète de l'engagement désigné.
// 01 fournit directement le premier jour exclu, sans motif ni pièce sensible.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000041587279/
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000037650864/
export type Engagement = Cible & {
  revision: number;
  debut: string;
  duree: "determinee" | "indeterminee" | "absente";
  termeInclus: string | null;
  clauseContraire: boolean;
  resiliation: { recueLe: string; debutBailEnCours: string; termeBailInclus: string } | null;
  finTransmise: { finExclue: string; confirmee: boolean } | null;
};

const suiviReelOuvert = false; // En attente du raccordement de 00 et de Q127.
const erreur = "Vérifiez les dates et les conditions de l’engagement.";
const date = (j: string) => jourValide(j) && !j.startsWith("0000");

function lendemain(terme: string) {
  if (!date(terme) || terme === "9999-12-31") throw new Error(erreur);
  const jour = new Date(terme);
  jour.setUTCDate(jour.getUTCDate() + 1);
  return jour.toISOString().slice(0, 10);
}

function bornes(e: Engagement) {
  const { debut, duree, termeInclus, resiliation, finTransmise } = e;
  if (!date(debut) || typeof e.clauseContraire !== "boolean"
    || !["determinee", "indeterminee", "absente"].includes(duree)
    || (duree === "determinee") !== (termeInclus !== null)
    || (termeInclus !== null && termeInclus < debut)) throw new Error(erreur);

  // https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044073458
  // C'est le terme du bail en cours à réception qui compte, même après renouvellement.
  let terme = termeInclus;
  if (resiliation !== null) {
    const { recueLe, debutBailEnCours, termeBailInclus } = resiliation;
    if (duree === "determinee" || !date(recueLe) || !date(debutBailEnCours) || !date(termeBailInclus)
      || recueLe < debutBailEnCours || recueLe > termeBailInclus || recueLe < debut) {
      throw new Error(erreur);
    }
    terme = termeBailInclus;
  }

  const finActe = terme === null ? null : lendemain(terme);
  if (finTransmise !== null) {
    const { finExclue, confirmee } = finTransmise;
    if (!date(finExclue) || typeof confirmee !== "boolean") throw new Error(erreur);
    if (finActe === null || finExclue < finActe) {
      // Une prévision ne raccourcit pas à elle seule la période certaine.
      return { finExclue: confirmee ? finExclue : finActe, dateAffichee: finExclue, confirmee };
    }
  }
  return { finExclue: finActe, dateAffichee: terme, confirmee: terme !== null };
}

export function suivreEngagement(
  cible: Cible & { usage: "essai" | "reel" },
  versions: readonly Engagement[],
  naissanceDette: string,
) {
  if (!suiviReelOuvert && cible.usage !== "essai") throw new Error("Suivi indisponible.");
  if (![cible.organisationId, cible.bailId, cible.locataireId, cible.garantId, cible.acteId].every(estUuid)
    || !date(naissanceDette) || !versions.length) throw new Error(erreur);

  let revision = 0;
  for (const e of versions) {
    if (e.organisationId !== cible.organisationId || e.bailId !== cible.bailId
      || e.garantId !== cible.garantId || e.locataireId !== cible.locataireId
      || e.acteId !== cible.acteId) throw new Error("Accès refusé.");
    if (!Number.isSafeInteger(e.revision) || e.revision < 1) throw new Error(erreur);
    revision = Math.max(revision, e.revision);
  }
  const actuelles = versions.filter(e => e.revision === revision);
  const acte = actuelles[0];
  const fin = bornes(acte);
  // Deux exemplaires de la même révision doivent s'accorder sur tous les faits.
  if (actuelles.some(e => !isDeepStrictEqual(e, acte))) throw new Error(erreur);

  // https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044071321/
  // Conserver l'historique même si une clause impose de revoir la prise en charge.
  const dansPeriode = naissanceDette >= acte.debut && (!fin.finExclue || naissanceDette < fin.finExclue);
  return {
    revision, ...fin, dansPeriode,
    clauseAVerifier: dansPeriode && fin.finExclue !== null && acte.clauseContraire,
  };
}
