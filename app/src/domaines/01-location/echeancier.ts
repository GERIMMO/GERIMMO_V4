import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { calculerTerme, type BailPourTerme } from "./terme";

type BailSuivi = BailPourTerme & {
  jourEcheance: number;
  paiementEcheance: "echoir" | "echu";
};

type Suivi = {
  organisationId: string;
  bailId: string;
  premierePeriode: string;
  dernierePeriode: string;
  soldeAnterieurCentimes: number;
};

export type Appel = NonNullable<ReturnType<typeof calculerTerme>> & {
  organisationId: string;
  bailId: string;
  dateEcheance: string;
};

function debutMois(periode: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(periode) || periode.startsWith("0000-")) {
    throw new RangeError("Période de suivi invalide.");
  }
  return new Date(`${periode}T00:00:00Z`);
}

function echeance(mois: Date, bail: BailSuivi): string {
  const date = new Date(mois.getTime());
  if (bail.paiementEcheance === "echu") date.setUTCMonth(date.getUTCMonth() + 1);
  date.setUTCDate(bail.jourEcheance);
  if (date.getUTCFullYear() > 9999) throw new RangeError("Échéance hors calendrier.");
  const iso = date.toISOString().slice(0, 10);
  // Décision D01 du 14 octobre 2026, jamais d'échéance avant l'entrée.
  return iso < bail.premierJourDu ? bail.premierJourDu : iso;
}

// Le serveur fournit la fenêtre de suivi et les appels déjà établis pour ce bail.
// Le report signé (dette ou crédit) reste séparé des montants mensuels.
export function construireEcheancier(
  contexte: ContexteBail | null,
  bail: BailSuivi,
  suivi: Suivi,
  existants: readonly Appel[] = [],
) {
  if (!autoriseBail(contexte, bail, "lireLoyers")
    || suivi.organisationId !== bail.organisationId || suivi.bailId !== bail.bailId) {
    throw new Error("Accès refusé.");
  }
  const mois = debutMois(suivi.premierePeriode);
  const fin = debutMois(suivi.dernierePeriode);
  if (mois > fin || !Number.isSafeInteger(suivi.soldeAnterieurCentimes)) {
    throw new RangeError("Suivi de bail invalide.");
  }
  if (!Number.isInteger(bail.jourEcheance) || bail.jourEcheance < 1 || bail.jourEcheance > 28
    || !["echoir", "echu"].includes(bail.paiementEcheance)) {
    throw new RangeError("Échéance invalide.");
  }

  const parPeriode = new Map<string, Appel>();
  for (const appel of existants) {
    if (appel.organisationId !== bail.organisationId || appel.bailId !== bail.bailId) {
      throw new Error("Accès refusé.");
    }
    debutMois(appel.periode);
    if (parPeriode.has(appel.periode)) throw new Error("Plusieurs appels pour la même période.");
    parPeriode.set(appel.periode, appel);
  }

  const appels: Appel[] = [];
  for (; mois <= fin; mois.setUTCMonth(mois.getUTCMonth() + 1)) {
    const periode = mois.toISOString().slice(0, 10);
    const terme = calculerTerme(contexte, bail, periode);
    if (!terme) continue;
    // Un rejeu complète les mois manquants sans réécrire un appel existant.
    appels.push(parPeriode.get(periode) ?? {
      ...terme, organisationId: bail.organisationId, bailId: bail.bailId,
      dateEcheance: echeance(mois, bail),
    });
  }
  return { appels, soldeAnterieurCentimes: suivi.soldeAnterieurCentimes };
}
