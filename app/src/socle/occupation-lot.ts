import "server-only";
import type { Pool, PoolClient } from "pg";
import {
  dateVacance, verifierConstatOccupation, type CibleOccupation, type ConstatOccupation, type Occupants,
} from "@/domaines/01-location/vacance";
import { compteConnecte, verifierBail } from "./droits-bail";
import { dansTransaction } from "./transaction";
import { traiterOffres } from "./livraison-offres";

export type SourceOccupationLot = (db: PoolClient, id: string) => Promise<ConstatOccupation | null>;
type Cycle = {
  id: string;
  revision: string;
  vacant_le: string | null;
  evenement_id: string | null;
  bail_suivant_id: string | null;
};

const lot = (c: CibleOccupation) => [c.organisationId, c.lotId];

// Prendre le verrou du lot avant celui des contrats. Deux baux individuels
// qui libèrent le même logement doivent voir les mêmes occupants.
async function verrouiller(db: PoolClient, c: CibleOccupation, compte: string) {
  const { rows: [l] } = await db.query(
    `select public.aujourdhui_paris()::text as jour from public.lots l
       join public.baux b on b.organization_id=l.organization_id and b.lot_id=l.id
       join public.memberships m on m.organization_id=l.organization_id
      where l.organization_id=$1 and l.id=$2 and b.id=$3 and m.account_id=$4
        and m.role='proprietaire_direct' and m.status='active' for update of l`, [...lot(c), c.bailId, compte]);
  if (!l) throw new Error("Accès refusé.");
  const contexte = await verifierBail(db, compte, c);
  return { contexte, jour: l.jour as string };
}

async function cycle(db: PoolClient, c: CibleOccupation, parBail: boolean) {
  const { rows: [courant] } = await db.query<Cycle>(
    `select id,revision,vacant_le::text,evenement_id,bail_suivant_id from socle.cycles_occupation x
      where organization_id=$1 and lot_id=$2 and
        ($3::uuid is null and bail_suivant_id is null or exists (
          select 1 from socle.baux_occupation b where b.organization_id=x.organization_id
            and b.cycle_id=x.id and b.bail_id=$3)) for update`, [...lot(c), parBail ? c.bailId : null]);
  return courant;
}

async function occupants(db: PoolClient, c: CibleOccupation, courant?: Cycle) {
  // Inclure les contrats du cycle qui viennent de se terminer. Ignorer
  // les baux futurs, les brouillons et les anciens cycles déjà fermés.
  const { rows } = await db.query<Occupants>(
    `select b.organization_id as "organisationId",b.lot_id as "lotId",b.id as "bailId",
       b.date_debut::text as debut, array[b.locataire_principal] || array(
         select p.person_id from public.bail_personnes p where p.organization_id=b.organization_id
           and p.bail_id=b.id and p.role='colocataire' order by p.person_id for share) as personnes
       from public.baux b left join socle.baux_occupation x
         on x.organization_id=b.organization_id and x.bail_id=b.id
       where b.organization_id=$1 and b.lot_id=$2 and b.date_debut<=public.aujourdhui_paris()
         and (x.cycle_id=$3 or (x.cycle_id is null and (b.etat in ('actif','preavis')
           or (b.id=$4 and b.etat='termine' and $5::date is null))))
       order by b.date_debut,b.id for share of b`,
    [...lot(c), courant?.vacant_le ? null : courant?.id ?? null, c.bailId, courant?.vacant_le ?? null]);
  return rows;
}

async function deposerPreuve(db: PoolClient, p: ConstatOccupation, compte: string, dejaLibre: boolean) {
  const valeurs = [p.organisationId, p.bailId, p.preuveId, p.nature, p.personneId, p.le];
  const avant = await db.query(
    `select 1 from socle.preuves_occupation where organization_id=$1 and bail_id=$2
      and preuve_id=$3 and nature=$4 and personne_id is not distinct from $5 and constate_le=$6`, valeurs);
  if (avant.rowCount) return;
  if (dejaLibre) throw new Error("Cycle déjà libéré.");
  const insertion = await db.query(
    `insert into socle.preuves_occupation(organization_id,bail_id,preuve_id,nature,personne_id,constate_le,auteur_id)
     values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing`, [...valeurs, compte]);
  if (!insertion.rowCount) throw new Error("Preuve contradictoire.");
}

// Appelé à chaque changement d'occupation ou de clés, sans attendre
// le dossier de restitution. La source privée du banc atteste le départ
// effectif d'une personne ou la restitution définitive des clés du bail.
export async function actualiserOccupation(
  pool: Pool, c: CibleOccupation, changement?: { preuveId: string; source: SourceOccupationLot },
) {
  const compte = await compteConnecte();
  const evenement = await dansTransaction(pool, async db => {
    const { contexte, jour } = await verrouiller(db, c, compte);
    const lie = await cycle(db, c, true);
    const preuve = changement && await changement.source(db, changement.preuveId);
    if (changement && !preuve) throw new Error("Preuve indisponible.");
    if (lie?.vacant_le) {
      // Un rejeu ancien ne peut ni ouvrir ni fermer une autre vacance.
      if (preuve && changement) {
        if (preuve.organisationId !== c.organisationId || preuve.lotId !== c.lotId || preuve.bailId !== c.bailId
          || preuve.preuveId !== changement.preuveId || preuve.verifie !== true) throw new Error("Accès refusé.");
        await deposerPreuve(db, preuve, compte, true);
      }
      return lie.evenement_id;
    }
    const courant = lie ?? await cycle(db, c, false);
    const baux = await occupants(db, c, courant);
    const bail = baux.find(b => b.bailId === c.bailId);
    if (!bail || (courant?.vacant_le && baux.some(b => b.debut < courant.vacant_le!))) {
      throw new Error("Occupation à vérifier.");
    }
    if (preuve && changement) verifierConstatOccupation(contexte, bail, preuve, changement.preuveId, jour);
    let id = courant?.id;
    if (!courant || courant.vacant_le) {
      if (courant) {
        await db.query("update socle.cycles_occupation set bail_suivant_id=$3 where organization_id=$1 and id=$2",
          [c.organisationId, courant.id, baux[0].bailId]);
      }
      const { rows: [nouveau] } = await db.query(
        `insert into socle.cycles_occupation(organization_id,lot_id,revision)
         values ($1,$2,$3::bigint+1) returning id`, [...lot(c), courant?.revision ?? "0"]);
      id = nouveau.id;
    }
    for (const b of baux) {
      await db.query(`insert into socle.baux_occupation(organization_id,cycle_id,bail_id)
        values ($1,$2,$3) on conflict (organization_id,bail_id) do nothing`, [c.organisationId, id, b.bailId]);
    }
    if (preuve) await deposerPreuve(db, preuve, compte, false);
    const { rows } = await db.query(
      `select p.bail_id as "bailId",p.nature,p.personne_id as "personneId",p.constate_le::text as le
         from socle.preuves_occupation p join socle.baux_occupation b using (organization_id,bail_id)
        where p.organization_id=$1 and b.cycle_id=$2`, [c.organisationId, id]);
    const date = dateVacance(baux, rows);
    if (!date) return null;
    const { rows: [fait] } = await db.query(
      "select socle.emettre($1,'lot.vacant',$2,$3) as id", [c.organisationId, id, { lot_id: c.lotId }]);
    await db.query(`update socle.cycles_occupation set vacant_le=$3,evenement_id=$4
      where organization_id=$1 and id=$2`, [c.organisationId, id, date, fait.id]);
    return fait.id as string;
  });
  // Un nouveau bail peut aussi apporter le lien qui manquait à une signature.
  await traiterOffres(pool, c.organisationId);
  return evenement;
}
