export type ChoixTravaux = { reponse: "accord" } | { reponse: "reserves"; motif: string };
export type EtatTravaux = {
  echeance: string;
  etat: "attente" | "accord" | "reserves" | "tacite" | "suspendu";
  motifs: string[];
  peutRepondre: boolean;
};

export function verifierReponse(choix: ChoixTravaux) {
  if (choix.reponse === "accord" && Object.keys(choix).length === 1) return null;
  if (choix.reponse === "reserves" && typeof choix.motif === "string" && Object.keys(choix).length === 2) {
    const motif = choix.motif.trim();
    if (motif && motif.length <= 1000 && !motif.includes("\0")) return motif;
  }
  throw new Error("Vérifiez votre réponse et le motif des réserves.");
}

// L’instant d’échéance appartient au traitement automatique.
export function delaiAtteint(secondesRestantes: number) {
  return secondesRestantes <= 0;
}
