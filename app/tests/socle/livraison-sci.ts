import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect } from "vitest";
import { enregistrerEncaissement } from "@/socle/encaissements";
import { livrerLivre } from "@/socle/livraison-livre";
import { assemblerSci } from "@/socle/controle-sci";
import { preparer } from "../domaines/01-location/banc-signature";
import { logement, session } from "./banc-intervention";

const nom = "20261228235347_socle_livraison_sci";
const migration = readFileSync(`supabase/migrations/${nom}.sql`, "utf8");
const retour = readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8");

async function loyer(pool: Pool) {
  const b = await logement(pool);
  session.compte = b.bailleur;
  const { organisationId, bailId } = b;
  const paiement = await enregistrerEncaissement(pool, { organisationId, bailId, cle: randomUUID(),
    montantCentimes: 30001, datePaiement: "2024-01-05", mode: "virement" });
  const { rows: [e] } = await pool.query(`select id from public.ecritures
    where organization_id=$1 and encaissement_id=$2 and categorie='loyer'`, [organisationId, paiement.encaissementId]);
  return { ...b, ecritureId: e.id };
}

export async function verifierBailSci(pool: Pool) {
  const b = await preparer(pool);
  const { organisationId, bailId } = b.cible;
  const preuves = async () => (await pool.query(`select type,piece_id,lot_id,l.etat,l.tentatives
    from public.sci_references join socle.livraisons l using(organization_id,evenement_id)
    where organization_id=$1 and l.domaine='06'`, [organisationId])).rows;
  await (await b.invitation(b.proprietaire)).signer();
  expect(await preuves()).toEqual([]);
  await (await b.invitation(b.locataire)).signer();
  const attendu = [{ type: "bail.signe", piece_id: bailId, lot_id: b.lot, etat: "succes", tentatives: 1 }];
  expect(await preuves()).toEqual(attendu);
  const emettre = (org: string) => pool.query("select socle.emettre($1,'bail.signe',$2,$3) id",
    [org,bailId,{ bail_id: bailId, lot_id: b.lot }]);
  await emettre(organisationId);
  expect(await preuves()).toEqual(attendu);
  expect((await pool.query("select 1 from public.fiscal_loyers_rapproches where organization_id=$1", [organisationId])).rowCount).toBe(0);
  const autre = (await logement(pool)).organisationId;
  const { rows: [sansPreuve] } = await emettre(autre);
  await pool.query("select socle.livrer_sci($1,$2)", [autre, sansPreuve.id]);
  expect((await pool.query("select etat from socle.livraisons where organization_id=$1 and domaine='06'", [autre])).rows)
    .toEqual([{ etat: "echec" }]);
}

export async function verifierRepriseSci(pool: Pool) {
  const { organisationId: org, ecritureId, lotId } = await loyer(pool);
  const autre = (await logement(pool)).organisationId;
  const emettre = async (id: string) => (await pool.query("select socle.emettre($1,'ecriture.creee',$2,$3) id",
    [id,ecritureId,{ ecriture_id: ecritureId }])).rows[0].id;
  // Simuler une interruption du circuit avant la constitution de la preuve par 05.
  const fait = await emettre(org);
  const journal = async () => (await pool.query(`select etat,ticket from socle.journal where
    organization_id=$1 and evenement_id=$2 and domaine='06' order by numero`, [org, fait])).rows;
  const debut = [{ etat: "attente", ticket: null }, { etat: "echec", ticket: null }];
  expect(await journal()).toEqual(debut);
  expect(await livrerLivre(pool, org, "loyer.recu")).toBe("succes");
  expect(await emettre(org)).toBe(fait);
  expect(await journal()).toEqual(debut);
  const reprise = (id: string, ticket: string) => pool.query("select socle.reprendre($1,$2,'06',$3)", [id, fait, ticket]);
  await expect(reprise(autre, "T-06")).rejects.toThrow("Aucun échec");
  await expect(reprise(org, "")).rejects.toThrow();
  const succes = await Promise.allSettled([reprise(org,"T-06"),reprise(org,"T-06")]);
  expect(succes.map(r => r.status).sort()).toEqual(["fulfilled","rejected"]);
  expect(await journal()).toEqual([...debut, { etat: "reprise", ticket: "T-06" }, { etat: "succes", ticket: null }]);
  await emettre(autre);
  expect((await pool.query("select etat from socle.livraisons where organization_id=$1 and domaine='06'", [autre])).rows)
    .toEqual([{ etat: "echec" }]);
  const liens = await pool.query("select organization_id,evenement_id,lot_id from public.sci_references where piece_id=$1", [ecritureId]);
  expect(liens.rows).toEqual([{ organization_id:org, evenement_id:fait, lot_id:lotId }]);
}

export async function verifierLectureSci(pool: Pool) {
  const b = await loyer(pool);
  const autre = await logement(pool);
  const org = b.organisationId;
  const supervision = autre.locataire;
  await pool.query("insert into public.memberships(account_id,role) values($1,'super_admin')", [supervision]);
  await pool.query("update public.persons set qualite='SCI familiale' where organization_id=$1 and account_id=$2", [org,b.bailleur]);
  expect(await livrerLivre(pool, org, "loyer.recu")).toBe("succes");
  const db = await pool.connect();
  try {
    for (const compte of [b.bailleur,b.locataire,autre.bailleur,supervision]) {
      await db.query("begin");
      await db.query(`select set_config('request.jwt.claim.sub',$1,true),
        set_config('request.jwt.claims',json_build_object('sub',$1::text,'role','authenticated','aal','aal2')::text,true)`, [compte]);
      await db.query("set local role authenticated");
      if (compte === supervision) expect((await db.query("select public.is_super_admin() ok")).rows[0].ok).toBe(true);
      const refs = await db.query("select * from public.sci_references where organization_id=$1", [org]);
      expect(refs.rowCount).toBe(compte === b.bailleur ? 1 : 0);
      if (compte === b.bailleur) {
        const lignes = await db.query("select * from public.fiscal_controles_livre where organization_id=$1", [org]);
        // PostgREST sérialise les dates sans heure. Le pilote pg seul fabrique des Date.
        const detentions = await db.query(`select d.id,d.organization_id,d.lot_id,d.person_id,d.quote_part,
          d.date_debut::text,d.date_fin::text,to_jsonb(p) person from public.detentions d join public.persons p
          on (p.id,p.organization_id)=(d.person_id,d.organization_id) where d.organization_id=$1`, [org]);
        expect(assemblerSci(org, refs.rows, lignes.rows, detentions.rows, [])).toMatchObject({
          totaux: [{ nom:"Test", debut:"2024-01-01", soldeCentimes:30001 }], aVerifier:[],
        });
      }
      await expect(db.query("delete from public.sci_references where organization_id=$1", [org]))
        .rejects.toMatchObject({ code:"42501" });
      await db.query("rollback");
    }
  } finally { await db.query("rollback"); db.release(); }
}

export async function verifierSchemaSci(pool: Pool) {
  const { organisationId: org, ecritureId } = await loyer(pool);
  expect(await livrerLivre(pool, org, "loyer.recu")).toBe("succes");
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("savepoint protection");
    await expect(db.query(retour)).rejects.toThrow("Corriger en avant");
    await db.query("rollback to protection");
    // Simuler une base à la veille du raccordement, seulement dans la transaction annulée.
    await db.query("truncate public.sci_references");
    await db.query(retour);
    await db.query(retour);
    await db.query("update socle.livraisons set etat='attente',tentatives=0 where organization_id=$1 and domaine='06'", [org]);
    await db.query(migration);
    await db.query(migration);
    const { rows } = await db.query(`select piece_id,etat,tentatives from public.sci_references
      join socle.livraisons using(organization_id,evenement_id) where organization_id=$1 and domaine='06'`, [org]);
    expect(rows).toEqual([{ piece_id: ecritureId, etat:"succes", tentatives:1 }]);
    for (const role of ["anon","authenticated","service_role"]) {
      const droits = await db.query(`select relrowsecurity as rls,has_table_privilege($1,oid,'SELECT') as lire,
        has_table_privilege($1,oid,'INSERT,UPDATE,DELETE,TRUNCATE') as ecrire,
        has_function_privilege($1,'socle.livrer_sci(uuid,uuid)','EXECUTE') as livrer,
        has_function_privilege($1,'socle.transmettre_sci()','EXECUTE') as transmettre
        from pg_class where oid='public.sci_references'::regclass`, [role]);
      expect(droits.rows).toEqual([{ rls:true, lire:role === "authenticated", ecrire:false, livrer:false, transmettre:false }]);
    }
  } finally { await db.query("rollback"); db.release(); }
}
