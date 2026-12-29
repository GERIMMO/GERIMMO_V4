import "server-only";
import { controlerEnergie, type Diagnostic } from "./energie";
import type { Fiche } from "./fiche";
import { controlerLoyer, type ConditionsLoyer } from "./loyers";

type Mentions = Pick<Fiche, "organisationId" | "lotId" | "evenementVacanceId" | "revision"> & {
  chargesCentimes: number | null;
  reglement: "provisions" | "forfait" | "sans_charges" | null;
  depotCentimes: number | null;
  etatDesLieuxCentimesTTC: number | null;
  depensesMinCentimes: number | null;
  depensesMaxCentimes: number | null;
  anneesPrix: readonly number[];
  risques: boolean | null;
};

export type SourceAnnonce = {
  fiche: Fiche;
  dateBail: string;
  diagnostic: Diagnostic | null;
  conditions: ConditionsLoyer;
  mentions: Mentions;
};

// Un seul format pour l'écran et les futurs supports, sans arrondir un
// plafond qui tombe entre deux centimes.
function euros(unites: number, precision = 2) {
  const chiffres = String(unites).padStart(precision + 1, "0");
  const entier = Number(chiffres.slice(0, -precision)).toLocaleString("fr-FR");
  const fraction = chiffres.slice(-precision);
  const decimales = fraction.slice(2).replace(/0+$/, "");
  return entier + (/^0+$/.test(fraction) ? "" : "," + fraction.slice(0, 2) + decimales) + " €";
}

function montant(valeur: number | null): valeur is number {
  return valeur !== null && Number.isSafeInteger(valeur) && valeur >= 0;
}

function lieuValide(commune: string | null, arrondissement: number | null) {
  if (!commune || !/^[\p{L}][\p{L} ’'œŒ-]*$/u.test(commune)) return false;
  const ville = commune.toLocaleLowerCase("fr-FR");
  const maximum = ville === "paris" ? 20 : ville === "lyon" ? 9 : ville === "marseille" ? 16 : 0;
  if (!maximum) return arrondissement === null;
  return arrondissement !== null && Number.isInteger(arrondissement) && arrondissement > 0 && arrondissement <= maximum;
}

// Bailleur particulier, résidence principale. Pas de champ libre, de photo,
// d'adresse précise ni de reprise de l'objet source dans les données publiques.
// https://www.service-public.gouv.fr/particuliers/vosdroits/F35323
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000045633904/2022-04-23
export function preparerAnnonce(source: SourceAnnonce, aujourdHui: string) {
  const { fiche, dateBail, diagnostic, conditions, mentions } = source;
  for (const cle of ["organisationId", "lotId", "evenementVacanceId"] as const) {
    if (mentions[cle] !== fiche[cle]) throw new Error("Ces mentions ne correspondent pas à cette mise en location.");
  }
  const loyer = controlerLoyer(fiche, dateBail, conditions);
  const blocages = [...fiche.blocages, ...loyer.blocages, ...controlerEnergie(fiche, diagnostic, aujourdHui, dateBail)];
  const { commune, arrondissement, meuble, surfaceCentiemesM2 } = fiche;
  const { chargesCentimes, reglement, depotCentimes, etatDesLieuxCentimesTTC, risques,
    depensesMinCentimes, depensesMaxCentimes, anneesPrix } = mentions;

  if (!montant(surfaceCentiemesM2) || !surfaceCentiemesM2 || typeof meuble !== "boolean") {
    blocages.push("Complétez la surface habitable et le type de location.");
  }
  if (mentions.revision !== fiche.revision) blocages.push("Actualisez les mentions de l’annonce.");
  if (!lieuValide(commune, arrondissement)) blocages.push("Vérifiez la commune et son éventuel arrondissement.");
  if (diagnostic && diagnostic.classe !== conditions.classe) blocages.push("Actualisez le loyer avec la classe du diagnostic.");
  if (!montant(chargesCentimes) || (chargesCentimes === 0 ? reglement !== "sans_charges"
    : reglement !== "provisions" && reglement !== "forfait")) {
    blocages.push("Vérifiez le montant des charges et leur mode de règlement.");
  }
  if (!montant(depotCentimes)) blocages.push("Précisez le dépôt de garantie, même s’il est nul.");
  if (!montant(etatDesLieuxCentimesTTC)) blocages.push("Précisez les frais d’état des lieux à la charge du locataire.");
  if (typeof risques !== "boolean") blocages.push("Vérifiez si la mention Géorisques est nécessaire.");
  if (!montant(depensesMinCentimes) || !montant(depensesMaxCentimes) || depensesMaxCentimes < depensesMinCentimes) {
    blocages.push("Vérifiez l’estimation annuelle des dépenses d’énergie.");
  }
  if (!Array.isArray(anneesPrix) || !anneesPrix.length || new Set(anneesPrix).size !== anneesPrix.length ||
      !anneesPrix.every(an => Number.isInteger(an) && an >= 1000 && an <= Number(aujourdHui.slice(0, 4)))) {
    blocages.push("Précisez les années des prix de l’énergie.");
  }
  const total = (loyer.horsChargesCentimes ?? 0) + (chargesCentimes ?? 0);
  if (!Number.isSafeInteger(total)) blocages.push("Vérifiez le total mensuel avec charges.");
  if (blocages.length || !diagnostic?.classe || !diagnostic.climat || !loyer.horsChargesCentimes ||
      !conditions.baseCentimes || !surfaceCentiemesM2 || meuble === null || !montant(depensesMinCentimes) ||
      !montant(depensesMaxCentimes)) return { blocages, annonce:null };

  const frais: string[] = [];
  if (loyer.referenceCentiemesDeCentime !== null) {
    frais.push("Zone soumise à encadrement des loyers",
      "Loyer de référence majoré (loyer de base à ne pas dépasser) : " + euros(loyer.referenceCentiemesDeCentime, 4));
  }
  frais.push("Loyer de base : " + euros(conditions.baseCentimes));
  if (conditions.complementCentimes) frais.push("Complément de loyer : " + euros(conditions.complementCentimes));
  if (chargesCentimes) frais.push("Charges : " + euros(chargesCentimes) + (reglement === "provisions"
    ? " par mois, par provisions avec régularisation annuelle" : " par mois, au forfait"));
  else frais.push("Sans charges récupérables");
  if (depotCentimes) frais.push("Dépôt de garantie : " + euros(depotCentimes));
  if (etatDesLieuxCentimesTTC) frais.push("État des lieux d’entrée à la charge du locataire : " + euros(etatDesLieuxCentimesTTC) + " TTC");

  const informations = [
    "Montant estimé des dépenses annuelles d’énergie pour un usage standard : " +
      euros(depensesMinCentimes) + " à " + euros(depensesMaxCentimes) + ". Prix de référence de " + anneesPrix.join(", ") + ".",
  ];
  // https://www.legifrance.gouv.fr/loda/id/JORFTEXT000044593048
  if (diagnostic.classe === "F" || diagnostic.classe === "G") {
    informations.push("Logement à consommation énergétique excessive : classe " + diagnostic.classe + ".");
  }
  if (risques) informations.push("Les informations sur les risques auxquels ce bien est exposé sont disponibles sur le site Géorisques : www.georisques.gouv.fr.");

  const secteur = arrondissement ? " " + arrondissement + (arrondissement === 1 ? "er" : "e") + " arrondissement" : "";
  return { blocages, annonce:{
    titre:commune + secteur,
    logement:(meuble ? "Location meublée" : "Location non meublée") + " · Surface habitable de " +
      (surfaceCentiemesM2 / 100).toLocaleString("fr-FR") + " m²",
    totalCentimes:total,
    prix:euros(total) + " par mois" + (chargesCentimes ? " charges comprises" : ""),
    frais, classe:diagnostic.classe, climat:diagnostic.climat, informations,
  } };
}

export type Apercu = ReturnType<typeof preparerAnnonce>;
