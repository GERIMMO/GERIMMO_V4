import { calculerResultatComptable, type Balance } from "@/lib/comptabilite-generale";

const ZERO = BigInt(0);
const PRODUITS = [
  ["210", "Ventes de marchandises", /^707|^7097/],
  ["214", "Production vendue de biens", /^70[1-4]|^709[1-4]/],
  ["218", "Prestations de services et produits annexes", /^70[568]|^709[568]/],
  ["222", "Production stockée", /^71/],
  ["224", "Production immobilisée", /^72/],
  ["226", "Subventions d’exploitation", /^74/],
  ["230", "Autres produits d’exploitation", /^75|^781/],
] as const;
const CHARGES = [
  ["234", "Achats de marchandises", /^607|^6097/],
  ["236", "Variation des stocks de marchandises", /^6037/],
  ["238", "Achats de matières et d’approvisionnements", /^60[12]|^609[12]/],
  ["240", "Variation des stocks de matières et d’approvisionnements", /^603[12]/],
  ["242", "Autres charges externes", /^60[456]|^609[456]|^6[12]/],
  ["244", "Impôts, taxes et versements assimilés", /^63/],
  ["250", "Rémunérations du personnel", /^64[14]/],
  ["252", "Cotisations sociales", /^64[567]/],
  ["254", "Dotations aux amortissements", /^6811/],
  ["256", "Dotations aux dépréciations et provisions", /^681[567]/],
  ["262", "Autres charges d’exploitation", /^65/],
] as const;
const FINANCIER_ET_EXCEPTIONNEL = [
  ["280", "Produits financiers", /^76|^786/, false],
  ["290", "Produits exceptionnels", /^77|^787/, false],
  ["294", "Charges financières", /^66|^686/, true],
  ["300", "Charges exceptionnelles", /^67|^687/, true],
  ["306", "Impôt sur les bénéfices", /^69[589]/, true],
] as const;

export function preparerCompteResultatSimplifie(balance: Balance[]) {
  const nonClasses = balance.filter(l => l.debit !== l.credit && /^[67]/.test(l.compte) &&
    ![...PRODUITS, ...CHARGES, ...FINANCIER_ET_EXCEPTIONNEL].some(([, , re]) => re.test(l.compte)));
  const calculer = (code: string, libelle: string, re: RegExp, charge: boolean) => ({
    code, libelle, montant: balance.filter(l => re.test(l.compte))
      .reduce((s, l) => s + (charge ? l.debit - l.credit : l.credit - l.debit), ZERO),
  });
  const produits = PRODUITS.map(([code, libelle, re]) => calculer(code, libelle, re, false));
  const charges = CHARGES.map(([code, libelle, re]) => calculer(code, libelle, re, true));
  const autres = FINANCIER_ET_EXCEPTIONNEL.map(([code, libelle, re, charge]) => calculer(code, libelle, re, charge));
  const totaliser = (lignes: typeof produits) => lignes.reduce((s, l) => s + l.montant, ZERO);
  const totalProduits = totaliser(produits);
  const totalCharges = totaliser(charges);
  const exploitation = totalProduits - totalCharges;
  const resultatClasse = exploitation + autres[0].montant + autres[1].montant - autres[2].montant - autres[3].montant - autres[4].montant;
  const ecart = calculerResultatComptable(balance).resultat - resultatClasse;
  return {
    lignes: [
      ...produits, { code: "232", libelle: "Total des produits d’exploitation", montant: totalProduits },
      ...charges, { code: "264", libelle: "Total des charges d’exploitation", montant: totalCharges },
      { code: "270", libelle: "Résultat d’exploitation", montant: exploitation }, ...autres,
      { code: "310", libelle: "Résultat comptable classé", montant: resultatClasse },
    ],
    nonClasses, ecart, controle: !nonClasses.length && ecart === ZERO,
  };
}

export function lignesCsvCompteResultatSimplifie(etat: ReturnType<typeof preparerCompteResultatSimplifie>): (string | bigint)[][] {
  return [
    ["2033-B · COMPTE DE RÉSULTAT SIMPLIFIÉ"],
    ...(!etat.controle ? [["Tableau à compléter"], ...etat.nonClasses.map(l => ["Compte à classer", l.compte, l.intitule])] : []),
    ["Case", "Rubrique", "Montant"],
    ...etat.lignes.map(l => [l.code, l.libelle, l.montant]),
    ["Vérifiez les sous-cases et ventilations particulières de la 2033-B avec les pièces du dossier."],
  ];
}
