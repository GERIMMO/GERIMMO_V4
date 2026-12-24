import "server-only";
import type { Pool, PoolClient } from "pg";
import {
  echeanceRappel, jourParis, lireTicket, type Destinataire, type Echeance, type EtatRappel,
} from "@/domaines/09-rendez-vous/rappels";
import { traiterUneLivraison } from "./evenements";
import { ouvrirPlanning } from "./planning-missions";
import { confirmationActive, referenceMission, type Mission } from "./confirmation-intervention";
import { dansTransaction } from "./transaction";

export function livrerCongePlanning(pool: Pool, organisationId: string) {
  return traiterUneLivraison(pool,organisationId,"09","conge.enregistre",async (db,fait) => {
    const { bail_id,conge_id } = fait.donnees;
    const lien = await db.query(
      `insert into socle.conges_planning as c(organization_id,conge_id,bail_id) values ($1,$2,$3)
       on conflict (organization_id,conge_id) do update set bail_id=excluded.bail_id where c.bail_id=excluded.bail_id`,
      [organisationId,conge_id,bail_id]);
    if (!lien.rowCount) throw new Error("Congé incompatible.");
  });
}

// Traitement interne de 00. Aucun appel au transport des courriels.
// L’horloge et les attestations du banc sont fournies par le serveur.
export type SimulationRappels = {
  maintenant: () => Date;
  reglage?: (db: PoolClient) => Promise<boolean>;
  autorise: (compte: string, role: Destinataire) => Promise<boolean>;
  presenceApresConge: (compte: string, congeId: string, jour: string) => Promise<boolean>;
  simuler: (cle: string) => Promise<void>;
};

type RendezVous = {
  id: string; debut: Date; confirme_le: Date; artisan: string; locataire: string;
  bail_id: string; lot_id: string; demarrage_id: string | null;
};

async function rendezVous(db: PoolClient, m: Mission) {
  // Attendre le report ou le retrait en cours avant de relire la date.
  await db.query("select 1 from socle.missions_planning where organization_id=$1 and intervention_id=$2 for update",
    referenceMission(m));
  const { rows: [rdv] } = await db.query<RendezVous>(
    `select c.id,c.debut,c.confirme_le,c.demarrage_id,p.bail_id,p.lot_id,m.compte_id as artisan,
       case when c.propose_par=m.compte_id then c.confirme_par else c.propose_par end as locataire
       from socle.missions_planning m join socle.dossiers_planning p using(organization_id,incident_id)
       join socle.creneaux_planning c using(organization_id,intervention_id,artisan_id)
       where m.organization_id=$1 and m.intervention_id=$2 and c.statut='confirme'`, referenceMission(m));
  return rdv;
}

async function tracer(db: PoolClient, org: string, id: string, etat: EtatRappel, ticket?: string) {
  await db.query("insert into socle.traces_rappels(organization_id,rappel_id,etat,ticket) values ($1,$2,$3,$4)",
    [org,id,etat,ticket ?? null]);
}

export async function preparerRappels(pool: Pool, mission: Mission, horloge: () => Date) {
  const m = { ...mission }, org = m.organisationId;
  return dansTransaction(pool,async db => {
    const rdv = await rendezVous(db,m);
    if (!rdv || rdv.demarrage_id) return [];
    const quand = echeanceRappel(rdv.confirme_le,rdv.debut,horloge());
    if (!quand) return [];
    const rappels: { id: string; role: Destinataire }[] = [];
    for (const role of ["artisan","locataire"] as const) {
      const ajout = await db.query(
        `insert into socle.rappels_planning(organization_id,intervention_id,creneau_id,destinataire,compte_id,echeance)
         values($1,$2,$3,$4,$5,$6) on conflict (organization_id,creneau_id,destinataire,echeance)
         do nothing returning id`, [...referenceMission(m),rdv.id,role,rdv[role],quand]);
      if (ajout.rowCount) await tracer(db,org,ajout.rows[0].id,"attente");
      const { rows: [r] } = await db.query(
        `select id from socle.rappels_planning where organization_id=$1 and creneau_id=$2
          and destinataire=$3 and echeance=$4 and etat in ('attente','suspendu')`, [org,rdv.id,role,quand]);
      if (r) rappels.push({ id: String(r.id), role });
    }
    return rappels;
  });
}

async function reglageActuel(db: PoolClient) {
  const { rows: [r] } = await db.query(
    "select rappel_rendez_vous from public.envois_automatiques_reglage where singleton for share");
  return r?.rappel_rendez_vous === true;
}

type Rappel = { creneau_id: string; destinataire: Destinataire; compte_id: string; echeance: Echeance; etat: EtatRappel };

async function verifierDestinataire(
  db: PoolClient, m: Mission, r: Rappel, rdv: RendezVous, banc: SimulationRappels,
) {
  const compte = r.compte_id;
  if (rdv[r.destinataire] !== compte) return false;
  try { await ouvrirPlanning(db,m,compte,r.destinataire); }
  catch (erreur) {
    if (erreur instanceof Error && erreur.message === "Accès refusé.") return false;
    throw erreur;
  }
  const contact = await db.query(
    `select 1 from auth.users where id=$1 and email_confirmed_at is not null and length(trim(email))>0
      and deleted_at is null and (banned_until is null or banned_until<=$2) for share`, [compte,banc.maintenant()]);
  if (!contact.rowCount) return false;
  if (r.destinataire === "locataire") {
    const date = jourParis(rdv.debut);
    const bail = await db.query(
      `select 1 from public.baux where organization_id=$1 and id=$2 and lot_id=$3
        and (date_fin is null or date_fin>=$4) for share`, [m.organisationId,rdv.bail_id,rdv.lot_id,date]);
    if (!bail.rowCount) return false;
    // Un congé en cours de livraison doit aussi faire suspendre le rappel
    // tant que l’occupation au jour du rendez-vous n’a pas été vérifiée.
    const preuves = await db.query(
      `select e.donnees->>'conge_id' as id,c.conge_id is not null as recu
         from socle.evenements e join socle.livraisons l on l.organization_id=e.organization_id and l.evenement_id=e.id
         left join socle.conges_planning c on c.organization_id=e.organization_id
           and c.conge_id::text=e.donnees->>'conge_id' and c.bail_id=$2::uuid
        where e.organization_id=$1 and e.type='conge.enregistre' and l.domaine='09' and e.donnees->>'bail_id'=$2::text`,
      [m.organisationId,rdv.bail_id]);
    for (const p of preuves.rows) {
      if (!p.recu || !await banc.presenceApresConge(compte,p.id,date)) return false;
    }
  }
  if (!await banc.autorise(compte,r.destinataire)) return false;
  const arret = await db.query("select 1 from public.supervision_arrets where arrete and cle in ('global','rappels') for share");
  return !arret.rowCount && await (banc.reglage ?? reglageActuel)(db) === true;
}

export async function simulerRappel(
  pool: Pool, mission: Mission, id: string, banc: SimulationRappels, ticket?: string,
): Promise<EtatRappel> {
  const m = { ...mission }, org = m.organisationId;
  return dansTransaction(pool,async db => {
    const rdv = await rendezVous(db,m);
    const { rows: [r] } = await db.query<Rappel>(
      `select creneau_id,destinataire,compte_id,echeance,etat from socle.rappels_planning
        where organization_id=$1 and intervention_id=$2 and id=$3 for update`, [...referenceMission(m),id]);
    if (!r) throw new Error("Rappel introuvable.");
    if (r.etat === "envoye" || r.etat === "simule" || r.etat === "obsolete") return r.etat;
    if (r.etat === "echec") lireTicket(ticket ?? "");
    else if (ticket !== undefined) throw new Error("Aucun échec à reprendre.");
    const noter = async (etat: EtatRappel) => {
      if (etat !== r.etat || ticket) {
        await db.query("update socle.rappels_planning set etat=$3 where organization_id=$1 and id=$2",[org,id,etat]);
        await tracer(db,org,id,etat,ticket);
      }
      return etat;
    };
    if (!rdv || rdv.id !== r.creneau_id || rdv.demarrage_id) return noter("obsolete");
    const autorise = await verifierDestinataire(db,m,r,rdv,banc);
    if (!await confirmationActive(db,m,rdv.id,"09")
      || echeanceRappel(rdv.confirme_le,rdv.debut,banc.maintenant()) !== r.echeance) return noter("obsolete");
    if (!autorise) return noter("suspendu");
    // Le simulateur ne reçoit que la clé stable, jamais l’adresse ni un texte.
    try { await banc.simuler(id); }
    catch { return noter("echec"); }
    return noter("simule");
  });
}
