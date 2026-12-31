import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, vi } from "vitest";
import { transmettreFicheLocation, type FicheLocation } from "@/socle/fiche-location";
import { livrerOffre, traiterOffres } from "@/socle/livraison-offres";
import { preparer } from "../domaines/01-location/banc-signature";
import { logement, session } from "./banc-intervention";

async function vacance(pool: Pool, organisationId: string, lotId: string) {
  const id = randomUUID();
  const { rows: [fait] } = await pool.query("select socle.emettre($1,'lot.vacant',$2,$3) id",
    [organisationId,id,{ lot_id: lotId }]);
  const cible = { organisationId, lotId, evenementVacanceId: fait.id as string };
  const enregistrer = () => pool.query(`insert into socle.cycles_occupation
    (organization_id,lot_id,id,revision,vacant_le,evenement_id)
    values ($1,$2,$3,1,public.aujourdhui_paris(),$4)`, [organisationId,lotId,id,fait.id]);
  const offres = async () => (await pool.query(`select etat,revision_source,version,annonce,controles,
    cloture_le is not null as terminee from socle.offres_location where organization_id=$1`, [organisationId])).rows;
  return { id, cible, enregistrer, offres };
}

export async function verifierCycleOffre(pool: Pool) {
  const b = await preparer(pool);
  const { organisationId: org, bailId } = b.cible;
  const v = await vacance(pool, org, b.lot);
  const evenement = v.cible.evenementVacanceId;
  expect(await livrerOffre(pool, org, "lot.vacant", evenement)).toBe("echec");
  expect(await v.offres()).toEqual([]);
  await v.enregistrer();
  await pool.query("select socle.reprendre($1,$2,'03','T-03')", [org, evenement]);
  await Promise.all([traiterOffres(pool,org), traiterOffres(pool,org)]);
  const offre = { etat: "brouillon", revision_source: null, version: "1", annonce: null, controles: null, terminee: false };
  expect(await v.offres()).toEqual([offre]);
  expect((await pool.query(`select etat from socle.journal where organization_id=$1 and evenement_id=$2
     and domaine='03' order by numero`, [org, evenement])).rows.map(r => r.etat))
    .toEqual(["attente","echec","reprise","succes"]);

  await (await b.invitation(b.proprietaire)).signer();
  await (await b.invitation(b.locataire)).signer();
  expect(await v.offres()).toEqual([offre]);
  const etat = async () => (await pool.query(`select l.etat from socle.livraisons l join socle.evenements e
    on l.organization_id=e.organization_id and l.evenement_id=e.id where l.organization_id=$1 and l.domaine='03'
    and e.type='bail.signe'`,[org])).rows;
  expect(await etat()).toEqual([{ etat: "attente" }]);
  await pool.query("update socle.cycles_occupation set bail_suivant_id=$3 where organization_id=$1 and id=$2",
    [org,v.id,bailId]);
  await traiterOffres(pool,org);
  await traiterOffres(pool,org);
  expect(await etat()).toEqual([{ etat: "succes" }]);
  expect(await v.offres()).toEqual([{ ...offre, etat: "cloturee", version: "2", terminee: true }]);
}

export async function exemplesFiche(pool: Pool, cible: { organisationId:string; lotId:string; evenementVacanceId:string }) {
  const { rows: [dates] } = await pool.query(`select public.aujourdhui_paris()::text as jour,
    (public.aujourdhui_paris()+1)::text as bail,(public.aujourdhui_paris()+365)::text as fin`);
  const autorise = randomUUID(), prive = randomUUID();
  function fiche(revision: number, surface: string | null = "40"): FicheLocation {
    const p = { ...cible, revision };
    const f = { ...p, dateSource: dates.jour, commune: "Lyon", arrondissement: 3, meuble: false,
      pieces: 2, surfaceHabitableM2: surface, adresse: "rue secrète" };
    return {
      fiche: f, dateBail: dates.bail,
      diagnostic: { ...p, territoire: "metropole", rapport: "verifie", classe: "C", climat: "B",
        realiseLe: dates.jour, valableJusquAu: dates.fin },
      conditions: { ...p, dateBail: dates.bail, classe: "C", baseCentimes: 76000, complementCentimes: 0,
        complementQualifie: null, relocation: "sans_plafond", gel: "non_applicable",
        reference: { sourceOfficielle: "Référence fictive", verifiee: true, debut: dates.jour,
          fin: dates.fin, majoreCentimesM2: 2000 } },
      mentions: { ...p, chargesCentimes: 6000, reglement: "provisions", depotCentimes: 76000,
        etatDesLieuxCentimesTTC: 0, depensesMinCentimes: 91000, depensesMaxCentimes: 120000,
        anneesPrix: [2024], risques: true },
      photos: [{ ...p, documentId: autorise, autorisee: true }, { ...p, documentId: prive, autorisee: false }],
    };
  }
  return { fiche, autorise, prive };
}

export async function verifierFicheOffre(pool: Pool) {
  const b = await logement(pool);
  const autre = await logement(pool);
  const v = await vacance(pool,b.organisationId,b.lotId);
  await v.enregistrer();
  const { fiche, autorise, prive } = await exemplesFiche(pool,v.cible);
  const lire = vi.fn(async () => fiche(2));
  const publier = () => transmettreFicheLocation(pool, v.cible, lire);
  for (const compte of [autre.bailleur, b.locataire]) {
    session.compte = compte;
    await expect(publier()).rejects.toThrow("Accès refusé");
  }
  expect(lire).not.toHaveBeenCalled();
  session.compte = b.bailleur;
  const copie = fiche(2);
  await expect(transmettreFicheLocation(pool,v.cible,async () => ({ ...copie,
    conditions: { ...copie.conditions, organisationId: autre.organisationId } }))).rejects.toThrow("incohérente");
  const [un, deux] = await Promise.all([publier(), publier()]);
  expect(un).toBe(deux);
  const preuve = await pool.query(`select f.contenu, e.donnees, f.id from socle.fiches_location f
    join socle.evenements e on (e.organization_id,e.id)=(f.organization_id,f.evenement_id)
    where f.organization_id=$1`, [b.organisationId]);
  expect(preuve.rows).toHaveLength(1);
  expect(preuve.rows[0].donnees).toEqual({ fiche_id: preuve.rows[0].id, lot_id: b.lotId });
  expect(JSON.stringify(preuve.rows)).not.toContain("rue secrète");
  expect(JSON.stringify(preuve.rows)).not.toContain(prive);
  const offres = await v.offres();
  expect(offres).toHaveLength(1);
  expect(offres[0]).toMatchObject({ etat: "brouillon", revision_source: "2", version: "2",
    annonce: { totalCentimes: 82000, photos: [autorise] }, controles: { blocages: [] } });
  await expect(transmettreFicheLocation(pool, v.cible, async () => fiche(2,"42"))).rejects.toThrow("contradictoire");
  await transmettreFicheLocation(pool, v.cible, async () => fiche(1,"39"));
  expect(await v.offres()).toEqual(offres);
  await pool.query("update socle.offres_location set etat='ouverte' where organization_id=$1", [b.organisationId]);
  await transmettreFicheLocation(pool, v.cible, async () => fiche(3,null));
  const [courante] = await v.offres();
  expect(courante).toMatchObject({ etat: "suspendue", revision_source: "3", version: "3", annonce: null });
  expect(courante.controles.blocages.join(" ")).toMatch(/surface/);
}

export async function verifierSchemaOffre(pool: Pool) {
  for (const table of ["socle.fiches_location","socle.offres_location"]) {
    const { rows } = await pool.query("select relrowsecurity from pg_class where oid=$1::regclass", [table]);
    expect(rows).toEqual([{ relrowsecurity: true }]);
    for (const role of ["anon","authenticated","service_role"]) {
      const droits = await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') as acces", [role,table]);
      expect(droits.rows).toEqual([{ acces: false }]);
    }
  }
  const b = await logement(pool), autre = await logement(pool);
  const v = await vacance(pool,b.organisationId,b.lotId);
  await v.enregistrer();
  await expect(pool.query("insert into socle.offres_location(organization_id,lot_id,evenement_vacance_id) values ($1,$2,$3)",
    [autre.organisationId,autre.lotId,v.cible.evenementVacanceId])).rejects.toMatchObject({ code: "23503" });
  await traiterOffres(pool,b.organisationId);
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261229152136_socle_projection_offres.retour.sql", "utf8")))
    .rejects.toThrow("Corriger en avant");
  expect(await v.offres()).toHaveLength(1);
}
