import "server-only";
import { isDeepStrictEqual } from "node:util";
import { estUuid } from "@/lib/identifiants";
import { jourAParis, jourValide } from "@/lib/presentation-document";

type Cible = { organisationId: string; bailId: string; garantieId: string };

// Résultats des contrôles côté serveur sur un même engagement fictif.
// Toute correction de ces faits change la révision, le passage du temps non.
export type DossierActivation = Cible & {
  revision: number;
  bailRelieEtSigne: boolean;
  preuve: "contrat_verifie" | "acte_verifie" | "visa_seul" | null;
  cumul: "compatible" | "deja_presente" | "conflit" | "a_verifier";
  debut: string;
  finExclue: string | null;
};

export type SuiviActivation = {
  dossier: DossierActivation;
  etat: "attente" | "active" | "terminee" | "conflit";
  activeeLe: string | null;
};

const activationReelleOuverte = false; // Raccordement de 00 et Q127 en attente.

function verifier(cible: Cible, d: DossierActivation) {
  if (d.organisationId !== cible.organisationId || d.bailId !== cible.bailId
    || d.garantieId !== cible.garantieId) throw new Error("Accès refusé.");
  if (!Number.isSafeInteger(d.revision) || d.revision < 1
    || !jourValide(d.debut) || d.debut.startsWith("0000")
    || (d.finExclue !== null && (!jourValide(d.finExclue) || d.finExclue <= d.debut))) {
    throw new Error("Vérifiez la période et la version de la garantie.");
  }
}

function etatAu(d: DossierActivation, jour: string): SuiviActivation["etat"] {
  if (d.finExclue !== null && jour >= d.finExclue) return "terminee";
  if (d.cumul === "conflit") return "conflit";
  if (jour < d.debut || d.bailRelieEtSigne !== true
    || (d.preuve !== "contrat_verifie" && d.preuve !== "acte_verifie")
    || (d.cumul !== "compatible" && d.cumul !== "deja_presente")) return "attente";
  return "active";
}

// Proposition en mémoire. L'appelant conserve ensemble le suivi et l'intention
// ou les abandonne tous les deux. Aucun envoi au socle à cette étape.
export function proposerActivation(
  cible: Cible & { usage: "essai" | "reel" },
  precedent: SuiviActivation | null,
  dossier: DossierActivation,
  instant: Date,
) {
  if (!activationReelleOuverte && cible.usage !== "essai") throw new Error("Activation indisponible.");
  if (![cible.organisationId, cible.bailId, cible.garantieId].every(estUuid)
    || !Number.isFinite(instant.getTime())) throw new Error("Vérifiez la garantie et la date.");
  verifier(cible, dossier);
  if (precedent) {
    verifier(cible, precedent.dossier);
    if (dossier.revision < precedent.dossier.revision) return { suivi: precedent, intention: null };
    if (dossier.revision === precedent.dossier.revision && !isDeepStrictEqual(dossier, precedent.dossier)) {
      throw new Error("Deux versions de la garantie se contredisent.");
    }
  }

  // Réexaminer aussi un dossier inchangé à minuit à Paris, y compris en heure d'été.
  const etat = etatAu(dossier, jourAParis(instant));
  const premiere = etat === "active" && !precedent?.activeeLe;
  const suivi: SuiviActivation = {
    dossier: { ...dossier }, etat,
    activeeLe: premiere ? instant.toISOString() : precedent?.activeeLe ?? null,
  };
  // La clé locale identifie l'engagement, indépendamment de la date de reprise.
  const intention = premiere ? {
    cle: dossier.garantieId,
    donnees: { garantie_id: dossier.garantieId, bail_id: dossier.bailId },
  } : null;
  return { suivi, intention };
}
