import { neutraliserFormule } from "@/lib/csv-sur";
import { calculerResultatComptable, chiffreComptable, type Balance, type ExerciceComptable } from "@/lib/comptabilite-generale";
import { lignesCsvBilanSimplifie, preparerBilanSimplifie } from "@/lib/bilan-simplifie";
import { lignesCsvCompteResultatSimplifie, preparerCompteResultatSimplifie } from "@/lib/compte-resultat-simplifie";

const ZERO = BigInt(0);
const ACTIF = ["Immobilisations nettes", "Stocks nets", "Clients et autres créances", "Charges payées d’avance", "Placements et disponibilités"] as const;
const PASSIF = ["Capitaux propres", "Résultat de l’exercice", "Provisions", "Emprunts et dettes financières", "Fournisseurs et autres dettes", "Produits perçus d’avance"] as const;
type Poste = (typeof ACTIF)[number] | (typeof PASSIF)[number];
type LigneEtat = { libelle: string; montant: bigint };

function posteDeBilan(compte: string, solde: bigint): { poste: Poste; montant: bigint } | null {
  const debiteur = solde > ZERO;
  if (/^10[1-8]|^1[1-4]/.test(compte)) return { poste: "Capitaux propres", montant: -solde };
  if (/^15/.test(compte) && !debiteur) return { poste: "Provisions", montant: -solde };
  if (/^1[67]|^519/.test(compte) && !debiteur) return { poste: "Emprunts et dettes financières", montant: -solde };
  if ((/^2[0-7]/.test(compte) && debiteur) || (/^2[89]/.test(compte) && !debiteur)) return { poste: "Immobilisations nettes", montant: solde };
  if ((/^3[1-7]/.test(compte) && debiteur) || (/^39/.test(compte) && !debiteur)) return { poste: "Stocks nets", montant: solde };
  if (/^486/.test(compte) && debiteur) return { poste: "Charges payées d’avance", montant: solde };
  if (/^487/.test(compte) && !debiteur) return { poste: "Produits perçus d’avance", montant: -solde };
  if (/^49/.test(compte) && !debiteur) return { poste: "Clients et autres créances", montant: solde };
  if (/^4[0-6]/.test(compte)) return debiteur
    ? { poste: "Clients et autres créances", montant: solde } : { poste: "Fournisseurs et autres dettes", montant: -solde };
  if (/^51[12478]/.test(compte) && !debiteur) return { poste: "Emprunts et dettes financières", montant: -solde };
  if ((/^50|^51[12478]|^53/.test(compte) && debiteur) || (/^59/.test(compte) && !debiteur)) {
    return { poste: "Placements et disponibilités", montant: solde };
  }
  return null;
}

export function preparerEtats(balance: Balance[]) {
  const calcul = calculerResultatComptable(balance);
  const postes = new Map<Poste, bigint>([["Résultat de l’exercice", calcul.resultat]]);
  const aAffecter: Balance[] = [];
  for (const ligne of balance) {
    const solde = ligne.debit - ligne.credit;
    if (solde === ZERO || /^[67]/.test(ligne.compte)) continue;
    const classement = posteDeBilan(ligne.compte, solde);
    if (!classement) aAffecter.push(ligne);
    else postes.set(classement.poste, (postes.get(classement.poste) ?? ZERO) + classement.montant);
  }
  const lignes = (codes: readonly Poste[]): LigneEtat[] => codes.map(libelle => ({ libelle, montant: postes.get(libelle) ?? ZERO }));
  const actif = lignes(ACTIF);
  const passif = lignes(PASSIF);
  const total = (a: LigneEtat[]) => a.reduce((s, l) => s + l.montant, ZERO);
  const totalActif = total(actif);
  const totalPassif = total(passif);
  const exploitation = (re: RegExp, charge: boolean) => balance.filter(b => re.test(b.compte))
    .reduce((s, l) => s + (charge ? l.debit - l.credit : l.credit - l.debit), ZERO);
  const resultat: LigneEtat[] = [
    { libelle: "Produits d’exploitation", montant: exploitation(/^7[0-5]|^781/, false) },
    { libelle: "Charges d’exploitation", montant: -exploitation(/^6[0-5]|^681/, true) },
    { libelle: "Résultat financier", montant: exploitation(/^76|^786/, false) - exploitation(/^66|^686/, true) },
    { libelle: "Résultat exceptionnel", montant: exploitation(/^77|^787/, false) - exploitation(/^67|^687/, true) },
    { libelle: "Impôt sur le résultat et participation", montant: -exploitation(/^69/, true) },
  ];
  const aVentiler = calcul.resultat - total(resultat);
  return {
    actif, passif, totalActif, totalPassif, aAffecter, resultat, resultatTotal: calcul.resultat, aVentiler,
    controle: aAffecter.length === 0 && totalActif === totalPassif && aVentiler === ZERO && actif.every(l => l.montant >= ZERO),
  };
}

export type Retraitements = {
  version: number; reintegrations: number; deductions: number; deficits_imputes: number; justification: string;
};

export function calculerPassageFiscal(resultat: bigint, r: Retraitements) {
  const avantDeficits = resultat + BigInt(r.reintegrations) - BigInt(r.deductions);
  const apresDeficits = avantDeficits - BigInt(r.deficits_imputes);
  return { avantDeficits, apresDeficits };
}

export function reperesLiasseSimplifiee(etats: ReturnType<typeof preparerEtats>, r: Retraitements, regime: ExerciceComptable["regime"]) {
  const fiscal = calculerPassageFiscal(etats.resultatTotal, r);
  const poste = (montant: bigint, positif: string, negatif: string): LigneEtat => ({
    libelle: montant < ZERO ? negatif : positif,
    montant: montant < ZERO ? -montant : montant,
  });
  const bilan: LigneEtat[] = etats.controle ? [
    { libelle: "112 · Total actif net", montant: etats.totalActif },
    { libelle: "136 · Résultat de l’exercice", montant: etats.resultatTotal },
    { libelle: "180 · Total passif", montant: etats.totalPassif },
  ] : [];
  const resultat: LigneEtat[] = [
    { libelle: "310 · Résultat comptable", montant: etats.resultatTotal },
    poste(etats.resultatTotal, "312 · Bénéfice comptable", "314 · Déficit comptable"),
    { libelle: "Total des réintégrations", montant: BigInt(r.reintegrations) },
    { libelle: "Total des déductions", montant: BigInt(r.deductions) },
    poste(fiscal.avantDeficits, "352 · Bénéfice fiscal avant imputation", "354 · Déficit fiscal avant imputation"),
  ];
  if (regime === "is") resultat.push({ libelle: "360 · Déficits imputés", montant: BigInt(r.deficits_imputes) });
  resultat.push(poste(fiscal.apresDeficits, "370 · Bénéfice fiscal à reporter", "372 · Déficit fiscal à reporter"));
  const report: LigneEtat = regime === "bic_reel"
    ? poste(fiscal.apresDeficits, "2031-SD C1 · Bénéfice, colonne 1", "2031-SD C1 · Déficit, colonne 2")
    : poste(fiscal.apresDeficits, "2065-SD C1 · Bénéfice à répartir selon les taux applicables", "2065-SD C1 · Déficit");
  return { bilan, resultat, report };
}

export function csvDossierExercice(balance: Balance[], r: Retraitements | null, regime: ExerciceComptable["regime"], inventaire: (string | bigint)[][] = []) {
  const etats = preparerEtats(balance);
  const texte = (s: string) => `"${neutraliserFormule(s).replaceAll('"', '""')}"`;
  const donnees: (string | bigint)[][] = [
    ["Dossier de préparation comptable et fiscale"],
    ["Rubrique", "Montant"],
    ["ACTIF"], ...etats.actif.map(l => [l.libelle, l.montant]), ["Total actif préparé", etats.totalActif],
    ["PASSIF"], ...etats.passif.map(l => [l.libelle, l.montant]), ["Total passif préparé", etats.totalPassif],
    ["COMPTE DE RÉSULTAT"], ...etats.resultat.map(l => [l.libelle, l.montant]), ["Résultat comptable", etats.resultatTotal],
  ];
  if (!etats.controle) donnees.push(["Dossier à compléter"], ["Résultat à ventiler", etats.aVentiler],
    ...etats.aAffecter.map(l => [`Compte à classer : ${l.compte} ${l.intitule}`, l.debit - l.credit]));
  if (r) {
    const fiscal = calculerPassageFiscal(etats.resultatTotal, r);
    const reperes = reperesLiasseSimplifiee(etats, r, regime);
    if (reperes.bilan.length) donnees.push(["2033-A · REPÈRES DE BILAN"], ...reperes.bilan.map(l => [l.libelle, l.montant]));
    donnees.push(["2033-B · PASSAGE AU RÉSULTAT FISCAL"], ...reperes.resultat.map(l => [l.libelle, l.montant]), ["Avant imputation", fiscal.avantDeficits],
      ["Après imputation", fiscal.apresDeficits], ["Pièces", r.justification]);
    if (etats.controle) donnees.push([reperes.report.libelle, reperes.report.montant]);
    donnees.push(...lignesCsvBilanSimplifie(preparerBilanSimplifie(balance)));
    donnees.push(...lignesCsvCompteResultatSimplifie(preparerCompteResultatSimplifie(balance)));
  }
  return "\uFEFF" + [...donnees, ...inventaire].map(l => l.map(c => typeof c === "bigint" ? chiffreComptable(c) : texte(c)).join(";")).join("\r\n") + "\r\n";
}
