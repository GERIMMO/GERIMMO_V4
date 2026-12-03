/**
 * Audit Codex du 02/12/2026 (LA-01), « corrige tout » du dirigeant (03/12/2026) — migration 20261203110000 : les trois
 * textes écrits en base qui disaient la lettre recommandée comme seul mode de congé, ou une liste de motifs tronquée.
 *
 *  · `mon_conge_locataire`, seconde annonce : « Votre demande est déjà transmise — votre gestionnaire la confirmera à
 *    réception de votre lettre recommandée » → « Votre départ est déjà annoncé — votre gestionnaire confirmera la date de
 *    fin de bail à réception de votre congé » (l'application remplace « votre gestionnaire » hors agence) ;
 *  · `mon_conge_locataire`, titre de l'alerte : « … — lettre recommandée à venir » → « … — congé à recevoir » ;
 *  · `enregistrer_conge`, préavis réduit sans pièce : « … un justificatif est obligatoire (mutation, santé, perte
 *    d'emploi, RSA/AAH…) » → « … le justificatif du motif de préavis réduit est obligatoire ».
 *
 * L'article 15 I de la loi du 6 juillet 1989 (lu sur Légifrance le 03/12/2026) admet trois modes de congé et six cas de
 * préavis réduit. Le dernier bloc joue, dans la transaction du test, le rejeu, le retour, le rejeu du retour puis la
 * migration : le fichier tourne en série (FICHIERS_EN_SERIE de vitest.config.ts).
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

const NOM = "20261203110000_textes_conge_modes_et_motifs";
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

const ANCIENS = [
  "Votre demande est déjà transmise — votre gestionnaire la confirmera à réception de votre lettre recommandée",
  "Intention de congé du locataire — lettre recommandée à venir",
  "Préavis réduit à 1 mois hors zone tendue : un justificatif est obligatoire (mutation, santé, perte d''emploi, RSA/AAH…)",
];
const NOUVEAUX = [
  "Votre départ est déjà annoncé — votre gestionnaire confirmera la date de fin de bail à réception de votre congé",
  "Intention de congé du locataire — congé à recevoir",
  "Préavis réduit à 1 mois hors zone tendue : le justificatif du motif de préavis réduit est obligatoire",
];
const DEFINITIONS = `select pg_get_functiondef('public.mon_conge_locataire(uuid,text)'::regprocedure)
  || pg_get_functiondef('public.enregistrer_conge(uuid,public.conge_par,date,smallint,text,uuid,numeric,text)'::regprocedure) d`;

describe.skipIf(!url)("textes du congé écrits en base : trois modes, aucune liste tronquée (avec base)", () => {
  let db: Client, org: string, proprietaire: string, compteLocataire: string, bail: string;

  async function agir(id: string) {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
  }
  async function compte() {
    const id = randomUUID();
    await db.query(`insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
      values($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2,'x',now(),'{}','{}',now(),now())`, [id, `${id}@test.local`]);
    return id;
  }
  async function refus(sql: string, valeurs: unknown[]) {
    await db.query("savepoint essai");
    try {
      await db.query(sql, valeurs);
      return null;
    } catch (e) {
      return (e as Error).message;
    } finally {
      await db.query("rollback to savepoint essai");
    }
  }
  const textes = async () => {
    await db.query("reset role");
    const d = (await db.query<{ d: string }>(DEFINITIONS)).rows[0].d;
    return { anciens: ANCIENS.map((t) => d.split(t).length - 1), nouveaux: NOUVEAUX.map((t) => d.split(t).length - 1) };
  };

  beforeAll(async () => { db = new Client({ connectionString: url }); await db.connect(); });
  beforeEach(async () => {
    await db.query("begin"); await db.query("reset role");
    proprietaire = await compte();
    compteLocataire = await compte();
    org = (await db.query("insert into organizations(name,type,status,essai_fin) values('TEST textes du congé','proprietaire_direct','essai',public.aujourdhui_paris()+30) returning id")).rows[0].id;
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$2,'locataire')", [proprietaire, org, compteLocataire]);
    const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'TEST Bien','appartement','1 rue fictive','69003','Lyon',false) returning id", [org])).rows[0].id;
    const lot = (await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'TEST Appartement','loue') returning id", [org, bien])).rows[0].id;
    const locataire = (await db.query("insert into persons(organization_id,nom,prenom,account_id) values($1,'TEST Locataire','Awa',$2) returning id", [org, compteLocataire])).rows[0].id;
    const bailleur = (await db.query("insert into persons(organization_id,nom,prenom,qualite) values($1,'TEST Bailleur','Paul','Personne physique') returning id", [org])).rows[0].id;
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2020-01-01')", [org, lot, bailleur]);
    bail = (await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,depot_garantie,jour_echeance,zone_tendue)
      values($1,$2,$3,'nu','actif',public.aujourdhui_paris()-90,450,50,450,1,false) returning id`, [org, lot, locataire])).rows[0].id;
  });
  afterEach(async () => { await db.query("rollback"); });
  afterAll(async () => { await db?.end(); });

  it("les deux fonctions portent les nouveaux textes, une fois chacun, et plus aucun des anciens", async () => {
    expect(await textes()).toEqual({ anciens: [0, 0, 0], nouveaux: [1, 1, 1] });
  });

  it("le locataire qui annonce deux fois son départ lit le nouveau refus ; l'alerte du gestionnaire porte le nouveau titre", async () => {
    await agir(compteLocataire);
    await db.query("select public.mon_conge_locataire($1,'Mutation')", [org]);
    expect(await refus("select public.mon_conge_locataire($1,null)", [org])).toBe(NOUVEAUX[0]);
    await db.query("reset role");
    const alertes = (await db.query("select titre from public.alerts where organization_id=$1 and type='conge_intention'", [org])).rows;
    expect(alertes).toEqual([{ titre: NOUVEAUX[1] }]);
  });

  it("le gestionnaire qui enregistre un préavis réduit sans pièce, hors zone tendue, lit le nouveau refus", async () => {
    await agir(proprietaire);
    expect(await refus("select public.enregistrer_conge($1,'locataire'::public.conge_par,public.aujourdhui_paris(),1::smallint)", [bail])).toBe(NOUVEAUX[2]);
    // La règle ne change pas : trois mois sans pièce passent.
    await db.query("select public.enregistrer_conge($1,'locataire'::public.conge_par,public.aujourdhui_paris(),3::smallint)", [bail]);
    await db.query("reset role");
    expect((await db.query("select preavis_mois from public.conges where bail_id=$1", [bail])).rows).toEqual([{ preavis_mois: 3 }]);
  });

  it("rejeu sans effet ; le retour rend les anciens textes et retire la version ; retour rejouable ; la migration repart", async () => {
    const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
    const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
    const version = async () => (await db.query("select count(*)::int n from supabase_migrations.schema_migrations where version=$1", [NOM.slice(0, 14)])).rows[0].n;
    await db.query("reset role");
    await db.query("insert into supabase_migrations.schema_migrations(version,name) values($1,$2) on conflict do nothing", [NOM.slice(0, 14), NOM.slice(15)]);
    await db.query(migration);
    expect(await textes()).toEqual({ anciens: [0, 0, 0], nouveaux: [1, 1, 1] });
    await db.query(retour);
    expect(await textes()).toEqual({ anciens: [1, 1, 1], nouveaux: [0, 0, 0] });
    expect(await version()).toBe(0);
    await db.query(retour);
    expect(await textes()).toEqual({ anciens: [1, 1, 1], nouveaux: [0, 0, 0] });
    await db.query(migration);
    await db.query(migration);
    expect(await textes()).toEqual({ anciens: [0, 0, 0], nouveaux: [1, 1, 1] });
    // Les droits sont ceux d'avant : la fonction du locataire reste fermée aux visiteurs anonymes.
    const anon = (await db.query("select has_function_privilege('anon','public.mon_conge_locataire(uuid,text)','execute') a")).rows[0].a;
    expect(anon).toBe(false);
  });

  it("une définition inattendue arrête la migration et le retour sans rien modifier", async () => {
    const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
    const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
    await db.query("reset role");
    // Une forme hybride : l'ancien et le nouveau titre d'alerte dans la même fonction.
    const d = (await db.query<{ d: string }>("select pg_get_functiondef('public.mon_conge_locataire(uuid,text)'::regprocedure) d")).rows[0].d;
    await db.query(d.replace(`'${NOUVEAUX[1]}'`, `coalesce('${NOUVEAUX[1]}', '${ANCIENS[1]}')`));
    for (const sql of [migration, retour]) {
      await db.query("savepoint essai");
      await expect(db.query(sql)).rejects.toThrow(/Définition inattendue de mon_conge_locataire\(uuid,text\) : textes du congé inchangés\./);
      await db.query("rollback to savepoint essai");
    }
  });
});
