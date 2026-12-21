import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { Signalement } from "@/domaines/07-incidents/signalement";
import type { DepotPrive } from "@/socle/signalements";
// Les données de gestion directe du banc de 01 restent la référence de 00.
import { bailDeTest } from "../domaines/01-location/banc-paiement";
import { nouveauCompte } from "../domaines/01-location/banc-signature";
export { avecBase, session, nouveauCompte } from "../domaines/01-location/banc-signature";
export { url } from "../domaines/01-location/banc-paiement";

export async function logement(pool: Pool) {
  const bailleur = randomUUID();
  const bail = await bailDeTest(pool, bailleur);
  const { organisationId, bailId } = bail;
  const locataire = await nouveauCompte(pool, organisationId, "locataire");
  const { rows: [b] } = await pool.query(
    `update public.persons p set account_id=$3 from public.baux b
     where b.organization_id=$1 and b.id=$2 and p.organization_id=$1 and p.id=b.locataire_principal
     returning b.lot_id`, [organisationId, bailId, locataire]);
  const lotId = String(b.lot_id);
  const photoId = randomUUID();
  const contenu = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  const piece = { ...bail, lotId, photoId, auteurId: locataire, prive: true, imageVerifiee: true, contenu };
  const depot: DepotPrive = async (_, id) => id === piece.photoId ? piece : null;
  const saisie: Signalement = {
    ...bail, lotId, cle: randomUUID(), auteur: "locataire", photoId,
    urgent: true, titre: "", description: "",
  };
  const proprietaire: Signalement = {
    ...saisie, cle: randomUUID(), auteur: "bailleur", titre: "Fuite au lavabo", photoId: null, bailId: null,
  };
  return { ...bail, lotId, bailleur, locataire, piece, depot, saisie, proprietaire };
}
