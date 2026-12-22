import "server-only";
import type { Pool, PoolClient } from "pg";
import { habitantActuel } from "./droits-intervention";
import { lireProposition, plagesCommunes, type Proposition, type Plage, type Creneau, type Planning } from "@/domaines/09-rendez-vous/reservation";
import { compteConnecte } from "./droits-bail";
import { referenceMission, type Mission } from "./confirmation-intervention";
import { ouvrirPlanning, type Agenda, type RolePlanning } from "./planning-missions";
import { dansTransaction } from "./transaction";

// Prendre les mêmes verrous que l’agenda historique avant de relire les
// disponibilités. Le planning ne révèle aucun détail du rendez-vous en conflit.
export async function verrouillerAgenda(db: PoolClient, a: Agenda) {
  for (const prefixe of ["","artisan_absence:","artisan_semaine_type:"]) {
    await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [prefixe + a.artisanId]);
  }
}

export async function disponible(db: PoolClient, a: Agenda, plage: Plage, remplacer: string | null = null) {
  const { rows: [r] } = await db.query(
    `with plage as (select $2::timestamptz at time zone 'Europe/Paris' as debut,
                            $3::timestamptz at time zone 'Europe/Paris' as fin)
     select $2::timestamptz>clock_timestamp()
       and not public.plage_artisan_occupee($1,$2,$3,null,null)
       and not exists (select 1 from public.artisan_absences x where x.artisan_id=$1
                         and plage.debut::date between x.du and x.au)
       and (not exists (select 1 from public.artisan_semaine_type s where s.artisan_id=$1)
           or exists (select 1 from public.artisan_semaine_type s where s.artisan_id=$1
             and s.jour=extract(isodow from plage.debut) and s.debut<=plage.debut::time and s.fin>=plage.fin::time))
       and not exists (select 1 from socle.creneaux_planning c where c.artisan_id=$1 and c.statut='confirme'
                         and (c.organization_id<>$4 or c.id is distinct from $5)
                         and c.debut<$3 and c.fin>$2) as libre from plage`,
    [a.artisanId,plage.debut,plage.fin,a.organisationId,remplacer]);
  return r.libre === true;
}

type Ligne = {
  id: string; debut: Date; fin: Date; statut: string; proposition_id: string;
  propose_par: string; confirme_par: string | null; demarrage_id: string | null;
};

export function creneau(l: Ligne): Creneau {
  return { id: l.id, debut: l.debut.toISOString(), fin: l.fin.toISOString() };
}

export async function lireCreneaux(db: PoolClient, a: Agenda) {
  const { rows } = await db.query<Ligne>(
    `select id,debut,fin,statut,proposition_id,propose_par,confirme_par,demarrage_id
       from socle.creneaux_planning where organization_id=$1 and intervention_id=$2 order by debut,id`,
    referenceMission(a));
  return rows;
}

type Depot = { cle: string; role_planning: RolePlanning; compte_id: string; plages: Plage[] };

export async function depotsActuels(db: PoolClient, a: Agenda) {
  const { rows } = await db.query<Depot>(
    `select cle,role_planning,compte_id,plages from socle.disponibilites_planning
      where organization_id=$1 and intervention_id=$2 and active`, referenceMission(a));
  const artisan = rows.find(d => d.role_planning === "artisan" && d.compte_id === a.artisan);
  const occupant = rows.find(d => d.role_planning === "locataire");
  // Un ancien locataire ne peut jamais provoquer une réservation après son départ.
  const locataire = occupant && await habitantActuel(db,occupant.compte_id,a) ? occupant : undefined;
  return { artisan, locataire };
}

async function vue(db: PoolClient, a: Agenda, compte: string): Promise<Planning> {
  const retenu = (await lireCreneaux(db,a)).find(l => l.statut === "confirme");
  if (retenu) return { confirme: creneau(retenu), depose: false, desaccord: false };
  const { artisan, locataire } = await depotsActuels(db,a);
  return { confirme: null, depose: artisan?.compte_id === compte || locataire?.compte_id === compte,
    desaccord: !!artisan && !!locataire };
}

export async function consulterPlanning(pool: Pool, mission: Mission, role: RolePlanning): Promise<Planning> {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => vue(db,await ouvrirPlanning(db,m,compte,role),compte));
}

// Le verrou de mission ordonne les dépôts, celui de l’agenda départage les
// missions concurrentes. L’événement et les deux dépôts sont liés dans la même transaction.
export async function deposerDisponibilites(pool: Pool, mission: Mission, role: RolePlanning, saisie: Proposition) {
  const m = { ...mission }, p = lireProposition(saisie);
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirPlanning(db,m,compte,role);
    const ref = referenceMission(a);
    const { rows: [deja] } = await db.query(
      `select compte_id=$4 and role_planning=$5 and plages=$6::jsonb as identique
         from socle.disponibilites_planning where organization_id=$1 and intervention_id=$2 and cle=$3`,
      [...ref,p.cle,compte,role,JSON.stringify(p.dates)]);
    if (deja) {
      if (!deja.identique) throw new Error("Proposition différente.");
      return vue(db,a,compte);
    }
    const lignes = await lireCreneaux(db,a);
    if (lignes.some(l => l.statut === "confirme")) throw new Error("Rendez-vous déjà confirmé.");
    await verrouillerAgenda(db,a);
    const { rows: [jour] } = await db.query("select clock_timestamp() as maintenant");
    if (p.dates.some(d => new Date(d.debut) <= jour.maintenant)) throw new Error("Créneau indisponible.");
    await db.query(
      `update socle.disponibilites_planning set active=false
        where organization_id=$1 and intervention_id=$2 and role_planning=$3 and active`, [...ref,role]);
    await db.query(
      `insert into socle.disponibilites_planning(organization_id,intervention_id,cle,role_planning,compte_id,plages)
       values ($1,$2,$3,$4,$5,$6)`, [...ref,p.cle,role,compte,JSON.stringify(p.dates)]);
    const { artisan, locataire } = await depotsActuels(db,a);
    if (artisan && locataire) {
      for (const plage of plagesCommunes(artisan.plages,locataire.plages)) {
        if (!await disponible(db,a,plage)) continue;
        // Les rappels utilisent les deux participants dans l’ordre réel des dépôts.
        const premier = role === "artisan" ? locataire.compte_id : artisan.compte_id;
        const confirme = await reserverPlage(db,a,plage,premier,compte);
        await db.query(
          `update socle.arbitrages_planning set decision='accord',cloture=clock_timestamp(),creneau_id=$3
            where organization_id=$1 and intervention_id=$2 and cloture is null`, [...ref,confirme.id]);
        return { confirme, depose: false, desaccord: false };
      }
      await db.query(
        `insert into socle.arbitrages_planning as ar (organization_id,intervention_id)
         values ($1,$2) on conflict (organization_id,intervention_id) where cloture is null
         do update set revision=ar.revision+1`, ref);
    } else {
      await db.query(
        `update socle.arbitrages_planning set decision='caduc',cloture=clock_timestamp()
          where organization_id=$1 and intervention_id=$2 and cloture is null`, ref);
    }
    return { confirme: null, depose: true, desaccord: !!artisan && !!locataire };
  });
}

// Commande interne partagée avec l’accord de report de 09, dans la transaction du changement.
export async function retenir(db: PoolClient, a: Agenda, id: string, compte: string) {
  const { rows: [choix] } = await db.query<Ligne>(
    `update socle.creneaux_planning set statut='confirme',confirme_par=$4,confirme_le=clock_timestamp()
      where organization_id=$1 and intervention_id=$2 and id=$3 and statut='propose' and debut>clock_timestamp()
      returning *`, [...referenceMission(a),id,compte]);
  if (!choix) throw new Error("Créneau indisponible.");
  await db.query(
    `update socle.creneaux_planning set statut='ecarte'
      where organization_id=$1 and intervention_id=$2 and statut='propose'`, referenceMission(a));
  await db.query("select socle.emettre($1,'intervention.planifiee',$2,$3)",
    [a.organisationId,id,{ intervention_id: a.interventionId, creneau_id: id }]);
  return creneau(choix);
}

/** Appel interne sous les verrous de mission et d’agenda, après vérification de la plage.
 * Les rappels vont aux participants. Le bailleur qui arbitre est tracé séparément. */
export async function reserverPlage(db: PoolClient, a: Agenda, plage: Plage, premier: string, second: string) {
  const ref = referenceMission(a);
  const { rows: [ligne] } = await db.query(
    `insert into socle.creneaux_planning
       (organization_id,intervention_id,artisan_id,proposition_id,propose_par,debut,fin)
     values ($1,$2,$3,gen_random_uuid(),$4,$5,$6) returning id`,
    [...ref,a.artisanId,premier,plage.debut,plage.fin]);
  const confirme = await retenir(db,a,ligne.id,second);
  await db.query(
    `update socle.disponibilites_planning set active=false,creneau_id=$3
      where organization_id=$1 and intervention_id=$2 and active`, [...ref,confirme.id]);
  return confirme;
}
