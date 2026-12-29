import { chromium } from "@playwright/test";
import { ecranDomaine } from "../../socle/navigateur";
import { randomUUID } from "node:crypto";
import { pieceFacture } from "../../socle/banc-factures";
import { deposerFacture } from "@/socle/factures-missions";
import { coffre, deposerPiece } from "@/socle/interventions/pieces";
import { terminerMission } from "@/socle/rapport-mission";
import { readFileSync } from "node:fs";
import type { Pool, PoolClient } from "pg";
import { describe, expect, test } from "vitest";
import { scenariosExclusion } from "./exclusion";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { consultationTest, entreprise, travaux } from "../../socle/banc-artisans";
import { mesDemandes } from "@/socle/interventions/acces";
import { missionTest } from "../../socle/banc-missions";
import type { AlertePiece } from "@/domaines/08-artisans/alertes-attestations";

describe("08-06 · Liste noire globale", scenariosExclusion);

async function piece(db: PoolClient | Pool, id: string, type: string, jours: number | null) {
  const { rows: [p] } = await db.query(
    `insert into public.artisan_pieces(artisan_id,type,storage_path,mime_type,taille_octets,empreinte,expire_le)
     values ($1::uuid,$2,'artisans/'||$1::text||'/'||gen_random_uuid(),'application/pdf',30,gen_random_uuid(),
       public.aujourdhui_paris()+$3::int) returning id`,[id,type,jours]);
  return p.id as string;
}

// Le changement de rôle et les arrêts restent dans la transaction annulée.
async function supervision(pool: Pool, action: (b: Awaited<ReturnType<typeof preparer>>) => Promise<void>) {
  const a = await entreprise(pool);
  const sa = (await entreprise(pool)).compte;
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("insert into public.memberships(account_id,role) values($1,'super_admin')",[sa]);
    await action(await preparer(db,a,sa));
  } finally { await db.query("rollback"); db.release(); }
}

async function preparer(db: PoolClient, a: Awaited<ReturnType<typeof entreprise>>, sa: string) {
  const id = a.artisanId;
  async function agir(compte: string, sql: string, params: unknown[] = [], aal = "aal2") {
    await db.query("savepoint tentative");
    try {
      await db.query(`select set_config('request.jwt.claims',
        json_build_object('sub',$1::text,'role','authenticated','aal',$2::text)::text,true)`,[compte,aal]);
      await db.query("set local role authenticated");
      const res = await db.query(sql,params);
      await db.query("reset role");
      return res.rows;
    } catch (e) {
      await db.query("rollback to tentative");
      throw e;
    } finally { await db.query("release tentative"); }
  }
  async function lire(compte = sa, aal = "aal2") {
    // Même sérialisation des dates que l’API Supabase.
    const lignes = await agir(compte,"select to_jsonb(r) alerte from public.alertes_attestations() r where artisan_id=$1",[id],aal);
    return lignes.map(r => r.alerte as AlertePiece);
  }
  const passage = (decalage: number) => db.query(
    "select socle.signaler_echeances_pieces(public.aujourdhui_paris()+$1::int)",[decalage]);
  const deposer = (nature: string) => agir(a.compte,
    `select public.deposer_ma_piece_artisan($1,$2,'application/pdf',30,$3,null,public.aujourdhui_paris()+365)`,
    [nature,"artisans/"+id+"/"+randomUUID()+".pdf",randomUUID()]);
  return { db,id,sa,agir,lire,passage,deposer,artisan:a.compte };
}

test.skipIf(!url)("supervision • une alerte à 60, 30, 7 et 0 jours, retrait de la file dès le renouvellement", () =>
  avecBase(pool => supervision(pool,async ({db,id,lire,passage,deposer}) => {
    await piece(db,id,"certification",null);
    const avant = await piece(db,id,"decennale",61);
    await passage(0);
    expect(await lire()).toEqual([]);
    const historique = async () => (await db.query(
      "select seuil from socle.alertes_attestations where piece_id=$1 order by seuil desc",[avant])).rows;
    const attendus: { seuil: number }[] = [];
    for (const seuil of [60,30,7,0]) {
      await passage(60-seuil);
      expect(await historique()).toEqual(attendus);
      await passage(61-seuil);
      await passage(61-seuil);
      attendus.push({ seuil });
      expect(await historique()).toEqual(attendus);
      expect(await lire()).toMatchObject([{ nature:"decennale",seuil }]);
    }
    await passage(62);
    expect(await historique()).toEqual(attendus);
    await deposer("decennale");
    expect(await lire()).toEqual([]);
    const rc = await piece(db,id,"rc_pro",30);
    await passage(0);
    expect(await lire()).toMatchObject([{ nature:"rc_pro",seuil:30 }]);
    await deposer("rc_pro");
    await passage(23);
    await passage(30);
    expect(await lire()).toEqual([]);
    expect((await db.query("select seuil from socle.alertes_attestations where piece_id=$1",[rc])).rows)
      .toEqual([{ seuil:30 }]);
  })));

test.skipIf(!url)("maintenance • arrêt des rappels, reprise quotidienne et manuelle, supervision avec second facteur uniquement", () =>
  avecBase(async pool => {
    const ici = await logement(pool), ailleurs = await logement(pool);
    await supervision(pool,async ({db,id,sa,agir,lire,artisan}) => {
      const choix = await piece(db,id,"rc_pro",6);
      const arret = (cle: string,arrete: boolean) => db.query(
        `insert into public.supervision_arrets(cle,arrete,motif,auteur) values($1,$2,'Essai de contrôle',$3)
         on conflict (cle) do update set arrete=excluded.arrete`,[cle,arrete,sa]);
      const passage = () => db.query("select public.maintenance_artisans_interne()");
      for (const cle of ["global","rappels"]) {
        await arret(cle,true);
        await passage();
        expect(await lire()).toEqual([]);
        await arret(cle,false);
      }
      await passage();
      expect(await lire()).toMatchObject([{ nature:"rc_pro",seuil:7 }]);
      await agir(sa,"select * from public.maintenance_artisans()");
      expect((await db.query("select seuil from socle.alertes_attestations where piece_id=$1",[choix])).rows)
        .toEqual([{ seuil:7 }]);
      expect(Object.keys((await lire())[0]).sort()).toEqual(["artisan_id","entreprise","expiration","nature","seuil"]);
      await expect(lire(sa,"aal1")).rejects.toThrow("Accès refusé");
      for (const compte of [artisan,ici.bailleur,ailleurs.bailleur]) await expect(lire(compte)).rejects.toThrow("Accès refusé");
      expect((await db.query(`select
        has_schema_privilege('authenticated','reseau_prive','usage') as ouverture,
        has_function_privilege('anon','public.alertes_attestations()','execute') as anonyme,
        has_function_privilege('anon','reseau_prive.alertes_attestations()','execute') as interne,
        has_function_privilege('authenticated','socle.signaler_echeances_pieces(date)','execute') as modification`))
        .rows[0]).toEqual({ouverture:false,anonyme:false,interne:false,modification:false});
      await expect(agir(sa,"select * from socle.alertes_attestations")).rejects.toMatchObject({code:"42501"});
      await expect(agir(sa,"select socle.signaler_echeances_pieces(current_date)")).rejects.toMatchObject({code:"42501"});
      expect((await db.query("select relrowsecurity from pg_class where oid='socle.alertes_attestations'::regclass"))
        .rows[0].relrowsecurity).toBe(true);
      await expect(db.query(readFileSync("supabase/retours-arriere/20261222144429_socle_alertes_attestations.retour.sql","utf8")))
        .rejects.toThrow("Retour refusé");
    });
  }));

test.skipIf(!url)("inscription • le super admin doit relire une décennale et une RC pro en cours au jour de Paris", () =>
  avecBase(pool => supervision(pool,async ({db,id,agir,sa,artisan,deposer}) => {
    // Forcer une date de session différente pour éprouver le jour de Paris.
    await db.query(`select set_config('TimeZone',case
      when (now() at time zone 'Pacific/Kiritimati')::date=public.aujourdhui_paris()
      then 'Etc/GMT+12' else 'Pacific/Kiritimati' end,true)`);
    expect((await db.query("select current_date<>public.aujourdhui_paris() as autre")).rows[0].autre).toBe(true);
    await db.query("update public.artisans set statut_plateforme='en_attente' where id=$1",[id]);
    const valider = (compte = sa,relu = true) => agir(compte,
      "select public.traiter_inscription_artisan_atomique($1,'validation',null,false,$2)",[id,relu]);
    await piece(db,id,"decennale",-1);
    await piece(db,id,"rc_pro",-1);
    await expect(valider()).rejects.toThrow(/décennale/);
    await deposer("decennale");
    await expect(valider()).rejects.toThrow(/responsabilité|RC pro/i);
    await piece(db,id,"rc_pro",0);
    await piece(db,id,"kbis",0);
    await piece(db,id,"urssaf",0);
    await db.query(`select public.consigner_siret_registre_artisan(id,siret,statut_plateforme)
      from public.artisans where id=$1`, [id]);
    await expect(valider(artisan)).rejects.toThrow();
    await expect(valider(sa,false)).rejects.toThrow();
    await valider();
    expect((await db.query("select statut_plateforme from public.artisans where id=$1",[id])).rows[0].statut_plateforme)
      .toBe("valide");
  })));

test.skipIf(!url)("affectation • nature, dernier jour inclus, renouvellement et mission en cours préservée", () =>
  avecBase(async pool => {
    const b = await consultationTest(pool);
    const a = await entreprise(pool);
    await piece(pool,a.artisanId,"decennale",-1);
    for (const nature of ["remplacement_equipement","clos_et_couvert","reseaux_encastres","gros_oeuvre"] as const) {
      await expect(b.demander(a.artisanId,{ ...travaux,nature })).rejects.toThrow("indisponible");
    }
    await piece(pool,a.artisanId,"decennale",0);
    expect(await b.demander(a.artisanId,{ ...travaux,nature:"gros_oeuvre" })).toBeTruthy();
    const autre = await consultationTest(pool);
    await piece(pool,a.artisanId,"rc_pro",-1);
    await pool.query("update public.artisan_pieces set retiree_le=now() where artisan_id=$1 and type='decennale'",[a.artisanId]);
    session.compte = autre.bailleur;
    expect(await autre.demander(a.artisanId)).toBeTruthy();
    const t = await missionTest(pool,undefined,{
      travaux: { ...travaux, nature: "gros_oeuvre" },
      preparer: id => piece(pool,id,"decennale",0),
    });
    await t.repondre({ accepte:true });
    await t.planifier();
    await t.commencer();
    await pool.query("update public.artisan_pieces set expire_le=public.aujourdhui_paris()-1 where artisan_id=$1",[t.a.artisanId]);
    await pool.query("select socle.signaler_echeances_pieces(public.aujourdhui_paris())");
    const suivant = await consultationTest(pool);
    await expect(suivant.demander(t.a.artisanId,{ ...travaux,nature:"gros_oeuvre" })).rejects.toThrow("indisponible");
    session.compte = t.a.compte;
    expect(await mesDemandes(pool)).toMatchObject([{ mission:t.mission.interventionId,nature:"gros_oeuvre" }]);
    // Maintenir seulement le contrat. Un métier retiré ou le compte d'un tiers
    // ne doit pas profiter de la continuité de la mission.
    await pool.query("delete from public.artisan_metiers where artisan_id=$1",[t.a.artisanId]);
    expect(await mesDemandes(pool)).toEqual([]);
    await expect(t.finir()).rejects.toThrow("Accès refusé");
    await pool.query("insert into public.artisan_metiers(artisan_id,metier) values($1,'plomberie')",[t.a.artisanId]);
    session.compte = t.autre.compte;
    await expect(t.finir()).rejects.toThrow("Accès refusé");
    session.compte = t.a.compte;
    await t.finir();
    expect((await t.b.missions()).length).toBe(1);
  }));

test.skipIf(!url)("supervision mobile • lien vers la bonne fiche, date lisible puis disparition après renouvellement", () =>
  avecBase(pool => supervision(pool,async ({db,id,lire,passage,deposer}) => {
    await piece(db,id,"rc_pro",7);
    await passage(0);
    const afficher = await ecranDomaine("08-artisans","banc-attestations.tsx","/admin/artisans");
    const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
    try {
      const page = await navigateur.newPage();
      await page.exposeFunction("lireAlertes",() => lire());
      await afficher(page);
      await page.getByText("Alerte à 7 jours").waitFor();
      expect(await page.getByRole("link",{name:"Plomberie de test"}).getAttribute("href")).toBe("/admin/clients/artisans/"+id);
      await page.getByText(/Responsabilité civile professionnelle · échéance du \d{2}\/\d{2}\/\d{4}/).waitFor();
      async function verifierLargeurs() {
        for (const width of [390,768,1366]) {
          await page.setViewportSize({width,height:844});
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
      }
      await verifierLargeurs();
      await deposer("rc_pro");
      await page.reload();
      await page.getByText("Aucune échéance signalée.").waitFor();
      expect(await page.getByRole("link").count()).toBe(0);
      await verifierLargeurs();
    } finally { await navigateur.close(); }
  })));

test.skipIf(!url)("mission terminée • l’expiration laisse facturer et rejouer sans rouvrir ni remplacer le constat", () =>
  avecBase(async pool => {
    const t = await missionTest(pool,undefined,{
      travaux: { ...travaux, nature: "gros_oeuvre" },
      preparer: id => piece(pool,id,"decennale",0),
    });
    await t.repondre({ accepte:true });
    await t.planifier();
    const debut = await t.commencer();
    const fichier = new File([new Uint8Array(t.b.piece.contenu)],"preuve.png");
    const cle = randomUUID();
    const photo = (id: string) => deposerPiece(pool,{type:"apres",mission:t.mission},id,fichier);
    const photoId = await photo(cle);
    const piecesMission = coffre(t.b.org).justificatifs;
    const finir = (travaux=t.rapport.travaux) => terminerMission(pool,t.mission,
      { ...t.rapport,travaux,photoId },piecesMission.photo);
    const fin = await finir();
    await pool.query("update public.artisan_pieces set expire_le=public.aujourdhui_paris()-1 where artisan_id=$1",[t.a.artisanId]);
    expect(await t.commencer()).toEqual(debut);
    await expect(t.commencer(randomUUID())).rejects.toThrow("indisponible");
    expect(await finir()).toEqual(fin);
    await expect(finir("Nouveau chantier")).rejects.toThrow("différent");
    expect(await photo(cle)).toBe(photoId);
    await expect(photo(randomUUID())).rejects.toThrow("terminée");
    const { pieces, documentId } = pieceFacture(t.mission,t.a.compte,piecesMission.photo);
    const deposer = () => deposerFacture(pool,t.mission,documentId,pieces);
    expect(await deposer()).toBe(await deposer());
    const faits = await pool.query(`select type from socle.evenements where organization_id=$1 and
      type in ('intervention.demarree','compte_rendu.a_reexaminer') order by type`,[t.b.org]);
    expect(faits.rows).toEqual([{type:"compte_rendu.a_reexaminer"},{type:"intervention.demarree"}]);
  }));
