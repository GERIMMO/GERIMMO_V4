// FICHE 2044 — calcul des colonnes « immeuble », des totaux et du résultat (29/11/2026). Pur : aucune lecture, aucune règle
// fiscale propre à Gerimmo hormis celles citées. Les montants de base viennent du récapitulatif de l'écran « Préparer ma
// déclaration » (même calcul, refait bien par bien : lib/fiscal-2044/donnees) ; les totaux et la page 4 suivent l'arithmétique
// imprimée sur le formulaire (livrables/fiches-20261129/MEMO-2044-2072.md, § A.4 et A.5).
//
// Arrondi : le formulaire dit « N'inscrivez pas les centimes » sans fixer de règle (notices 2044 et 2042 relues le 29/11/2026 :
// rien sur l'arrondi). Gerimmo arrondit chaque ligne à l'euro le plus proche, 0,50 compté pour 1, comme le CGI le fait pour
// les bases d'imposition (art. 1657, lu le 29/11/2026) ; les totaux sont refaits à partir des lignes arrondies, comme on les
// calcule sur le formulaire. Choix signalé « à vérifier » sur la fiche, le montant exact du livre imprimé à côté.

import type { RecapitulatifFiscal } from "@/lib/fiscal";
import { FORFAIT_222_PAR_LOCAL_CENTS, LIGNES_NON_SUIVIES, PLAFOND_DEFICIT_GLOBAL_CENTS, PLAFOND_DEFICIT_GLOBAL_MAJORE_CENTS, lignesImmeuble, type CodeLigneImmeuble } from "./lignes";

/** D'où vient le montant d'une ligne. */
export type OrigineMontant =
  | "livre"        // rubrique du récapitulatif (pièces qualifiées)
  | "forfait"      // ligne 222 : 20 € × nombre de locaux, proposé par Gerimmo
  | "calcul"       // total calculé selon le formulaire
  | "aucun"        // ligne 250 : aucun intérêt enregistré dans le livre (compté 0)
  | "a_completer"  // à saisir par le propriétaire, non compté
  | "non_suivi";   // ligne que le livre ne suit pas, non comptée

export type LigneFiche = { code: CodeLigneImmeuble; libelle: string; total: boolean; exactCents: number | null; euros: number | null; origine: OrigineMontant };
/** `indivision` : un logement loué nu de l'immeuble est détenu à moins de 100 % (droits de la période fiscale confirmée). */
export type BienFiche = { bienId: string; nom: string; adresse: string; nbLocaux: number; recap: RecapitulatifFiscal; indivision?: boolean };
export type ColonneFiche = { numero: number; bien: BienFiche; lignes: LigneFiche[] };

export type DeficitFiche = {
  l431: number; l432: number; l433: number; l434: number; limite: number;
  /** « interets » : ligne 432 > ligne 431 (lignes 436 à 439) ; « charges » : sinon (lignes 441 et 442). */
  cas: "interets" | "charges";
  l436: number | null; l437: number | null; l438: number | null; l439: number | null; l441: number | null; l442: number | null;
};

export type Fiche2044 = {
  annee: number;
  colonnes: ColonneFiche[];
  /** Cases de la colonne « Total » (page 3), en euros. K et H : lignes 224bis et 262, non suivies. */
  totaux: { E: number; F: number; G: number; I: number };
  /** Ligne 420 hors rubrique 110 (case D : parts de sociétés, non suivies). */
  l420: number;
  deficit: DeficitFiche | null;
  cases2042: { "4BA": number | null; "4BB": number | null; "4BC": number | null };
  /** Numéros des colonnes dont la ligne 222 reste à compléter : les totaux ne la comprennent pas. */
  colonnesSans222: number[];
  /** Numéros des colonnes sans aucun intérêt d'emprunt enregistré (ligne 250 comptée 0). */
  colonnesSansInterets: number[];
};

/** Arrondi à l'euro le plus proche, 0,50 compté pour 1 (voir l'en-tête). */
export function versEuros(cents: number): number {
  return Math.sign(cents) * Math.floor((Math.abs(cents) + 50) / 100);
}

const RECETTES: CodeLigneImmeuble[] = ["211", "212", "213", "214"];
const CHARGES: CodeLigneImmeuble[] = ["221", "222", "223", "224", "224bis", "225", "226", "227", "228", "229"];

function colonne(numero: number, bien: BienFiche, annee: number, ventile: boolean): ColonneFiche {
  const rubrique = (code: string) => bien.recap.rubriques.find(r => r.code === code);
  const lignes = new Map<CodeLigneImmeuble, LigneFiche>();
  const poser = (code: CodeLigneImmeuble, libelle: string, total: boolean, exactCents: number | null, euros: number | null, origine: OrigineMontant) =>
    lignes.set(code, { code, libelle, total, exactCents, euros, origine });
  const modeles = lignesImmeuble(annee);
  for (const l of modeles) {
    if (l.total) continue;
    if (LIGNES_NON_SUIVIES.has(l.code)) { poser(l.code, l.libelle, false, null, null, "non_suivi"); continue; }
    const r = rubrique(l.code);
    // Indivision (quote-part ≠ 100 %) : la part du forfait 222 revenant à chacun n'est pas lue dans une source ; il reste à compléter.
    if (l.code === "222" && (!r || r.aCompleter)) {
      // Relecture du 29/11 : l'indivision se lit aussi sur les droits des périodes confirmées, pas seulement sur les pièces comptées.
      if (!ventile && !bien.indivision && bien.nbLocaux > 0) { const c = bien.nbLocaux * FORFAIT_222_PAR_LOCAL_CENTS; poser("222", l.libelle, false, c, versEuros(c), "forfait"); }
      else poser("222", l.libelle, false, null, null, "a_completer");
      continue;
    }
    if (l.code === "250" && (!r || r.aCompleter)) { poser("250", l.libelle, false, 0, 0, "aucun"); continue; }
    const c = r ? Math.round(r.montantQuotePart * 100) : 0;
    poser(l.code, l.libelle, false, c, versEuros(c), "livre");
  }
  const val = (code: CodeLigneImmeuble) => lignes.get(code)?.euros ?? 0;
  const exact = (code: CodeLigneImmeuble) => lignes.get(code)?.exactCents ?? 0;
  const somme = (codes: CodeLigneImmeuble[], f: (c: CodeLigneImmeuble) => number) => codes.reduce((s, c) => s + f(c), 0);
  const l215 = somme(RECETTES, val), l240 = somme(CHARGES, val) - val("230"), l261 = l215 - l240 - val("250"), l263 = l261 + val("262");
  const x215 = somme(RECETTES, exact), x240 = somme(CHARGES, exact) - exact("230"), x261 = x215 - x240 - exact("250"), x263 = x261 + exact("262");
  const totaux: Partial<Record<CodeLigneImmeuble, [number, number]>> = { "215": [x215, l215], "240": [x240, l240], "261": [x261, l261], "263": [x263, l263] };
  return {
    numero, bien,
    lignes: modeles.map(m => {
      const t = totaux[m.code];
      return t ? { code: m.code, libelle: m.libelle, total: true, exactCents: t[0], euros: t[1], origine: "calcul" as const } : lignes.get(m.code)!;
    }),
  };
}

/** `ventile` : le récapitulatif global applique une quote-part (indivision) ; les montants sont alors ceux de la quote-part. */
export function calculerFiche2044(annee: number, biens: BienFiche[], ventile: boolean): Fiche2044 {
  const colonnes = biens.map((b, i) => colonne(i + 1, b, annee, ventile));
  const total = (code: CodeLigneImmeuble) => colonnes.reduce((s, c) => s + (c.lignes.find(l => l.code === code)?.euros ?? 0), 0);
  const totaux = { E: total("215"), F: total("240"), G: total("250"), I: total("263") };
  const l420 = totaux.I;
  let deficit: DeficitFiche | null = null;
  const cases2042: Fiche2044["cases2042"] = { "4BA": null, "4BB": null, "4BC": null };
  if (l420 >= 0) cases2042["4BA"] = l420;
  else {
    // Rubrique 110 (cases A, B, C, J) et lignes 224bis, 262 (cases K, H) : non suivies, comptées 0.
    const l431 = totaux.E, l432 = totaux.G, l433 = totaux.F, l434 = 0;
    const limite = Math.min(versEuros(PLAFOND_DEFICIT_GLOBAL_CENTS) + l434, versEuros(PLAFOND_DEFICIT_GLOBAL_MAJORE_CENTS));
    if (l432 > l431) {
      const l436 = Math.max(0, Math.min(l433, limite)), l437 = l433 - l436, l438 = l432 - l431, l439 = l437 + l438;
      deficit = { l431, l432, l433, l434, limite, cas: "interets", l436, l437, l438, l439, l441: null, l442: null };
      cases2042["4BC"] = l436; cases2042["4BB"] = l439;
    } else {
      const l441 = Math.min(-l420, limite), l442 = -l420 - l441;
      deficit = { l431, l432, l433, l434, limite, cas: "charges", l436: null, l437: null, l438: null, l439: null, l441, l442 };
      cases2042["4BC"] = l441; cases2042["4BB"] = l442;
    }
  }
  return {
    annee, colonnes, totaux, l420, deficit, cases2042,
    colonnesSans222: colonnes.filter(c => c.lignes.find(l => l.code === "222")?.origine === "a_completer").map(c => c.numero),
    colonnesSansInterets: colonnes.filter(c => c.lignes.find(l => l.code === "250")?.origine === "aucun").map(c => c.numero),
  };
}

/**
 * Pourquoi la fiche ne peut pas être créée pour ce périmètre (`null` : elle le peut). Partagé par l'écran, qui n'affiche le
 * bouton que si la fiche existe, et par la route, qui refuse avec la même phrase. Une déclaration n° 2044 couvre tout le foyer :
 * la fiche porte sur tous les biens d'un seul propriétaire, jamais sur un bien isolé.
 */
export const MESSAGE_PLUSIEURS_PROPRIETAIRES = "Plusieurs propriétaires sont enregistrés. S’ils forment un seul foyer fiscal (couple marié ou pacsé), créez la fiche du foyer ci-dessous ; sinon, choisissez le propriétaire depuis Finances, puis ouvrez « Préparer ma déclaration ».";
export function raisonFicheIndisponible(p: { annee: number; anneeCouverte: boolean; bien?: string | null; entite?: string | null; foyer?: boolean; nbDetenteurs: number; recap: RecapitulatifFiscal }): string | null {
  if (!p.anneeCouverte) return "La fiche 2044 couvre les revenus 2024 à 2026 : les lignes du formulaire des autres années n’ont pas été vérifiées.";
  if (p.bien) return "La fiche 2044 reprend tous vos biens : affichez « Tous mes biens » pour la créer.";
  if (!p.entite && p.nbDetenteurs !== 1 && !(p.foyer && p.nbDetenteurs > 1)) return MESSAGE_PLUSIEURS_PROPRIETAIRES;
  if (p.recap.incomplet) return "Complétez d’abord ce récapitulatif (pièces à qualifier, régularisation 230) : la fiche reprend exactement ses montants.";
  if (p.recap.nbEcritures === 0) return `Aucune écriture de ${p.annee} à reprendre.`;
  return null;
}
