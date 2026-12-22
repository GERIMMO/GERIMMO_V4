import type { Qualification } from "./signalement";

export type Version = "initiale" | "revision";
export type Decision = Qualification & { contestations: string[] };
export type EtatImputation = {
  initiale: Decision;
  revision: Decision | null;
  causeDifferente: boolean;
  revisable: boolean;
  contestable: Version | null;
};

export function motifContestation(motif: string) {
  if (typeof motif !== "string" || !motif.trim() || motif.trim().length > 1000 || motif.includes("\0")) {
    throw new Error("Indiquez le motif de votre contestation.");
  }
  return motif.trim();
}
