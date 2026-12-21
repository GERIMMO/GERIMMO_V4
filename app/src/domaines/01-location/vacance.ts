import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

export type CibleOccupation = { organisationId: string; lotId: string; bailId: string };
export type Occupants = CibleOccupation & { debut: string; personnes: string[] };
export type ConstatOccupation = CibleOccupation & {
  preuveId: string;
  le: string;
  verifie: boolean;
} & (
  | { nature: "depart"; personneId: string }
  | { nature: "cles"; personneId: null }
);

export function verifierConstatOccupation(
  contexte: ContexteBail, bail: Occupants, constat: ConstatOccupation, preuveId: string, jour: string,
) {
  if (!autoriseBail(contexte, bail, "modifierBail") || constat.organisationId !== bail.organisationId
    || constat.lotId !== bail.lotId || constat.bailId !== bail.bailId
    || !preuveId.trim() || constat.preuveId !== preuveId) throw new Error("Accès refusé.");
  if (constat.verifie !== true || dateCivile(constat.le) > dateCivile(jour) || constat.le < bail.debut) {
    throw new Error("Preuve à vérifier.");
  }
  if (constat.nature === "depart" ? !bail.personnes.includes(constat.personneId)
    : constat.nature !== "cles" || constat.personneId !== null) throw new Error("Occupant ou clés à vérifier.");
}

type Preuve = Pick<ConstatOccupation, "bailId" | "nature" | "personneId" | "le">;

// Ni préavis, ni signature de sortie, ni remboursement ne démontrent
// à eux seuls le départ effectif et la remise des dernières clés.
export function dateVacance(baux: Occupants[], preuves: Preuve[]) {
  if (!baux.length) return null;
  let dernier = "";
  for (const bail of baux) {
    const faits = preuves.filter(p => p.bailId === bail.bailId);
    const cles = faits.find(p => p.nature === "cles");
    if (!cles || !bail.personnes.length) return null;
    if (cles.le > dernier) dernier = cles.le;
    for (const id of bail.personnes) {
      const depart = faits.find(p => p.nature === "depart" && p.personneId === id);
      if (!depart) return null;
      if (depart.le > dernier) dernier = depart.le;
    }
  }
  return dernier;
}
