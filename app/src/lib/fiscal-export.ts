import { LIBELLE_CUMUL_A_QUALIFIER, phrasePiecesAQualifier, type recapitulatifFiscal } from "./fiscal";

/** Export des seuls montants affichés, à la quote-part du déclarant si nécessaire. */
export function csvRecapitulatifFiscal(recap: ReturnType<typeof recapitulatifFiscal>, annee: number, contexte: { societe?: string } = {}) {
  const lignes = [
    // Décision du dirigeant du 29/11/2026 : la SCI à l'impôt sur le revenu a aussi cet export ; il dit à quoi servent ses rubriques.
    ...(contexte.societe ? [["Société", `${contexte.societe} — SCI à l’impôt sur le revenu. Rubriques numérotées comme la déclaration n° 2044 : elles alimentent l’annexe 1 de la déclaration n° 2072-S (correspondance dans la fiche SCI).`, "", ""]] : []),
    ["État", recap.incomplet ? "À compléter : montants confirmés uniquement" : "Montants qualifiés ; rubriques complémentaires à vérifier", "Règles", recap.versionRegles],
    ["Export préparé le", new Date().toISOString(), "", ""],
    ...recap.alertes.map(a => ["À compléter",a,"",""]),
    // D02 (FIN-11) : le nombre de pièces à qualifier, comme à l'écran.
    ...(phrasePiecesAQualifier(recap) ? [["À compléter",phrasePiecesAQualifier(recap)!,"",""]] : []),
    ["Année", "Rubrique", "Libellé", "Montant affiché (EUR)"],
    ...recap.rubriques.map(r => [String(annee), r.code, r.libelle,
      r.aCompleter ? "" : (recap.ventile ? r.montantQuotePart : r.montant).toFixed(2).replace(".", ",")]),
    [String(annee),"HORS TOTAL",`Cumul des pièces à qualifier (${LIBELLE_CUMUL_A_QUALIFIER})`,recap.aQualifier.toFixed(2).replace(".",",")],
    [String(annee),"HORS TOTAL","Non déductible confirmé",recap.nonDeductible.toFixed(2).replace(".",",")],
    [String(annee),"HORS TOTAL","Recettes exclues de la 2044 (charges récupérées, recettes hors revenus fonciers)",recap.chargesRecuperees.toFixed(2).replace(".",",")],
    [String(annee),"HORS TOTAL","Fonds travaux ALUR versé",recap.fondsTravauxAlur.toFixed(2).replace(".",",")],
  ];
  return "\uFEFF" + lignes.map(l => l.map(v => `"${String(v).replaceAll('"', '""')}"`).join(";")).join("\r\n");
}
