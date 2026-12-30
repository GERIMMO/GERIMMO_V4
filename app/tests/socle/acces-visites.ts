import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, vi } from "vitest";
import { demanderVisite, mesAvisVisite, mesPlacesVisite } from "@/socle/demande-visite";
import { traiterUneLivraison } from "@/socle/evenements";
import {
  annulerMaVisite, inscrirePlace, libererVisite, organiserVisite, reserverPlace, traiterVisites,
} from "@/socle/visites";
import { session } from "./banc-intervention";
import { exempleVisite, inscrireVisiteurFictif } from "./visites";

async function planning(pool: Pool) {
  const t = await exempleVisite(pool);
  const a = t.place;
  const b = { ...a, creneauId: randomUUID() };
  const heures = (j: number) => ({
    debut: new Date(Date.now()+j*86400000).toISOString(),
    fin: new Date(Date.now()+j*86400000+1800000).toISOString(),
  });
  const un = heures(2), deux = heures(3);
  await inscrirePlace(pool,a,un);
  await inscrirePlace(pool,b,deux);
  const lou = await inscrireVisiteurFictif(pool,a);
  const sam = await inscrireVisiteurFictif(pool,a);
  session.compte = lou;
  const demande = { ...a, demandeId:randomUUID() };
  return { ...t, a, b, lou, sam, un, deux, demande };
}

export async function verifierReportVisite(pool: Pool) {
  const { org, a, b, un, deux, lou, sam, demande, actives, reponses } = await planning(pool);
  const id = await organiserVisite(pool,demande);
  const [reservation] = await actives();
  const visite = reservation.visite_id;
  expect(await organiserVisite(pool,demande)).toBe(id);
  expect(await mesAvisVisite(pool,a)).toEqual([{ ...un, message:"Votre visite est confirmée." }]);
  const report = { ...b, demandeId:randomUUID(), visitePrecedenteId:visite };
  session.compte = sam;
  expect(await mesPlacesVisite(pool,a)).toEqual([{ id:b.creneauId, ...deux, visiteId:null }]);
  expect(await mesAvisVisite(pool,a)).toEqual([]);
  await expect(demanderVisite(pool,report)).rejects.toThrow("Accès refusé");
  await expect(annulerMaVisite(pool,a,visite)).rejects.toThrow("Accès refusé");
  expect(await actives()).toEqual([reservation]);
  session.compte = lou;
  const tentative = await demanderVisite(pool,report);
  await expect(demanderVisite(pool,{ ...report, visitePrecedenteId:undefined })).rejects.toThrow("changé");
  let placeModifiee = false;
  const echec = await traiterUneLivraison(pool,org,"09","visite.demandee",async (db,e) => {
    await reserverPlace(db,org,e.id);
    // La nouvelle visite est déjà enregistrée, l'ancienne vient d'être annulée.
    const { rows } = await db.query("select creneau_id from socle.demandes_visites where organization_id=$1 and annulee_le is null",[org]);
    placeModifiee = rows.length === 1 && rows[0].creneau_id === b.creneauId;
    throw new Error("Panne avant la validation.");
  },tentative);
  expect(placeModifiee).toBe(true);
  expect(echec).toBe("echec");
  expect(await actives()).toEqual([reservation]);
  expect(await reponses()).toHaveLength(1);
  await pool.query("select socle.reprendre($1,$2,'09','T-315')",[org,tentative]);
  await Promise.all([traiterVisites(pool,org),traiterVisites(pool,org)]);
  expect(await organiserVisite(pool,report)).toBe(tentative);
  const [seconde] = await actives();
  expect(await mesPlacesVisite(pool,a)).toEqual([
    { id:a.creneauId, ...un, visiteId:null },{ id:b.creneauId, ...deux, visiteId:seconde.visite_id },
  ]);
  expect(await mesAvisVisite(pool,a)).toEqual([
    { ...un, message:"Votre visite est annulée." },{ ...deux, message:"Votre visite est confirmée." },
  ]);
  expect((await reponses()).map(r => r.type)).toEqual(["visite.planifiee","visite.annulee","visite.planifiee"]);
  await annulerMaVisite(pool,a,visite);
  expect(await actives()).toEqual([seconde]);
}

export async function verifierAvisVisite(pool: Pool) {
  const { org, a, un, lou, demande, actives, b:seconde, reponses } = await planning(pool);
  const id = await demanderVisite(pool,demande);
  const livrer = () => traiterUneLivraison(pool,org,"09","visite.demandee",(db,e) => reserverPlace(db,org,e.id),id);
  await pool.query("update socle.acces_visites set revoque_le=now() where organization_id=$1 and compte_id=$2",[org,lou]);
  expect(await livrer()).toBe("echec");
  await expect(mesPlacesVisite(pool,a)).rejects.toThrow("Accès refusé");
  await expect(mesAvisVisite(pool,a)).rejects.toThrow("Accès refusé");
  expect(await actives()).toEqual([]);
  await pool.query("update socle.acces_visites set revoque_le=null where organization_id=$1 and compte_id=$2",[org,lou]);
  await pool.query("select socle.reprendre($1,$2,'09','T-REV')",[org,id]);
  expect(await livrer()).toBe("succes");
  const [visite] = await actives();
  const attente = await pool.connect();
  try {
    await attente.query("begin");
    const retenue = await attente.query(`select l.evenement_id from socle.livraisons l join socle.evenements e
      on e.organization_id=l.organization_id and e.id=l.evenement_id
      where l.organization_id=$1 and l.domaine='03' and e.type='visite.planifiee' for update of l`,[org]);
    expect(retenue.rowCount).toBe(1);
    const { rows: [place] } = await pool.query("select bailleur_id from socle.plages_visites where organization_id=$1 and id=$2",[org,a.creneauId]);
    session.compte = place.bailleur_id;
    const annuler = () => libererVisite(pool,a,visite.visite_id);
    await Promise.all([annuler(),annuler()]);
    session.compte = lou;
    expect(await mesAvisVisite(pool,a)).toEqual([{ ...un, message:"Votre visite est annulée." }]);
  } finally { await attente.query("rollback"); attente.release(); }
  await traiterVisites(pool,org);
  expect(await mesAvisVisite(pool,a)).toEqual([{ ...un, message:"Votre visite est annulée." }]);
  expect(await reponses()).toHaveLength(2);
  await pool.query("update socle.offres_location set etat='retenue' where organization_id=$1",[org]);
  await expect(demanderVisite(pool,{ ...seconde,demandeId:randomUUID() })).rejects.toThrow("indisponible");
  expect(await mesPlacesVisite(pool,a)).toEqual([]);
}

export async function verifierAccesVisite(pool: Pool) {
  const { org, a, lou, demande, actives } = await planning(pool);
  try {
    vi.stubEnv("NODE_ENV","production");
    await expect(organiserVisite(pool,demande)).rejects.toThrow("pas encore ouvertes");
  } finally { vi.unstubAllEnvs(); }
  expect(await actives()).toEqual([]);
  const autre = await exempleVisite(pool);
  session.compte = lou;
  await expect(mesAvisVisite(pool,autre.place)).rejects.toThrow("Accès refusé");
  await expect(demanderVisite(pool,{ ...demande,organisationId:autre.org })).rejects.toThrow("Accès refusé");
  await expect(pool.query("insert into socle.acces_visites(organization_id,offre_id,compte_id) values ($1,$2,$3)",
    [autre.org,a.offreId,lou])).rejects.toMatchObject({ code:"23503" });
  await organiserVisite(pool,demande);
  for (const table of ["socle.acces_visites","socle.intentions_visite"]) {
    const { rows } = await pool.query("select relrowsecurity from pg_class where oid=$1::regclass",[table]);
    expect(rows).toEqual([{ relrowsecurity:true }]);
    for (const role of ["anon","authenticated","service_role"]) {
      expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') droit",
        [role,table])).rows).toEqual([{ droit:false }]);
    }
  }
  const nom = "20261229172050_socle_acces_visites";
  await expect(pool.query(readFileSync(`supabase/retours-arriere/${nom}.retour.sql`,"utf8"))).rejects.toThrow("Corriger en avant");
  const sql = readFileSync(`supabase/migrations/${nom}.sql`,"utf8");
  await pool.query(sql);
  await pool.query(sql);
  expect(await actives()).toHaveLength(1);
  const { rows: [preuve] } = await pool.query(
    "select donnees from socle.evenements where organization_id=$1 and type='visite.demandee'", [org]);
  expect(Object.keys(preuve.donnees).sort()).toEqual(["candidat_id","creneau_id","demande_id","offre_id"]);
  expect(JSON.stringify(preuve)).not.toContain(lou);
}
