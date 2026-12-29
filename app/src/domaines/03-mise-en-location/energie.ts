import "server-only";
import { estUuid } from "@/lib/identifiants";
import { statutDecence, validiteDpe } from "@/lib/renovation/regles";
import type { Fiche } from "./fiche";
import { classeValide, jourValide, type Classe } from "./loyers";

// Seul le socle qualifie le territoire et le rapport pour la fiche courante.
// La date d'expiration est incluse. On n'attribue pas la validité d'un
// diagnostic métropolitain à un rapport établi sous un autre régime.
type Territoire = "metropole" | "guadeloupe" | "martinique" | "guyane" | "reunion" | "mayotte";
export type Diagnostic = Pick<Fiche, "organisationId" | "lotId" | "evenementVacanceId" | "revision"> & {
  territoire: Territoire | null;
  rapport: "verifie" | "contradictoire" | null;
  classe: Classe | null;
  climat: Classe | null;
  realiseLe: string | null;
  valableJusquAu: string | null;
};

function calendrier(territoire: Territoire | null) {
  switch (territoire) {
    case "metropole": return "metropole";
    case "guadeloupe": case "martinique": case "guyane": case "reunion": case "mayotte": return "outre_mer";
    default: return null;
  }
}

// Nouveau bail uniquement. Une correction relance le contrôle complet, sans
// conserver un refus périmé ni réutiliser l'accord d'une version antérieure.
export function controlerEnergie(fiche: Fiche, diagnostic: Diagnostic | null, aujourdHui: string, dateBail: string) {
  if (!diagnostic) return ["Ajoutez le diagnostic de performance énergétique du logement."];
  for (const cle of ["organisationId", "lotId", "evenementVacanceId"] as const) {
    if (!estUuid(fiche[cle]) || diagnostic[cle] !== fiche[cle]) {
      throw new Error("Ce diagnostic ne correspond pas à cette mise en location.");
    }
  }

  const blocages: string[] = [];
  if (!Number.isSafeInteger(fiche.revision) || fiche.revision < 1 || diagnostic.revision !== fiche.revision) {
    blocages.push("Actualisez le diagnostic après la correction de la fiche.");
  }
  // Q28 reste ouverte. Aucun départage automatique des diagnostics.
  if (diagnostic.rapport !== "verifie") blocages.push("Faites vérifier le diagnostic à retenir pour ce logement.");
  if (!jourValide(aujourdHui) || !jourValide(dateBail) || dateBail < aujourdHui || dateBail < "2025-01-01") {
    return [...blocages, "Vérifiez la date prévue pour le nouveau bail."];
  }

  const { realiseLe, valableJusquAu, classe, climat } = diagnostic;
  const zone = calendrier(diagnostic.territoire);
  if (!zone) blocages.push("Identifiez le territoire du logement pour vérifier les règles énergétiques.");
  if (!realiseLe || !jourValide(realiseLe) || realiseLe > aujourdHui || !valableJusquAu
      || !jourValide(valableJusquAu) || valableJusquAu < realiseLe) {
    blocages.push("Vérifiez les dates de réalisation et d’expiration du diagnostic.");
  } else {
    // https://www.service-public.gouv.fr/particuliers/vosdroits/F16096
    // Ailleurs, seule l'échéance locale vérifiée du rapport est utilisée.
    const valide = zone === "metropole"
      ? realiseLe >= "2021-07-01" && validiteDpe(realiseLe, valableJusquAu, dateBail).valable === true
      : dateBail <= valableJusquAu;
    if (!valide) blocages.push("Le diagnostic est expiré à la date prévue du bail. Faites-le renouveler.");
  }

  // Décret 2002-120, article 3 bis, I et II
  // https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000047983547
  if (!classeValide(classe)) blocages.push("Complétez la classe énergétique du logement.");
  else if (zone && statutDecence(classe, zone, dateBail).etat === "interdit") {
    blocages.push(`La classe ${classe} ne permet pas de louer ce logement à la date prévue du bail.`);
  }
  if (!classeValide(climat)) blocages.push("Complétez la classe climat du logement.");
  // Double seuil du DPE métropolitain, guide du ministère, p. 29
  // https://www.ecologie.gouv.fr/sites/default/files/publications/V2_Guide%20diagnostiqueurs%20DPE%20logement%202021.pdf#page=29
  else if (zone === "metropole" && classeValide(classe) && classe < climat) {
    blocages.push("Les classes énergie et climat sont incohérentes. Vérifiez le rapport.");
  }
  return blocages;
}
