// Le gabarit de la balance d'ouverture, et sa lecture.
//
// La mécanique CSV est celle de l'import du parc (`csv.ts`) : mêmes tolérances
// sur le séparateur, les guillemets et les en-têtes. Ne vivent ici que les
// colonnes de la reprise comptable — et elles sont peu nombreuses, à dessein.
// Une balance d'ouverture, c'est QUATRE questions : de quoi s'agit-il, combien,
// pour qui, et qui détient l'argent.

import { gabarit, lire, type Colonne, type LectureCsv, type LigneCsv } from "@/lib/csv";
import { lireMontantSigne } from "@/lib/saisie-montant";

export type LigneSolde = LigneCsv;
export type { LectureCsv };

/** Les quatre natures de solde que le référentiel nomme (module 16). */
export const TYPES_SOLDE = [
  ["depot_garantie", "Dépôt de garantie détenu pour un locataire"],
  ["solde_locataire", "Solde du locataire : positif s'il a de l'avance, négatif s'il doit"],
  ["provision_charges", "Provisions pour charges détenues"],
  ["fonds_mandant", "Fonds détenus pour un propriétaire"],
] as const;

/**
 * Le nom court d'un type de solde, pour le tableau du résultat de l'import (audit du 10/12, ESP-12 : la colonne « Nature »
 * montrait le code brut, « depot_garantie »). Repli sur le code s'il est inconnu, pour ne rien cacher.
 */
export function libelleTypeSolde(code: string): string {
  const libelle = TYPES_SOLDE.find(([c]) => c === code)?.[1];
  return libelle ? libelle.split(" : ")[0] : code;
}

export const COLONNES = [
  ["type", "Type (depot_garantie / solde_locataire / provision_charges / fonds_mandant)", true],
  ["montant", "Montant (€)", true],
  ["locataire_email", "Email du locataire", false],
  ["bien", "Nom du bien", false],
  ["lot", "Nom du lot", false],
  ["proprietaire_email", "Email du propriétaire", false],
  // Audit visuel du 15/12/2026 : l'ancien libellé (« Détenteur du dépôt (agence = votre gestionnaire / proprietaire =
  // vous) ») parlait en codes. Les gabarits déjà téléchargés portent encore « Détenteur du dépôt (…) » : cet en-tête
  // reste reconnu.
  ["detenteur", "Qui détient le dépôt de garantie : l’agence ou le propriétaire", false, ["Détenteur du dépôt"]],
  ["reference", "Référence (facultatif)", false],
] as const satisfies readonly Colonne[];

/** Le gabarit : l'en-tête, et une ligne de chaque nature pour montrer la forme. */
export function gabaritCsv(): string {
  return gabarit(COLONNES, [
    "depot_garantie",
    "700",
    "locataire@exemple.fr",
    "Résidence des Tilleuls",
    "A12",
    "",
    "agence",
    "DG repris de l'ancien mandat",
  ]);
}

export function lireCsv(contenu: string): LectureCsv {
  const lecture = lire(COLONNES, contenu);
  if ("erreur" in lecture) return lecture;
  // L'en-tête dit « l’agence ou le propriétaire » : « Propriétaire », avec sa majuscule et son accent, vaut la valeur
  // « proprietaire » que la base attend. Toute autre saisie est transmise telle quelle, et le contrôle la signale.
  return { ...lecture, lignes: lecture.lignes.map((ligne) => {
    const detenteur = valeurDetenteur(ligne.detenteur);
    return detenteur === undefined ? ligne : { ...ligne, detenteur };
  }) };
}

function valeurDetenteur(saisie: string | undefined): string | undefined {
  if (saisie === undefined) return undefined;
  const valeur = saisie.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  return valeur === "agence" || valeur === "proprietaire" ? valeur : saisie;
}

/**
 * Le total de trésorerie que le fichier représente, calculé comme la base le
 * calculera — pour que l'écran puisse proposer le montant à annoncer au lieu
 * de laisser l'agence le deviner.
 *
 * N'y entre QUE l'argent que l'agence détient : un dépôt gardé par le
 * propriétaire n'est pas chez elle, et une dette de locataire n'est pas de
 * l'argent.
 */
export function tresorerieDuFichier(lignes: LigneSolde[]): number {
  return lignes.reduce((total, l) => {
    const type = (l.type ?? "").trim().toLowerCase();
    // Lu comme tous les montants (D04 (1), VER-TS-02) : virgule ou point, deux décimales au plus, signe admis (une dette),
    // ni exposant ni « Infinity ». Les espaces du tableur (« 1 234,56 ») sont retirés ; une ligne illisible est ignorée.
    const lu = lireMontantSigne((l.montant ?? "").replace(/[\s\u00a0\u202f]/g, ""));
    if ("erreur" in lu) return total;
    const montant = lu.montant;
    const detenteur = (l.detenteur ?? "").trim().toLowerCase();
    if (type === "depot_garantie") return detenteur === "agence" ? total + montant : total;
    if (type === "solde_locataire") return montant > 0 ? total + montant : total;
    if (type === "provision_charges" || type === "fonds_mandant") {
      return montant > 0 ? total + montant : total;
    }
    return total;
  }, 0);
}
