import { eur } from "@/lib/ged";
import { type EcritureComptable } from "@/lib/comptabilite-generale";

export type SortieComptable = {
  ecriture_id: string;
  reference_actif: string;
  nature: "cession" | "rebut";
  compte: string;
  valeur_brute: number;
  amortissements: number;
  depreciation: number;
  prix_ht: number;
  tva: number;
};

export function calculerSortie({ valeur_brute, amortissements, depreciation, prix_ht, tva }: Omit<SortieComptable,
  "ecriture_id" | "reference_actif" | "nature" | "compte">) {
  if ([valeur_brute, amortissements, depreciation, prix_ht, tva].some(n => !Number.isSafeInteger(n) || n < 0)
    || valeur_brute <= 0 || amortissements + depreciation > valeur_brute) return null;
  const nette = valeur_brute - amortissements - depreciation;
  return { nette, ecart: prix_ht - nette, creance: prix_ht + tva };
}

const GROUPES_2033_C = [
  { titre: "Fonds commercial", comptes: /^207/, brut: [400, 402, 404, 406], amorti: [495, 497, 498, 499] },
  { titre: "Autres immobilisations incorporelles", comptes: /^20[^7]/, brut: [410, 412, 414, 416], amorti: [500, 502, 504, 506] },
  { titre: "Terrains", comptes: /^21[12]/, brut: [420, 422, 424, 426], amorti: [510, 512, 514, 516] },
  { titre: "Constructions", comptes: /^21[34]/, brut: [430, 432, 434, 436], amorti: [520, 522, 524, 526] },
  { titre: "Installations techniques et matériel industriel", comptes: /^215/, brut: [440, 442, 444, 446], amorti: [530, 532, 534, 536] },
  { titre: "Agencements et installations générales", comptes: /^2181/, brut: [450, 452, 454, 456], amorti: [540, 542, 544, 546] },
  { titre: "Matériel de transport", comptes: /^2182/, brut: [460, 462, 464, 466], amorti: [550, 552, 554, 556] },
  { titre: "Autres immobilisations corporelles", comptes: /^21[679]|^218(?:[03-9]|$)/, brut: [470, 472, 474, 476], amorti: [560, 562, 564, 566] },
  { titre: "Immobilisations financières", comptes: /^2[67]/, brut: [480, 482, 484, 486], amorti: [] },
];

export type LigneImmobilisations = {
  titre: string;
  cases: number[];
  debut: bigint;
  hausses: bigint;
  baisses: bigint;
  fin: bigint;
};

const ZERO = BigInt(0);
const ligneVide = (titre: string, cases: number[]): LigneImmobilisations => ({ titre, cases, debut: ZERO, hausses: ZERO, baisses: ZERO, fin: ZERO });
const totaliser = (lignes: LigneImmobilisations[], cases: number[]) =>
  lignes.reduce((total, l) => ({
    ...total, debut: total.debut + l.debut, hausses: total.hausses + l.hausses, baisses: total.baisses + l.baisses, fin: total.fin + l.fin,
  }), ligneVide("Total classé", cases));

export function etatImmobilisations(ecritures: EcritureComptable[], sorties: SortieComptable[]) {
  const brut = GROUPES_2033_C.map(g => ligneVide(g.titre, g.brut));
  const amorti = GROUPES_2033_C.map(g => ligneVide(g.titre, g.amorti));
  const nonClasses = new Set<string>();
  const contre = new Set(ecritures.flatMap(e => e.contre_ecriture_de ? [e.contre_ecriture_de] : []));
  const origine = new Map(ecritures.map(e => [e.id, e]));
  for (const e of ecritures) {
    if (e.contre_ecriture_de || contre.has(e.id)) continue;
    for (const mouvement of e.lignes) {
      if (!mouvement.compte.startsWith("2") || mouvement.compte.startsWith("29")) continue;
      const estAmortissement = mouvement.compte.startsWith("28");
      const racine = estAmortissement ? "2" + mouvement.compte.slice(2) : mouvement.compte;
      const index = GROUPES_2033_C.findIndex(groupe => groupe.comptes.test(racine));
      const ligne = (estAmortissement ? amorti : brut)[index];
      if (!ligne?.cases.length) {
        nonClasses.add(mouvement.compte);
        continue;
      }
      const hausse = BigInt(estAmortissement ? mouvement.credit : mouvement.debit);
      const baisse = BigInt(estAmortissement ? mouvement.debit : mouvement.credit);
      if (e.journal === "AN") ligne.debut += hausse - baisse;
      else {
        ligne.hausses += hausse;
        ligne.baisses += baisse;
      }
      ligne.fin += hausse - baisse;
    }
  }
  const actives = sorties.flatMap(s => {
    const e = origine.get(s.ecriture_id);
    if (!e || contre.has(e.id)) return [];
    const calcul = calculerSortie(s);
    return calcul ? [{ ...s, ...calcul, jour: e.jour, piece: e.reference_piece, libelle: e.libelle }] : [];
  });
  const retenues = (lignes: LigneImmobilisations[]) => lignes.filter(l => l.debut || l.hausses || l.baisses || l.fin);
  return {
    brut: [...retenues(brut), totaliser(brut, [490, 492, 494, 496])],
    amorti: [...retenues(amorti), totaliser(amorti, [570, 572, 574, 576])],
    sorties: actives,
    nonClasses: [...nonClasses].sort(),
    controle: nonClasses.size === 0 && sorties.every(s => origine.has(s.ecriture_id)) &&
      [...brut, ...amorti].every(l => l.debut >= ZERO && l.fin >= ZERO),
  };
}

export function lignesCsvImmobilisations(etat: ReturnType<typeof etatImmobilisations>): (string | bigint)[][] {
  const mouvements = (lignes: LigneImmobilisations[]) => lignes.flatMap(l =>
    [[l.titre, l.debut, l.hausses, l.baisses, l.fin], ["Cases", ...l.cases.map(String)]]);
  return [
    ["2033-C · INVENTAIRE COMPTABLE"],
    ["Rubrique", "Début", "Augmentations", "Diminutions", "Fin"],
    ["Immobilisations brutes"], ...mouvements(etat.brut),
    ["Amortissements comptables"], ...mouvements(etat.amorti),
    ...(!etat.controle ? [["Tableau à compléter"], ...etat.nonClasses.map(compte => ["Compte à classer", compte])] : []),
    ["Sorties enregistrées · valeurs comptables"],
    ["Date", "Description", "Inventaire", "Pièce", "Valeur brute", "Amortissements", "Dépréciation", "Valeur nette", "Prix HT", "TVA", "Écart comptable"],
    ...etat.sorties.map(s => [s.jour, s.libelle, s.reference_actif, s.piece, ...[
      s.valeur_brute, s.amortissements, s.depreciation, s.nette, s.prix_ht, s.tva, s.ecart,
    ].map(BigInt)]),
  ];
}

/** À l'écran, comme partout : « 7 420,00 € ». Les exports gardent `chiffreComptable`, sans espace. */
export const euroComptable = (v: bigint | number) => eur(Number(v) / 100);
