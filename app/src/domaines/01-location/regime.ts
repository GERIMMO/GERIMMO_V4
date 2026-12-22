import "server-only";
import { ajouterMois, lendemain } from "@/lib/delai-conge-bailleur";
import { dureeBailNuAnnees, estQualiteBailleur, type QualiteBailleur } from "@/lib/qualite-bailleur";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

// Le serveur fournit les faits vérifiés pour ce bail et cette organisation.
// « SCI familiale » suppose le critère de l'article 13 déjà vérifié.
// Le régime étudiant désigne le choix exprès du meublé de neuf mois.
export type RegimeBail = {
  organisationId: string;
  bailId: string;
  qualiteVerifiee: QualiteBailleur | null;
  regime: "nu" | "meuble" | "meuble_etudiant";
  etudiantVerifie: boolean;
  debut: string;
  dernierJour: string;
  loyerHcCentimes: number;
  depotCentimes: number;
  // Période effective après un éventuel passage au paiement mensuel.
  moisPayablesDavance: number;
};

// Résidence principale, durées ordinaires uniquement. Les dérogations
// au bail nu et les baux mobilité sont hors de ce parcours.
// Loi du 6 juillet 1989, articles 10, 13, 22, 25-6 et 25-7.
// https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000509310
// https://www.service-public.gouv.fr/particuliers/vosdroits/F920
// https://www.service-public.gouv.fr/particuliers/vosdroits/F31269
export function controlerRegime(contexte: ContexteBail | null, bail: RegimeBail) {
  if (!autoriseBail(contexte, bail, "modifierBail")) throw new Error("Accès refusé");
  const { qualiteVerifiee, regime, debut, dernierJour, loyerHcCentimes, depotCentimes, moisPayablesDavance } = bail;
  if (!estQualiteBailleur(qualiteVerifiee)) return { erreur: "Vérifiez la qualité du bailleur." };
  if (regime !== "nu" && regime !== "meuble" && regime !== "meuble_etudiant") {
    return { erreur: "Ce régime de location n’est pas pris en charge." };
  }
  const etudiant = regime === "meuble_etudiant";
  if (etudiant && bail.etudiantVerifie !== true) {
    return { erreur: "Vérifiez la qualité d’étudiant pour le bail de neuf mois." };
  }
  try {
    dateCivile(debut);
    dateCivile(dernierJour);
  } catch {
    return { erreur: "Indiquez deux dates valides." };
  }
  if (dernierJour < debut) return { erreur: "La fin du bail précède son début." };

  // Même convention que terme_bail_calcule en base. Le dernier jour est
  // inclus. La date à comparer à l'anniversaire est donc le lendemain.
  const annees = regime === "nu" ? dureeBailNuAnnees([qualiteVerifiee]) : 1;
  const dureeMois = etudiant ? 9 : annees * 12;
  const anniversaire = ajouterMois(debut, dureeMois);
  const finExclusive = lendemain(dernierJour);
  if (anniversaire.startsWith("+") || finExclusive.startsWith("+")) {
    return { erreur: "Dates hors du calendrier pris en charge." };
  }
  if (etudiant && finExclusive !== anniversaire) {
    return { erreur: "Le bail meublé étudiant convenu doit durer exactement neuf mois." };
  }
  if (finExclusive < anniversaire) {
    return { erreur: regime === "nu"
      ? "Le bail nu ordinaire doit durer au moins " + annees + " ans."
      : "Le bail meublé ordinaire doit durer au moins un an." };
  }

  if (!Number.isSafeInteger(loyerHcCentimes) || loyerHcCentimes <= 0
    || !Number.isSafeInteger(depotCentimes) || depotCentimes < 0
    || !Number.isSafeInteger(moisPayablesDavance) || moisPayablesDavance < 0) {
    return { erreur: "Vérifiez le loyer hors charges, le dépôt et la période payable d’avance." };
  }
  const plafondMois = moisPayablesDavance > 2 ? 0 : regime === "nu" ? 1 : 2;
  const plafondCentimes = plafondMois * loyerHcCentimes;
  if (!Number.isSafeInteger(plafondCentimes)) return { erreur: "Loyer hors limites." };
  if (depotCentimes > plafondCentimes) {
    if (!plafondMois) return { erreur: "Aucun dépôt si plus de deux mois de loyer sont payables d’avance." };
    return { erreur: "Le dépôt dépasse " + (plafondMois === 1 ? "un" : "deux") + " mois de loyer hors charges." };
  }

  // La reconduction éventuelle ne libère jamais le lot.
  return { dureeMinimaleMois: dureeMois, reconductionTaciteMois: etudiant ? null : annees * 12, plafondCentimes };
}
