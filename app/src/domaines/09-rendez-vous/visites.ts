import "server-only";
import type { Pool } from "pg";
import { traiterUneLivraison } from "@/socle/evenements";
import { inscrirePlace, reserverPlace, type PlaceVisite } from "@/socle/visites";
import { lireProposition, type Plage } from "./reservation";

// Le bailleur ouvre une seule place à l'heure de Paris. Les visites
// ne dépendent ni des missions des artisans ni de leur agenda privé.
export function proposerVisite(pool: Pool, place: PlaceVisite, horaire: Plage) {
  const [plage] = lireProposition({ cle: place.creneauId, dates: [horaire] }).dates;
  return inscrirePlace(pool,place,plage);
}

// La réservation et la réponse à 03 restent dans la même transaction.
// En phase 1 bis, seul le banc de test simule la demande d'une annonce.
export function livrerDemandeVisite(pool: Pool, organisationId: string) {
  return traiterUneLivraison(pool,organisationId,"09","visite.demandee",
    (db,fait) => reserverPlace(db,fait.organization_id,fait.id));
}

// La commande du socle vérifie le bailleur et la réservation exacte.
export { libererVisite as annulerVisite } from "@/socle/visites";
