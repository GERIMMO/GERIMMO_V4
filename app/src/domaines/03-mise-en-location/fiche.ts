import "server-only";
import { isDeepStrictEqual } from "node:util";
import { estUuid } from "@/lib/identifiants";
import type { Offre } from "./vacance";

type Cycle = Pick<Offre, "organisationId" | "lotId" | "evenementVacanceId">;
type Revision = Cycle & { revision: number; dateSource: string };

// Copie complète attendue de 00, distincte du fait lot.vacant. Les données
// privées du bail et l'adresse exacte ne font pas partie de cette fiche.
export type SourceFiche = Revision & {
  commune: string | null;
  arrondissement: number | null;
  meuble: boolean | null;
  pieces: number | null;
  surfaceHabitableM2: string | null;
};

export type Fiche = Readonly<Revision & {
  commune: string | null;
  arrondissement: number | null;
  meuble: boolean | null;
  pieces: number | null;
  surfaceCentiemesM2: number | null;
  blocages: readonly string[];
}>;

// Même précision que la surface du lot. Aucun arrondi ni remplacement
// par une surface Carrez ou une surface d'un ancien dossier.
function surface(valeur: string | null) {
  if (typeof valeur !== "string") return null;
  const parties = /^(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(valeur.trim());
  if (!parties) return null;
  const resultat = Number(parties[1]) * 100 + Number((parties[2] ?? "").padEnd(2, "0"));
  return resultat > 0 ? resultat : null;
}

function memeCycle(offre: Offre, fiche: Cycle) {
  return fiche.organisationId === offre.organisationId && fiche.lotId === offre.lotId
    && fiche.evenementVacanceId === offre.evenementVacanceId;
}

function entierPositif(valeur: number) {
  return Number.isSafeInteger(valeur) && valeur > 0;
}

export function actualiserFiche(offre: Offre, precedente: Fiche | null, source: SourceFiche): Fiche {
  if (![offre.organisationId,offre.lotId,offre.evenementVacanceId].every(estUuid) ||
      !memeCycle(offre, source) || (precedente && !memeCycle(offre, precedente))) {
    throw new Error("Cette fiche ne correspond pas à la mise en location.");
  }
  if (!["brouillon", "ouverte", "suspendue"].includes(offre.etat)) {
    throw new Error("La mise en location est terminée.");
  }
  if (!entierPositif(source.revision) || (precedente && !entierPositif(precedente.revision))) {
    throw new Error("Version de la fiche à vérifier.");
  }
  if (precedente && source.revision < precedente.revision) return precedente;

  const date = source.dateSource;
  const jour = new Date(date + "T00:00:00Z");
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000") ||
      !Number.isFinite(jour.getTime()) || jour.toISOString().slice(0, 10) !== date) {
    throw new Error("Date de la fiche à vérifier.");
  }

  const commune = typeof source.commune === "string" ? source.commune.trim() || null : null;
  const meuble = typeof source.meuble === "boolean" ? source.meuble : null;
  const pieces = source.pieces && entierPositif(source.pieces) ? source.pieces : null;
  const arrondissement = source.arrondissement && entierPositif(source.arrondissement) ? source.arrondissement : null;
  const surfaceCentiemesM2 = surface(source.surfaceHabitableM2);
  const blocages: string[] = [];
  if (!commune) blocages.push("Complétez la commune du bien.");
  if (source.arrondissement !== null && !arrondissement) blocages.push("Vérifiez l’arrondissement du bien.");
  if (meuble === null) blocages.push("Précisez si le logement est meublé.");
  if (source.pieces !== null && !pieces) blocages.push("Vérifiez le nombre de pièces.");
  if (surfaceCentiemesM2 === null) blocages.push("Vérifiez la surface habitable du logement.");

  const nouvelle: Fiche = {
    organisationId: offre.organisationId, lotId: offre.lotId, evenementVacanceId: offre.evenementVacanceId,
    revision: source.revision, dateSource: date, commune, arrondissement, meuble, pieces, surfaceCentiemesM2, blocages,
  };
  if (precedente && source.revision === precedente.revision) {
    if (!isDeepStrictEqual(precedente, nouvelle)) throw new Error("Deux fiches différentes portent la même version.");
    return precedente;
  }
  return nouvelle;
}
