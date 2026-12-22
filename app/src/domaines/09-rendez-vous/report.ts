import { lireProposition, type Proposition, type Creneau } from "./reservation";

export type DemandeReport = Proposition & { initial: string; motif: string };
export type DecisionReport =
  | { action: "retirer" | "refuser"; demande: string }
  | { action: "accepter"; demande: string; choix: string };
export type EtatReport = "attente" | "retire" | "refuse" | "expire" | "conflit" | "accepte" | "annule";
export type VueReport = {
  initial: Creneau | null;
  demande: { id: string; motif: string; dates: Creneau[]; expire: string; retrait: boolean } | null;
  statut: EtatReport | null;
  reportPossible: boolean;
  tardive: boolean;
};

export function motifValide(motif: string) {
  if (typeof motif !== "string" || !motif.trim() || motif.trim().length > 1000) throw new Error("Motif requis.");
  return motif.trim();
}

export function lireDemande(d: DemandeReport) {
  const motif = motifValide(d.motif);
  const p = lireProposition(d);
  if (p.dates.length !== 3) throw new Error("Trois disponibilités sont nécessaires.");
  return { ...p, motif, initial: d.initial };
}

// Comparer des durées réelles. Deux jours civils de Paris peuvent durer 47 ou 49 heures.
export function delais(debut: Date, maintenant: Date, minimum: number, reponse: number) {
  const heure = 3600000;
  const reste = debut.getTime() - maintenant.getTime();
  return { tardive: reste < minimum * heure, passe: reste <= 0,
    expire: new Date(maintenant.getTime() + reponse * heure) };
}
