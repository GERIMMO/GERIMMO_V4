// FICHE SCI (2072-S) — calcul (29/11/2026). Les colonnes « immeuble » de l'annexe A1 reprennent celles de la fiche 2044 (mêmes
// rubriques du livre, même arrondi à l'euro, même forfait de 20 € par local) : la notice 2072-S définit ses lignes 1 à 17 comme
// les lignes 211 à 250 de la 2044 (rapprochement au mémo, § B.5). Les quotes-parts des associés (annexe A2, lignes A à E)
// appliquent à chaque total la part de l'associé dans le capital, telle que saisie : Gerimmo n'enregistre pas les associés.

import type { RecapitulatifFiscal } from "@/lib/fiscal";
import { calculerFiche2044, versEuros, type BienFiche, type LigneFiche, type OrigineMontant } from "@/lib/fiscal-2044/fiche";
import { LIGNES_A1, type CodeLigneA1 } from "./lignes";
import { nombreAffiche } from "@/lib/nombre-affiche";

export type Associe = { nom: string; parts: number };
export type LigneA1 = { code: CodeLigneA1; libelle: string; total: boolean; exactCents: number | null; euros: number | null; origine: OrigineMontant };
export type ColonneA1 = { numero: number; bien: BienFiche; lignes: LigneA1[] };
export type QuotePart = { associe: Associe; A: number; B: number; D: number; E: number };

export type FicheSci = {
  annee: number;
  colonnes: ColonneA1[];
  /** Ligne 23 : total de toutes les colonnes (lignes 21 + 22). */
  l23: number;
  R: { R1: number; R2: number; R3: number; R4: number; R5: number };
  totalParts: number;
  quotesParts: QuotePart[];
  colonnesSans222: number[];
  colonnesSansInterets: number[];
};

export function calculerFicheSci(annee: number, biens: BienFiche[], ventile: boolean, associes: Associe[]): FicheSci {
  const f2044 = calculerFiche2044(annee, biens, ventile);
  const colonnes: ColonneA1[] = f2044.colonnes.map(col => {
    const source = (code: string): LigneFiche | undefined => col.lignes.find(l => l.code === code);
    const lignes = new Map<CodeLigneA1, LigneA1>();
    const v = (code: CodeLigneA1) => lignes.get(code)?.euros ?? 0;
    const x = (code: CodeLigneA1) => lignes.get(code)?.exactCents ?? 0;
    const total = (code: CodeLigneA1, libelle: string, euros: number, exactCents: number) => lignes.set(code, { code, libelle, total: true, euros, exactCents, origine: "calcul" });
    for (const l of LIGNES_A1) {
      if (l.nonSuivie) { lignes.set(l.code, { code: l.code, libelle: l.libelle, total: false, exactCents: null, euros: null, origine: "non_suivi" }); continue; }
      if (l.source) { const s = source(l.source)!; lignes.set(l.code, { code: l.code, libelle: l.libelle, total: false, exactCents: s.exactCents, euros: s.euros, origine: s.origine }); continue; }
      const somme = (codes: CodeLigneA1[], f: (c: CodeLigneA1) => number) => codes.reduce((s, c) => s + f(c), 0);
      if (l.code === "5") total("5", l.libelle, somme(["1", "2", "3", "4"], v), somme(["1", "2", "3", "4"], x));
      if (l.code === "16") { const c: CodeLigneA1[] = ["6", "7", "8", "9", "10", "11", "12", "13", "15"]; total("16", l.libelle, somme(c, v) - v("14"), somme(c, x) - x("14")); }
      if (l.code === "18") total("18", l.libelle, v("5") - v("16") - v("17"), x("5") - x("16") - x("17"));
      if (l.code === "21") total("21", l.libelle, v("18") + v("19") - v("20"), x("18") + x("19") - x("20"));
    }
    return { numero: col.numero, bien: col.bien, lignes: LIGNES_A1.map(l => lignes.get(l.code)!) };
  });
  const somme = (code: CodeLigneA1) => colonnes.reduce((s, c) => s + (c.lignes.find(l => l.code === code)?.euros ?? 0), 0);
  const l23 = somme("21") + somme("22");
  const R = { R1: somme("5") + somme("19") - somme("20") + somme("22"), R2: somme("9"), R3: somme("16"), R4: somme("17"), R5: l23 };
  const totalParts = associes.reduce((s, a) => s + a.parts, 0);
  const part = (euros: number, parts: number) => totalParts > 0 ? versEuros(Math.round(euros * 100 * parts / totalParts)) : 0;
  const quotesParts = associes.map(a => {
    const A = part(R.R1, a.parts), B = part(R.R3, a.parts), D = part(R.R4, a.parts);
    return { associe: a, A, B, D, E: A - B - D };
  });
  return { annee, colonnes, l23, R, totalParts, quotesParts, colonnesSans222: f2044.colonnesSans222, colonnesSansInterets: f2044.colonnesSansInterets };
}

export type LectureAssocies = { associes: Associe[] } | { erreur: string };

/**
 * Les associés saisis au moment de créer la fiche (« nom » et « parts », répétés). Parts : nombre entier de parts détenues en
 * pleine propriété toute l'année ; 1 à 40 associés. Aucun n'est enregistré par Gerimmo.
 */
export function lireAssocies(noms: string[], parts: string[], totalSociete: string): LectureAssocies {
  const associes: Associe[] = [];
  for (let i = 0; i < Math.max(noms.length, parts.length); i++) {
    const nom = (noms[i] ?? "").trim().replace(/\s+/g, " "), brut = (parts[i] ?? "").trim().replace(/[\s  ]/g, "");
    if (!nom && !brut) continue;
    if (nom.length < 2 || nom.length > 120) return { erreur: `Associé n° ${i + 1} : indiquez son nom (2 à 120 caractères).` };
    if (!/^\d{1,9}$/.test(brut) || Number(brut) < 1) return { erreur: `Associé n° ${i + 1} : indiquez son nombre de parts (un nombre entier, au moins 1).` };
    associes.push({ nom, parts: Number(brut) });
  }
  if (!associes.length) return { erreur: "Indiquez au moins un associé et son nombre de parts." };
  if (associes.length > 40) return { erreur: "Au-delà de 40 associés, préparez la déclaration avec votre comptable." };
  // Relecture du 29/11 (S3) : la quote-part se calcule sur le capital de la société ; un associé oublié gonflerait celle des autres.
  const total = totalSociete.trim().replace(/[\s  ]/g, ""), somme = associes.reduce((s, a) => s + a.parts, 0);
  if (!/^\d{1,10}$/.test(total) || Number(total) < 1) return { erreur: "Indiquez le nombre total de parts de la société (un nombre entier)." };
  if (somme !== Number(total)) return { erreur: `Les parts saisies font ${nombreAffiche(somme)} au total, pour ${nombreAffiche(Number(total))} parts dans la société : indiquez tous les associés et leurs parts.` };
  return { associes };
}

/** Relecture du 29/11 (S2) : un logement que la société ne détient pas en entier demande des retraitements que la fiche ne fait pas. */
export const MESSAGE_SCI_INDIVISION = "La société ne détient pas tous ses logements en entier (indivision) : préparez sa déclaration avec votre comptable.";

/** Pourquoi la fiche SCI ne peut pas être créée (`null` : elle le peut). Mêmes refus que la route. */
export function raisonFicheSciIndisponible(p: { annee: number; anneeCouverte: boolean; bien?: string | null; recap: RecapitulatifFiscal }): string | null {
  if (!p.anneeCouverte) return "La fiche SCI couvre les revenus 2025 et 2026 : les lignes des autres années n’ont pas été vérifiées.";
  if (p.bien) return "La fiche SCI reprend tous les biens de la société : affichez « Tous les biens » pour la créer.";
  if (p.recap.incomplet) return "Complétez d’abord ce récapitulatif (pièces à qualifier, régularisation 230) : la fiche reprend exactement ses montants.";
  if (p.recap.ventile) return MESSAGE_SCI_INDIVISION;
  if (p.recap.meuble.nbEcritures > 0) return "Location meublée détectée : faites vérifier le maintien de la société à l’impôt sur le revenu avant de préparer la déclaration.";
  if (p.recap.nbEcritures === 0) return `Aucune écriture de ${p.annee} à reprendre.`;
  return null;
}
