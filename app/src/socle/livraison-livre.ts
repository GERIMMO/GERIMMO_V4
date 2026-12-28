import "server-only";
import type { Pool, PoolClient } from "pg";
import { rapprocherLoyer, type Fait, type LigneJournal, type Versement } from "@/domaines/05-fiscalite/rapprochement";
import { rapprocherPiece, type ReferencePiece } from "@/domaines/05-fiscalite/pieces";
import { traiterUneLivraison } from "./evenements";

type TypeLivre = "loyer.recu" | "bail.signe" | ReferencePiece["type"];

// La source est figée pendant l'encaissement. Sa suppression ultérieure peut avoir
// produit une contre-écriture et ne doit pas faire disparaître l'écriture d'origine.
async function loyer(db: PoolClient, org: string, fait: Fait) {
  const { rows: [source] } = await db.query<Versement>(
    `select organization_id as "organisationId",encaissement_id as "encaissementId",bail_id as "bailId",
            lot_id as "lotId",jour::text as "datePaiement",centimes::float8 as "montantCentimes"
       from socle.sources_livre where organization_id=$1 and evenement_id=$2 for update`, [org, fait.id]);
  if (!source) throw new Error("Source de loyer absente.");
  const { rows } = await db.query<LigneJournal>(
    `select organization_id as "organisationId",id as "ecritureId",encaissement_id as "encaissementId",
            bail_id as "bailId",lot_id as "lotId",categorie,sens,contre_ecriture_de as "contreEcritureDe",
            date_piece::text as "datePiece",date_imputation::text as "dateImputation",(montant*100)::float8 as "montantCentimes"
       from public.ecritures where organization_id=$1 and encaissement_id=$2 for share`, [org, source.encaissementId]);
  const { rows: [connue] } = await db.query<{ id: string; date: string }>(
    `select r.ecriture_id id,e.date_imputation::text as date
       from public.fiscal_loyers_rapproches r join public.ecritures e
       on e.organization_id=r.organization_id and e.id=r.ecriture_id
       where r.organization_id=$1 and r.encaissement_id=$2`, [org, source.encaissementId]);
  const { emission } = rapprocherLoyer(org, fait, source, rows, connue
    ? { ...source, ecritureId: connue.id, dateImputation: connue.date } : null);
  if (emission) await db.query("select socle.rapprocher_recette($1,$2,$3)", [org, fait.id, emission.cle]);
}

// Une référence issue d'une autre organisation ou sans preuve de sa validation
// ne peut jamais être ajoutée au livre. Le montant et les documents restent privés.
async function piece(db: PoolClient, org: string, fait: Fait) {
  const bail = fait.type === "bail.signe";
  const ref = bail ? {
    type: "bail.signe" as const, pieceId: fait.donnees.bail_id, dossierId: fait.donnees.lot_id, evenementId: fait.id,
  } : rapprocherPiece(org, fait, null).reference;
  const { type, pieceId, dossierId } = ref;
  const preuves = {
    "bail.signe": `select 1 from socle.archives_bail a join public.baux b
        on b.organization_id=a.organization_id and b.id=a.bail_id
        where a.organization_id=$1 and a.bail_id=$2 and b.lot_id=$3 and a.evenement_id=$4 and a.nature='bail'`,
    "facture.validee": `select 1 from socle.factures_missions f join socle.evenements e
        on e.organization_id=f.organization_id and e.cle=f.id::text
        where f.organization_id=$1 and f.id=$2 and f.intervention_id=$3 and e.id=$4 and f.statut='validee'`,
    "depot.restitue": `select 1 from socle.restitutions_depot
        where organization_id=$1 and id=$2 and bail_id=$3 and evenement_id=$4 and decompte is not null`,
  };
  const preuve = await db.query(preuves[type], [org, pieceId, dossierId, fait.id]);
  if (preuve.rowCount !== 1) throw new Error("Pièce à vérifier.");
  const ajout = await db.query(
    `insert into socle.pieces_livre(organization_id,evenement_id,type,piece_id,dossier_id)
     values ($1,$2,$3,$4,$5) on conflict do nothing`, [org, fait.id, type, pieceId, dossierId]);
  if (ajout.rowCount) return;
  const { rows: [connue] } = await db.query<ReferencePiece>(
    `select organization_id as "organisationId",evenement_id as "evenementId",type,
            piece_id as "pieceId",dossier_id as "dossierId"
       from socle.pieces_livre where organization_id=$1 and type=$2 and piece_id=$3 for share`, [org,type,pieceId]);
  if (!connue || connue.dossierId !== dossierId) throw new Error("Lien de pièce contradictoire.");
  if (!bail) rapprocherPiece(org, fait, connue);
}

export function livrerLivre(pool: Pool, organisationId: string, type: TypeLivre) {
  return traiterUneLivraison(pool, organisationId, "05", type, (db, fait) =>
    type === "loyer.recu" ? loyer(db, organisationId, fait) : piece(db, organisationId, fait));
}

// Même file pour la passe après une commande et la reprise avec ticket.
// Conserver une transaction par fait et une borne, y compris si d'autres arrivent.
export async function traiterLivre(pool: Pool, organisationId: string) {
  const { rows } = await pool.query<{ type: TypeLivre }>(
    `select e.type from socle.livraisons l join socle.evenements e
       on (e.organization_id,e.id)=(l.organization_id,l.evenement_id)
       where l.organization_id=$1 and l.domaine='05' and l.etat='attente' and e.version=1
         and e.type in ('loyer.recu','bail.signe','facture.validee','depot.restitue')
       order by e.cree_le,e.id limit 64`, [organisationId]);
  for (const { type } of rows) await livrerLivre(pool, organisationId, type);
}
