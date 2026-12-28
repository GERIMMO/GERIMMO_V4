export type ReferenceFacture = { factureId: string; revision: number; centimes: number };
export type DecisionFacture = ReferenceFacture & (
  { valider: true; confirme: true } | { valider: false; motif: string }
);

export function deciderFacture(d: DecisionFacture, version: ReferenceFacture, montantFinal: number) {
  if (d.factureId !== version.factureId || d.revision !== version.revision || d.centimes !== version.centimes) {
    throw new Error("La facture présentée a changé.");
  }
  if (d.valider === true && d.confirme === true) {
    if (version.centimes !== montantFinal) throw new Error("Montant différent du compte rendu.");
    return { statut: "validee" as const, motif: null };
  }
  if (d.valider === false && typeof d.motif === "string" && d.motif.trim() && d.motif.trim().length <= 500) {
    return { statut: "refusee" as const, motif: d.motif.trim() };
  }
  throw new Error("Confirmez la validation ou précisez le motif de refus.");
}
