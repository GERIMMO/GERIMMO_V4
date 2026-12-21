import "server-only";
import type { Pool, PoolClient } from "pg";
import { lireProposition, type Proposition, type Plage, type Creneau, type Planning } from "@/domaines/09-rendez-vous/reservation";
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

export async function proposerDates(pool: Pool, mission: Mission, proposition: Proposition) {
  const m = { ...mission }, p = lireProposition(proposition);
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirPlanning(db,m,compte,"artisan");
    const lignes = await lireCreneaux(db,a);
    const meme = lignes.filter(l => l.proposition_id === p.cle);
    if (meme.length) {
      if (meme.length !== p.dates.length || meme.some((l,i) => l.propose_par !== compte
        || l.debut.toISOString() !== p.dates[i].debut || l.fin.toISOString() !== p.dates[i].fin)) {
        throw new Error("Proposition différente.");
      }
      return meme.map(creneau);
    }
    if (lignes.some(l => l.statut === "confirme")) throw new Error("Rendez-vous déjà confirmé.");
    await verrouillerAgenda(db,a);
    for (const d of p.dates) {
      if (!await disponible(db,a,d)) throw new Error("Créneau indisponible.");
    }
    await db.query(
      `update socle.creneaux_planning set statut='ecarte' where organization_id=$1 and intervention_id=$2
        and statut='propose'`, referenceMission(a));
    const offres: Creneau[] = [];
    for (const d of p.dates) {
      const { rows: [l] } = await db.query(
        `insert into socle.creneaux_planning
          (organization_id,intervention_id,artisan_id,proposition_id,propose_par,debut,fin)
         values($1,$2,$3,$4,$5,$6,$7) returning id`, [...referenceMission(a),a.artisanId,p.cle,compte,d.debut,d.fin]);
      offres.push({ id: String(l.id), ...d });
    }
    return offres;
  });
}

export async function consulterPlanning(pool: Pool, mission: Mission, role: RolePlanning): Promise<Planning> {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirPlanning(db,m,compte,role);
    const lignes = await lireCreneaux(db,a);
    const retenu = lignes.find(l => l.statut === "confirme");
    if (retenu) return { confirme: creneau(retenu), choix: [] };
    const choix: Creneau[] = [];
    for (const l of lignes) {
      if (l.statut === "propose" && l.propose_par === a.artisan && await disponible(db,a,creneau(l))) choix.push(creneau(l));
    }
    return { confirme: null, choix };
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

export async function confirmerDate(pool: Pool, mission: Mission, id: string) {
  const m = { ...mission }, compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const a = await ouvrirPlanning(db,m,compte,"locataire");
    const l = (await lireCreneaux(db,a)).find(l => l.id === id);
    if (!l || l.propose_par !== a.artisan || l.propose_par === compte) throw new Error("Choix impossible.");
    if (l.statut === "confirme" && l.confirme_par === compte) return creneau(l);
    await verrouillerAgenda(db,a);
    if (l.statut !== "propose" || !await disponible(db,a,creneau(l))) throw new Error("Créneau indisponible.");
    return retenir(db,a,id,compte);
  });
}
