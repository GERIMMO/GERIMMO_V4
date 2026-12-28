import "server-only";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { compteConnecte } from "./droits-bail";
import { verifierBailleurLot } from "./droits-intervention";
import { dansTransaction } from "./transaction";

export type PlaceVisite = {
  organisationId: string; lotId: string; offreId: string; creneauId: string;
};

// La fiche d'offre est simulée par le banc de 03. Seul le détenteur actuel
// du lot peut préparer une place. La clé de la plage reste stable au rejeu.
export async function inscrirePlace(pool: Pool, p: PlaceVisite, dates: { debut: string; fin: string }) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    await verifierBailleurLot(db,compte,p);
    const valeurs = [p.organisationId,p.lotId,p.offreId,p.creneauId,compte,dates.debut,dates.fin];
    const existante = await db.query(
      `select 1 from socle.plages_visites where organization_id=$1 and lot_id=$2 and offre_id=$3
        and id=$4 and bailleur_id=$5 and debut=$6 and fin=$7`,valeurs);
    if (existante.rowCount) return p.creneauId;
    const ajout = await db.query(
      `insert into socle.plages_visites(organization_id,lot_id,offre_id,id,bailleur_id,debut,fin)
       select $1,$2,$3,$4,$5,$6,$7 where $6::timestamptz>clock_timestamp() on conflict do nothing`,valeurs);
    if (!ajout.rowCount) throw new Error("Cette plage est indisponible.");
    return p.creneauId;
  });
}

// Dans la transaction de livraison à 09, retrouver la demande du seul
// émetteur habilité. Une fiche inconnue ne donne jamais accès à un lot.
export async function reserverPlace(db: PoolClient, organisationId: string, evenementId: string) {
  const { rows: [demande] } = await db.query(
    `select e.donnees,p.lot_id,p.bailleur_id
       from socle.evenements e join socle.plages_visites p
         on p.organization_id=e.organization_id and p.offre_id=(e.donnees->>'offre_id')::uuid
         and p.id=(e.donnees->>'creneau_id')::uuid
      where e.organization_id=$1 and e.id=$2 and e.type='visite.demandee'
        and e.emetteur='03' and e.version=1 and e.cle=e.donnees->>'demande_id'`,[organisationId,evenementId]);
  if (!demande) throw new Error("Demande de visite inconnue.");
  const { offre_id, demande_id, candidat_id, creneau_id } = demande.donnees;
  await verifierBailleurLot(db,demande.bailleur_id,{ organisationId, lotId: demande.lot_id });
  const cle = [organisationId,creneau_id];
  // Même verrou que pour la libération. Relire l'occupation après l'attente.
  await db.query("select id from socle.plages_visites where organization_id=$1 and id=$2 for update",cle);
  const deja = await db.query("select 1 from socle.demandes_visites where organization_id=$1 and evenement_id=$2",
    [organisationId,evenementId]);
  if (deja.rowCount) return;
  const place = await db.query(
    `select 1 from socle.plages_visites p where p.organization_id=$1 and p.id=$2 and p.debut>clock_timestamp()
      and not exists (select 1 from socle.demandes_visites d where d.organization_id=$1 and d.creneau_id=$2
        and d.visite_id is not null and d.annulee_le is null)`,cle);
  const visite_id = place.rowCount ? randomUUID() : null;
  await db.query(
    `insert into socle.demandes_visites(organization_id,demande_id,offre_id,creneau_id,candidat_id,evenement_id,visite_id)
      values ($1,$2,$3,$4,$5,$6,$7)`,[organisationId,demande_id,offre_id,creneau_id,candidat_id,evenementId,visite_id]);
  const type = visite_id ? "visite.planifiee" : "visite.indisponible";
  const retour = visite_id ? { demande_id, visite_id, creneau_id } : { demande_id, creneau_id };
  await db.query("select socle.emettre($1,$2,$3,$4)",[organisationId,type,demande_id,retour]);
}

export async function libererVisite(pool: Pool, p: PlaceVisite, visiteId: string) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    await verifierBailleurLot(db,compte,p);
    const { rows: [place] } = await db.query(
      `select id from socle.plages_visites where organization_id=$1 and id=$2 and offre_id=$3
        and lot_id=$4 and bailleur_id=$5 for update`,[p.organisationId,p.creneauId,p.offreId,p.lotId,compte]);
    if (!place) throw new Error("Accès refusé.");
    const { rows: [reservation] } = await db.query(
      `select demande_id,annulee_le from socle.demandes_visites
        where organization_id=$1 and creneau_id=$2 and visite_id=$3 for update`,
      [p.organisationId,p.creneauId,visiteId]);
    if (!reservation) throw new Error("Visite inconnue.");
    if (reservation.annulee_le) return;
    const annulation = await db.query(
      `update socle.demandes_visites d set annulee_le=clock_timestamp(),annulee_par=$3
          from socle.plages_visites p where d.organization_id=$1 and d.visite_id=$2
            and p.organization_id=d.organization_id and p.id=d.creneau_id and p.debut>clock_timestamp()`,
      [p.organisationId,visiteId,compte]);
    if (!annulation.rowCount) throw new Error("Cette visite a déjà commencé.");
    await db.query("select socle.emettre($1,'visite.annulee',$2,$3)",[p.organisationId,visiteId,{
      demande_id: reservation.demande_id, visite_id: visiteId, creneau_id: p.creneauId,
    }]);
  });
}
