import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool, PoolClient } from "pg";
import { expect } from "vitest";
import { enregistrerEncaissement } from "@/socle/encaissements";
import { livrerLivre, traiterLivre } from "@/socle/livraison-livre";
import { traiterLoyers } from "@/socle/traitement-loyer";
import { assemblerControles, type LigneLivre } from "@/socle/controle-livre";
import { preparer } from "../domaines/01-location/banc-signature";
import { bancRestitution } from "../domaines/01-location/banc-reglement";
import { logement, session } from "./banc-intervention";
import { factureTest } from "./banc-factures";

const nom = "20261228175510_socle_livre_fiscal";
const migration = readFileSync(`supabase/migrations/${nom}.sql`, "utf8");
const retour = readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8");

async function connecter(db: PoolClient, compte: string) {
  await db.query(`select set_config('request.jwt.claim.sub',$1,true),
    set_config('request.jwt.claims',json_build_object('sub',$1::text,'role','authenticated')::text,true)`, [compte]);
  await db.query("set local role authenticated");
}

export async function verifierRecetteLivre(pool: Pool) {
  const b = await logement(pool);
  const { organisationId: org, bailId } = b;
  session.compte = b.bailleur;
  const commande = { organisationId: org, bailId, cle: randomUUID(), mode: "virement" as const,
    datePaiement: "2024-01-05", montantCentimes: 30001 };
  const saisir = () => enregistrerEncaissement(pool, commande);
  const [un, deux] = await Promise.all([saisir(), saisir()]);
  expect(un).toEqual(deux);
  const { rows: [e] } = await pool.query("select id from public.ecritures where organization_id=$1 and encaissement_id=$2 and categorie='loyer'",
    [org, un.encaissementId]);
  const livraison = () => livrerLivre(pool, org, "loyer.recu");
  const liens = () => pool.query("select ecriture_id from public.fiscal_loyers_rapproches where organization_id=$1", [org]);
  const journal = async () => (await pool.query(`select etat,ticket from socle.journal
    where organization_id=$1 and evenement_id=$2 and domaine='05' order by numero`, [org,un.evenementId])).rows;
  expect(await livrerLivre(pool, randomUUID(), "loyer.recu")).toBe("vide");

  // Provoquer une collision de sortie après l'insertion du lien. Seul cet obstacle
  // fictif est retiré avant la reprise. La livraison et ses traces sont conservées.
  const panne = randomUUID();
  await pool.query(`insert into socle.evenements(id,organization_id,type,emetteur,cle,donnees)
    values ($1,$2,'ecriture.creee','05',$3,$4)`, [panne,org,e.id,{ ecriture_id: randomUUID() }]);
  expect(await livraison()).toBe("echec");
  expect((await liens()).rowCount).toBe(0);
  expect(await livraison()).toBe("vide");
  expect(await journal()).toEqual([{ etat: "attente", ticket: null }, { etat: "echec", ticket: null }]);
  await pool.query("delete from socle.evenements where organization_id=$1 and id=$2", [org,panne]);
  await expect(pool.query("select socle.reprendre($1,$2,'05','')", [org,un.evenementId])).rejects.toThrow();
  await pool.query("select socle.reprendre($1,$2,'05','controle-05')", [org,un.evenementId]);
  expect((await Promise.all([livraison(), livraison()])).sort()).toEqual(["succes","vide"]);
  await traiterLivre(pool,org);
  expect((await liens()).rows).toEqual([{ ecriture_id: e.id }]);
  expect((await journal()).slice(2)).toEqual([{ etat: "reprise", ticket: "controle-05" }, { etat: "succes", ticket: null }]);
  const { rows } = await pool.query(`select e.donnees,e.cle,l.domaine from socle.evenements e join socle.livraisons l
    on l.organization_id=e.organization_id and l.evenement_id=e.id where e.organization_id=$1 and type='ecriture.creee'`, [org]);
  expect(rows).toEqual([{ donnees: { ecriture_id: e.id }, cle: e.id, domaine: "06" }]);

  const autre = await logement(pool);
  const db = await pool.connect();
  try {
    for (const compte of [b.bailleur, b.locataire, autre.bailleur]) {
      await db.query("begin");
      await connecter(db,compte);
      const li = await db.query("select * from public.fiscal_loyers_rapproches where organization_id=$1", [org]);
      expect(li.rowCount).toBe(compte === b.bailleur ? 1 : 0);
      const vue = await db.query<LigneLivre>("select * from public.fiscal_controles_livre where organization_id=$1", [org]);
      expect(vue.rowCount).toBe(li.rowCount);
      if (compte === b.bailleur) {
        expect(assemblerControles(org,vue.rows).exercices).toEqual([{ annee:2024, lotId:b.lotId,
          journalCentimes:30001, repartiCentimes:30001, ecartCentimes:0, anomalies:[] }]);
        expect(() => assemblerControles(autre.organisationId,vue.rows)).toThrow("Accès refusé.");
      }
      await expect(db.query("delete from public.fiscal_loyers_rapproches where organization_id=$1", [org]))
        .rejects.toMatchObject({ code:"42501" });
      await db.query("rollback");
    }
  } finally { await db.query("rollback"); db.release(); }
}

export async function verifierAncienFormulaire(pool: Pool) {
  const { organisationId: org, bailId, bailleur } = await logement(pool);
  const cle = randomUUID();
  const db = await pool.connect();
  try {
    await db.query("begin");
    await connecter(db,bailleur);
    const saisir = () => db.query(`insert into public.encaissements(organization_id,bail_id,montant,cle_envoi,date_paiement,mode)
      values($1,$2,300.01,$3,'2024-01-05','virement')`, [org,bailId,cle]);
    await saisir();
    await db.query("savepoint doublon");
    await expect(saisir()).rejects.toMatchObject({ code:"23505" });
    await db.query("rollback to doublon");
    await db.query("commit");
  } finally { await db.query("rollback"); db.release(); }

  const bilan = async () => (await pool.query(`select
    (select count(*)::int from public.quittances where organization_id=$1) recus,
    (select count(*)::int from public.ecritures where organization_id=$1 and categorie='loyer') lignes,
    (select count(*)::int from public.fiscal_loyers_rapproches where organization_id=$1) liens,
    (select count(*)::int from socle.evenements where organization_id=$1 and type='ecriture.creee') faits,
    (select etat from socle.livraisons where organization_id=$1 and domaine='05') etat`, [org])).rows[0];
  const attendu = { recus:1, lignes:1, liens:1, faits:1, etat:"succes" };
  expect(await bilan()).toEqual(attendu);
  const remettreUneFois = async () => { throw new Error("Seconde remise interdite"); };
  expect(await traiterLoyers(pool,org,{ remettreUneFois })).toBe("succes");
  expect(await bilan()).toEqual(attendu);
  session.compte = bailleur;
  await expect(enregistrerEncaissement(pool, { organisationId:org, bailId, cle, mode:"virement",
    datePaiement:"2024-01-05", montantCentimes:30001 })).rejects.toThrow("historique");
}

export async function verifierPiecesLivre(pool: Pool) {
  const b = await preparer(pool);
  await (await b.invitation(b.proprietaire)).signer();
  await (await b.invitation(b.locataire)).signer();
  const f = await factureTest(pool);
  const v = f.version();
  await v.deposer();
  session.compte = f.b.bailleur;
  const { factureId,revision,centimes } = await v.examiner();
  await v.traiter({ factureId,revision,centimes,valider:true,confirme:true });
  const r = await bancRestitution(pool,false);
  await r.terminer();
  await r.livrer();
  session.compte = r.b.bailleur;
  const restitution = await r.etablir();
  await r.verser(r.attestation(restitution));

  for (const [org,type,piece,dossier] of [
    [b.cible.organisationId,"bail.signe",b.cible.bailId,b.lot],
    [f.mission.organisationId,"facture.validee",factureId,f.mission.interventionId],
    [r.cible.organisationId,"depot.restitue",restitution,r.cible.bailId],
  ]) {
    const lire = async () => (await pool.query(`select p.piece_id,p.dossier_id,l.etat from socle.pieces_livre p
      join socle.livraisons l using(organization_id,evenement_id)
      where p.organization_id=$1 and p.type=$2 and l.domaine='05'`,[org,type])).rows;
    const attendu = [{ piece_id:piece,dossier_id:dossier,etat:"succes" }];
    expect(await lire()).toEqual(attendu);
    await traiterLivre(pool,org);
    expect(await lire()).toEqual(attendu);
    expect((await pool.query("select 1 from socle.evenements where organization_id=$1 and type='ecriture.creee'",[org])).rowCount).toBe(0);
  }
  // Même paire d'identifiants, mais organisation différente. Le contrat seul ne suffit pas.
  const org = b.cible.organisationId;
  await pool.query("select socle.emettre($1,'facture.validee',$2,$3)",
    [org, factureId, { facture_id:factureId, intervention_id:f.mission.interventionId }]);
  expect(await livrerLivre(pool,org,"facture.validee")).toBe("echec");
}

export async function verifierSchemaLivre(pool: Pool) {
  const b = await logement(pool);
  session.compte = b.bailleur;
  const versement = await enregistrerEncaissement(pool,{ organisationId:b.organisationId,bailId:b.bailId,
    cle:randomUUID(),montantCentimes:20001,datePaiement:"2024-01-05",mode:"cheque" });
  // Un versement annulé après la commande conserve sa source et la ligne initiale.
  const origine = await pool.query("select id from public.ecritures where organization_id=$1 and encaissement_id=$2",
    [b.organisationId,versement.encaissementId]);
  await pool.query("select public.supprimer_encaissement($1,$2)",[versement.encaissementId,"Erreur de saisie"]);
  await traiterLivre(pool,b.organisationId);
  expect((await pool.query("select ecriture_id as id from public.fiscal_loyers_rapproches where organization_id=$1",
    [b.organisationId])).rows).toEqual(origine.rows);
  const lignes = await pool.query<LigneLivre>("select * from public.fiscal_controles_livre where organization_id=$1",
    [b.organisationId]);
  expect(lignes.rowCount).toBe(2);
  const controle = assemblerControles(b.organisationId,lignes.rows);
  expect(controle.exercices.map(x => x.journalCentimes)).toEqual([20001,-20001]);
  expect(controle.exercices.every(x => x.ecartCentimes === 0)).toBe(true);
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("lock table public.encaissements in share row exclusive mode");
    await db.query("savepoint protections");
    await expect(db.query(retour)).rejects.toThrow("Corriger en avant");
    await db.query("rollback to protections");
    // Simuler le retour à vide dans la seule transaction annulée du banc jetable.
    await db.query("truncate public.fiscal_loyers_rapproches, socle.pieces_livre, socle.sources_livre");
    await db.query(retour);
    await db.query(retour);
    expect((await db.query("select to_regclass('socle.sources_livre') id")).rows[0].id).toBeNull();
    await db.query(migration);
    await db.query(migration);
    for (const role of ["anon","authenticated","service_role"]) {
      for (const table of ["socle.sources_livre","socle.pieces_livre","public.fiscal_loyers_rapproches"]) {
        const { rows: [droits] } = await db.query(`select relrowsecurity as rls,
          has_table_privilege($1,oid,'SELECT') as lire, has_table_privilege($1,oid,'INSERT,UPDATE,DELETE,TRUNCATE') as ecrire
          from pg_class where oid=$2::regclass`,[role,table]);
        expect(droits).toEqual({ rls:true, lire:role === "authenticated" && table.startsWith("public."), ecrire:false });
      }
      expect((await db.query("select has_schema_privilege($1,'socle','USAGE') ok",[role])).rows[0].ok).toBe(false);
    }
  } finally { await db.query("rollback"); db.release(); }
}
