import { dateParis, joursJusquaParis } from "@/lib/heure-paris-calcul";

const DELAI_VERIFICATION = 7;

/** L'alerte ouverte est créée au dépôt de la pièce et se ferme à son traitement. */
export function relanceVerificationPiece(
  alerte: { type?: string; created_at: string; echeance: string | null },
  aujourdhui: Date,
): { texte: string; echeance: string } | null {
  if (alerte.type !== "piece_deposee" && alerte.type !== "attestation_a_verifier") return null;

  const depot = new Date(alerte.created_at);
  if (!Number.isFinite(depot.getTime())) return null;
  const jourDuDepot = dateParis(depot);
  const age = -joursJusquaParis(jourDuDepot, aujourdhui);
  if (age <= DELAI_VERIFICATION) return null;

  const limite = new Date(`${jourDuDepot}T00:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + DELAI_VERIFICATION);
  const dateLimite = limite.toISOString().slice(0, 10);
  return {
    texte: `Pièce du locataire à vérifier · déposée il y a ${age} jours`,
    echeance: alerte.echeance && alerte.echeance < dateLimite ? alerte.echeance : dateLimite,
  };
}
