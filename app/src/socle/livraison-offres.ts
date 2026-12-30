import "server-only";
import type { Pool, PoolClient } from "pg";
import { appliquerFait, type Offre } from "@/domaines/03-mise-en-location/vacance";
import { preparerAnnonce } from "@/domaines/03-mise-en-location/annonce";
import { traiterUneLivraison } from "./evenements";
import type { CopieLocation } from "./fiche-location";

type Message = Parameters<Parameters<typeof traiterUneLivraison>[4]>[1];
type Type = "lot.vacant" | "bail.signe" | "fiche_location.actualisee";

async function corriger(db: PoolClient, message: Message, jour: string) {
  const { rows: [source] } = await db.query(
    `select f.contenu, f.revision_source, o.revision_source as actuelle, o.etat, f.evenement_vacance_id
       from socle.fiches_location f join socle.offres_location o
         using(organization_id,lot_id,evenement_vacance_id)
       join socle.evenements e on e.organization_id=f.organization_id and e.id=f.evenement_id
       where f.organization_id=$1 and f.evenement_id=$2 and f.lot_id=$3 and f.version=1
         and f.id::text=e.cle and e.emetteur='01' and f.id=$4 for update of o`,
    [message.organization_id, message.id, message.donnees.lot_id, message.donnees.fiche_id]);
  if (!source) throw new Error("Fiche ou vacance à reprendre.");
  if (["cloturee", "retenue"].includes(source.etat)
      || Number(source.actuelle) >= Number(source.revision_source)) return;

  const { donnees, photos } = source.contenu as CopieLocation;
  const { fiche } = donnees;
  if (fiche.organisationId !== message.organization_id || fiche.lotId !== message.donnees.lot_id
      || fiche.evenementVacanceId !== source.evenement_vacance_id || fiche.revision !== Number(source.revision_source)) {
    throw new Error("Version de la fiche incohérente.");
  }
  const { annonce, blocages } = preparerAnnonce(donnees, jour);
  // Une correction ne publie jamais un brouillon. Une annonce devenue non
  // publiable perd son ancien aperçu et se trouve suspendue.
  await db.query(
    `update socle.offres_location set revision_source=$3,version=version+1,modifie_le=clock_timestamp(),
       annonce=$4,controles=$5,etat=case when etat='ouverte' and $4::jsonb is null then 'suspendue' else etat end
     where organization_id=$1 and evenement_vacance_id=$2`,
    [message.organization_id, source.evenement_vacance_id, fiche.revision,
      annonce ? { ...annonce, photos } : null, { jour, blocages, donnees }]);
}

async function cycle(db: PoolClient, message: Message) {
  const { organization_id: organisationId, id, donnees } = message;
  const lot = { organisationId, lotId: donnees.lot_id };
  const { rows: offres } = await db.query<Offre>(
    `select organization_id as "organisationId",lot_id as "lotId",
      evenement_vacance_id as "evenementVacanceId",etat from socle.offres_location
      where organization_id=$1 and lot_id=$2 for update`, [organisationId,lot.lotId]);
  const enveloppe = { id, organization_id: organisationId, version: 1 } as const;

  if (message.type === "lot.vacant") {
    const { rows: [preuve] } = await db.query(
      `select 1 from socle.cycles_occupation x join socle.evenements e
         on e.organization_id=x.organization_id and e.id=x.evenement_id
       where x.organization_id=$1 and x.lot_id=$2 and e.id=$3 and e.cle=x.id::text and e.emetteur='01'
         and not exists (
           select from socle.cycles_occupation precedent where precedent.organization_id=x.organization_id
           and precedent.lot_id=x.lot_id and precedent.revision<x.revision and precedent.evenement_id is not null
           and not exists (select from socle.offres_location o where o.organization_id=x.organization_id
             and o.evenement_vacance_id=precedent.evenement_id and o.etat='cloturee'))`,
      [organisationId,lot.lotId,id]);
    if (!preuve) throw new Error("Cycle ou clôture précédente à reprendre.");
    const suivantes = appliquerFait(lot, offres, { ...enveloppe, type: "lot.vacant", donnees: { lot_id: lot.lotId } });
    if (suivantes.length > offres.length) {
      await db.query(`insert into socle.offres_location(organization_id,lot_id,evenement_vacance_id)
                      values ($1,$2,$3)`, [organisationId, lot.lotId, id]);
    }
    return;
  }

  // Ni la date ni le lot seul n'identifient le bail d'un cycle. Attendre
  // le lien de 01 ET la preuve de signature, même si le fait arrive avant.
  const { rows: [preuve] } = await db.query(
    `select x.evenement_id from socle.cycles_occupation x
       join public.baux b on (b.organization_id,b.id,b.lot_id)=(x.organization_id,x.bail_suivant_id,x.lot_id)
       join socle.archives_bail a on a.organization_id=b.organization_id and a.bail_id=b.id
       join socle.evenements e on e.organization_id=a.organization_id and e.id=a.evenement_id
       where x.organization_id=$1 and x.lot_id=$2 and e.id=$3 and b.id=$4 and a.nature='bail'
         and e.cle=b.id::text and e.emetteur='01'`,
    [organisationId,lot.lotId,id,donnees.bail_id]);
  if (!preuve) throw new Error("Corrélation du bail à reprendre.");
  const lien = { ...lot, evenementVacanceId: preuve.evenement_id, bailId: donnees.bail_id };
  const suivantes = appliquerFait(lot, offres,
    { ...enveloppe, type: "bail.signe", donnees: { lot_id: lot.lotId, bail_id: lien.bailId } }, lien);
  if (suivantes !== offres) {
    await db.query(`update socle.offres_location set etat='cloturee', cloture_le=clock_timestamp(),
      modifie_le=clock_timestamp(), version=version+1 where organization_id=$1 and evenement_vacance_id=$2`,
    [organisationId, lien.evenementVacanceId]);
  }
}

export function livrerOffre(pool: Pool, organisationId: string, type: Type, evenementId?: string) {
  return traiterUneLivraison(pool, organisationId, "03", type, async (db, message) => {
    if (!["lot.vacant","bail.signe","fiche_location.actualisee"].includes(message.type)) {
      throw new Error("Livraison inattendue.");
    }
    const { rows: [lot] } = await db.query(
      "select public.aujourdhui_paris()::text as jour from public.lots where organization_id=$1 and id=$2 for update",
      [organisationId, message.donnees.lot_id]);
    if (!lot) throw new Error("Lot indisponible.");
    if (message.type === "fiche_location.actualisee") await corriger(db, message, lot.jour);
    else await cycle(db, message);
  }, evenementId);
}

// Après validation de la transaction source, vider une passe bornée.
// Une signature peut précéder le lien d'occupation de 01. Elle attend son
// propre cycle sans bloquer une signature ultérieure du même organisme.
export async function traiterOffres(pool: Pool, organisationId: string) {
  const { rows } = await pool.query<{ id: string; type: Type }>(
    `select e.id,e.type from socle.livraisons l join socle.evenements e
       on (e.organization_id,e.id)=(l.organization_id,l.evenement_id)
       where l.organization_id=$1 and l.domaine='03' and l.etat='attente' and e.version=1
         and (e.type in ('lot.vacant','fiche_location.actualisee')
           or (e.type='bail.signe' and exists (
             select from socle.cycles_occupation x
             where x.organization_id=e.organization_id and x.bail_suivant_id::text=e.cle)))
       order by e.cree_le,e.id limit 64`, [organisationId]);
  for (const { id, type } of rows) await livrerOffre(pool, organisationId, type, id);
}
