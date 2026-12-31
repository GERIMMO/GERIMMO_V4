import "server-only";
import { isDeepStrictEqual } from "node:util";
import { dateValide, uuid, type LigneJournal, type Rapprochement } from "./rapprochement";

export type MouvementLoyer = {
  lotId: string;
  ecritureId: string;
  origineId: string;
  datePiece: string;
  dateImputation: string;
  montantCentimes: number;
};

type Exercice = { lotId: string; annee: number; piecesCentimes: number; imputationsCentimes: number };

// Les deux lectures du livre peuvent basculer d'exercice à des moments différents.
function totaliser(mouvements: readonly MouvementLoyer[]) {
  const totaux = new Map<string, Exercice>();
  for (const m of mouvements) {
    for (const date of ["datePiece", "dateImputation"] as const) {
      const annee = Number(m[date].slice(0, 4));
      const cle = `${m.lotId}/${annee}`;
      const ligne = totaux.get(cle) ?? { lotId: m.lotId, annee, piecesCentimes: 0, imputationsCentimes: 0 };
      const colonne = date === "datePiece" ? "piecesCentimes" : "imputationsCentimes";
      ligne[colonne] += m.montantCentimes;
      if (!Number.isSafeInteger(ligne[colonne])) throw new Error("Total hors limites.");
      totaux.set(cle, ligne);
    }
  }
  return [...totaux.values()].sort((a, b) => a.annee - b.annee || a.lotId.localeCompare(b.lotId));
}

// Une même ligne peut revenir à la reprise. Deux versions différentes ne sont jamais interchangeables.
export function parIdentifiant<T extends { ecritureId: string }>(lignes: readonly T[]) {
  const uniques = new Map<string, T>();
  for (const ligne of lignes) {
    const avant = uniques.get(ligne.ecritureId);
    if (!uuid(ligne.ecritureId) || (avant && !isDeepStrictEqual(avant, ligne))) {
      throw new Error("Référence d’écriture invalide ou contradictoire.");
    }
    uniques.set(ligne.ecritureId, ligne);
  }
  return uniques;
}

function inverseExact(origine: Rapprochement, correction: LigneJournal) {
  return correction.categorie === "loyer" && correction.sens === "depense"
    && correction.encaissementId === null && correction.bailId === origine.bailId
    && correction.lotId === origine.lotId && correction.montantCentimes === origine.montantCentimes
    && dateValide(correction.datePiece) && dateValide(correction.dateImputation);
}

// 00 fournit les rapprochements et leurs contre-écritures, y compris hors de l'année consultée.
// On filtre les exercices seulement après le contrôle de la paire.
export function rapprocherExercices(
  organisationId: string,
  rapprochements: readonly Rapprochement[],
  corrections: readonly LigneJournal[],
) {
  if (!uuid(organisationId) || rapprochements.some(l => l.organisationId !== organisationId)
    || corrections.some(l => l.organisationId !== organisationId)) throw new Error("Accès refusé.");

  const origines = parIdentifiant(rapprochements);
  const inverses = parIdentifiant(corrections);
  const ecarts = new Set<string>();
  const parVersement = new Map<string, string>();
  const annulations = new Map<string, LigneJournal>();

  for (const l of origines.values()) {
    const precedent = parVersement.get(l.encaissementId);
    if (precedent) {
      ecarts.add(precedent);
      ecarts.add(l.ecritureId);
    }
    parVersement.set(l.encaissementId, l.ecritureId);
    if (![l.encaissementId, l.bailId, l.lotId].every(uuid) || !dateValide(l.datePaiement)
      || !dateValide(l.dateImputation) || !Number.isSafeInteger(l.montantCentimes) || l.montantCentimes <= 0) {
      ecarts.add(l.ecritureId);
    }
  }
  for (const c of inverses.values()) {
    if (origines.has(c.ecritureId)) throw new Error("Même référence utilisée pour une recette et une correction.");
    const origine = c.contreEcritureDe && origines.get(c.contreEcritureDe);
    if (!origine) {
      ecarts.add(c.ecritureId);
      continue;
    }
    if (annulations.has(origine.ecritureId) || !inverseExact(origine, c)) ecarts.add(origine.ecritureId);
    annulations.set(origine.ecritureId, c);
  }

  const mouvements: MouvementLoyer[] = [];
  for (const l of origines.values()) {
    // Une paire douteuse reste visible dans les écarts. Aucun des deux montants n'entre au total.
    if (ecarts.has(l.ecritureId)) continue;
    const { ecritureId, lotId, montantCentimes } = l;
    mouvements.push({ lotId, ecritureId, origineId: ecritureId, montantCentimes,
      datePiece: l.datePaiement, dateImputation: l.dateImputation });
    const c = annulations.get(ecritureId);
    if (c) mouvements.push({ lotId, ecritureId: c.ecritureId, origineId: ecritureId, montantCentimes: -montantCentimes,
      datePiece: c.datePiece, dateImputation: c.dateImputation });
  }

  mouvements.sort((a, b) => a.datePiece.localeCompare(b.datePiece) || a.ecritureId.localeCompare(b.ecritureId));
  return { mouvements, exercices: totaliser(mouvements), ecarts: [...ecarts].sort() };
}
