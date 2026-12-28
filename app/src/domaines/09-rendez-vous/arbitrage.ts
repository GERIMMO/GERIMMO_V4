import { lireProposition, type Plage } from "./reservation";

export type AlertePlanning = { id: string; revision: number };
export type Accord = AlertePlanning & Plage & { confirme: boolean };

export function lireAccord(accord: Accord) {
  if (accord.confirme !== true || !Number.isSafeInteger(accord.revision) || accord.revision < 1) {
    throw new Error("Confirmez l’accord des deux personnes.");
  }
  const [plage] = lireProposition({ cle: accord.id, dates: [accord] }).dates;
  return { id: accord.id, revision: accord.revision, ...plage };
}
