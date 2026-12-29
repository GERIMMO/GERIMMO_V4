import "server-only";

type Lot = Readonly<{ organisationId: string; lotId: string }>;
export type Offre = Lot & Readonly<{
  evenementVacanceId: string;
  etat: "brouillon" | "ouverte" | "suspendue" | "retenue" | "cloturee";
}>;

// Sous-ensemble de la livraison v1 validée par le socle.
type Fait = { id: string; organization_id: string; version: 1 } & (
  | { type: "lot.vacant"; donnees: { lot_id: string } }
  | { type: "bail.signe"; donnees: { lot_id: string; bail_id: string } }
  | { type: "conge.enregistre"; donnees: { conge_id: string; bail_id: string } }
  | { type: "candidat.inscrit"; donnees: { candidat_id: string } }
);

// Projection locale attendue de 00. Aucun champ ajouté au fait v1.
type LienBail = Lot & Readonly<{ bailId: string; evenementVacanceId: string }>;

// L'historique du lot inclut les cycles clôturés pour empêcher leur réouverture.
export function appliquerFait(
  lot: Lot,
  offres: readonly Offre[],
  fait: Fait,
  lien?: LienBail,
): readonly Offre[] {
  const memeLot = (objet: Lot) =>
    objet.organisationId === lot.organisationId && objet.lotId === lot.lotId;
  if (fait.organization_id !== lot.organisationId || !offres.every(memeLot)) {
    throw new Error("Périmètre de mise en location incohérent");
  }
  if (fait.type === "conge.enregistre" || fait.type === "candidat.inscrit") return offres;
  if (fait.donnees.lot_id !== lot.lotId) throw new Error("Lot inattendu");

  const active = offres.find((offre) => offre.etat !== "cloturee");
  if (fait.type === "lot.vacant") {
    if (offres.some((offre) => offre.evenementVacanceId === fait.id)) return offres;
    // Deux vacances distinctes sans clôture certaine nécessitent une reprise.
    if (active) throw new Error("Cycle précédent encore actif");
    return [...offres, { ...lot, evenementVacanceId: fait.id, etat: "brouillon" }];
  }

  // Le lot seul ne permet jamais de déduire le cycle du bail signé.
  if (!lien || !memeLot(lien) || lien.bailId !== fait.donnees.bail_id) {
    throw new Error("Corrélation du bail à vérifier");
  }
  const cible = offres.find((offre) => offre.evenementVacanceId === lien.evenementVacanceId);
  if (!cible) throw new Error("Vacance associée au bail non reçue");
  if (cible.etat === "cloturee") return offres;
  return offres.map((offre) => offre === cible ? { ...offre, etat: "cloturee" } : offre);
}
