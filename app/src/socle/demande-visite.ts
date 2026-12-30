import "server-only";
import type { Pool, PoolClient } from "pg";
import { compteConnecte } from "./droits-bail";
import { dansTransaction } from "./transaction";
import { traiterUneLivraison } from "./evenements";

export type AnnonceVisite = { organisationId: string; offreId: string };

// Q127. Aucun paramètre de navigation ni réglage de prévisualisation
// ne peut ouvrir le service réel. Seul le banc SQL local travaille ici.
export async function verifierBancVisites(db: PoolClient | Pool) {
  const cible = process.env.SOCLE_TEST_DB || process.env.SUPABASE_DB_URL;
  if (process.env.NODE_ENV !== "test" || !cible || new URL(cible).hostname !== "127.0.0.1"
      || !(await db.query("select 1 where current_database()='gerimmo_ci_socle'")).rowCount) {
    throw new Error("Les visites ne sont pas encore ouvertes.");
  }
}

export async function verifierOffreVisite(db: PoolClient, annonce: AnnonceVisite, lotId: string) {
  const ouverte = await db.query(
    `select 1 from socle.offres_location where organization_id=$1 and id=$2 and lot_id=$3
       and etat='ouverte' for share`, [annonce.organisationId,annonce.offreId,lotId]);
  if (!ouverte.rowCount) throw new Error("Annonce indisponible.");
}

// Le droit de visite ne vaut que pour cette annonce. Il peut être révoqué
// entre la demande et son traitement. La session ne fournit jamais un rôle.
export async function accesVisite(db: PoolClient, a: AnnonceVisite, compte: string) {
  const { rows: [acces] } = await db.query<{ candidat_id: string }>(
    `select v.candidat_id from socle.acces_visites v join public.accounts c on c.id=v.compte_id
       where v.organization_id=$1 and v.offre_id=$2 and v.compte_id=$3
         and v.revoque_le is null and c.efface_le is null for share of v,c`,
    [a.organisationId,a.offreId,compte]);
  if (!acces) throw new Error("Accès refusé.");
  return acces.candidat_id;
}

export type Demande = AnnonceVisite & {
  demandeId: string; creneauId: string; visitePrecedenteId?: string;
};

// 03 émet uniquement après contrôle de la personne et de l'annonce.
// Une nouvelle tentative garde la même clé et la même intention.
export async function demanderVisite(pool: Pool, d: Demande) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierBancVisites(db);
    const { organisationId: org, offreId, demandeId, creneauId, visitePrecedenteId: avant = null } = d;
    const candidat = await accesVisite(db,d,compte);
    const { rows: [place] } = await db.query(
      "select lot_id from socle.plages_visites where organization_id=$1 and offre_id=$2 and id=$3",
      [org,offreId,creneauId]);
    if (!place) throw new Error("Place indisponible.");
    await verifierOffreVisite(db,d,place.lot_id);

    const { rows: [fait] } = await db.query<{ id: string }>(
      "select socle.emettre($1,'visite.demandee',$2,$3) id", [org, demandeId, {
        demande_id: demandeId, offre_id: offreId, creneau_id: creneauId, candidat_id: candidat,
      }]);
    const cle = [org,fait.id,offreId,candidat,avant];
    const { rows: [connue] } = await db.query(
      `select visite_precedente_id is not distinct from $5::uuid identique from socle.intentions_visite
        where organization_id=$1 and evenement_id=$2 and offre_id=$3 and candidat_id=$4`, cle);
    if (connue) {
      if (!connue.identique) throw new Error("La demande a changé.");
      return fait.id;
    }
    if (avant !== null) {
      const origine = await db.query(
        `select 1 from socle.demandes_visites where organization_id=$1 and offre_id=$2 and candidat_id=$3
           and visite_id=$4 and annulee_le is null and creneau_id<>$5 for share`,
        [org,offreId,candidat,avant,creneauId]);
      if (!origine.rowCount) throw new Error("Accès refusé.");
    }
    await db.query(
      `insert into socle.intentions_visite(organization_id,evenement_id,offre_id,candidat_id,visite_precedente_id)
       values ($1,$2,$3,$4,$5)`,cle);
    return fait.id;
  });
}

export type Retour = "visite.planifiee" | "visite.indisponible" | "visite.annulee";

// Le succès de la livraison est l'avis dans le fil privé. Aucun courriel.
// Vérifier aussi la clé pour qu'un deuxième événement ne duplique pas l'avis.
export async function livrerAvisVisite(pool: Pool, org: string, type: Retour, id?: string) {
  await verifierBancVisites(pool);
  return traiterUneLivraison(pool,org,"03",type, async (db,fait) => {
    const { demande_id, visite_id, creneau_id } = fait.donnees;
    const { rows: [preuve] } = await db.query(
      `select d.annulee_le from socle.demandes_visites d join socle.evenements e
         on e.organization_id=d.organization_id and e.id=$2 and e.emetteur='09'
         and e.cle=case when e.type='visite.annulee' then d.visite_id::text else d.demande_id::text end
       where d.organization_id=$1 and d.demande_id=$3 and d.creneau_id=$4
         and d.visite_id is not distinct from $5::uuid`, [org,fait.id,demande_id,creneau_id,visite_id ?? null]);
    if (!preuve || (type === "visite.annulee" && !preuve.annulee_le)) throw new Error("Réponse de visite inconnue.");
  }, id);
}

const messages = {
  "visite.annulee": "Votre visite est annulée.",
  "visite.planifiee": "Votre visite est confirmée.",
  "visite.indisponible": "Cette place n’est plus disponible.",
};

// Une annulation reste prioritaire si la confirmation arrive en retard.
// On ne montre ni les autres visiteurs ni les identifiants de transport.
export async function mesAvisVisite(pool: Pool, a: AnnonceVisite) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierBancVisites(db);
    const candidat = await accesVisite(db,a,compte);
    const { rows } = await db.query<{ type: Retour; debut: Date; fin: Date }>(
      `select e.type,p.debut,p.fin from socle.demandes_visites d
         join socle.plages_visites p on p.organization_id=d.organization_id and p.id=d.creneau_id
         join socle.evenements e on e.organization_id=d.organization_id
           and e.donnees->>'demande_id'=d.demande_id::text
         join socle.livraisons l on l.organization_id=e.organization_id and l.evenement_id=e.id
           and l.domaine='03' and l.etat='succes'
        where d.organization_id=$1 and d.offre_id=$2 and d.candidat_id=$3 and e.emetteur='09' and e.version=1
          and ((e.type='visite.annulee' and d.annulee_le is not null)
            or (e.type in ('visite.planifiee','visite.indisponible') and d.annulee_le is null))
        order by e.cree_le,e.id`, [a.organisationId,a.offreId,candidat]);
    return rows.map(({ type, debut, fin }) => ({
      message: messages[type], debut: debut.toISOString(), fin: fin.toISOString(),
    }));
  });
}

// Les créneaux réservés par d'autres personnes disparaissent de la liste.
export async function mesPlacesVisite(pool: Pool, a: AnnonceVisite) {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    await verifierBancVisites(db);
    const candidat = await accesVisite(db,a,compte);
    const { rows } = await db.query<{
      id: string; debut: Date; fin: Date; visite_id: string | null;
    }>(
      `select p.id,p.debut,p.fin,d.visite_id from socle.plages_visites p
         join socle.offres_location o on o.organization_id=p.organization_id and o.id=p.offre_id and o.lot_id=p.lot_id
         left join socle.demandes_visites d on d.organization_id=p.organization_id and d.creneau_id=p.id
           and d.visite_id is not null and d.annulee_le is null
        where p.organization_id=$1 and p.offre_id=$2 and o.etat='ouverte' and p.debut>clock_timestamp()
          and (d.visite_id is null or d.candidat_id=$3) order by p.debut,p.id`,
      [a.organisationId,a.offreId,candidat]);
    return rows.map(p => ({
      id: p.id, debut: p.debut.toISOString(), fin: p.fin.toISOString(), visiteId: p.visite_id,
    }));
  });
}
