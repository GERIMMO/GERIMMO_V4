import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

/**
 * Loyers du mois : l'historique d'un mois ne change pas à la clôture d'un bail (20261130130000).
 *
 * Audit de cohérence du 30/11/2026 : `quittancement_mois` ne lisait que les baux actifs ou en préavis. Dès la clôture d'un
 * bail, ses loyers disparaissaient des vues mensuelles et des exports, y compris pour les mois passés, alors que la fiche
 * du bail et l'alerte d'impayé disaient toujours le reste dû.
 *
 * Le scénario de l'audit est rejoué par les fonctions de l'application : bail de 900 + 60 €, entré le 15/09/2026, congé
 * pour le 20/11 ; septembre (512 €) et octobre (960 €) payés, novembre (640 € au prorata, échéance du 05/11) impayé. Ce
 * fichier fixe : les mêmes lignes avant et après la clôture ; « repris au décompte » après un décompte de départ finalisé,
 * et seulement pour un terme resté dû ; deux baux du même logement le même mois ; le bail en brouillon toujours exclu ;
 * aucune lecture d'un autre espace ni d'un agent hors portefeuille ; l'état des loyers calculé pour les seuls baux qui
 * ont un appel sur le mois demandé ; la signature et les droits inchangés ; le rejeu de la migration sans effet ; le retour
 * qui rend l'ancienne définition à l'identique et retire sa version du registre.
 * Tout est joué dans une transaction annulée. Fichier en série : le retour et le rejeu réécrivent une fonction et
 * referment des droits.
 */
const NOM = "20261130130000_quittancement_mois_baux_termines";
const MIGRATION = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
const RETOUR = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
/** La dernière migration qui définissait la fonction avant ce lot : la référence du retour. */
const PRECEDENTE = "20260927186000_quittancement_mois_portefeuille_et_nom.sql";
/**
 * La migration qui réécrit la fonction après ce lot (09/12/2026 : l'état des loyers calculé une fois par bail, quel que
 * soit le plan ; résultat inchangé). Son retour rend la définition de ce lot ; ses essais sont dans
 * `quittancement-mois-calcul-unique-base.test.ts`. Ici, les rejeux de ce lot se comparent à SA définition, rejouée.
 */
const SUIVANTE = "20261209100000_quittancement_mois_calcul_unique.sql";
const SIGNATURE = "public.quittancement_mois(uuid,date)";
const RETOUR_TYPE = "TABLE(bail_id uuid, appel_id uuid, lot_id uuid, lot_nom text, locataire text, montant_du numeric, montant_couvert numeric, statut text, quittance_id uuid, est_quittance boolean, email_envoye_at timestamp with time zone, dette_anterieure_periode date, dette_anterieure_reste numeric)";

describe("20261130130000 — forme des fichiers (sans base)", () => {
  const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);
  const sansCommentaires = (sql: string) => sql.replace(/--.*$/gm, "");

  it("la migration figure une fois au manifeste ; depuis 20260927186000, seule 20261209100000 redéfinit ensuite la fonction", () => {
    expect(manifeste.filter((f) => f === `${NOM}.sql`)).toHaveLength(1);
    // Le retour recopie la définition de 20260927186000 : si une migration postérieure réécrit la fonction, le retour et
    // ce fichier sont à reprendre (LISEZ-MOI des retours, « Procédure », étape 1). 20261209100000 l'a fait le 09/12 : son
    // propre retour rend la définition de ce lot, et il se joue avant celui-ci.
    const definit = (fichier: string) => /create\s+(?:or\s+replace\s+)?function\s+public\.quittancement_mois\s*\(/i
      .test(sansCommentaires(readFileSync(`supabase/migrations/${fichier}`, "utf8")));
    expect(manifeste.filter(definit).slice(-3)).toEqual([PRECEDENTE, `${NOM}.sql`, SUIVANTE]);
  });

  it("conventions : create or replace, search_path vide, fermeture à anon en dernière instruction, aucune donnée écrite", () => {
    const sql = sansCommentaires(MIGRATION);
    expect(sql).toMatch(/create or replace function public\.quittancement_mois\(p_org uuid, p_mois date\)/);
    expect(sql).toMatch(/set search_path to ''/);
    expect(sql.trim().endsWith("select public.fermer_fonctions_a_anon();")).toBe(true);
    expect(sql).not.toMatch(/\b(?:insert\s+into|update\s+public|delete\s+from|drop\s+|alter\s+|grant\s+|create\s+index)\b/i);
  });

  it("le retour tient en une instruction et retire sa version, et elle seule", () => {
    const sql = sansCommentaires(RETOUR).trim();
    expect(sql.startsWith("do $retour_quittancement_mois_baux_termines$")).toBe(true);
    expect(sql.endsWith("end $retour_quittancement_mois_baux_termines$;")).toBe(true);
    expect(sql.match(/delete\s+from\s+supabase_migrations\.schema_migrations[^;]*;/gi)).toEqual([
      "delete from supabase_migrations.schema_migrations where version = '20261130130000';",
    ]);
  });
});

type Ligne = {
  bail_id: string; appel_id: string; lot_id: string; lot_nom: string; locataire: string | null; montant_du: string;
  montant_couvert: string; statut: string; quittance_id: string | null; est_quittance: boolean | null;
};

describe.skipIf(!url)("Loyers du mois : baux clôturés et termes repris au décompte (avec base)", () => {
  let db: Client, owner: string, other: string, org: string, orgB: string, lot: string, sortant: string, bail: string;
  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string) => { await admin(); await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]); await db.query("set local role authenticated"); };
  const id = async (sql: string, params: unknown[] = []): Promise<string> => (await db.query(sql, params)).rows[0].id;
  const compte = () => id(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-baux-termines-'||gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`);
  /** Les lignes d'un mois, telles que la fonction les rend à l'appelant du moment. */
  const lire = async (mois: string, espace = org) => (await db.query(`select * from ${SIGNATURE.replace("(uuid,date)", "")}($1,$2::date)`, [espace, mois])).rows as Ligne[];
  /** Ce que les écrans lisent d'une ligne : logement, locataire, dû, couvert, statut. */
  const resume = (lignes: Ligne[]) => lignes.map((l) => [l.lot_nom, l.locataire, Number(l.montant_du), Number(l.montant_couvert), l.statut]);
  const definition = async () => (await db.query("select pg_get_functiondef($1::regprocedure) d", [SIGNATURE])).rows[0].d as string;
  const droits = async () => (await db.query(
    `select pg_get_function_result(p.oid) retour, p.prosecdef definer, p.provolatile::text volatilite, p.proconfig::text config,
            has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') authentifie,
            has_function_privilege('service_role', p.oid, 'execute') service
       from pg_proc p where p.oid = $1::regprocedure`, [SIGNATURE])).rows[0];
  const cloturer = async () => { await as(owner); await db.query("select public.terminer_bail($1,'2026-11-20')", [bail]); };
  const finaliserDecompte = async () => {
    await as(owner);
    const restitution = await id("select public.demarrer_restitution($1,'2026-11-20',false) id", [bail]);
    await db.query("select public.finaliser_decompte($1)", [restitution]);
    return restitution;
  };

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
    owner = await compte(); other = await compte();
    org = await id("insert into organizations(name,status,type) values('TEST BAUX TERMINES A','active','proprietaire_direct') returning id");
    orgB = await id("insert into organizations(name,status,type) values('TEST BAUX TERMINES B','active','proprietaire_direct') returning id");
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$4,'proprietaire_direct')", [owner, org, other, orgB]);
    const bien = await id("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'TEST immeuble','immeuble','Rue fictive','45000','Orléans',false) returning id", [org]);
    lot = await id("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'TEST appartement','loue') returning id", [org, bien]);
    const bailleur = await id("insert into persons(organization_id,nom,qualite) values($1,'TEST bailleur','Personne physique') returning id", [org]);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2026-01-01')", [org, lot, bailleur]);
    sortant = await id("insert into persons(organization_id,nom,prenom) values($1,'Sortant','Camille') returning id", [org]);
    bail = await id("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,depot_garantie,jour_echeance,zone_tendue,charges_mode) values($1,$2,$3,'nu','actif','2026-09-15',900,60,900,5,false,'provision') returning id", [org, lot, sortant]);
    // Le congé d'abord (fin du bail au 20/11), puis les appels : le cycle n'appelle rien au-delà du mois de fin, quel que
    // soit le jour où ce test tourne.
    await as(owner);
    await db.query("select public.enregistrer_conge($1,'locataire','2026-08-20',3::smallint)", [bail]);
    await db.query("select public.generer_appels_loyer($1)", [bail]);
    await admin();
    expect((await db.query("select etat::text, to_char(date_fin,'YYYY-MM-DD') fin from baux where id=$1", [bail])).rows).toEqual([{ etat: "preavis", fin: "2026-11-20" }]);
    expect((await db.query("select to_char(periode,'YYYY-MM') mois, to_char(date_echeance,'YYYY-MM-DD') echeance, montant_du::float8 du from appels_loyer where bail_id=$1 order by periode", [bail])).rows).toEqual([
      { mois: "2026-09", echeance: "2026-09-15", du: 512 }, { mois: "2026-10", echeance: "2026-10-05", du: 960 }, { mois: "2026-11", echeance: "2026-11-05", du: 640 },
    ]);
    // Septembre et octobre payés ; novembre impayé. L'état des lieux de sortie est signé : le bail peut être clôturé.
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) select organization_id,bail_id,montant_du,date_echeance,'virement' from appels_loyer where bail_id=$1 and periode<'2026-11-01'", [bail]);
    await db.query("insert into etats_des_lieux(organization_id,bail_id,type,etat,date_edl) values($1,$2,'sortie','signe','2026-11-20')", [org, bail]);
  });
  beforeEach(async () => { await admin(); await db.query("savepoint scenario"); });
  afterEach(async () => { await db.query("rollback to savepoint scenario"); });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("l'historique ne change pas à la clôture : septembre, octobre et novembre rendent les mêmes lignes avant et après", async () => {
    await as(owner);
    const avant = { septembre: await lire("2026-09-01"), octobre: await lire("2026-10-01"), novembre: await lire("2026-11-01") };
    expect(resume(avant.septembre)).toEqual([["TEST appartement", "Sortant Camille", 512, 512, "paye"]]);
    expect(resume(avant.octobre)).toEqual([["TEST appartement", "Sortant Camille", 960, 960, "paye"]]);
    expect(resume(avant.novembre)).toEqual([["TEST appartement", "Sortant Camille", 640, 0, "impaye"]]);
    expect(avant.octobre[0].est_quittance).toBe(true);
    expect(avant.novembre[0].quittance_id).toBeNull();

    await cloturer();
    await admin();
    // Le bail est clôturé et le logement est devenu vacant : c'est le cas du défaut.
    expect((await db.query("select b.etat::text bail, l.etat::text lot from baux b join lots l on l.id=b.lot_id where b.id=$1", [bail])).rows).toEqual([{ bail: "termine", lot: "disponible" }]);
    await as(owner);
    // Les lignes entières, colonne par colonne (identifiants de l'appel et de la quittance compris).
    expect(await lire("2026-09-01")).toEqual(avant.septembre);
    expect(await lire("2026-10-01")).toEqual(avant.octobre);
    expect(await lire("2026-11-01")).toEqual(avant.novembre);
    // N'importe quel jour du mois désigne le mois ; un mois sans appel ne rend rien.
    expect(await lire("2026-11-17")).toEqual(avant.novembre);
    expect(await lire("2026-11-30")).toEqual(avant.novembre);
    expect(await lire("2026-12-01")).toEqual([]);
    expect(await lire("2026-08-01")).toEqual([]);
    // La fiche du bail (etat_loyers_bail) et le mois disent le même reste dû.
    expect((await db.query("select sum(montant_du - montant_couvert)::float8 reste from public.etat_loyers_bail($1)", [bail])).rows[0].reste).toBe(640);
  });

  it("décompte de départ finalisé : le terme resté dû est « au_decompte », un terme soldé garde son statut", async () => {
    await cloturer();
    await as(owner);
    const restitution = await id("select public.demarrer_restitution($1,'2026-11-20',false) id", [bail]);
    // Décompte en cours : rien ne change encore.
    expect(resume(await lire("2026-11-01"))).toEqual([["TEST appartement", "Sortant Camille", 640, 0, "impaye"]]);
    await db.query("select public.finaliser_decompte($1)", [restitution]);
    expect((await db.query("select statut from restitutions where id=$1", [restitution])).rows).toEqual([{ statut: "finalise" }]);
    // Le montant dû et le montant couvert ne bougent pas : seul le statut dit que le terme est repris au décompte.
    expect(resume(await lire("2026-11-01"))).toEqual([["TEST appartement", "Sortant Camille", 640, 0, "au_decompte"]]);
    expect(resume(await lire("2026-10-01"))).toEqual([["TEST appartement", "Sortant Camille", 960, 960, "paye"]]);
    expect(resume(await lire("2026-09-01"))).toEqual([["TEST appartement", "Sortant Camille", 512, 512, "paye"]]);
    // Même règle que l'encaissement d'ici, qui répond « au_decompte » sans rien écrire.
    const appel = (await lire("2026-11-01"))[0].appel_id;
    expect((await db.query("select public.encaisser_reste_atomique($1,$2,$3,gen_random_uuid(),640,0) r", [org, bail, appel])).rows[0].r.statut).toBe("au_decompte");
  });

  it("un terme payé en partie devient « au_decompte » lui aussi, bail encore en préavis compris ; soldé après coup, il redevient « payé »", async () => {
    await admin();
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) values($1,$2,100,'2026-11-10','virement')", [org, bail]);
    await as(owner);
    expect(resume(await lire("2026-11-01"))).toEqual([["TEST appartement", "Sortant Camille", 640, 100, "partiel"]]);
    // Le décompte est finalisé AVANT la clôture : le bail est encore en préavis.
    await finaliserDecompte();
    const ligne = (await lire("2026-11-01"))[0];
    expect(resume([ligne])).toEqual([["TEST appartement", "Sortant Camille", 640, 100, "au_decompte"]]);
    // Le reçu du paiement partiel reste rattaché à la ligne.
    expect(ligne.quittance_id).not.toBeNull();
    expect(ligne.est_quittance).toBe(false);
    await cloturer();
    await as(owner);
    expect(resume(await lire("2026-11-01"))).toEqual([["TEST appartement", "Sortant Camille", 640, 100, "au_decompte"]]);
    // Le statut suit le dû et le couvert : un terme entièrement couvert n'est jamais « au_decompte ».
    await admin();
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) values($1,$2,540,'2026-11-25','virement')", [org, bail]);
    await as(owner);
    expect(resume(await lire("2026-11-01"))).toEqual([["TEST appartement", "Sortant Camille", 640, 640, "paye"]]);
  });

  it("deux baux du même logement le même mois : le bail clôturé et celui du nouveau locataire rendent chacun leur ligne", async () => {
    await cloturer();
    await admin();
    const entrant = await id("insert into persons(organization_id,nom,prenom) values($1,'Entrant','Dominique') returning id", [org]);
    const suivant = await id("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,jour_echeance,zone_tendue,charges_mode) values($1,$2,$3,'nu','actif','2026-11-25',900,60,5,false,'provision') returning id", [org, lot, entrant]);
    await db.query("insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du,prorata) values($1,$2,'2026-11-01','2026-11-25',180,12,192,true)", [org, suivant]);
    await db.query("insert into encaissements(organization_id,bail_id,montant,date_paiement,mode) values($1,$2,192,'2026-11-25','virement')", [org, suivant]);
    await as(owner);
    const novembre = await lire("2026-11-01");
    expect(resume(novembre)).toEqual([
      ["TEST appartement", "Entrant Dominique", 192, 192, "paye"],
      ["TEST appartement", "Sortant Camille", 640, 0, "impaye"],
    ]);
    expect(new Set(novembre.map((l) => l.lot_id))).toEqual(new Set([lot]));
    expect(novembre.map((l) => l.bail_id)).toEqual([suivant, bail]);
    // Le décompte finalisé du bail clôturé ne touche pas la ligne de l'autre bail.
    await finaliserDecompte();
    expect(resume(await lire("2026-11-01")).map((l) => [l[1], l[4]])).toEqual([["Entrant Dominique", "paye"], ["Sortant Camille", "au_decompte"]]);
  });

  it("un bail en brouillon reste exclu, même avec un appel sur le mois", async () => {
    await cloturer();
    await admin();
    const bien = (await db.query("select bien_id from lots where id=$1", [lot])).rows[0].bien_id;
    const autreLot = await id("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'TEST studio','disponible') returning id", [org, bien]);
    const candidat = await id("insert into persons(organization_id,nom,prenom) values($1,'Candidat','Alex') returning id", [org]);
    const brouillon = await id("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,jour_echeance,zone_tendue,charges_mode) values($1,$2,$3,'nu','brouillon','2026-11-01',500,50,5,false,'provision') returning id", [org, autreLot, candidat]);
    await db.query("insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) values($1,$2,'2026-11-01','2026-11-05',500,50,550)", [org, brouillon]);
    await as(owner);
    expect(resume(await lire("2026-11-01"))).toEqual([["TEST appartement", "Sortant Camille", 640, 0, "impaye"]]);
    // Témoin : le même bail, une fois actif, est lu — c'est bien son état qui l'excluait.
    await admin();
    await db.query("update baux set etat='actif' where id=$1", [brouillon]);
    await as(owner);
    expect(resume(await lire("2026-11-01")).map((l) => l[1])).toEqual(["Candidat Alex", "Sortant Camille"]);
  });

  it("un autre espace ne lit rien, ni un compte sans adhésion, ni un rôle sans droit de gestion", async () => {
    await cloturer();
    await finaliserDecompte();
    await as(other);
    for (const mois of ["2026-09-01", "2026-10-01", "2026-11-01"]) expect(await lire(mois), mois).toEqual([]);
    // Son propre espace, vide, ne rend rien non plus.
    expect(await lire("2026-11-01", orgB)).toEqual([]);
    for (const role of ["locataire", "garant", "proprietaire_mandant", "artisan", null]) {
      await admin();
      const c = await compte();
      if (role) await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,$3)", [c, org, role]);
      await as(c);
      expect(await lire("2026-11-01"), String(role)).toEqual([]);
    }
    await as(owner);
    expect(await lire("2026-11-01")).toHaveLength(1);
  });

  it("agence : l'agent hors portefeuille ne lit pas le bail clôturé, l'agent du portefeuille et l'administrateur le lisent", async () => {
    await admin();
    const [administrateur, agentHors, agentDedans] = [await compte(), await compte(), await compte()];
    const agence = await id("insert into organizations(name,status,type) values('TEST BAUX TERMINES AGENCE','active','agence') returning id");
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$4,'admin_agence'),($2,$4,'agent'),($3,$4,'agent')", [administrateur, agentHors, agentDedans, agence]);
    const bien = await id("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'TEST immeuble agence','immeuble','Rue fictive','45000','Orléans',false) returning id", [agence]);
    // Le lot saisi par l'agent, sans mandat : il est dans son portefeuille (règle b de lots_de_mon_portefeuille).
    const lotAgence = await id("insert into lots(organization_id,bien_id,nom,etat,created_by) values($1,$2,'TEST lot agence','disponible',$3) returning id", [agence, bien, agentDedans]);
    const parti = await id("insert into persons(organization_id,nom,prenom) values($1,'Parti','Sacha') returning id", [agence]);
    const clos = await id("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,date_sortie_reelle,loyer_hc,charges,jour_echeance,zone_tendue,charges_mode) values($1,$2,$3,'nu','termine','2026-09-01','2026-11-20','2026-11-20',700,50,5,false,'provision') returning id", [agence, lotAgence, parti]);
    await db.query("insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du,prorata) values($1,$2,'2026-11-01','2026-11-05',466.67,33.33,500,true)", [agence, clos]);

    await as(administrateur);
    expect(resume(await lire("2026-11-01", agence))).toEqual([["TEST lot agence", "Parti Sacha", 500, 0, "impaye"]]);
    await as(agentDedans);
    expect((await db.query("select public.bail_hors_portefeuille($1,$2) hors", [agence, clos])).rows[0].hors).toBe(false);
    expect(resume(await lire("2026-11-01", agence))).toEqual([["TEST lot agence", "Parti Sacha", 500, 0, "impaye"]]);
    await as(agentHors);
    expect((await db.query("select public.bail_hors_portefeuille($1,$2) hors", [agence, clos])).rows[0].hors).toBe(true);
    expect(await lire("2026-11-01", agence)).toEqual([]);
    // Et l'administrateur de cette agence ne lit pas l'espace du propriétaire.
    await as(administrateur);
    expect(await lire("2026-11-01", org)).toEqual([]);
  });

  it("l'état des loyers n'est calculé que pour les baux qui ont un appel sur le mois demandé", async () => {
    await cloturer();
    await admin();
    // Douze baux clôturés en 2025 (douze termes chacun), sans aucun terme en 2026 : ils ne doivent rien coûter à la
    // lecture de novembre 2026. Le compteur est celui de PostgreSQL (appels de fonction dans la transaction en cours).
    const bien = (await db.query("select bien_id from lots where id=$1", [lot])).rows[0].bien_id;
    await db.query("insert into lots(organization_id,bien_id,nom,etat) select $1,$2,'TEST ancien lot '||i,'disponible' from generate_series(1,12) i", [org, bien]);
    await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,date_sortie_reelle,loyer_hc,charges,jour_echeance,zone_tendue,charges_mode)
      select $1,l.id,$2,'nu','termine','2025-01-01','2025-12-31','2025-12-31',500,50,5,false,'provision' from lots l where l.organization_id=$1 and l.nom like 'TEST ancien lot %'`, [org, sortant]);
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      select b.organization_id,b.id,m::date,(m + interval '4 days')::date,500,50,550
        from baux b, generate_series('2025-01-01'::date,'2025-12-01'::date,interval '1 month') m
       where b.organization_id=$1 and b.date_debut='2025-01-01'`, [org]);
    await db.query("set local track_functions = 'all'");
    const calculs = async () => { await admin(); return Number((await db.query("select coalesce(sum(calls),0) n from pg_stat_xact_user_functions where schemaname='public' and funcname='etat_loyers_bail'")).rows[0].n); };
    const compter = async (mois: string) => { const avant = await calculs(); await as(owner); const lignes = await lire(mois); return { lignes: lignes.length, calculs: (await calculs()) - avant }; };
    // Témoin : le compteur compte bien (un appel direct = un calcul).
    const temoin = await calculs();
    await as(owner);
    await db.query("select count(*) from public.etat_loyers_bail($1)", [bail]);
    expect((await calculs()) - temoin).toBe(1);
    // Sans statistiques de table, puis avec : le filtre passe avant le calcul dans les deux cas.
    for (const etat of ["sans statistiques", "avec statistiques"]) {
      if (etat === "avec statistiques") { await admin(); for (const table of ["baux", "appels_loyer", "lots", "persons", "restitutions", "quittances"]) await db.query(`analyze public.${table}`); }
      expect(await compter("2026-11-01"), etat).toEqual({ lignes: 1, calculs: 1 });
      expect(await compter("2026-12-01"), etat).toEqual({ lignes: 0, calculs: 0 });
      // Un mois de 2025 : les douze anciens baux, et eux seuls.
      expect(await compter("2025-06-01"), etat).toEqual({ lignes: 12, calculs: 12 });
    }
  });

  it("signature, type de retour et droits inchangés ; la migration jouée deux fois de plus ne change rien", async () => {
    await cloturer();
    await finaliserDecompte();
    await admin();
    // La base porte la définition de 20261209100000 (même résultat) : la référence est celle de ce lot, rejouée une fois.
    await db.query(MIGRATION);
    const avant = { definition: await definition(), droits: await droits() };
    expect(avant.droits).toEqual({ retour: RETOUR_TYPE, definer: true, volatilite: "s", config: '{"search_path=\\"\\""}', anon: false, authentifie: true, service: true });
    expect(avant.definition).toContain("b.etat in ('actif', 'preavis', 'termine')");
    await as(owner);
    const lignes = { octobre: await lire("2026-10-01"), novembre: await lire("2026-11-01") };
    expect(resume(lignes.novembre)).toEqual([["TEST appartement", "Sortant Camille", 640, 0, "au_decompte"]]);
    for (const passe of [1, 2]) {
      await admin();
      await db.query(MIGRATION);
      expect({ definition: await definition(), droits: await droits() }, `passe ${passe}`).toEqual(avant);
      await as(owner);
      expect({ octobre: await lire("2026-10-01"), novembre: await lire("2026-11-01") }, `passe ${passe}`).toEqual(lignes);
    }
    // Une seule fonction de ce nom : la migration n'a créé aucune surcharge.
    await admin();
    expect((await db.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='quittancement_mois'")).rows[0].n).toBe(1);
  });

  it("le retour rend la définition d'avant, à l'identique, et retire sa version du registre ; il se rejoue ; la migration repasse ensuite", async () => {
    await cloturer();
    await finaliserDecompte();
    await admin();
    // Comme ci-dessus : la définition de ce lot, rejouée sur la base qui porte celle de 20261209100000.
    await db.query(MIGRATION);
    const nouvelle = { definition: await definition(), droits: await droits() };
    // La référence : la dernière migration qui définissait la fonction avant ce lot, rejouée telle quelle.
    await db.query(readFileSync(`supabase/migrations/${PRECEDENTE}`, "utf8"));
    const ancienne = { definition: await definition(), droits: await droits() };
    expect(ancienne.definition).toContain("b.etat in ('actif', 'preavis')");
    expect(ancienne.definition).not.toMatch(/termine|au_decompte|appels_loyer/);
    expect(ancienne.droits).toEqual(nouvelle.droits);
    await db.query(MIGRATION);
    expect({ definition: await definition(), droits: await droits() }).toEqual(nouvelle);

    // Le registre tel que le chantier l'écrit en production : la version sur 14 chiffres (le banc local inscrit le nom
    // complet du fichier ; cette ligne-là n'est pas en cause).
    await db.query("insert into supabase_migrations.schema_migrations(version,name) values('20261130130000','essai retour') on conflict do nothing");
    const registre = async () => (await db.query("select version from supabase_migrations.schema_migrations where version in ('20261130130000','20261130120000_lmnp_convention_jours',$1) order by version", [NOM])).rows.map((r) => r.version);
    const autres = (await registre()).filter((v) => v !== "20261130130000");
    expect(await registre()).toContain("20261130130000");

    for (const passe of [1, 2]) {
      await db.query(RETOUR);
      expect({ definition: await definition(), droits: await droits() }, `passe ${passe}`).toEqual(ancienne);
      expect(await registre(), `passe ${passe}`).toEqual(autres);
    }
    // L'ancien comportement est revenu : le bail clôturé a disparu de tous ses mois (le défaut).
    await as(owner);
    for (const mois of ["2026-09-01", "2026-10-01", "2026-11-01"]) expect(await lire(mois), mois).toEqual([]);

    // Marche avant après un retour : la migration redonne exactement l'état migré.
    await admin();
    await db.query(MIGRATION);
    expect({ definition: await definition(), droits: await droits() }).toEqual(nouvelle);
    await as(owner);
    expect(resume(await lire("2026-11-01"))).toEqual([["TEST appartement", "Sortant Camille", 640, 0, "au_decompte"]]);
    expect(resume(await lire("2026-10-01"))).toEqual([["TEST appartement", "Sortant Camille", 960, 960, "paye"]]);
  });
});
