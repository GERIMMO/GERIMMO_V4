import { chiffreComptable } from "@/lib/comptabilite-generale";
import { dotationExercice, type ConventionJours, type Immobilisation } from "./amortissements";

export type DotationComptable = {
  total: bigint; aAffecter: { id: string; libelle: string; montant: number }[]; reference: string; sorties: string[]; lignes: string;
};

export function preparerDotationComptable(immobilisations: Immobilisation[], annee: number, convention: ConventionJours):
  DotationComptable | { erreur: string } {
  const sorties = immobilisations.filter(immo => immo.sortieLe?.startsWith(`${annee}-`));
  const dotations: { immo: Immobilisation; montant: number }[] = [];
  for (const immo of immobilisations) {
    const montant = dotationExercice(immo, annee, convention);
    if (montant === null || montant < 0) return { erreur: "Une immobilisation a un plan incomplet ou incohérent." } as const;
    if (montant > 0 && !immo.sortieLe?.startsWith(`${annee}-`)) dotations.push({ immo, montant });
  }
  if (!dotations.length) return {
    erreur: sorties.length
      ? "Comptabilisez séparément la dernière dotation de chaque bien sorti, à sa date de sortie."
      : "Le registre ne comporte aucune dotation pour cet exercice.",
  } as const;
  const total = dotations.reduce((somme, d) => somme + BigInt(d.montant), BigInt(0));
  const regroupement = new Map<string, { intitule: string; montant: bigint }>();
  const aAffecter: { id: string; libelle: string; montant: number }[] = [];
  for (const { immo, montant } of dotations) {
    const compte = immo.nature === "structure" ? "2813" : immo.nature === "mobilier" ? "28184" : "";
    if (!compte) {
      aAffecter.push({ id: immo.id, libelle: immo.libelle, montant });
      continue;
    }
    const ligne = regroupement.get(compte) ?? {
      intitule: compte === "2813" ? "Amortissement des constructions" : "Amortissement du mobilier",
      montant: BigInt(0),
    };
    ligne.montant += BigInt(montant);
    regroupement.set(compte, ligne);
  }
  return {
    total,
    aAffecter,
    reference: `AMORT-LMNP-${annee}`,
    sorties: sorties.map(immo => immo.libelle),
    lignes: [
      `68112;Dotation aux amortissements corporels;${chiffreComptable(total)};`,
      ...[...regroupement].map(([compte, ligne]) => `${compte};${ligne.intitule};;${chiffreComptable(ligne.montant)}`),
      ...aAffecter.map(l => `;Compte à préciser;;${chiffreComptable(l.montant)}`),
    ].join("\n"),
  };
}
