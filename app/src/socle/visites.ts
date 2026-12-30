import "server-only";
import { randomUUID } from "node:crypto";
import { simulerFermeture } from "@/domaines/03-mise-en-location/fermeture";
import type { Pool, PoolClient } from "pg";
import { compteConnecte } from "./droits-bail";
import { verifierBailleurLot } from "./droits-intervention";
import {
  accesVisite, demanderVisite, livrerAvisVisite, verifierBancVisites, verifierOffreVisite,
  type AnnonceVisite, type Demande, type Retour,
} from "./demande-visite";
import { traiterUneLivraison } from "./evenements";
import { dansTransaction } from "./transaction";

export type PlaceVisite = {
  organisationId: string; lotId: string; offreId: string; creneauId: string;
};

// Seul le détenteur actuel du lot peut préparer une place sur une offre ouverte.
export async function inscrirePlace(pool: Pool, p: PlaceVisite, dates: { debut: string; fin: string }) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    await verifierBancVisites(db);
    await verifierBailleurLot(db,compte,p);
    await verifierOffreVisite(db,p,p.lotId);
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
  await verifierBancVisites(db);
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
  const annonce = { organisationId, offreId: offre_id };
  await verifierOffreVisite(db,annonce,demande.lot_id);
  const { rows: [intention] } = await db.query(
    `select i.visite_precedente_id,v.compte_id from socle.intentions_visite i
       join socle.acces_visites v using (organization_id,offre_id,candidat_id)
       where i.organization_id=$1 and i.evenement_id=$2 and i.offre_id=$3 and i.candidat_id=$4
       for share of i`, [organisationId,evenementId,offre_id,candidat_id]);
  if (!intention || await accesVisite(db,annonce,intention.compte_id) !== candidat_id) {
    throw new Error("Accès refusé.");
  }

  // Le verrou du lot sérialise aussi deux demandes du même candidat sur
  // des plages distinctes. Ne jamais annuler une visite de remplacement.
  const { rows: [actuelle] } = await db.query(
    `select d.visite_id,d.creneau_id from socle.demandes_visites d
       join socle.plages_visites p on p.organization_id=d.organization_id and p.id=d.creneau_id
       where d.organization_id=$1 and d.offre_id=$2 and d.candidat_id=$3 and d.visite_id is not null
         and d.annulee_le is null and p.debut>clock_timestamp() for update of d,p`,
    [organisationId,offre_id,candidat_id]);
  const place = await db.query(
    `select 1 from socle.plages_visites p where p.organization_id=$1 and p.id=$2 and p.debut>clock_timestamp()
      and not exists (select 1 from socle.demandes_visites d where d.organization_id=$1 and d.creneau_id=$2
        and d.visite_id is not null and d.annulee_le is null)`,cle);
  const conforme = (actuelle?.visite_id ?? null) === intention.visite_precedente_id;
  const visite_id = place.rowCount && conforme ? randomUUID() : null;
  if (visite_id && actuelle) {
    await annulerSousVerrou(db,{ ...annonce, creneauId: actuelle.creneau_id },
      actuelle.visite_id,intention.compte_id);
  }
  await db.query(
    `insert into socle.demandes_visites(organization_id,demande_id,offre_id,creneau_id,candidat_id,evenement_id,visite_id)
      values ($1,$2,$3,$4,$5,$6,$7)`,[organisationId,demande_id,offre_id,creneau_id,candidat_id,evenementId,visite_id]);
  const type = visite_id ? "visite.planifiee" : "visite.indisponible";
  const retour = visite_id ? { demande_id, visite_id, creneau_id } : { demande_id, creneau_id };
  await db.query("select socle.emettre($1,$2,$3,$4)",[organisationId,type,demande_id,retour]);
}

export async function libererVisite(pool: Pool, p: PlaceVisite, visiteId: string) {
  const compte = await compteConnecte();
  await dansTransaction(pool,async db => {
    await verifierBancVisites(db);
    await verifierBailleurLot(db,compte,p);
    const { rows: [place] } = await db.query(
      `select id from socle.plages_visites where organization_id=$1 and id=$2 and offre_id=$3
        and lot_id=$4 and bailleur_id=$5 for update`,[p.organisationId,p.creneauId,p.offreId,p.lotId,compte]);
    if (!place) throw new Error("Accès refusé.");
    await annulerSousVerrou(db,p,visiteId,compte);
  });
  await traiterVisites(pool,p.organisationId);
}

export async function annulerMaVisite(pool: Pool, a: AnnonceVisite, visiteId: string) {
  const compte = await compteConnecte();
  await dansTransaction(pool,async db => {
    await verifierBancVisites(db);
    const candidat = await accesVisite(db,a,compte);
    const { rows: [place] } = await db.query(
      `select p.id from socle.plages_visites p join socle.demandes_visites d
         on p.organization_id=d.organization_id and p.id=d.creneau_id
         where d.organization_id=$1 and d.offre_id=$2 and d.visite_id=$3 and d.candidat_id=$4
         for update of p`, [a.organisationId,a.offreId,visiteId,candidat]);
    if (!place) throw new Error("Accès refusé.");
    await annulerSousVerrou(db,{ ...a, creneauId: place.id },visiteId,compte);
  });
  await traiterVisites(pool,a.organisationId);
}

async function annulerSousVerrou(db: PoolClient, p: AnnonceVisite & { creneauId: string },
  visiteId: string, compte: string) {
  const { rows: [reservation] } = await db.query(
    `select demande_id,annulee_le from socle.demandes_visites
      where organization_id=$1 and creneau_id=$2 and visite_id=$3 and offre_id=$4 for update`,
    [p.organisationId,p.creneauId,visiteId,p.offreId]);
  if (!reservation) throw new Error("Visite inconnue.");
  if (reservation.annulee_le) return;
  const annulation = await db.query(
    `update socle.demandes_visites d set annulee_le=clock_timestamp(),annulee_par=$3
        from socle.plages_visites p where d.organization_id=$1 and d.visite_id=$2
          and p.organization_id=d.organization_id and p.id=d.creneau_id and p.debut>clock_timestamp()`,
    [p.organisationId,visiteId,compte]);
  if (!annulation.rowCount) throw new Error("Cette visite a déjà commencé.");
  const { rows: [avis] } = await db.query<{ id:string }>(
    "select socle.emettre($1,'visite.annulee',$2,$3) id",[p.organisationId,visiteId,{
      demande_id: reservation.demande_id, visite_id: visiteId, creneau_id: p.creneauId,
    }]);
  return avis.id;
}

// Le lot puis l'offre sont déjà verrouillés par la confirmation du
// propriétaire. Les réponses aux visiteurs restent dans leur fil privé.
export async function annulerVisitesRetenues(db: PoolClient, offre: Parameters<typeof simulerFermeture>[0],
  choix: Parameters<typeof simulerFermeture>[1]) {
  await verifierBancVisites(db);
  const { organisationId,offreId,lotId } = offre;
  const { rows } = await db.query<{ id:string; debut:Date; fin:Date; visite_id:string }>(
    `select p.id,p.debut,p.fin,d.visite_id from socle.plages_visites p
       join socle.demandes_visites d on d.organization_id=p.organization_id
         and d.offre_id=p.offre_id and d.creneau_id=p.id
       where p.organization_id=$1 and p.offre_id=$2 and p.lot_id=$3 and p.debut>$4
         and d.visite_id is not null and d.annulee_le is null
         and exists (select from socle.selections_location s where s.organization_id=p.organization_id
           and s.offre_id=p.offre_id and s.id=$5 and s.choisi_par=$6 and s.etat='retenue')
       order by p.id for update of p,d`,
    [organisationId,offreId,lotId,choix.confirmeLe,choix.selectionId,choix.auteurId]);
  const plages = rows.map(p => ({
    id:p.id, debut:p.debut.toISOString(), fin:p.fin.toISOString(), etat:"reservee" as const,
  }));
  const plan = simulerFermeture(offre,choix,{
    ...offre, usage:"essai", version:offre.revisionOffre, fuseau:"Europe/Paris", plages,
  },[]);
  const avis: string[] = [];
  for (const action of plan.annulations) {
    const p = rows.find(v => v.id === action.plageId)!;
    const id = await annulerSousVerrou(db,{ organisationId,offreId,creneauId:p.id },p.visite_id,choix.auteurId);
    if (id) avis.push(id);
  }
  return avis;
}

export async function organiserVisite(pool: Pool, d: Demande) {
  const id = await demanderVisite(pool,d);
  await traiterVisites(pool,d.organisationId);
  return id;
}

// Deux passes bornées, une transaction par fait. Après reprise avec ticket,
// le même traitement relit les demandes puis les réponses encore en attente.
export async function traiterVisites(pool: Pool, org: string) {
  await verifierBancVisites(pool);
  for (const domaine of ["09","03"]) {
    const { rows } = await pool.query<{ id: string; type: "visite.demandee" | Retour }>(
      `select e.id,e.type from socle.livraisons l join socle.evenements e
         on l.organization_id=e.organization_id and l.evenement_id=e.id
        where l.organization_id=$1 and l.domaine=$2 and l.etat='attente' and e.version=1
          and e.type in ('visite.demandee','visite.planifiee','visite.indisponible','visite.annulee')
        order by e.cree_le,e.id limit 64`, [org,domaine]);
    for (const { id, type } of rows) {
      if (type === "visite.demandee") {
        await traiterUneLivraison(pool,org,"09",type,(db,fait) => reserverPlace(db,org,fait.id),id);
      } else {
        await livrerAvisVisite(pool,org,type,id);
      }
    }
  }
}
