// Le libellé de la catégorie d'une écriture du livre.
//
// Les catégories posées par le système sont des codes (« depot_garantie ») : affichés bruts, ils parlaient la langue de la
// base. Une catégorie saisie à la main passe telle quelle, capitale en tête. Né sur l'écran du livre
// (comptabilite/page.tsx) ; partagé en phase 3 de la mission palier 1 (lot 42, C91) avec les documents imprimés (journal de
// clôture, relevé annuel du mandat), pour qu'ils écrivent la catégorie comme l'écran.
export const LIBELLES_CATEGORIE_ECRITURE: Record<string, string> = {
  loyer: "Loyer",
  honoraires: "Honoraires",
  depot_garantie: "Dépôt de garantie",
  charges: "Charges",
  travaux: "Travaux",
  assurance: "Assurance",
  taxe_fonciere: "Taxe foncière",
  regularisation_charges: "Régularisation des charges",
  // Solde de tout compte (audit métier du 27/09) : avance restituée au locataire
  trop_percu_restitue: "Trop-perçu restitué",
  reversement: "Reversement",
  solde_ouverture: "Solde d’ouverture",
  restitution_depot: "Restitution du dépôt de garantie",
  provision_travaux: "Provision pour travaux",
  encaissement_loyer: "Encaissement du loyer",
  transfert_entrant: "Transfert entrant",
  transfert_sortant: "Transfert sortant",
  teom: "Taxe d’enlèvement des ordures ménagères",
};

export function libelleCategorieEcriture(categorie: string): string {
  const cle = categorie.trim();
  if (Object.hasOwn(LIBELLES_CATEGORIE_ECRITURE, cle)) return LIBELLES_CATEGORIE_ECRITURE[cle];
  const texte = cle.replace(/_+/g, " ").trim();
  return texte ? texte.charAt(0).toUpperCase() + texte.slice(1) : "Sans catégorie";
}
