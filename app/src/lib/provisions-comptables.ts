import type { EcritureComptable } from "@/lib/comptabilite-generale";
import { calculerPassageFiscal, type Retraitements } from "@/lib/etats-comptables";
import type { LigneImmobilisations } from "./immobilisations-comptables";

const ZERO = BigInt(0);
const RUBRIQUES = [
  { titre: "Amortissements dérogatoires", motif: /^145/, cases: [600, 602, 604, 606] },
  { titre: "Autres provisions réglementées", motif: /^14/, cases: [610, 612, 614, 616] },
  { titre: "Provisions pour risques et charges", motif: /^15/, cases: [620, 622, 624, 626] },
  { titre: "Dépréciations des immobilisations", motif: /^29/, cases: [630, 632, 634, 636] },
  { titre: "Dépréciations des stocks et en-cours", motif: /^39/, cases: [640, 642, 644, 646] },
  { titre: "Dépréciations des comptes clients", motif: /^491/, cases: [650, 652, 654, 656] },
  { titre: "Autres provisions pour dépréciation", motif: /^49|^59/, cases: [660, 662, 664, 666] },
];

export function preparerProvisionsSimplifiees(ecritures: EcritureComptable[], retraitements: Retraitements, resultat: bigint, estIS: boolean) {
  const lignes: LigneImmobilisations[] = RUBRIQUES.map(r => ({
    titre: r.titre, cases: r.cases, debut: ZERO, hausses: ZERO, baisses: ZERO, fin: ZERO,
  }));
  const contre = new Set(ecritures.flatMap(e => e.contre_ecriture_de ? [e.contre_ecriture_de] : []));
  for (const e of ecritures) {
    if (e.contre_ecriture_de || contre.has(e.id)) continue;
    for (const l of e.lignes) {
      const ligne = lignes[RUBRIQUES.findIndex(r => r.motif.test(l.compte))];
      if (!ligne) continue;
      const hausse = BigInt(l.credit), baisse = BigInt(l.debit);
      if (e.journal === "AN") ligne.debut += hausse - baisse;
      else {
        ligne.hausses += hausse;
        ligne.baisses += baisse;
      }
      ligne.fin += hausse - baisse;
    }
  }
  const total = lignes.reduce((somme, l) => ({
    ...somme, debut: somme.debut + l.debut, hausses: somme.hausses + l.hausses, baisses: somme.baisses + l.baisses, fin: somme.fin + l.fin,
  }), { titre: "Total des provisions classées", cases: [680, 682, 684, 686], debut: ZERO, hausses: ZERO, baisses: ZERO, fin: ZERO });
  const { apresDeficits } = calculerPassageFiscal(resultat, retraitements);
  return {
    mouvements: [...lignes.filter(l => l.debut || l.hausses || l.baisses || l.fin), total],
    deficits: estIS ? [
      { code: "983", libelle: "Déficits antérieurs imputés", montant: BigInt(retraitements.deficits_imputes) },
      { code: "860", libelle: "Déficit de l’exercice", montant: apresDeficits < ZERO ? -apresDeficits : ZERO },
    ] : [],
    controle: lignes.every(l => l.debut >= ZERO && l.fin >= ZERO),
  };
}

export function lignesCsvProvisionsSimplifiees(etat: ReturnType<typeof preparerProvisionsSimplifiees>): (string | bigint)[][] {
  return [
    ["2033-D · PROVISIONS ET DÉFICITS"],
    ...(!etat.controle ? [["Soldes à vérifier"]] : []),
    ["Rubrique", "Début", "Augmentations", "Diminutions", "Fin"],
    ...etat.mouvements.flatMap(l => [[l.titre, l.debut, l.hausses, l.baisses, l.fin], ["Cases", ...l.cases.map(String)]]),
    ...etat.deficits.map(l => [l.code, l.libelle, l.montant]),
    ["Vérifiez les sous-cases des provisions, les déficits restant à reporter et les autres rubriques sur les pièces du dossier."],
  ];
}
