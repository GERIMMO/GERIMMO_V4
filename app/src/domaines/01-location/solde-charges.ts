import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import { daterDecompte, type preparerDecompte } from "./decompte";

type Bail = { organisationId: string; bailId: string };

// Le banc fournit l'archive de 31 et les dates vérifiées côté serveur.
// L'exigibilité peut tomber dans une autre année que l'exercice.
export type Regularisation = Bail & {
  detail: ReturnType<typeof preparerDecompte>["detail"];
  envoyeLe: string;
  exigibleLe: string;
  regulariseLe: string;
  departLe: string | null;
  demande: { locataire: ContexteBail; le: string } | null;
};

type Ligne = {
  exercice: number;
  envoyeLe: string;
  regulariseLe: string;
  exigibleLe: string;
  demandeLe: string | null;
  nature: "complement" | "avoir" | "equilibre";
  montantSigneCentimes: number;
  destination: "bail" | "depart";
  douziemes: { le: string; montantCentimes: number }[];
};

// Un registre par bail. Le décompte de départ reprend la même ligne.
// Les douzièmes détaillent le montant, sans ajouter une deuxième dette.
export type CompteCharges = Bail & { lignes: readonly Ligne[] };

function etaler(centimes: number, debut: string) {
  // Convention du banc (Q50), au premier jour de mois disponible après le délai.
  const date = dateCivile(debut);
  if (date.getUTCDate() !== 1) date.setUTCMonth(date.getUTCMonth() + 1, 1);
  const tranche = Math.floor(centimes / 12);
  return Array.from({ length: 12 }, (_, i) => {
    const le = date.toISOString().slice(0, 10);
    date.setUTCMonth(date.getUTCMonth() + 1);
    const montantCentimes = i === 11 ? centimes - 11 * tranche : tranche;
    return { le, montantCentimes };
  });
}

// Simulation sans mouvement d'argent. Article 23 de la loi du 6 juillet 1989.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000041587263
export function integrerSoldeCharges(
  contexte: ContexteBail | null, compte: CompteCharges, dossier: Regularisation, jourParis: string,
): CompteCharges {
  if (!autoriseBail(contexte, dossier, "modifierBail") || !autoriseBail(contexte, compte, "modifierBail")) {
    throw new Error("Accès refusé.");
  }
  const { detail, envoyeLe, regulariseLe, exigibleLe, demande, departLe } = dossier;
  const vue = daterDecompte(detail, envoyeLe, jourParis);
  if (dateCivile(regulariseLe) < dateCivile(vue.aPartirDu) || regulariseLe > jourParis
    || dateCivile(exigibleLe) > dateCivile(regulariseLe)) {
    throw new Error("Régularisation prématurée.");
  }
  const { exercice, partCentimes, provisionsAppeleesCentimes, ecartCentimes } = vue;
  if (!Number.isSafeInteger(exercice) || exercice < 1000 || exercice > 9999
    || ![partCentimes, provisionsAppeleesCentimes].every(n => Number.isSafeInteger(n) && n >= 0)
    || ecartCentimes !== partCentimes - provisionsAppeleesCentimes) {
    throw new Error("Décompte incohérent.");
  }

  if (demande) {
    if (!autoriseBail(demande.locataire, dossier, "lireLoyers") || demande.locataire.adhesion?.role !== "locataire") {
      throw new Error("Demande non autorisée.");
    }
    const limite = dateCivile(exigibleLe).getUTCFullYear() + 1;
    if (ecartCentimes <= 0 || dateCivile(regulariseLe).getUTCFullYear() <= limite
      || dateCivile(demande.le) < dateCivile(envoyeLe) || demande.le > jourParis) {
      throw new Error("Demande de douzièmes inapplicable.");
    }
  }

  const destination = departLe !== null && dateCivile(departLe) <= dateCivile(jourParis) ? "depart" : "bail";
  const precedentes = compte.lignes.filter(l => l.exercice === exercice);
  const [avant] = precedentes;
  if (avant && (precedentes.length > 1 || avant.montantSigneCentimes !== ecartCentimes
    || avant.envoyeLe !== envoyeLe || avant.exigibleLe !== exigibleLe || avant.regulariseLe !== regulariseLe
    || (avant.demandeLe !== null && avant.demandeLe !== demande?.le)
    || (avant.destination === "depart" && destination !== "depart"))) {
    throw new Error("Solde déjà intégré à rapprocher.");
  }

  const ligne: Ligne = {
    exercice, envoyeLe, regulariseLe, exigibleLe, demandeLe: demande?.le ?? null, destination,
    nature: ecartCentimes > 0 ? "complement" : ecartCentimes < 0 ? "avoir" : "equilibre",
    montantSigneCentimes: ecartCentimes,
    douziemes: demande ? etaler(ecartCentimes, demande.le > regulariseLe ? demande.le : regulariseLe) : [],
  };
  const lignes = avant ? compte.lignes.map(l => l === avant ? ligne : l) : [...compte.lignes, ligne];
  return { ...compte, lignes };
}
