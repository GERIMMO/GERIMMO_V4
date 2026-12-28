import "server-only";

type Role = "proprietaire_direct" | "locataire" | "garant";
type Operation = "lireBail" | "modifierBail" | "lireLoyers" | "enregistrerPaiement";

const droits: Record<Role, readonly Operation[]> = {
  proprietaire_direct: ["lireBail", "modifierBail", "lireLoyers", "enregistrerPaiement"],
  locataire: ["lireBail", "lireLoyers"],
  garant: ["lireBail"],
};

type Cible = { organisationId: string; bailId: string };
type Identite = { compteId: string; organisationId: string; role: Role };

// À reconstruire côté serveur pour chaque opération, jamais depuis le formulaire.
// Le lien atteste la qualité sur ce bail précis (titulaire, colocataire,
// garant ou bailleur habilité). L'adhésion seule ne donne aucun droit au bail.
export type ContexteBail = {
  compteId: string;
  adhesion: (Identite & { statut: "active" | "inactive" }) | null;
  lien: (Identite & { bailId: string }) | null;
};

function identifiantValide(valeur: string): boolean {
  return typeof valeur === "string" && valeur.trim() !== "";
}

export function autoriseBail(
  contexte: ContexteBail | null,
  cible: Cible,
  operation: Operation,
): boolean {
  if (!contexte || !identifiantValide(contexte.compteId)
    || !identifiantValide(cible.organisationId) || !identifiantValide(cible.bailId)) {
    return false;
  }

  const { compteId, adhesion, lien } = contexte;
  if (!adhesion || adhesion.statut !== "active" || !lien) return false;

  return adhesion.compteId === compteId && lien.compteId === compteId
    && adhesion.organisationId === cible.organisationId
    && lien.organisationId === cible.organisationId
    && lien.bailId === cible.bailId
    && adhesion.role === lien.role
    && typeof adhesion.role === "string" && Object.hasOwn(droits, adhesion.role)
    && droits[adhesion.role].includes(operation);
}
