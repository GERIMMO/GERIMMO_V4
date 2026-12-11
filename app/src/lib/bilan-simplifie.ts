import { calculerResultatComptable, type Balance } from "@/lib/comptabilite-generale";

// Repères DGFiP 2033-A, millésime 2026. Les renvois sur les échéances,
// ainsi que les comptes inhabituels, se vérifient avec les pièces du dossier.
const ACTIF = [
  ["010", "012", "Fonds commercial et droit au bail"],
  ["014", "016", "Autres immobilisations incorporelles"],
  ["028", "030", "Immobilisations corporelles"],
  ["040", "042", "Immobilisations financières"],
  ["050", "052", "Matières, approvisionnements et en-cours"],
  ["060", "062", "Marchandises"],
  ["064", "066", "Avances versées sur commandes"],
  ["068", "070", "Clients et comptes rattachés"],
  ["072", "074", "Autres créances"],
  ["080", "082", "Valeurs mobilières de placement"],
  ["084", "086", "Disponibilités"],
  ["092", "094", "Charges constatées d’avance"],
] as const;
const PASSIF = [
  ["120", "Capital social ou individuel"],
  ["124", "Écarts de réévaluation"],
  ["126", "Réserve légale"],
  ["130", "Réserves réglementées"],
  ["132", "Autres réserves"],
  ["134", "Report à nouveau"],
  ["136", "Résultat de l’exercice"],
  ["137", "Subventions d’investissement"],
  ["140", "Provisions réglementées"],
  ["154", "Provisions pour risques et charges"],
  ["156", "Emprunts et dettes assimilées"],
  ["164", "Avances reçues sur commandes"],
  ["166", "Fournisseurs et comptes rattachés"],
  ["172", "Dettes fiscales et sociales"],
  ["173", "Comptes courants d’associés"],
  ["175", "Autres dettes"],
  ["174", "Produits constatés d’avance"],
] as const;
type CodeActif = typeof ACTIF[number][0];
type CodePassif = typeof PASSIF[number][0];

const comptesActif = [
  [/^20[67]/, "010"], [/^20|^23[27]/, "014"], [/^21|^23[18]/, "028"], [/^2[67]/, "040"],
  [/^3[1-5]/, "050"], [/^37/, "060"], [/^4091/, "064"], [/^41[1368]/, "068"],
  [/^409|^4[2-6]/, "072"], [/^50/, "080"], [/^51[124578]|^5[34]/, "084"], [/^486/, "092"],
] as const satisfies readonly (readonly [RegExp, CodeActif])[];
const comptesCorrecteurs = [
  [/^2[89]0[67]/, "010"], [/^2[89]0|^2932|^2937/, "014"], [/^2[89]1|^2931|^2938/, "028"], [/^29[67]/, "040"],
  [/^39[1-5]/, "050"], [/^397/, "060"], [/^491/, "068"], [/^49[2568]/, "072"], [/^59/, "080"],
] as const satisfies readonly (readonly [RegExp, CodeActif])[];
const dettesEtCapitaux = [
  [/^10[18]/, "120"], [/^105/, "124"], [/^1061/, "126"], [/^1064/, "130"], [/^106[238]/, "132"],
  [/^11/, "134"], [/^13/, "137"], [/^14/, "140"], [/^15/, "154"], [/^1[67]|^51[24579]/, "156"],
  [/^4191/, "164"], [/^40[13458]/, "166"], [/^4[234]/, "172"], [/^455/, "173"], [/^419[678]|^46[0-8]|^45[1678]/, "175"],
  [/^487/, "174"],
] as const satisfies readonly (readonly [RegExp, CodePassif])[];
const ZERO = BigInt(0);

function classer<C extends string>(compte: string, regles: readonly (readonly [RegExp, C])[]) {
  return regles.find(([motif]) => motif.test(compte))?.[1];
}

export function preparerBilanSimplifie(balance: Balance[]) {
  const valeurs = new Map<string, { brut: bigint; correction: bigint }>();
  const nonClasses: Balance[] = [];
  for (const l of balance) {
    const solde = l.debit - l.credit;
    if (solde === ZERO || /^[67]/.test(l.compte)) continue;
    const codeCorrecteur = solde < ZERO ? classer(l.compte, comptesCorrecteurs) : undefined;
    const codePassif = solde < ZERO || /^10[18]|^11/.test(l.compte) ? classer(l.compte, dettesEtCapitaux) : undefined;
    const codeActif = solde > ZERO ? classer(l.compte, comptesActif) : undefined;
    const code = codeCorrecteur ?? codePassif ?? codeActif;
    if (!code) {
      nonClasses.push(l);
      continue;
    }
    const poste = valeurs.get(code) ?? { brut: ZERO, correction: ZERO };
    if (codeCorrecteur) poste.correction -= solde;
    else poste.brut += codePassif ? -solde : solde;
    valeurs.set(code, poste);
  }
  const actif = ACTIF.map(([caseBrut, caseNet, libelle]) => {
    const chiffres = valeurs.get(caseBrut) ?? { brut: ZERO, correction: ZERO };
    return { caseBrut, caseNet, libelle, ...chiffres, net: chiffres.brut - chiffres.correction };
  });
  const passif = PASSIF.map(([code, libelle]) => ({
    code, libelle,
    montant: code === "136" ? calculerResultatComptable(balance).resultat : valeurs.get(code)?.brut ?? ZERO,
  }));
  const totalActif = actif.reduce((s, l) => s + l.net, ZERO);
  const totalPassif = passif.reduce((s, l) => s + l.montant, ZERO);
  const actifImmobilise = actif.slice(0, 4);
  const actifCirculant = actif.slice(4);
  const capitauxPropres = passif.slice(0, 9);
  const dettes = passif.slice(10);
  const totaliserActif = (lignes: typeof actif) => lignes.reduce((total, l) => ({
    brut: total.brut + l.brut, correction: total.correction + l.correction, net: total.net + l.net,
  }), { brut: ZERO, correction: ZERO, net: ZERO });
  const totaliserPassif = (lignes: typeof passif) => lignes.reduce((s, l) => s + l.montant, ZERO);
  return {
    actif: [
      ...actifImmobilise, { caseBrut: "044", caseNet: "048", libelle: "Total actif immobilisé", ...totaliserActif(actifImmobilise) },
      ...actifCirculant, { caseBrut: "096", caseNet: "098", libelle: "Total actif circulant", ...totaliserActif(actifCirculant) },
      { caseBrut: "110", caseNet: "112", libelle: "Total actif net", ...totaliserActif(actif) },
    ],
    passif: [
      ...capitauxPropres, { code: "142", libelle: "Total capitaux propres", montant: totaliserPassif(capitauxPropres) },
      passif[9], ...dettes, { code: "176", libelle: "Total dettes", montant: totaliserPassif(dettes) },
      { code: "180", libelle: "Total passif", montant: totalPassif },
    ],
    nonClasses,
    controle: nonClasses.length === 0 && actif.every(l => l.net >= ZERO) && totalActif === totalPassif,
  };
}

export function lignesCsvBilanSimplifie(bilan: ReturnType<typeof preparerBilanSimplifie>): (string | bigint)[][] {
  return [
    ["2033-A · BILAN SIMPLIFIÉ"],
    ...(!bilan.controle ? [["Tableau à compléter"], ...bilan.nonClasses.map(l => ["Compte à classer", l.compte, l.intitule])] : []),
    ["Actif", "Case brut", "Brut", "Amortissements et dépréciations", "Case net", "Net"],
    ...bilan.actif.map(l => [l.libelle, l.caseBrut, l.brut, l.correction, l.caseNet, l.net]),
    ["Passif", "Case", "Montant"],
    ...bilan.passif.map(l => [l.libelle, l.code, l.montant]),
    ["Vérifiez les renvois de la 2033-A, notamment les maturités et la TVA nette, avec les pièces du dossier."],
  ];
}
