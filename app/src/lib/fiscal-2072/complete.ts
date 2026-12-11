import { montantComptable } from "@/lib/comptabilite-generale";
import { versEuros } from "@/lib/fiscal-2044/fiche";
import type { FicheSci } from "./fiche";

export const ANNEE_2072_C = 2025;
export const FONCIER_2072_C = [
  ["1", "Loyers et fermages"], ["2", "Dépenses du bailleur mises à la charge du locataire"], ["3", "Recettes diverses"],
  ["4", "Jouissance gratuite, loyer théorique de locaux non affectés à l’habitation"],
  ["6", "Frais d’administration et de gestion"], ["7", "Forfait de gestion par local"], ["8", "Assurances"],
  ["9", "Réparation, entretien et amélioration"], ["9 bis", "Dont rénovation énergétique éligible"],
  ["11", "Charges irrécouvrables au départ du locataire"], ["12", "Éviction et relogement"], ["13", "Impositions"],
  ["14", "Provisions de copropriété"], ["15", "Régularisation des provisions"], ["16", "Déduction spécifique"],
  ["18", "Dépenses des immeubles spéciaux"], ["19", "Amortissement foncier de l’année"],
  ["20", "Intérêts d’emprunt"], ["22", "Réintégration d’un supplément de déduction"],
  ["23", "Rémunérations et avantages des associés"], ["25", "Résultat des parts dans d’autres sociétés immobilières à l’IR"],
] as const;
export const RE_2072_C = [
  ["01", "Revenus des immeubles"], ["02", "Autres produits de gestion"], ["04", "Achats et charges externes"],
  ["05", "Impôts et taxes"], ["06", "Personnel"], ["07", "Autres charges de gestion"], ["08", "Amortissements et provisions"],
  ["11", "Produits des titres et participations"], ["12", "Autres produits financiers"],
  ["14", "Intérêts"], ["15", "Autres charges financières"], ["18", "Produits des cessions d’actifs"],
  ["19", "Autres produits exceptionnels"], ["21", "Valeur comptable des actifs cédés"],
  ["22", "Autres charges exceptionnelles"], ["26", "Moins-values à long terme"],
  ["27", "Plus-values à court terme antérieures à rapporter"], ["28", "Autres réintégrations"],
  ["30", "Produits financiers déductibles"], ["31", "Plus-values à long terme"],
  ["32", "Plus-values à court terme différées"], ["33", "Autres déductions"],
] as const;
export const REGIMES_ASSOCIE_2072_C = { foncier: "Revenus fonciers", is: "IS", bic: "BIC réel", ba: "BA réel" } as const;
type Regime = keyof typeof REGIMES_ASSOCIE_2072_C;
type Montants = Record<string, number>;
type Bien = { nom: string; adresse: string; lignes: Montants };
type Associe = { nom: string; regime: Regime; pleine: number; nue: number; usufruit: number; siren: string };
export type Saisie2072C = { biens: Bien[]; associes: Associe[]; capital: number; bicis: Montants; ba: Montants; references: string;
  r6: number; r7: number; r8: number; recettesCrl: number; acompteCrl: number };
export type BienPrerempli2072C = { nom: string; adresse: string; lignes: Montants };

// Les lignes communes viennent du même calcul que la fiche de la SCI. Les lignes spécifiques restent à qualifier.
export function reprendreFoncier2072C(fiche: FicheSci): BienPrerempli2072C[] {
  const lignes: ReadonlyArray<readonly [string, string]> = [
    ["1","1"], ["2","2"], ["3","3"], ["6","6"], ["7","7"], ["8","8"], ["9","9"],
    ["11","10"], ["13","12"], ["14","13"], ["15","14"], ["20","17"],
  ];
  return fiche.colonnes.map(c => ({ nom: c.bien.nom, adresse: c.bien.adresse,
    lignes: Object.fromEntries(lignes.flatMap(([cible, source]) => {
      const ligne = c.lignes.find(l => l.code === source);
      return ligne?.exactCents == null ? [] : [[cible, ligne.exactCents]];
    })) }));
}

const estBicIs = (r: Regime) => r === "is" || r === "bic";
const chaine = (x: FormDataEntryValue | null | undefined) => typeof x === "string" ? x.trim() : "";
const valide = (s: string, min: number, max: number) => s.length >= min && s.length <= max && !/[\u0000-\u001f\u007f]/u.test(s);
const parts = (s: string) => /^\d{1,9}$/.test(s) ? Number(s) : s === "" ? 0 : -1;
const montant = (s: string, signe = false) => {
  const negatif = signe && s.startsWith("-");
  const nombre = montantComptable(negatif ? s.slice(1) : s);
  return nombre === null || (negatif && s.length === 1) ? null : negatif ? -nombre : nombre;
};

function posterMontants(f: FormData, prefixe: string, cols: ReadonlyArray<readonly [string, string]>, signes: string[]): Montants | null {
  const lignes: Montants = {};
  for (const [k] of cols) {
    const n = montant(chaine(f.get(prefixe + k)), signes.includes(k));
    if (n === null) return null;
    lignes[k] = n;
  }
  return lignes;
}

export function lire2072C(f: FormData): { erreur: string } | { saisie: Saisie2072C } {
  const references = chaine(f.get("references"));
  const capital = parts(chaine(f.get("capital")));
  if (f.get("confirme") !== "oui" || !valide(references, 6, 600) || capital <= 0) {
    return { erreur: "Vérifiez les droits au résultat, le capital et les références du dossier." };
  }
  const biens: Bien[] = [];
  const nombreBiens = parts(chaine(f.get("nombreBiens")));
  if (nombreBiens < 1 || nombreBiens > 30) return { erreur: "Indiquez entre un et trente immeubles." };
  for (let i = 0; i < nombreBiens; i++) {
    const nom = chaine(f.get(`bien-${i}`)), adresse = chaine(f.get(`adresse-${i}`));
    const lignes = posterMontants(f, `rf-${i}-`, FONCIER_2072_C, ["15", "25"]);
    if (!valide(nom, 2, 160) || !valide(adresse, 3, 240) || !lignes || lignes["9 bis"] > lignes["9"]) {
      return { erreur: `Vérifiez l’immeuble n° ${i + 1}, son adresse et les montants, dont la rénovation énergétique.` };
    }
    biens.push({ nom, adresse, lignes });
  }
  const associes: Associe[] = [];
  const nombreAssocies = parts(chaine(f.get("nombreAssocies")));
  if (nombreAssocies < 1 || nombreAssocies > 40) return { erreur: "Indiquez entre un et quarante associés et usufruitiers." };
  for (let i = 0; i < nombreAssocies; i++) {
    const nom = chaine(f.get(`associe-${i}`)), regime = chaine(f.get(`regime-${i}`));
    const pleine = parts(chaine(f.get(`pleine-${i}`))), nue = parts(chaine(f.get(`nue-${i}`)));
    const usufruit = parts(chaine(f.get(`usufruit-${i}`))), siren = chaine(f.get(`siren-${i}`));
    if (!valide(nom, 2, 160) || !Object.hasOwn(REGIMES_ASSOCIE_2072_C, regime)
      || [pleine, nue, usufruit].some(n => n < 0 || n > capital)
      || (regime !== "foncier" && (!/^\d{9}$/.test(siren) || siren === "000000000"))
      || (siren && !/^\d{9}$/.test(siren))) return { erreur: `Vérifiez les droits, le régime et le SIREN de la personne n° ${i + 1}.` };
    associes.push({ nom, regime: regime as Regime, pleine, nue, usufruit, siren });
  }
  const total = (a: "nue" | "pleine" | "usufruit") => associes.reduce((s, p) => s + p[a], 0);
  if (total("pleine") + total("nue") !== capital || total("nue") !== total("usufruit")) {
    return { erreur: "Les parts en pleine propriété et en nue-propriété doivent égaler le capital. Vérifiez aussi l’équilibre avec l’usufruit." };
  }
  if (new Set(associes.map(a => `${a.nom.toLowerCase()}|${a.siren}`)).size !== associes.length) {
    return { erreur: "Indiquez une seule ligne par associé ou usufruitier." };
  }
  const bicis = posterMontants(f, "pro-", RE_2072_C, RE_2072_C.filter(([k]) => Number(k) <= 22).map(([k]) => k));
  const ba = posterMontants(f, "ba-", RE_2072_C, RE_2072_C.filter(([k]) => Number(k) <= 22).map(([k]) => k));
  const [r6, r7, r8, recettesCrl, acompteCrl] = ["r6", "r7", "r8", "recettesCrl", "acompteCrl"].map(k => montant(chaine(f.get(k))));
  if (!bicis || !ba || r6 === null || r7 === null || r8 === null || recettesCrl === null || acompteCrl === null) return { erreur: "Vérifiez les montants des cadres professionnels et de la CRL." };
  if ((associes.some(a => estBicIs(a.regime) && a.pleine + a.usufruit > 0) && !Object.values(bicis).some(Boolean) && f.get("bicNul") !== "oui")
    || (associes.some(a => a.regime === "ba" && a.pleine + a.usufruit > 0) && !Object.values(ba).some(Boolean) && f.get("baNul") !== "oui")) {
    return { erreur: "Renseignez le cadre professionnel de chaque régime présent ou confirmez son résultat nul." };
  }
  return { saisie: { biens, associes, bicis, ba, capital, references, r6, r7, r8, recettesCrl, acompteCrl } };
}

function resultatPro(lignes: Montants) {
  const s = (...codes: string[]) => codes.reduce((t, c) => t + (lignes[c] ?? 0), 0);
  const r = { ...lignes, "03": s("01","02"), "09": s("04","05","06","07","08"), "13": s("11","12"),
    "16": s("14","15"), "20": s("18","19"), "23": s("21","22"), "29": s("26","27","28"), "34": s("30","31","32","33") };
  const [exploitation, financier, exceptionnel] = [r["03"] - r["09"], r["13"] - r["16"], r["20"] - r["23"]];
  const comptable = exploitation + financier + exceptionnel;
  return { ...r, "10": exploitation, "17": financier, "24": exceptionnel, "25": comptable, "35": comptable + r["29"] - r["34"] };
}

export function calculer2072C(saisie: Saisie2072C) {
  const biens = saisie.biens.map(b => {
    const l = b.lignes;
    const s = (...codes: string[]) => codes.reduce((t, c) => t + (l[c] ?? 0), 0);
    const recettes = s("1","2","3","4");
    const charges = s("6","7","8","9","11","12","13","14","16") - s("15");
    const resultat = recettes - charges - s("18","19","20");
    const net = resultat + s("22") - s("23");
    return { ...b, lignes: { ...l, "5": recettes, "17": charges, "21": resultat, "24": net, "26": net + s("25") } as Montants };
  });
  const total = (...codes: string[]) => biens.reduce((g, b) => g + codes.reduce((s, c) => s + (b.lignes[c] ?? 0), 0), 0);
  const foncier = { A: total("5","22","25") - total("23"), B: total("17","18"), C: total("9 bis"), D: total("20"), E: total("19"),
    F: total("26"), travaux: total("9") };
  const bicis = resultatPro(saisie.bicis), ba = resultatPro(saisie.ba);
  const repartition = saisie.associes.map(a => {
    const droits = a.pleine + a.usufruit;
    // Arrondi symétrique à l’euro après application des droits, sans division flottante.
    const quote = (n: number) => {
      const denom = BigInt(saisie.capital) * BigInt(100);
      const euros = (BigInt(Math.abs(n)) * BigInt(droits) + denom / BigInt(2)) / denom;
      return Math.sign(n) * Number(euros);
    };
    const quotePartFoncier = Object.fromEntries(Object.entries(foncier).filter(([k]) => k !== "travaux").map(([k, n]) => [k, quote(n)]));
    quotePartFoncier.F = quotePartFoncier.A - quotePartFoncier.B - quotePartFoncier.D - quotePartFoncier.E;
    return { ...a, droits, revenus: a.regime === "foncier" ? quotePartFoncier : { "30": quote(a.regime === "ba" ? ba["35"] : bicis["35"]) },
      r6: quote(saisie.r6), r7: quote(saisie.r7), r8: quote(saisie.r8) };
  });
  const crl = Math.round(saisie.recettesCrl * 25 / 1000);
  return { biens, foncier, bicis, ba, repartition, crl, soldeCrl: versEuros(crl - saisie.acompteCrl) };
}
