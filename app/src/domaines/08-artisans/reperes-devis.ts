import type { Travaux } from "./choix";

export const metiers = {
  plomberie: "Plomberie", chauffage: "Chauffage", electricite: "Électricité", menuiserie: "Menuiserie",
  serrurerie: "Serrurerie", nuisibles: "Nuisibles", autre: "Autre",
} satisfies Record<Travaux["metier"], string>;

export const natures = {
  entretien_courant: "Entretien courant", remplacement_equipement: "Remplacement d’équipement",
  clos_et_couvert: "Clos et couvert", reseaux_encastres: "Réseaux encastrés", gros_oeuvre: "Gros œuvre",
} satisfies Record<Travaux["nature"], string>;

// Le registre décrit un forfait TTC par demande. Seul le serveur de 00
// connaît les devis sources et détermine si cinq d’entre eux sont comparables.
export type DemandeChiffrage = Travaux & {
  demande: string; jour: string; medianeCentimes: number | null;
};

export function posteDevis({ metier, nature, medianeCentimes }: DemandeChiffrage) {
  return {
    libelle: metiers[metier] + " · " + natures[nature],
    montant: medianeCentimes === null ? "" : (medianeCentimes / 100).toFixed(2).replace(".", ","),
  };
}
