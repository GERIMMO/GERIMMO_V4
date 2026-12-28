import "server-only";
import { isDeepStrictEqual } from "node:util";

type Fait = {
  id: string;
  organization_id: string;
  type: string;
  version: number;
  donnees: Record<string, string>;
};

// Copie privée fournie par le socle. Le message v1 reste limité à ecriture_id.
type Ligne = {
  organisationId: string;
  ecritureId: string;
  lotId: string;
  dateImputation: string;
  montantCentimes: number;
};

export type PieceSci = {
  fait: Fait;
  origine: Ligne;
  annulation: (Ligne & { inverseDe: string }) | null;
};

export type Detention = {
  organisationId: string;
  lotId: string;
  titulaireId: string;
  debut: string;
  fin: string | null;
  pourcentage: number;
  // Le socle normalise la qualité du titulaire. Une qualité inconnue reste à vérifier.
  sci: boolean | null;
};

export type Exercice = {
  organisationId: string;
  sciId: string;
  id: string;
  debut: string;
  fin: string;
};

type Total = {
  sciId: string;
  exerciceId: string | null;
  debut: string;
  fin: string;
  recettesCentimes: number;
  annulationsCentimes: number;
  soldeCentimes: number;
};

function identifiant(id: string) {
  return typeof id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
}

function date(jour: string) {
  if (typeof jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || jour.startsWith("0000")) return false;
  const valeur = new Date(jour + "T00:00:00Z");
  return Number.isFinite(valeur.getTime()) && valeur.toISOString().slice(0, 10) === jour;
}

function verifierPiece(org: string, { fait, origine, annulation }: PieceSci) {
  if (fait.organization_id !== org || origine.organisationId !== org ||
      (annulation !== null && annulation.organisationId !== org)) throw new Error("Accès refusé.");
  const d = fait.donnees;
  if (fait.type !== "ecriture.creee" || fait.version !== 1 || !identifiant(fait.id) ||
      !d || typeof d !== "object" || Array.isArray(d) || Object.keys(d).length !== 1 ||
      !Object.hasOwn(d, "ecriture_id") || d.ecriture_id !== origine.ecritureId ||
      !identifiant(origine.ecritureId)) throw new Error("Écriture hors contrat.");
  if (!identifiant(origine.lotId) || !date(origine.dateImputation) ||
      !Number.isSafeInteger(origine.montantCentimes) || origine.montantCentimes <= 0) {
    throw new Error("Recette à vérifier.");
  }
  if (annulation && (!identifiant(annulation.ecritureId) || annulation.inverseDe !== origine.ecritureId ||
      annulation.lotId !== origine.lotId || !date(annulation.dateImputation) ||
      annulation.montantCentimes !== origine.montantCentimes)) throw new Error("Annulation à vérifier.");
}

function somme(a: number, b: number) {
  const total = a + b;
  if (!Number.isSafeInteger(total)) throw new Error("Total hors limites.");
  return total;
}

function actifs<T extends { debut: string; fin: string | null }>(liste: T[], jour: string) {
  return liste.filter(p => p.debut <= jour && (p.fin === null || p.fin >= jour));
}

function grouper<T>(lignes: readonly T[], cle: (ligne: T) => string) {
  const groupes = new Map<string, T[]>();
  for (const l of lignes) {
    const id = cle(l);
    const groupe = groupes.get(id) ?? [];
    groupe.push(l);
    groupes.set(id, groupe);
  }
  return groupes;
}

export function rapprocherSci(
  org: string,
  pieces: readonly PieceSci[],
  detentions: readonly Detention[],
  exercices: readonly Exercice[],
) {
  if (!identifiant(org) || detentions.some(d => d.organisationId !== org)
    || exercices.some(e => e.organisationId !== org)) throw new Error("Accès refusé.");
  if (detentions.some(d => !identifiant(d.lotId) || !identifiant(d.titulaireId) || !date(d.debut)
    || (d.fin !== null && (!date(d.fin) || d.fin < d.debut)) || !Number.isFinite(d.pourcentage)
    || d.pourcentage <= 0 || d.pourcentage > 100 || ![true, false, null].includes(d.sci))) {
    throw new Error("Détentions à vérifier.");
  }
  if (new Set(exercices.map(e => e.id)).size !== exercices.length ||
      exercices.some(e => !identifiant(e.id) || !identifiant(e.sciId) || !date(e.debut) || !date(e.fin) || e.fin < e.debut)) {
    throw new Error("Exercices à vérifier.");
  }
  const parLot = grouper(detentions, d => d.lotId);
  const parSci = grouper(exercices, e => e.sciId);
  const aVerifier: { ecritureId: string; motif: "détention" | "exercice" }[] = [];
  const totaux = new Map<string, Total>();

  function compter(sciId: string, ligne: Ligne, inverse: boolean) {
    const jour = ligne.dateImputation;
    const periodes = parSci.get(sciId) ?? [];
    const possibles = actifs(periodes, jour);
    if (periodes.length && possibles.length !== 1) {
      aVerifier.push({ ecritureId: ligne.ecritureId, motif: "exercice" });
      return;
    }
    const exercice = possibles[0];
    const annee = jour.slice(0, 4);
    const cle = sciId + "/" + (exercice?.id ?? annee);
    const total = totaux.get(cle) ?? {
      sciId, exerciceId: exercice?.id ?? null,
      debut: exercice?.debut ?? annee + "-01-01", fin: exercice?.fin ?? annee + "-12-31",
      recettesCentimes: 0, annulationsCentimes: 0, soldeCentimes: 0,
    };
    const colonne = inverse ? "annulationsCentimes" : "recettesCentimes";
    total[colonne] = somme(total[colonne], ligne.montantCentimes);
    total.soldeCentimes = total.recettesCentimes - total.annulationsCentimes;
    totaux.set(cle, total);
  }

  // Tout est recalculé depuis les pièces vérifiées. Une nouvelle lecture après
  // une panne ne dépend ni d'un cumul conservé en mémoire ni de l'ordre d'arrivée.
  const faits = new Map<string, PieceSci>();
  const lignes = new Set<string>();
  for (const piece of pieces) {
    verifierPiece(org, piece);
    const { fait, origine, annulation } = piece;
    const connue = faits.get(fait.id);
    if (connue) {
      if (!isDeepStrictEqual(connue, piece)) throw new Error("Livraison contradictoire.");
      continue;
    }
    faits.set(fait.id, piece);
    for (const ligne of annulation ? [origine, annulation] : [origine]) {
      if (lignes.has(ligne.ecritureId)) throw new Error("Écriture déjà utilisée.");
      lignes.add(ligne.ecritureId);
    }
    const candidats = actifs(parLot.get(origine.lotId) ?? [], origine.dateImputation);
    const detenteur = candidats[0];
    if (candidats.length !== 1 || detenteur.pourcentage !== 100 || detenteur.sci === null) {
      aVerifier.push({ ecritureId: origine.ecritureId, motif: "détention" });
      continue;
    }
    if (!detenteur.sci) continue;
    compter(detenteur.titulaireId, origine, false);
    // Une cession ultérieure du lot ne transfère pas la correction au nouvel acquéreur.
    if (annulation) compter(detenteur.titulaireId, annulation, true);
  }
  return {
    totaux: [...totaux.values()].sort((a,b) => b.debut.localeCompare(a.debut) || a.sciId.localeCompare(b.sciId)),
    aVerifier: aVerifier.sort((a,b) => a.ecritureId.localeCompare(b.ecritureId)),
  };
}
