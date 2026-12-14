import { chiffreComptable, montantComptable } from "@/lib/comptabilite-generale";
import { neutraliserFormule } from "@/lib/csv-sur";
import type { etatImmobilisations } from "@/lib/immobilisations-comptables";

type Sortie = ReturnType<typeof etatImmobilisations>["sorties"][number];
type Regime = "is" | "bic_reel";

export function qualifierCessionProfessionnelle(sortie: Sortie, regime: Regime, f: FormData) {
  const texte = (nom: string) => String(f.get(nom) ?? "").trim();
  const baseFiscale = montantComptable(texte("base")), amortisDeduits = montantComptable(texte("amortissement"));
  const preuve = texte("reference-fiscale");
  if (f.get("confirme") !== "oui" || baseFiscale === null || baseFiscale <= 0 || amortisDeduits === null || amortisDeduits > baseFiscale
      || preuve.length < 6 || preuve.length > 200 || /[\u0000-\u001f\u007f]/u.test(preuve)) {
    return { erreur: "Vérifiez la base fiscale, les amortissements déduits et les références." };
  }
  const amortissable = f.get("amortissable") === "oui";
  if (!amortissable && amortisDeduits !== 0) return { erreur: "Un bien non amortissable ne peut avoir d’amortissements déduits." };
  const duree = texte("duree");
  if (regime === "bic_reel" && duree !== "courte" && duree !== "longue") return { erreur: "Indiquez la durée de détention vérifiée à la date de sortie." };
  const fiscaleNette = baseFiscale - amortisDeduits;
  const ecartFiscal = sortie.prix_ht - fiscaleNette;
  const courtTerme = regime === "is" || duree === "courte" ? ecartFiscal
    : !amortissable ? 0
      : ecartFiscal <= 0 ? ecartFiscal : Math.min(ecartFiscal, amortisDeduits);
  return { preuve, baseFiscale, amortisDeduits, fiscaleNette, ecartFiscal, courtTerme, longTerme: ecartFiscal - courtTerme,
    differenceBrute: ecartFiscal - sortie.ecart };
}

export type CessionQualifiee = Exclude<ReturnType<typeof qualifierCessionProfessionnelle>, { erreur: string }>;
export type VentilationCession = { sortie: Sortie; fiscal: CessionQualifiee };

export function csvCessionsProfessionnelles(ventilations: VentilationCession[], totalSorties: number) {
  const lignes: (string | number)[][] = [
    ["2033-C · Ventilation fiscale des sorties enregistrées"],
    [`${ventilations.length} sorties qualifiées sur ${totalSorties}`, "Cadre III. Vérifiez les régularisations, reports et régimes particuliers."],
    ["Date", "Immobilisation", "Référence de l’inventaire", "Justificatif fiscal", "Valeur d’actif fiscale",
      "Amortissements fiscalement déduits", "Valeur fiscale résiduelle", "Prix hors TVA", "Court terme", "Long terme", "Écart fiscal moins comptable"],
    ...ventilations.map(({ sortie, fiscal }) => [sortie.jour, sortie.libelle, sortie.reference_actif, fiscal.preuve,
      fiscal.baseFiscale, fiscal.amortisDeduits, fiscal.fiscaleNette, sortie.prix_ht, fiscal.courtTerme, fiscal.longTerme, fiscal.differenceBrute]),
  ];
  return "\uFEFF" + lignes.map(l => l.map(v => typeof v === "number" ? chiffreComptable(v) : `"${neutraliserFormule(v).replaceAll('"', '""')}"`).join(";")).join("\r\n") + "\r\n";
}
