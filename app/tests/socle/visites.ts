import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect } from "vitest";
import { dansTransaction } from "@/socle/transaction";
import { traiterUneLivraison } from "@/socle/evenements";
import { inscrirePlace, libererVisite, reserverPlace } from "@/socle/visites";
import { logement, session } from "./banc-intervention";

// Une offre fictive déjà ouverte pour les tests du planning de 09.
// Les deux faits de préparation sont exclus du décompte des réponses.
export async function exempleVisite(pool: Pool) {
  const b = await logement(pool);
  const place = { organisationId: b.organisationId, lotId: b.lotId, offreId: randomUUID(), creneauId: randomUUID() };
  const org = b.organisationId;
  const cycle = randomUUID(), fiche = randomUUID();
  const { rows: [vacance] } = await pool.query("select socle.emettre($1,'lot.vacant',$2,$3) id",
    [org,cycle,{ lot_id:b.lotId }]);
  const { rows: [correction] } = await pool.query("select socle.emettre($1,'fiche_location.actualisee',$2,$3) id",
    [org,fiche,{ fiche_id:fiche, lot_id:b.lotId }]);
  await pool.query(`insert into socle.cycles_occupation(organization_id,lot_id,id,revision,vacant_le,evenement_id)
    values ($1,$2,$3,1,public.aujourdhui_paris(),$4)`,[org,b.lotId,cycle,vacance.id]);
  await pool.query(`insert into socle.fiches_location
    (organization_id,lot_id,id,evenement_vacance_id,evenement_id,revision_source,contenu)
    values ($1,$2,$3,$4,$5,1,'{}')`,[org,b.lotId,fiche,vacance.id,correction.id]);
  await pool.query(`insert into socle.offres_location
    (organization_id,lot_id,id,evenement_vacance_id,revision_source,etat,annonce,controles)
    values ($1,$2,$3,$4,1,'ouverte','{}','{}')`,[org,b.lotId,place.offreId,vacance.id]);
  const donnees = () => ({
    demande_id: randomUUID(), offre_id: place.offreId, creneau_id: place.creneauId, candidat_id: randomUUID(),
  });
  async function emettre(d = donnees(), organisation = org) {
    const { rows: [fait] } = await pool.query(
      "select socle.emettre($1,'visite.demandee',$2,$3) id",[organisation,d.demande_id,d]);
    if (organisation === org && d.offre_id === place.offreId) {
      await inscrireVisiteurFictif(pool,place,d.candidat_id);
      await pool.query(`insert into socle.intentions_visite(organization_id,evenement_id,offre_id,candidat_id)
        values ($1,$2,$3,$4) on conflict do nothing`,[org,fait.id,d.offre_id,d.candidat_id]);
    }
    return fait.id as string;
  }
  const reponses = async () => (await pool.query(
    `select type,donnees from socle.evenements where organization_id=$1
       and type<>'visite.demandee' and id not in ($2,$3) order by cree_le,id`,
    [org,vacance.id,correction.id])).rows;
  const actives = async () => (await pool.query(
    `select demande_id,visite_id from socle.demandes_visites where organization_id=$1
       and visite_id is not null and annulee_le is null`,[org])).rows;
  session.compte = b.bailleur;
  return { b, place, org, donnees, emettre, reponses, actives };
}

// Compte fictif sans adhésion à l'organisation du bailleur.
export async function inscrireVisiteurFictif(pool: Pool, a: { organisationId: string; offreId: string },
  candidat: string = randomUUID()) {
  const { rows: [existant] } = await pool.query<{ compte_id:string }>(
    "select compte_id from socle.acces_visites where organization_id=$1 and offre_id=$2 and candidat_id=$3",
    [a.organisationId,a.offreId,candidat]);
  if (existant) return existant.compte_id;
  const id = randomUUID();
  await pool.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
    values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}')`, [id,id+"@test.invalid"]);
  await pool.query(`insert into socle.acces_visites(organization_id,offre_id,candidat_id,compte_id)
    values ($1,$2,$3,$4)`,[a.organisationId,a.offreId,candidat,id]);
  return id;
}

const debut = () => new Date(Date.now()+10*86400000).toISOString();
const plage = () => ({ debut: debut(), fin: new Date(Date.now()+10*86400000+3600000).toISOString() });

export async function verifierVisites(pool: Pool) {
  const { b, place, org, donnees, emettre, reponses, actives } = await exempleVisite(pool);
  const autre = await logement(pool);
  const dates = plage();
  session.compte = autre.bailleur;
  await expect(inscrirePlace(pool,place,dates)).rejects.toThrow("Accès refusé");
  session.compte = b.bailleur;
  expect(await inscrirePlace(pool,place,dates)).toBe(place.creneauId);
  expect(await inscrirePlace(pool,place,dates)).toBe(place.creneauId);
  await expect(inscrirePlace(pool,{ ...place, creneauId: randomUUID() },dates)).rejects.toThrow("indisponible");
  const livrer = (organisation = org) => traiterUneLivraison(pool,organisation,"09","visite.demandee",
    (db,e) => reserverPlace(db,e.organization_id,e.id));
  const candidat = donnees();
  await emettre(candidat,autre.organisationId);
  expect(await livrer(autre.organisationId)).toBe("echec");
  expect(await actives()).toEqual([]);
  const id = await emettre(candidat);
  expect(await emettre(candidat)).toBe(id);
  await emettre();
  expect(await Promise.all([livrer(),livrer()])).toEqual(["succes","succes"]);
  expect(await livrer()).toBe("vide");
  const faits = await reponses();
  expect(faits.map(f => f.type).sort()).toEqual(["visite.indisponible","visite.planifiee"]);
  const { donnees: reservation } = faits.find(f => f.type === "visite.planifiee");
  expect(await actives()).toEqual([{ demande_id: reservation.demande_id, visite_id: reservation.visite_id }]);
  const annuler = () => libererVisite(pool,place,reservation.visite_id);
  session.compte = autre.bailleur;
  await expect(annuler()).rejects.toThrow("Accès refusé");
  session.compte = b.bailleur;
  await Promise.all([annuler(),annuler()]);
  expect(await actives()).toEqual([]);
  await emettre();
  expect(await livrer()).toBe("succes");
  await annuler();
  const activesApres = await actives();
  expect(activesApres).toHaveLength(1);
  expect(activesApres[0].visite_id).not.toBe(reservation.visite_id);
  expect((await reponses()).filter(f => f.type === "visite.annulee")).toEqual([
    { type: "visite.annulee", donnees: reservation },
  ]);
}

export async function verifierPerimetreVisite(pool: Pool) {
  const { place, org, emettre, donnees, actives } = await exempleVisite(pool);
  const heures = plage();
  await inscrirePlace(pool,place,heures);
  const { rows: [rdv] } = await pool.query(
    "select socle.emettre($1,'intervention.planifiee',$2,$3) id",
    [org,place.creneauId,{ intervention_id: randomUUID(), creneau_id: place.creneauId }]);
  const reserver = (id: string) => dansTransaction(pool,db => reserverPlace(db,org,id));
  await expect(reserver(rdv.id)).rejects.toThrow("Demande de visite inconnue");
  const autreOffre = await emettre({ ...donnees(), offre_id: randomUUID() });
  await expect(reserver(autreOffre)).rejects.toThrow("Demande de visite inconnue");
  await expect(inscrirePlace(pool,{ ...place, creneauId: randomUUID() },{
    debut: "2001-01-01T10:00:00Z", fin: "2001-01-01T11:00:00Z",
  })).rejects.toThrow("indisponible");
  expect(await actives()).toEqual([]);
}

export async function verifierRepriseVisite(pool: Pool) {
  const { place, org, emettre, reponses, actives } = await exempleVisite(pool);
  await inscrirePlace(pool,place,plage());
  const id = await emettre();
  const livrer = (panne: boolean) => traiterUneLivraison(pool,org,"09","visite.demandee",async (db,e) => {
    await reserverPlace(db,org,e.id);
    if (panne) throw new Error("Panne avant la confirmation");
  });
  expect(await livrer(true)).toBe("echec");
  expect(await actives()).toEqual([]);
  expect(await reponses()).toEqual([]);
  await pool.query("select socle.reprendre($1,$2,'09','T-09')",[org,id]);
  expect(await livrer(false)).toBe("succes");
  expect(await actives()).toHaveLength(1);
  expect(await reponses()).toHaveLength(1);
  const { rows } = await pool.query(
    "select etat from socle.journal where organization_id=$1 and evenement_id=$2 order by numero",[org,id]);
  expect(rows.map(r => r.etat)).toEqual(["attente","echec","reprise","succes"]);
}

export async function verifierSchemaVisites(pool: Pool) {
  const migration = "20261225165721_socle_reservations_visites";
  const retour = readFileSync(`supabase/retours-arriere/${migration}.retour.sql`,"utf8");
  const sql = readFileSync(`supabase/migrations/${migration}.sql`,"utf8");
  const { place } = await exempleVisite(pool);
  await inscrirePlace(pool,place,plage());
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("savepoint visite");
    await expect(db.query(retour)).rejects.toThrow("Corriger en avant");
    await db.query("rollback to visite");
    await db.query(sql);
    await db.query(sql);
    expect((await db.query("select id from socle.plages_visites where organization_id=$1 and id=$2",
      [place.organisationId,place.creneauId])).rows).toEqual([{ id: place.creneauId }]);
    for (const table of ["socle.plages_visites","socle.demandes_visites"]) {
      expect((await db.query("select relrowsecurity from pg_class where oid=$1::regclass",[table])).rows[0].relrowsecurity).toBe(true);
      for (const role of ["anon","authenticated","service_role"]) {
        expect((await db.query("select has_table_privilege($1,$2,'select,insert,update,delete') droit",
          [role,table])).rows[0].droit).toBe(false);
      }
    }
  } finally { await db.query("rollback"); db.release(); }
}
