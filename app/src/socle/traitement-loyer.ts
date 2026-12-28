import "server-only";
import type { Pool } from "pg";
import { archiverPiece } from "./archives-loyer";
import { livrerLoyer } from "./livraison-loyer";
import { traiterLivre } from "./livraison-livre";
import { remettrePiece, type FournisseurFictif } from "./remise-loyer";

// Une passe du serveur de recette, à relancer après chaque fait ou reprise.
// Balayer aussi les pièces restées en attente lors d'un arrêt entre deux étapes.
// Un échec de remise attend le ticket de 00, sans relance automatique.
export async function traiterLoyers(pool: Pool, organisationId: string, fournisseur: FournisseurFictif) {
  const livraison = await livrerLoyer(pool, organisationId);
  const { rows } = await pool.query<{ id: string }>(
    `select i.id from socle.imputations_loyer i
     left join socle.archives_loyer d on d.organization_id = i.organization_id and d.document_id = i.id
     where i.organization_id = $1 and i.nature in ('recu','quittance')
       and (d.document_id is null or d.etat = 'attente') order by i.id`, [organisationId],
  );
  for (const { id } of rows) {
    const etat = await archiverPiece(pool, organisationId, id);
    if (etat === "attente" || etat === "deja_archive") {
      await remettrePiece(pool, organisationId, id, fournisseur);
    }
  }
  await traiterLivre(pool, organisationId);
  return livraison;
}
