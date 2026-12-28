import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";

type Bail = { organisationId: string; bailId: string };
type Palier = "rappel" | "detail";
type Seuil = { retardJours: number; minimumCentimes: number };
export type Bareme = Record<Palier, Seuil>;
export type Reste = Bail & { ligneId: string; echeance: string; resteCentimes: number };

export type ReleveRelances = Bail & {
  cycleId: string;
  aujourdhui: string;
  bareme: Bareme | null;
  restes: readonly Reste[];
  envoyes: readonly Palier[];
};

export type IntentionRelance = Bail & {
  cycleId: string;
  palier: Palier;
  cle: string;
  montantCentimes: number;
  premiereEcheance: string;
};

// Sous le verrou du bail, 00 relit le cycle et remplace l'intention en
// attente par le résultat du calcul (null la retire). Seule la confirmation
// d'envoi alimente « envoyes ». Une panne conserve la même clé de reprise.
export type FileRelances = {
  actualiser(bail: Bail, calcul: (releve: ReleveRelances) => IntentionRelance | null): Promise<IntentionRelance | null>;
};

function memeBail(a: Bail, b: Bail) {
  return a.organisationId === b.organisationId && a.bailId === b.bailId;
}

function seuilValide(s?: Seuil) {
  return s && Number.isSafeInteger(s.retardJours) && s.retardJours >= 0
    && Number.isSafeInteger(s.minimumCentimes) && s.minimumCentimes >= 0;
}

// Le relevé serveur fournit les restes nets des imputations. Un plan
// respecté exclut la part qu'il couvre (suivi en 26). Ni nouvelle dette,
// ni frais. Le seuil porte sur le total échu et le retard le plus ancien.
function calculer(bail: Bail, releve: ReleveRelances): IntentionRelance | null {
  if (!memeBail(bail, releve)) throw new Error("Accès refusé.");
  const { cycleId, bareme, restes, envoyes } = releve;
  if (!bareme || !seuilValide(bareme.rappel) || !seuilValide(bareme.detail)
    || bareme.detail.retardJours <= bareme.rappel.retardJours) return null;
  if (!cycleId.trim() || envoyes.some(p => p !== "rappel" && p !== "detail")) {
    throw new Error("Historique de relance incomplet.");
  }
  if (envoyes.includes("detail")) return null;
  const palier = envoyes.includes("rappel") ? "detail" : "rappel";
  const seuil = bareme[palier];
  const jour = dateCivile(releve.aujourdhui).getTime();
  const lignes = new Set<string>();
  let montantCentimes = 0;
  let premiereEcheance = releve.aujourdhui;
  for (const ligne of restes) {
    if (!memeBail(bail, ligne)) throw new Error("Accès refusé.");
    if (!ligne.ligneId.trim() || lignes.has(ligne.ligneId)
      || !Number.isSafeInteger(ligne.resteCentimes) || ligne.resteCentimes < 0) {
      throw new Error("Reste à payer incohérent.");
    }
    lignes.add(ligne.ligneId);
    if (!ligne.resteCentimes || dateCivile(ligne.echeance).getTime() >= jour) continue;
    if (ligne.echeance < premiereEcheance) premiereEcheance = ligne.echeance;
    montantCentimes += ligne.resteCentimes;
    if (!Number.isSafeInteger(montantCentimes)) throw new Error("Total hors limites.");
  }
  const retard = (jour - dateCivile(premiereEcheance).getTime()) / 86_400_000;
  if (!montantCentimes || montantCentimes < seuil.minimumCentimes || retard < seuil.retardJours) return null;

  const { organisationId, bailId } = bail;
  const cle = JSON.stringify([organisationId, bailId, cycleId, palier]);
  return { organisationId, bailId, cycleId, palier, cle, montantCentimes, premiereEcheance };
}

export async function actualiserRelance(contexte: ContexteBail | null, bail: Bail, file: FileRelances) {
  if (!autoriseBail(contexte, bail, "modifierBail")) throw new Error("Accès refusé.");
  return file.actualiser(bail, releve => calculer(bail, releve));
}

// Le travailleur relit les paiements immédiatement avant remise. Une vieille
// commande ne peut pas envoyer le palier suivant ou celui d'un autre cycle.
export async function verifierAvantRemise(contexte: ContexteBail | null, demande: IntentionRelance, file: FileRelances) {
  const actuelle = await actualiserRelance(contexte, {
    organisationId: demande.organisationId, bailId: demande.bailId,
  }, file);
  return actuelle && actuelle.cle === demande.cle && actuelle.cycleId === demande.cycleId
    && actuelle.palier === demande.palier ? actuelle : null;
}
