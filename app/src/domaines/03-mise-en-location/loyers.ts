import "server-only";
import { estUuid } from "@/lib/identifiants";
import type { Fiche } from "./fiche";

export type Classe = "A" | "B" | "C" | "D" | "E" | "F" | "G";
type ReferenceLocale = {
  sourceOfficielle: string;
  verifiee: boolean;
  debut: string;
  fin: string;
  majoreCentimesM2: number;
};

// La qualification vient du socle pour cette version du logement et cette date.
// Une limite absente ne signifie jamais que le régime ne s'applique pas.
export type ConditionsLoyer = Pick<Fiche, "organisationId" | "lotId" | "evenementVacanceId" | "revision"> & {
  dateBail: string;
  classe: Classe | null;
  baseCentimes: number | null;
  complementCentimes: number | null;
  complementQualifie: boolean | null;
  reference: ReferenceLocale | "hors_zone" | null;
  relocation: { plafondHorsChargesCentimes: number } | "sans_plafond" | "premiere_location" | null;
  gel: { dernierHorsChargesCentimes: number } | "non_applicable" | null;
};

export function jourValide(jour: string) {
  if (typeof jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || jour.startsWith("0000")) return false;
  const date = new Date(jour + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === jour;
}

export function classeValide(classe: unknown): classe is Classe {
  return typeof classe === "string" && /^[A-G]$/.test(classe);
}

function positif(n: number | null): n is number {
  return n !== null && Number.isSafeInteger(n) && n > 0;
}

// https://www.service-public.gouv.fr/particuliers/vosdroits/F1314
// La référence locale borne la base. Les limites de relocation et de gel
// s'appliquent au loyer hors charges, complément inclus.
export function controlerLoyer(fiche: Fiche, dateBail: string, conditions: ConditionsLoyer) {
  for (const cle of ["organisationId", "lotId", "evenementVacanceId"] as const) {
    if (!estUuid(fiche[cle]) || conditions[cle] !== fiche[cle]) {
      throw new Error("Ce loyer ne correspond pas à cette mise en location.");
    }
  }

  const blocages: string[] = [];
  if (!positif(fiche.revision) || conditions.revision !== fiche.revision) {
    blocages.push("Actualisez les règles de loyer après la correction de la fiche.");
  }
  if (!jourValide(dateBail) || conditions.dateBail !== dateBail) {
    blocages.push("Vérifiez les règles de loyer à la date prévue du bail.");
  }

  const { baseCentimes: base, complementCentimes: complement, reference, relocation, gel, classe } = conditions;
  if (!classeValide(classe)) blocages.push("Précisez la classe énergétique pour vérifier le loyer.");
  if (!positif(base)) blocages.push("Vérifiez le loyer de base.");
  if (complement !== 0 && !positif(complement)) blocages.push("Précisez le montant du complément de loyer.");
  const total = positif(base) && (complement === 0 || positif(complement)) ? base + complement : null;
  if (total !== null && !positif(total)) blocages.push("Vérifiez le total du loyer hors charges.");

  // Produit exact en centièmes de centime. Un arrondi vers le haut ne doit
  // jamais autoriser à dépasser le plafond, même sur une surface fractionnaire.
  let plafond: number | null = null;
  if (reference !== "hors_zone") {
    if (!reference || reference.verifiee !== true || typeof reference.sourceOfficielle !== "string"
        || !reference.sourceOfficielle.trim()) {
      blocages.push("Vérifiez la zone et la source officielle du loyer de référence majoré.");
    } else if (!jourValide(reference.debut) || !jourValide(reference.fin)
        || dateBail < reference.debut || dateBail > reference.fin) {
      blocages.push("La période de la référence locale doit couvrir la date du bail.");
    } else if (!positif(fiche.surfaceCentiemesM2) || !positif(reference.majoreCentimesM2)
        || !positif(fiche.surfaceCentiemesM2 * reference.majoreCentimesM2)) {
      blocages.push("Vérifiez la surface habitable et la référence majorée au mètre carré.");
    } else {
      plafond = fiche.surfaceCentiemesM2 * reference.majoreCentimesM2;
      if (positif(base) && base * 100 > plafond) blocages.push("La base dépasse le loyer de référence majoré.");
    }
  }

  if (relocation !== "premiere_location" && relocation !== "sans_plafond") {
    if (!relocation || !positif(relocation.plafondHorsChargesCentimes)) {
      blocages.push("Vérifiez si un plafond de relocation s’applique et son montant.");
    } else if (total !== null && total > relocation.plafondHorsChargesCentimes) {
      blocages.push("Le loyer hors charges dépasse le plafond de relocation.");
    }
  }
  const passoire = classe === "F" || classe === "G";
  if (gel !== "non_applicable") {
    if (!gel || !passoire || relocation === "premiere_location" || !positif(gel.dernierHorsChargesCentimes)) {
      blocages.push("Vérifiez le gel du loyer et le dernier loyer hors charges.");
    } else if (total !== null && total > gel.dernierHorsChargesCentimes) {
      blocages.push("Le gel interdit de dépasser le dernier loyer hors charges.");
    }
  }

  // Q132, article 140 III B et https://www.service-public.gouv.fr/particuliers/vosdroits/F34407
  // Le contrôle des caractéristiques et autres exclusions doit être explicite.
  if (positif(complement)) {
    if (conditions.complementQualifie !== true) blocages.push("Faites vérifier la justification du complément de loyer.");
    if (passoire) blocages.push("La classe F ou G interdit le complément de loyer.");
    if (!positif(base) || plafond === null || base * 100 !== plafond) {
      blocages.push("Pour un complément, la base doit correspondre à la référence majorée.");
    }
  }
  return {
    blocages,
    horsChargesCentimes: blocages.length ? null : total,
    referenceCentiemesDeCentime: blocages.length ? null : plafond,
  };
}
