import "server-only";
import { parIdentifiant, rapprocherExercices, type MouvementLoyer } from "./exercices";
import type { LigneJournal, Rapprochement } from "./rapprochement";

// Part effectivement retenue par le livre existant, fournie par 00.
// Les montants restent positifs sur la copie d'une annulation.
export type Repartition = {
  organisationId: string;
  ecritureId: string;
  loyerHcCentimes: number;
  chargesCentimes: number;
  nonVentileCentimes: number;
};

type Motif = "absente" | "invalide" | "inverse différent" | "montant différent" | "part à préciser";
type Controle = {
  lotId: string;
  annee: number;
  journalCentimes: number;
  repartiCentimes: number | null;
  ecartCentimes: number | null;
  anomalies: { ecritureId: string; motif: Motif }[];
};

// Q73 est encore ouverte. Seule une décision suivie d'une modification du serveur
// pourra proposer cet ordre pour une simulation. Les captures historiques restent immuables.
const PROPOSER_ORDRE_PAR_DATE = false;

function ordrePropose(rapprochements: readonly Rapprochement[], mouvements: readonly MouvementLoyer[]) {
  if (!PROPOSER_ORDRE_PAR_DATE) return null;
  const origines = new Set(mouvements.map(m => m.origineId));
  const liens = [...parIdentifiant(rapprochements).values()].filter(l => origines.has(l.ecritureId));
  // Le tri stable préserve l'ordre de saisie pour les paiements du même jour.
  return [...liens].sort((a, b) => a.datePaiement.localeCompare(b.datePaiement)).map(l => l.ecritureId);
}

function somme(a: number, b: number) {
  const total = a + b;
  if (!Number.isSafeInteger(total)) throw new Error("Total hors limites.");
  return total;
}

function valides(r: Repartition) {
  return [r.loyerHcCentimes, r.chargesCentimes, r.nonVentileCentimes]
    .every(v => Number.isSafeInteger(v) && v >= 0);
}

function identiques(a: Repartition, b: Repartition) {
  return a.loyerHcCentimes === b.loyerHcCentimes && a.chargesCentimes === b.chargesCentimes
    && a.nonVentileCentimes === b.nonVentileCentimes;
}

export function controlerRepartitions(
  organisationId: string,
  rapprochements: readonly Rapprochement[],
  corrections: readonly LigneJournal[],
  repartitions: readonly Repartition[],
) {
  if (repartitions.some(r => r.organisationId !== organisationId)) throw new Error("Accès refusé.");
  const livre = rapprocherExercices(organisationId, rapprochements, corrections);
  const parts = parIdentifiant(repartitions);
  const parLotEtAnnee = new Map<string, Controle>();
  const references = new Set([...rapprochements, ...corrections].map(l => l.ecritureId));
  const sansPiece = [...parts.keys()].filter(id => !references.has(id)).sort();

  // Le récapitulatif existant suit la date de pièce, même si le mois comptable est fermé.
  for (const m of livre.mouvements) {
    const annee = Number(m.datePiece.slice(0, 4));
    const cle = `${m.lotId}/${annee}`;
    const bilan: Controle = parLotEtAnnee.get(cle) ?? {
      lotId: m.lotId, annee, journalCentimes: 0, repartiCentimes: 0, ecartCentimes: null, anomalies: [],
    };
    parLotEtAnnee.set(cle, bilan);
    bilan.journalCentimes = somme(bilan.journalCentimes, m.montantCentimes);

    // Comme dans le récapitulatif, à défaut de copie pour l'inverse, relire la pièce d'origine.
    const origine = parts.get(m.origineId);
    const part = parts.get(m.ecritureId) ?? origine;
    const signaler = (motif: Motif) => bilan.anomalies.push({ ecritureId: m.ecritureId, motif });
    // Un total incomplet n'est jamais présenté comme zéro, même après une ligne correcte.
    if (!part || !origine) {
      bilan.repartiCentimes = null;
      signaler("absente");
      continue;
    }
    if (!valides(part) || !valides(origine)) {
      bilan.repartiCentimes = null;
      signaler("invalide");
      continue;
    }
    if (!identiques(part, origine)) {
      bilan.repartiCentimes = null;
      signaler("inverse différent");
      continue;
    }

    const affecte = somme(part.loyerHcCentimes, part.chargesCentimes);
    if (bilan.repartiCentimes !== null) {
      bilan.repartiCentimes = somme(bilan.repartiCentimes, m.montantCentimes < 0 ? -affecte : affecte);
    }
    // Deux écarts opposés peuvent s'annuler dans le total. Garder la preuve par écriture.
    if (somme(affecte, part.nonVentileCentimes) !== Math.abs(m.montantCentimes)) signaler("montant différent");
    if (part.nonVentileCentimes > 0) signaler("part à préciser");
  }

  const exercices = [...parLotEtAnnee.values()];
  for (const bilan of exercices) {
    if (bilan.repartiCentimes !== null) bilan.ecartCentimes = somme(bilan.journalCentimes, -bilan.repartiCentimes);
  }

  return { exercices, ecartsJournal: livre.ecarts, sansPiece, ordreParDate: ordrePropose(rapprochements, livre.mouvements) };
}
