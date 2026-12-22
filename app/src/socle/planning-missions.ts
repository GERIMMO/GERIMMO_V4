import "server-only";
import type { Pool, PoolClient } from "pg";
import { traiterUneLivraison } from "./evenements";
import { referenceMission, type Mission } from "./confirmation-intervention";
import { verifierHabitant, verifierBailleurLot } from "./droits-intervention";

const faits = ["incident.signale","incident.rattache","artisan.choisi","intervention.acceptee",
  "intervention.refusee","intervention.demarree"] as const;
export type FaitPlanning = typeof faits[number];

// La file de 09 garde la trace des messages tardifs. Un prérequis manquant
// laisse la livraison en échec pour la reprise avec ticket de 00.
export function livrerPlanning(pool: Pool, organisationId: string, nature: FaitPlanning) {
  if (!faits.includes(nature)) throw new Error("Fait inconnu du planning.");
  return traiterUneLivraison(pool, organisationId, "09", nature, async (db, fait) => {
    const d = fait.donnees;
    const dossier = [organisationId,d.incident_id];
    if (nature === "incident.signale") {
      const ajout = await db.query(
        `insert into socle.dossiers_planning as p(organization_id,incident_id,lot_id)
         values ($1,$2,$3) on conflict (organization_id,incident_id) do update
         set lot_id=excluded.lot_id where p.lot_id=excluded.lot_id`, [...dossier,d.lot_id]);
      if (!ajout.rowCount) throw new Error("Lot incompatible.");
      return;
    }
    if (nature === "incident.rattache") {
      const lien = await db.query(
        `update socle.dossiers_planning set bail_id=$3 where organization_id=$1 and incident_id=$2
         and (bail_id is null or bail_id=$3)`, [...dossier,d.bail_id]);
      if (!lien.rowCount) throw new Error("Rattachement impossible.");
      return;
    }
    if (nature === "artisan.choisi") {
      const choix = await db.query(
        `insert into socle.missions_planning as m(organization_id,incident_id,intervention_id,artisan_id,compte_id)
         select $1,$2,$3,a.id,a.account_id from public.artisans a where a.id=$4 and a.account_id is not null
         on conflict (organization_id,intervention_id) do update set artisan_id=excluded.artisan_id
         where m.incident_id=excluded.incident_id and m.artisan_id=excluded.artisan_id and m.compte_id=excluded.compte_id`,
        [...dossier,d.intervention_id,d.artisan_id]);
      if (!choix.rowCount) throw new Error("Choix incompatible.");
      return;
    }
    if (nature === "intervention.demarree") {
      const debut = await db.query(
        `update socle.creneaux_planning set demarrage_id=$4 where organization_id=$1 and intervention_id=$2
          and id=$3 and statut='confirme' and (demarrage_id is null or demarrage_id=$4)`,
        [organisationId,d.intervention_id,d.creneau_id,fait.id]);
      if (!debut.rowCount) throw new Error("Réservation attendue.");
      return;
    }
    const accord = await db.query(
      `update socle.missions_planning set reponse=$4 where organization_id=$1 and incident_id=$2
       and intervention_id=$3 and (reponse is null or reponse=$4)`,
      [...dossier,d.intervention_id,nature === "intervention.acceptee" ? "acceptee" : "refusee"]);
    if (!accord.rowCount) throw new Error("Mission incompatible.");
  });
}

export type RolePlanning = "artisan" | "locataire";

async function missionAcceptee(db: PoolClient, m: Mission) {
  const { rows: [fiche] } = await db.query(
    `select p.lot_id,p.bail_id,m.artisan_id,m.compte_id from socle.missions_planning m
       join socle.dossiers_planning p using(organization_id,incident_id)
       join public.artisans a on a.id=m.artisan_id and a.account_id=m.compte_id
       join public.accounts u on u.id=m.compte_id
      where m.organization_id=$1 and m.intervention_id=$2 and m.reponse='acceptee'
        and u.efface_le is null and a.statut_plateforme='valide' and a.siret_etat='verifie'
        and public.org_ecriture_ouverte(m.organization_id)
      for update of m for share of p,a,u`, referenceMission(m));
  if (!fiche) throw new Error("Accès refusé.");
  return { ...m, lotId: String(fiche.lot_id), bailId: fiche.bail_id as string | null, artisanId: String(fiche.artisan_id), artisan: String(fiche.compte_id) };
}

export async function ouvrirPlanning(db: PoolClient, m: Mission, compte: string, role: RolePlanning) {
  const a = await missionAcceptee(db,m);
  if (role === "locataire") {
    if (compte === a.artisan) throw new Error("Accès refusé.");
    await verifierHabitant(db,compte,a);
  } else if (role !== "artisan" || compte !== a.artisan) throw new Error("Accès refusé.");
  return a;
}

export async function ouvrirArbitrage(db: PoolClient, m: Mission, compte: string) {
  const a = await missionAcceptee(db,m);
  await verifierBailleurLot(db,compte,a);
  return a;
}

export type Agenda = Awaited<ReturnType<typeof ouvrirPlanning>>;
