import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { beforeAll, beforeEach, afterEach, afterAll, describe, it, expect } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
import { etatInvitation } from "../src/lib/invitations-locataire";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_DB_URL; verifierBaseDeTest(url);
const RETOUR_PLAN_TITULAIRE = "supabase/retours-arriere/20261130150000_plan_apurement_titulaire.retour.sql";
describe.skipIf(!url)("LOC008 - accès accordé uniquement après consentement", () => {
 let db: Client, org: string, owner: string, other: string, person: string, invite: string, target: string;
 const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
 const as = async (id: string) => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:id,role:"authenticated",aal:"aal2"})]); await db.query("set local role authenticated"); };
 const account = async () => (await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-invit-'||gen_random_uuid()||'@example.invalid','x',now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','','') returning id`)).rows[0].id;
 const prepare = async () => (await db.query("select public.preparer_invitation_locataire($1,$2) r",[org,person])).rows[0].r;
 const reply = async (yes=true) => (await db.query("select public.repondre_invitation_locataire($1,$2) r",[invite,yes])).rows[0].r;
 const fail = async (sql: string,args: unknown[]=[]) => { await db.query("savepoint refusal");try {await db.query(sql,args);return "";}catch(e){await db.query("rollback to savepoint refusal");return (e as Error).message;}finally{await db.query("release savepoint refusal");}};
 beforeAll(async()=>{
  if(!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z0-9_]+$/.test(url)) throw Error("Base locale dédiée requise");
  db=new Client({connectionString:url});await db.connect();await db.query("begin");
  if(process.env.INVITATIONS_PREVIEW==="1") { await db.query(readFileSync("supabase/migrations/20261013101000_invitations_locataire_cycle.sql","utf8")); await db.query(readFileSync("supabase/migrations/20261013104000_gardes_reprises_invitations.sql","utf8")); }
  if(process.env.INVITATIONS_PREVIEW==="1" || process.env.INVITATIONS_ANNULATION_PREVIEW==="1") await db.query(readFileSync("supabase/migrations/20261013106000_invitation_annulation_confirmee.sql","utf8"));
  if(process.env.INVITATIONS_STATUT_PREVIEW==="1" || process.env.INVITATIONS_PREVIEW==="1") await db.query(readFileSync("supabase/migrations/20261013107000_invitation_statut_et_perimetre.sql","utf8"));
 });
 beforeEach(async()=>{
  await admin();await db.query("savepoint scenario");owner=await account();other=await account();
  org=(await db.query("insert into organizations(name,type,status) values('TEST invitations','proprietaire_direct','active') returning id")).rows[0].id;
  await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')",[owner,org]);
  person=(await db.query("insert into persons(organization_id,nom,email) values($1,'TEST locataire','test-new-'||gen_random_uuid()||'@example.invalid') returning id",[org])).rows[0].id;
  await as(owner);invite=(await prepare()).id;await admin();target=(await db.query("select account_id from invitations_locataires where id=$1",[invite])).rows[0].account_id;
 });
 afterEach(async()=>{await db.query("rollback to savepoint scenario");});afterAll(async()=>{await db?.query("rollback");await db?.end();});
 it("statut d’accès lisible par propriétaire sans accès à l’annuaire des adhésions",async()=>{
  await as(owner);expect((await db.query("select statut_acces_locataire($1,$2) s",[org,person])).rows[0].s).toBeNull();
  await as(target);await reply();await as(owner);
  expect((await db.query("select * from memberships where account_id=$1",[target])).rows).toHaveLength(0);
  expect((await db.query("select statut_acces_locataire($1,$2) s",[org,person])).rows[0].s).toEqual({role:"locataire",status:"active"});
  await admin();await db.query("update memberships set status='inactive' where account_id=$1 and organization_id=$2",[target,org]);await as(owner);
  expect((await db.query("select statut_acces_locataire($1,$2) s",[org,person])).rows[0].s).toEqual({role:"locataire",status:"inactive"});
  await as(other);expect(await fail("select statut_acces_locataire($1,$2)",[org,person])).toMatch(/Accès refusé/);
  await as(target);expect(await fail("select statut_acces_locataire($1,$2)",[org,person])).toMatch(/Accès refusé/);
 });
 it("agent hors portefeuille : invitation et statut inaccessibles, pas d’effet",async()=>{
  await admin();await db.query("select tache_systeme()");await db.query("update organizations set type='agence' where id=$1",[org]);await db.query("select set_config('gerimmo.systeme','',true)");
  await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'agent')",[other,org]);
  await as(other);expect((await db.query("select person_hors_portefeuille($1,$2) refuse",[org,person])).rows[0].refuse).toBe(true);
  expect((await db.query("select * from invitations_locataires where person_id=$1",[person])).rows).toHaveLength(0);
  for(const [sql,args] of [
    ["select preparer_invitation_locataire($1,$2)",[org,person]],
    ["select inviter_locataire($1,$2)",[org,person]],
    ["select annuler_invitation_locataire($1)",[invite]],
    ["select noter_envoi_invitation_locataire($1,true)",[invite]],
    ["select statut_acces_locataire($1,$2)",[org,person]],
  ] as [string,string[]][]) expect(await fail(sql,args)).toMatch(/hors de votre portefeuille/);
  await admin();expect((await db.query("select etat,envoye_le from invitations_locataires where id=$1",[invite])).rows).toEqual([{etat:"en_attente",envoye_le:null}]);
 });
 it("prépare compte et invitation sans lien de fiche ni adhésion",async()=>{
  expect((await db.query("select account_id from persons where id=$1",[person])).rows[0].account_id).toBeNull();
  expect((await db.query("select * from memberships where account_id=$1",[target])).rows).toHaveLength(0);
  await as(owner);expect((await prepare()).id).toBe(invite);expect((await db.query("select id from invitations_locataires where person_id=$1",[person])).rows).toHaveLength(1);
 });
 it("l’acceptation rattache une seule fois et se rejoue sans doubler",async()=>{
  await as(target);expect(await reply()).toMatchObject({etat:"acceptee",organization_id:org});expect(await reply()).toMatchObject({etat:"acceptee"});
  await admin();expect((await db.query("select account_id from persons where id=$1",[person])).rows[0].account_id).toBe(target);
  expect((await db.query("select * from memberships where account_id=$1 and organization_id=$2",[target,org])).rows).toHaveLength(1);
  expect((await db.query("select * from audit_log where organization_id=$1 and action='invitation_locataire_acceptee'",[org])).rows).toHaveLength(1);
 });
 it("un colocataire dont le départ est passé conserve les PDF de son bail et perd les quatre actions d’occupant", async () => {
  await as(target);
  await reply();
  await admin();
  const { rows: [{ id: autrePersonne }] } = await db.query("insert into public.persons (organization_id, nom, account_id) values ($1,'Colocataire fictif',$2) returning id", [org, other]);
  const { rows: [{ id: bien }] } = await db.query("insert into public.biens (organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values ($1,'Immeuble fictif','immeuble','Rue fictive','45000','Orléans',false) returning id", [org]);
  const { rows: [{ id: lot }] } = await db.query("insert into public.lots (organization_id,bien_id,nom,etat) values ($1,$2,'Appartement fictif','loue') returning id", [org, bien]);
  const { rows: [{ id: bail }] } = await db.query("insert into public.baux (organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges) values ($1,$2,$3,'colocation','actif',public.aujourdhui_paris()-90,600,40) returning id", [org, lot, autrePersonne]);
  await db.query("insert into public.bail_personnes (organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')", [org, bail, person]);
  const { rows: [{ id: demande }] } = await db.query("insert into public.pieces_demandees (organization_id,person_id,type,libelle) values ($1,$2,'justificatif','Justificatif fictif') returning id", [org, person]);
  const piece = `${org}/22222222-2222-4222-8222-222222222222.pdf`;
  const assurance = `${org}/33333333-3333-4333-8333-333333333333.pdf`;
  await db.query("insert into storage.objects (bucket_id,name,owner,metadata) values ('documents',$1,$3,'{\"size\":1000}'),('documents',$2,$3,'{\"size\":1000}')", [piece, assurance, target]);
  const actions: [string, unknown[]][] = [
   ["select public.mon_conge_locataire($1)", [org]],
   ["select public.deposer_ma_piece($1,$2,$3,'application/pdf',1000,'piece-fictive')", [org, demande, piece]],
   ["select public.deposer_mon_attestation($1,$2,'application/pdf',1000,'assurance-fictive','Assurance fictive',public.aujourdhui_paris()+365)", [org, assurance]],
   ["select public.envoyer_message_locataire($1,'Message du colocataire fictif')", [org]],
  ];
  await as(target);
  await db.query("savepoint actions_occuper");
  for (const [sql, args] of actions) expect(await fail(sql, args)).toBe("");
  await db.query("rollback to savepoint actions_occuper");
  await admin();
  await db.query("update public.bail_personnes set date_depart=public.aujourdhui_paris()-1 where bail_id=$1 and person_id=$2", [bail, person]);
  await as(target);
  for (const [sql, args] of actions) expect(await fail(sql, args)).toMatch(/Accès refusé.*quitté ce logement/);
  expect((await db.query("select public.mon_depart_individuel_locataire($1) as parti", [org])).rows).toEqual([{ parti: true }]);
  expect((await db.query("select * from public.mon_bail_locataire($1)", [org])).rows).toHaveLength(0);

  await admin();
  await db.query("update public.baux set etat='preavis', date_fin=public.aujourdhui_paris() where id=$1", [bail]);
  const { rows: [{ id: edl }] } = await db.query("insert into public.etats_des_lieux (organization_id,bail_id,type) values ($1,$2,'sortie') returning id", [org, bail]);
  await as(owner);
  await db.query("select public.generer_grille_edl($1)", [edl]);
  await db.query("update public.edl_lignes set etat='bon' where edl_id=$1", [edl]);
  await db.query("select public.signer_edl_avec_preuve($1,'pdf_signe',$2,'application/pdf',1000,gen_random_uuid()::text)", [edl, `${org}/edl-signe-apres-depart.pdf`]);
  await admin();
  const { rows: [{ preuve_signature_document: documentId }] } = await db.query("select preuve_signature_document from public.etats_des_lieux where id=$1", [edl]);
  await as(target);
  expect((await db.query("select * from public.mes_pdf_edl_locataire($1)", [org])).rows).toEqual([{ edl_id: edl, document_id: documentId }]);
  expect((await db.query("select document_id from public.mon_document_locataire($1,$2)", [org, documentId])).rows).toEqual([{ document_id: documentId }]);
  await as(other);
  expect((await db.query("select * from public.mes_pdf_edl_locataire($1)", [org])).rows).toEqual([]);
 });
 async function preparerColocationQuittee() {
  await as(target);
  await reply();
  await admin();
  const { rows: [{ id: titulaire }] } = await db.query("insert into persons(organization_id,nom) values($1,'Titulaire fictif') returning id", [org]);
  const { rows: [{ id: bien }] } = await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'Bien fictif','immeuble','12 rue fictive','45000','Orléans',false) returning id", [org]);
  const { rows: [{ id: lot }] } = await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Logement A','loue') returning id", [org, bien]);
  const { rows: [{ id: bail }] } = await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,created_at,loyer_hc,charges)
    values($1,$2,$3,'colocation','actif',aujourdhui_paris()-160,now()-interval '160 days',600,40) returning id`, [org, lot, titulaire]);
  await db.query("insert into bail_personnes(organization_id,bail_id,person_id,role,date_depart,date_solidarite_fin) values($1,$2,$3,'colocataire',aujourdhui_paris()-70,aujourdhui_paris()-40)", [org, bail, person]);
  return { bail, bien, titulaire };
 }
 it("un nouveau bail en préparation rend le dépôt possible sans permettre le congé de l’ancien bail", async () => {
  const { bail, bien, titulaire } = await preparerColocationQuittee();
  const { rows: [{ id: lot }] } = await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Logement B','disponible') returning id", [org, bien]);
  const { rows: [{ id: nouveau }] } = await db.query("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges) values($1,$2,$3,'nu','brouillon',aujourdhui_paris()+15,600,40) returning id", [org, lot, titulaire]);
  await as(target);
  expect((await db.query("select mon_depart_individuel_locataire($1) parti", [org])).rows).toEqual([{ parti: true }]);
  const parti = async () => (await db.query("select mon_depart_individuel_locataire($1) parti", [org])).rows[0].parti;
  await admin();
  await db.query("insert into bail_personnes(organization_id,bail_id,person_id,role) values($1,$2,$3,'garant')", [org, nouveau, person]);
  await as(target);
  expect(await parti()).toBe(true);
  await admin();
  await db.query("update bail_personnes set role='colocataire' where bail_id=$1 and person_id=$2", [nouveau, person]);
  const ancienLot = (await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Logement antérieur','disponible') returning id", [org, bien])).rows[0].id;
  const ancienBail = (await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,created_at,loyer_hc,charges)
    values($1,$2,$3,'colocation','termine',aujourdhui_paris()-240,aujourdhui_paris()-100,now()-interval '240 days',600,40) returning id`, [org, ancienLot, titulaire])).rows[0].id;
  await db.query(`insert into bail_personnes(organization_id,bail_id,person_id,role,date_depart)
    values($1,$2,$3,'colocataire',aujourdhui_paris()-120)`, [org, ancienBail, person]);
  await db.query("update baux set date_debut=aujourdhui_paris()-71 where id=$1", [nouveau]);
  await as(target);
  expect(await parti()).toBe(true);
  await admin();
  await db.query("update baux set date_debut=aujourdhui_paris()-730 where id=$1", [nouveau]);
  await as(target);
  expect(await parti()).toBe(true);
  await admin();
  await db.query("update baux set date_debut=aujourdhui_paris()+15 where id=$1", [nouveau]);
  await db.query("savepoint bail_termine");
  await db.query("update baux set etat='termine', date_fin=aujourdhui_paris()+16 where id=$1", [nouveau]);
  await as(target);
  expect(await parti()).toBe(true);
  await admin();
  await db.query("rollback to bail_termine");
  await db.query("release savepoint bail_termine");
  await db.query(`update baux set date_debut=aujourdhui_paris()-70,
    created_at=(aujourdhui_paris()-73)::timestamp at time zone 'Europe/Paris' where id=$1`, [nouveau]);
  await as(target);
  expect(await parti()).toBe(false);
  await admin();
  await db.query("update baux set date_debut=null where id=$1", [nouveau]);
  await as(target);
  expect(await parti()).toBe(false);
  await admin();
  await db.query("update baux set created_at=now()-interval '2 years' where id=$1", [nouveau]);
  await as(target);
  expect(await parti()).toBe(true);
  await admin();
  await db.query(`update baux set date_debut=aujourdhui_paris()-70,
    created_at=(aujourdhui_paris()-100)::timestamp at time zone 'Europe/Paris' where id=$1`, [nouveau]);
  await as(target);
  expect(await parti()).toBe(false);
  await admin();
  await db.query(`update baux set created_at=(aujourdhui_paris()-101)::timestamp at time zone 'Europe/Paris' where id=$1`, [nouveau]);
  await as(target);
  expect(await parti()).toBe(true);
  await admin();
  await db.query(`update baux set created_at=(aujourdhui_paris()-100)::timestamp at time zone 'Europe/Paris' where id=$1`, [nouveau]);
  await db.query("update bail_personnes set date_depart=aujourdhui_paris()-1 where bail_id=$1 and person_id=$2", [nouveau, person]);
  await as(target);
  expect(await parti()).toBe(true);
  await admin();
  await db.query("update bail_personnes set date_depart=null where bail_id=$1 and person_id=$2", [nouveau, person]);
  await db.query("update memberships set status='inactive' where account_id=$1 and organization_id=$2 and role='locataire'", [target, org]);
  await as(target);
  expect(await parti()).toBe(true);
  await admin();
  await db.query("update memberships set status='active' where account_id=$1 and organization_id=$2 and role='locataire'", [target, org]);
  await as(target);
  expect(await parti()).toBe(false);
  expect((await db.query("select mon_dernier_bail_locataire($1) id", [org])).rows).toEqual([{ id: bail }]);
  await admin();
  const { rows: [{ id: demande }] } = await db.query("insert into pieces_demandees(organization_id,person_id,type,libelle) values($1,$2,'justificatif','Dossier du nouveau bail') returning id", [org, person]);
  const piece = `${org}/${nouveau}.pdf`;
  await db.query("insert into storage.objects(bucket_id,name,owner,metadata) values('documents',$1,$2,'{\"size\":1000}')", [piece, target]);
  await as(target);
  const refusConge = await fail("select mon_conge_locataire($1)", [org]);
  const refusDepot = await fail("select deposer_ma_piece($1,$2,$3,'application/pdf',1000,'piece-nouveau-bail')", [org, demande, piece]);
  const refusMessage = await fail("select envoyer_message_locataire($1,'Message fictif sur le nouveau bail')", [org]);
  expect([refusDepot, refusMessage]).toEqual(["", ""]);
  expect(refusConge).toMatch(/Aucun bail actif à votre nom/);
  expect((await db.query("select mon_depart_individuel_locataire($1) parti", [org])).rows).toEqual([{ parti: false }]);
  await admin();
  expect((await db.query("select document_id is not null and satisfaite_le is not null as deposee from pieces_demandees where id=$1", [demande])).rows).toEqual([{ deposee: true }]);
  expect((await db.query("select person_id from messages where organization_id=$1 and texte='Message fictif sur le nouveau bail'", [org])).rows).toEqual([{ person_id: person }]);
  expect((await db.query("select id from intentions_conge where bail_id=$1", [bail])).rows).toEqual([]);
 });
 it("le départ et la solidarité restent propres au colocataire et à son espace", async () => {
  const { bail, titulaire } = await preparerColocationQuittee();
  await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'locataire')", [other, org]);
  await db.query("update persons set account_id=$1 where id=$2", [other, titulaire]);
  const { rows: [{ id: secondEspace }] } = await db.query("insert into organizations(name,type,status) values('Deuxième espace fictif','proprietaire_direct','active') returning id");
  await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'locataire')", [target, secondEspace]);
  await db.query("insert into persons(organization_id,nom,account_id) values($1,'Même locataire, espace distinct',$2)", [secondEspace, target]);
  await db.query(`update bail_personnes set date_solidarite_fin=(date_trunc('month',aujourdhui_paris())-interval '1 month 1 day')::date
    where bail_id=$1 and person_id=$2`, [bail, person]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    values($1,$2,(date_trunc('month',aujourdhui_paris())-interval '1 month')::date,aujourdhui_paris()-10,600,40,640)`, [org, bail]);
  await as(target);
  expect((await db.query("select mon_depart_individuel_locataire($1) ici, mon_depart_individuel_locataire($2) ailleurs", [org, secondEspace])).rows)
    .toEqual([{ ici: true, ailleurs: false }]);
  expect((await db.query("select statut from mon_echeancier_locataire($1)", [org])).rows).toEqual([{ statut: "hors_engagement" }]);
  await as(other);
  expect((await db.query("select statut from mon_echeancier_locataire($1)", [org])).rows).toEqual([{ statut: "impaye" }]);
 });
 it("le montant historique borne les mois concernés et conserve la dette d’un nouveau bail actif", async () => {
  const { bail, bien } = await preparerColocationQuittee();
  await db.query(`update bail_personnes set date_solidarite_fin=(date_trunc('month',aujourdhui_paris()) - interval '1 month 1 day')::date
    where bail_id=$1 and person_id=$2`, [bail, person]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    select $1,$2,(date_trunc('month',aujourdhui_paris()) - v.mois * interval '1 month')::date,
           aujourdhui_paris()-v.jours,600,40,640
    from (values (3,80),(2,40),(1,20)) as v(mois,jours) on conflict do nothing`, [org, bail]);
  await as(target);
  const solde = async () => Number((await db.query("select mon_reste_du_historique_locataire($1) montant", [org])).rows[0].montant);
  expect(await solde()).toBe(1280);
  expect((await db.query("select statut from mon_echeancier_locataire($1)", [org])).rows)
    .toEqual([{ statut: "impaye" }, { statut: "impaye" }, { statut: "hors_engagement" }]);
  expect((await db.query("select mon_lot_locataire($1) as lot", [org])).rows).toEqual([{ lot: null }]);
  await admin();
  await db.query("update bail_personnes set date_solidarite_fin=null where bail_id=$1 and person_id=$2", [bail, person]);
  await as(target);
  expect(await solde()).toBe(1920);
  await admin();
  await db.query(`update bail_personnes set date_solidarite_fin=(date_trunc('month',aujourdhui_paris()) - interval '1 month 1 day')::date
    where bail_id=$1 and person_id=$2`, [bail, person]);
  const { rows: [{ id: lot }] } = await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Logement B','loue') returning id", [org, bien]);
  const { rows: [{ id: nouveau }] } = await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,created_at,loyer_hc,charges)
    values($1,$2,$3,'nu','actif',aujourdhui_paris()-30,now()-interval '1 day',450,50) returning id`, [org, lot, person]);
  await db.query("insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) values($1,$2,date_trunc('month',aujourdhui_paris())::date,aujourdhui_paris()-2,450,50,500)", [org, nouveau]);
  await as(target);
  expect(await solde()).toBe(1780);
  expect((await db.query("select mon_lot_locataire($1) as lot", [org])).rows).toEqual([{ lot }]);
  expect((await db.query("select statut from mon_echeancier_locataire($1) where montant_du=500", [org])).rows).toEqual([{ statut: "impaye" }]);
  await as(owner);
  expect(await solde()).toBe(0);
 });
 it.each([
  [false, -1, "solidarite_a_verifier", 0],
  [false, 0, "impaye", 640],
  [false, 1, "impaye", 640],
  [true, -1, "solidarite_a_verifier", 0],
  [true, 0, "impaye", 640],
  [true, 1, "impaye", 640],
 ])("borne le terme selon sa période (à terme échu %s, fin du mois décalée de %i jour)", async (termeEchu, decalage, statut, montant) => {
  const { bail } = await preparerColocationQuittee();
  await db.query(`update bail_personnes set date_depart=(date_trunc('month',aujourdhui_paris())-interval '3 months')::date,
    date_solidarite_fin=(date_trunc('month',aujourdhui_paris())-interval '1 month 1 day')::date+$3::int
    where bail_id=$1 and person_id=$2`, [bail, person, decalage]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    select $1,$2,mois,case when $3 then (mois+interval '1 month 4 days')::date else mois+4 end,600,40,640
    from (select (date_trunc('month',aujourdhui_paris())-interval '2 months')::date as mois) t`, [org, bail, termeEchu]);
  await as(target);
  expect((await db.query("select statut from mon_echeancier_locataire($1)", [org])).rows).toEqual([{ statut }]);
  expect(Number((await db.query("select mon_reste_du_historique_locataire($1) montant", [org])).rows[0].montant)).toBe(montant);
 });
 it("traite le dernier terme proratisé jusqu’au jour de fin réel du bail", async () => {
  const { bail } = await preparerColocationQuittee();
  await db.query("update baux set date_fin=(date_trunc('month',aujourdhui_paris())-interval '1 month')::date+4 where id=$1", [bail]);
  await db.query(`update bail_personnes set date_depart=(date_trunc('month',aujourdhui_paris())-interval '2 months')::date,
    date_solidarite_fin=(select date_fin from baux where id=$1)
    where bail_id=$1 and person_id=$2`, [bail, person]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du,prorata)
    select $1,$2,(date_trunc('month',aujourdhui_paris())-interval '1 month')::date,aujourdhui_paris()-1,90,10,100,true`, [org, bail]);
  await as(target);
  expect((await db.query("select statut from mon_echeancier_locataire($1)", [org])).rows).toEqual([{ statut: "impaye" }]);
  expect(Number((await db.query("select mon_reste_du_historique_locataire($1) montant", [org])).rows[0].montant)).toBe(100);
 });
 it("le premier jour inclus rend le terme à vérifier et un terme partiel antérieur reste dans le solde", async () => {
  const { bail } = await preparerColocationQuittee();
  await db.query(`update bail_personnes set date_depart=aujourdhui_paris()-90,
    date_solidarite_fin=(date_trunc('month',aujourdhui_paris())-interval '1 month')::date where bail_id=$1 and person_id=$2`, [bail, person]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    select $1,$2,(date_trunc('month',aujourdhui_paris())-n*interval '1 month')::date,aujourdhui_paris()-20*n,600,40,640
    from generate_series(1,2) n`, [org, bail]);
  await db.query("insert into encaissements(organization_id,bail_id,date_paiement,montant) values($1,$2,aujourdhui_paris()-1,300)", [org, bail]);
  await as(target);
  const termes = (await db.query("select bail_id, date_echeance::text, statut from mon_echeancier_locataire($1)", [org])).rows;
  expect(termes).toEqual([
    { bail_id: bail, date_echeance: expect.any(String), statut: "partiel" },
    { bail_id: bail, date_echeance: expect.any(String), statut: "solidarite_a_verifier" },
  ]);
  expect(Number((await db.query("select mon_reste_du_historique_locataire($1) montant", [org])).rows[0].montant)).toBe(340);
 });
 it("garde le statut normal des échéances jusqu’au jour du départ inclus", async () => {
  const { bail } = await preparerColocationQuittee();
  await db.query("update bail_personnes set date_depart=aujourdhui_paris(),date_solidarite_fin=aujourdhui_paris() where bail_id=$1 and person_id=$2", [bail, person]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    select $1,$2,(date_trunc('month',aujourdhui_paris())+interval '1 month')::date,aujourdhui_paris()+35,600,40,640`, [org, bail]);
  await as(target);
  expect((await db.query("select statut from mon_echeancier_locataire($1)", [org])).rows).toEqual([{ statut: "attendu" }]);
  expect((await db.query("select mon_depart_individuel_locataire($1) parti", [org])).rows).toEqual([{ parti: false }]);
 });
 // S15 (septième relecture de la PR #378) : seul un terme resté dû change de statut après la fin de l’engagement.
 it("un terme soldé après la fin de l’engagement reste « payé » pour l’ancien colocataire", async () => {
  const { bail } = await preparerColocationQuittee();
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    select $1,$2,date_trunc('month',aujourdhui_paris())::date,aujourdhui_paris()-1,600,40,640`, [org, bail]);
  await as(target);
  expect((await db.query("select statut from mon_echeancier_locataire($1)", [org])).rows).toEqual([{ statut: "hors_engagement" }]);
  await admin();
  await db.query("insert into encaissements(organization_id,bail_id,date_paiement,montant) values($1,$2,aujourdhui_paris(),640)", [org, bail]);
  await as(target);
  expect((await db.query("select statut, montant_couvert from mon_echeancier_locataire($1)", [org])).rows).toEqual([{ statut: "paye", montant_couvert: "640.00" }]);
  expect(Number((await db.query("select mon_reste_du_historique_locataire($1) montant", [org])).rows[0].montant)).toBe(0);
 });
 it("refuse un retour sur une définition modifiée et conserve les autres fonctions", async () => {
  const signature = "public.mon_dernier_bail_locataire(uuid)";
  const lire = async (sig: string) => (await db.query("select pg_get_functiondef($1::regprocedure) as ddl", [sig])).rows[0].ddl as string;
  const dernierBail = await lire(signature);
  const echeancier = await lire("public.mon_echeancier_locataire(uuid)");
  const definitionDifferente = dernierBail.replace("b.id desc limit 1", "b.id asc limit 1");
  expect(definitionDifferente).not.toBe(dernierBail);
  await db.query(definitionDifferente);
  const script = readFileSync("supabase/retours-arriere/20261129210823_depart_locataire_par_bail.retour.sql", "utf8");
  expect(await fail(script)).toContain("Lecture locataire inattendue : " + signature);
  expect(await lire("public.mon_echeancier_locataire(uuid)")).toBe(echeancier);
  expect(await lire(signature)).toBe(definitionDifferente);
 });
 it("vérifie la forme du contrôle de départ et restaure sa définition exacte", async () => {
  const signature = "public.mon_depart_individuel_locataire(uuid)";
  const retour = readFileSync("supabase/retours-arriere/20261129210823_depart_locataire_par_bail.retour.sql", "utf8");
  const migrationPrecedente = readFileSync("supabase/migrations/20261128053102_etat_des_lieux_archive_locataire.sql", "utf8");
  const ancienne = migrationPrecedente.split(`create or replace function ${signature.replace("(uuid)", "(p_org uuid)")}`)[1]?.match(/as \$\$([\s\S]+?)\$\$;/)?.[1];
  expect(ancienne).toBeTruthy();
  const lecture = async () => (await db.query("select pg_get_functiondef($1::regprocedure) as ddl, prosrc as corps from pg_proc where oid=$1::regprocedure", [signature])).rows[0];
  const initiale = await lecture();
  await db.query(initiale.ddl.replace("with dernier_depart", "with  dernier_depart"));
  expect(await fail(retour)).toContain("Lecture locataire inattendue : " + signature);
  expect((await lecture()).corps).not.toBe(initiale.corps);
  await db.query(initiale.ddl);
  // Les retours se jouent dans l’ordre inverse du manifeste : celui de 20261130150000 rend d’abord à
  // `mon_plan_apurement` le filtre que ce retour attend.
  await db.query(readFileSync(RETOUR_PLAN_TITULAIRE, "utf8"));
  await db.query(retour);
  expect((await lecture()).corps).toBe(ancienne);
  await db.query(retour);
  expect((await lecture()).corps).toBe(ancienne);
  await db.query(readFileSync("supabase/migrations/20261129210823_depart_locataire_par_bail.sql", "utf8"));
  expect(await lecture()).toEqual(initiale);
 });
 // R4 (septième relecture de la PR #378) : le retour supprime puis recrée l’échéancier du locataire ; une fonction recréée
 // reprend les droits par défaut (exécution ouverte à PUBLIC, donc à anon) si le retour ne les retire pas.
 it("le retour de la suite locataire recrée l’échéancier sans le rouvrir à anon ni à public", async () => {
  const signature = "public.mon_echeancier_locataire(uuid)";
  const droits = async () => (await db.query(`select has_function_privilege('anon', p.oid, 'execute') as anon,
      exists (select from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0 and a.privilege_type = 'EXECUTE') as public,
      has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
      has_function_privilege('service_role', p.oid, 'execute') as service_role,
      pg_get_function_result(p.oid) as colonnes, p.oid::int as oid
    from pg_proc p where p.oid = $1::regprocedure`, [signature])).rows[0];
  const avant = await droits();
  expect(avant).toMatchObject({ anon: false, public: false, authenticated: true, service_role: true });
  await db.query(readFileSync(RETOUR_PLAN_TITULAIRE, "utf8"));
  await db.query(readFileSync("supabase/retours-arriere/20261129210823_depart_locataire_par_bail.retour.sql", "utf8"));
  const apres = await droits();
  // La fonction a bien été recréée (nouvel identifiant, colonnes d’avant la suite locataire)…
  expect(apres.oid).not.toBe(avant.oid);
  expect(apres.colonnes).not.toContain("bail_id uuid");
  // …et ses droits sont ceux d’avant : ni anon ni PUBLIC, les comptes connectés et le service seuls.
  expect(apres).toMatchObject({ anon: false, public: false, authenticated: true, service_role: true });
 });
 it("un bail finalisé affiche ses termes au décompte sans les réclamer au locataire principal", async () => {
  await as(target);
  await reply();
  await admin();
  const { rows: [{ id: bien }] } = await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'Bien fictif','immeuble','12 rue fictive','45000','Orléans',false) returning id", [org]);
  const { rows: [{ id: lot }] } = await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Logement fictif','disponible') returning id", [org, bien]);
  const { rows: [{ id: bail }] } = await db.query("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,loyer_hc,charges) values($1,$2,$3,'nu','termine',aujourdhui_paris()-160,aujourdhui_paris(),600,40) returning id", [org, lot, person]);
  await db.query(`insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    select $1,$2,(date_trunc('month',aujourdhui_paris()) - n * interval '1 month')::date,
           aujourdhui_paris()-20*n,600,40,640 from generate_series(1,3) n on conflict do nothing`, [org, bail]);
  await db.query("insert into restitutions(organization_id,bail_id,date_remise_cles,delai_mois,depot,statut,solde,date_emission) values($1,$2,aujourdhui_paris(),1,0,'finalise',-1920,aujourdhui_paris())", [org, bail]);
  await as(target);
  expect((await db.query("select statut from mon_echeancier_locataire($1)", [org])).rows).toEqual(Array(3).fill({ statut: "au_decompte" }));
  expect(Number((await db.query("select mon_reste_du_historique_locataire($1) montant", [org])).rows[0].montant)).toBe(0);
 });
 it("le même locataire conserve son historique après la clôture, et le serveur refuse un nouvel envoi", async () => {
  await as(target);
  await reply();
  await admin();
  const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'Immeuble fictif','immeuble','Rue fictive','45000','Orléans',false) returning id", [org])).rows[0].id;
  const lot = (await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'Appartement fictif','preavis') returning id", [org, bien])).rows[0].id;
  const bail = (await db.query("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,loyer_hc,charges) values($1,$2,$3,'nu','preavis',current_date-90,current_date,600,40) returning id", [org, lot, person])).rows[0].id;
  const edl = (await db.query("insert into etats_des_lieux(organization_id,bail_id,type) values($1,$2,'sortie') returning id", [org, bail])).rows[0].id;
  await as(owner);
  await db.query("select generer_grille_edl($1)", [edl]);
  await db.query("update edl_lignes set etat='bon' where edl_id=$1", [edl]);
  await db.query("select signer_edl_avec_preuve($1,'pdf_signe',$2,'application/pdf',1000,gen_random_uuid()::text)", [edl, org + "/edl-fictif.pdf"]);
  await as(target);
  await db.query("select envoyer_message_locataire($1,$2)", [org, "Message fictif avant la sortie"]);
  await as(owner);
  await db.query("select terminer_bail($1)", [bail]);
  await admin();
  const fichier = (await db.query("select preuve_signature_document from etats_des_lieux where id=$1", [edl])).rows[0].preuve_signature_document;
  await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'locataire')", [other,org]);
  await db.query("insert into persons(organization_id,account_id,nom) values($1,$2,'Autre locataire fictif')", [org,other]);
  await as(target);
  expect(await fail("select envoyer_message_locataire($1,$2)", [org, "Message fictif après la sortie"])).toMatch(/Accès refusé/);
  expect((await db.query("select texte from mes_messages_locataire($1)", [org])).rows).toEqual([{ texte: "Message fictif avant la sortie" }]);
  expect((await db.query("select id, etat from mes_edl_locataire($1)", [org])).rows).toEqual([{ id: edl, etat: "signe" }]);
  expect((await db.query("select document_id from mes_pieces_locataire($1) where document_id=$2", [org,fichier])).rows).toEqual([{ document_id: fichier }]);
  expect((await db.query("select document_id from mon_document_locataire($1,$2)", [org,fichier])).rows).toEqual([{ document_id: fichier }]);
  expect((await db.query("select * from chemins_pieces_locataire() chemin where chemin=$1", [org + "/edl-fictif.pdf"])).rowCount).toBe(1);
  await db.query("select log_document_access($1,'consultation')", [fichier]);
  await as(other);
  expect((await db.query("select document_id from mon_document_locataire($1,$2)", [org,fichier])).rows).toEqual([]);
  expect((await db.query("select * from chemins_pieces_locataire() chemin where chemin=$1", [org + "/edl-fictif.pdf"])).rowCount).toBe(0);
  expect(await fail("select log_document_access($1,'consultation')", [fichier])).toMatch(/acces refuse/);
 });
 it("le refus est définitif pour ce lien et ne donne aucun accès",async()=>{
  await as(target);expect(await reply(false)).toMatchObject({etat:"refusee"});expect(await reply()).toMatchObject({etat:"refusee",erreur:expect.any(String)});
  await admin();expect((await db.query("select * from memberships where account_id=$1",[target])).rows).toHaveLength(0);
  await as(owner);expect((await prepare()).id).not.toBe(invite);
 });
 it("l’expiration est visible avant réponse et empêche d’accepter",async()=>{
  await db.query("update invitations_locataires set expire_le=now()-interval '1 second' where id=$1",[invite]);
  await as(target);expect((await db.query("select * from mes_invitations_locataire($1)",[invite])).rows[0].etat).toBe("expiree");expect(await reply()).toMatchObject({etat:"expiree",erreur:expect.any(String)});
  await admin();expect((await db.query("select * from memberships where account_id=$1",[target])).rows).toHaveLength(0);
 });
 it("une nouvelle invitation conserve l’ancienne expirée",async()=>{
  await db.query("update invitations_locataires set expire_le=now()-interval '1 day' where id=$1",[invite]);await as(owner);expect((await prepare()).id).not.toBe(invite);
  expect((await db.query("select etat from invitations_locataires where id=$1",[invite])).rows[0].etat).toBe("expiree");
 });
 it("annulation gestionnaire et acceptation ensuite refusée",async()=>{
  await as(owner);await db.query("select annuler_invitation_locataire($1)",[invite]);await as(target);expect(await reply()).toMatchObject({etat:"annulee"});
 });
 it("annuler après acceptation ne prétend pas révoquer l’accès",async()=>{
  await as(target);await reply();await as(owner);
  expect(await fail("select annuler_invitation_locataire($1)",[invite])).toMatch(/déjà été acceptée/);
  await admin();expect((await db.query("select status from memberships where account_id=$1 and organization_id=$2",[target,org])).rows).toEqual([{status:"active"}]);
  expect((await db.query("select etat from invitations_locataires where id=$1",[invite])).rows[0].etat).toBe("acceptee");
  expect((await db.query("select id from audit_log where organization_id=$1 and action='invitation_locataire_annulee'",[org])).rows).toHaveLength(0);
 });
 it("refus et expiration annoncés sans fausse annulation ; répétition annulée stable",async()=>{
  await as(target);await reply(false);await as(owner);
  expect(await fail("select annuler_invitation_locataire($1)",[invite])).toMatch(/déjà été refusée/);
  invite=(await prepare()).id;await admin();await db.query("update invitations_locataires set expire_le=now()-interval '1 second' where id=$1",[invite]);await as(owner);
  expect(await fail("select annuler_invitation_locataire($1)",[invite])).toMatch(/expiré/);
  invite=(await prepare()).id;await db.query("select annuler_invitation_locataire($1)",[invite]);await db.query("select annuler_invitation_locataire($1)",[invite]);await admin();
  expect((await db.query("select id from audit_log where organization_id=$1 and action='invitation_locataire_annulee'",[org])).rows).toHaveLength(1);
 });
 it("autre compte : aucune lecture ni réponse ni annulation",async()=>{
  await as(other);expect((await db.query("select * from invitations_locataires")).rows).toHaveLength(0);expect((await db.query("select * from mes_invitations_locataire($1)",[invite])).rows).toHaveLength(0);
  expect(await fail("select repondre_invitation_locataire($1,true)",[invite])).toMatch(/introuvable/);expect(await fail("select annuler_invitation_locataire($1)",[invite])).toMatch(/Accès refusé/);
  expect(await fail("select preparer_invitation_locataire($1,$2)",[org,person])).toMatch(/Accès refusé/);
 });
 it("le destinataire ne modifie jamais directement l’état",async()=>{
  await as(target);expect(await fail("update invitations_locataires set etat='acceptee' where id=$1",[invite])).toMatch(/permission denied/);
  expect(await fail("select noter_envoi_invitation_locataire($1,true)",[invite])).toMatch(/Accès refusé/);
 });
 it("adresse de la fiche modifiée après invitation : refus",async()=>{
  await db.query("update persons set email='autre@example.invalid' where id=$1",[person]);await as(target);expect(await fail("select repondre_invitation_locataire($1,true)",[invite])).toMatch(/fiche a changé/);
 });
 it("adresse Auth modifiée ou non confirmée : refus",async()=>{
  await db.query("update auth.users set email_confirmed_at=null where id=$1",[target]);await as(target);expect(await fail("select repondre_invitation_locataire($1,true)",[invite])).toMatch(/adresse/);
  expect((await db.query("select * from mes_invitations_locataire($1)",[invite])).rows).toHaveLength(0);
 });
 it("un rôle existant différent n’est jamais remplacé",async()=>{
  await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'agent')",[target,org]);await as(target);
  expect(await fail("select repondre_invitation_locataire($1,true)",[invite])).toMatch(/autre accès/);
 });
 it("un accès désactivé n’est pas réactivé par une invitation",async()=>{
  await db.query("insert into memberships(account_id,organization_id,role,status) values($1,$2,'locataire','inactive')",[target,org]);await as(target);
  expect(await fail("select repondre_invitation_locataire($1,true)",[invite])).toMatch(/autre accès/);
 });
 it("ne change pas les accès déjà actifs",async()=>{
  await as(target);await reply();await as(owner);expect(await prepare()).toMatchObject({etat:"deja_actif"});
 });
 it("trace un échec d’envoi sans prétendre avoir envoyé",async()=>{
  await as(owner);await db.query("select noter_envoi_invitation_locataire($1,false)",[invite]);
  expect((await db.query("select envoye_le,erreur_envoi from invitations_locataires where id=$1",[invite])).rows[0]).toEqual({envoye_le:null,erreur_envoi:true});
  await db.query("select noter_envoi_invitation_locataire($1,true)",[invite]);expect((await db.query("select envoye_le,erreur_envoi from invitations_locataires where id=$1",[invite])).rows[0]).toMatchObject({envoye_le:expect.any(Date),erreur_envoi:false});
 });
 it("un espace en essai ouvert peut inviter",async()=>{
  await db.query("select tache_systeme()");await db.query("update organizations set status='essai',essai_fin=now()+interval '10 days' where id=$1",[org]);await db.query("select set_config('gerimmo.systeme','',true)");await as(owner);expect((await prepare()).id).toBe(invite);
 });
 it("suspension : préparation gérant refusée, réponse locataire conservée",async()=>{
  await db.query("select tache_systeme()");await db.query("update organizations set status='suspendue' where id=$1",[org]);await db.query("select set_config('gerimmo.systeme','',true)");await as(owner);expect(await fail("select preparer_invitation_locataire($1,$2)",[org,person])).toMatch(/invitations/);await as(target);expect(await reply()).toMatchObject({etat:"acceptee"});
 });
 it("les fonctions restent interdites à l’anonyme",async()=>{
  await db.query("set local role anon");expect(await fail("select preparer_invitation_locataire($1,$2)",[org,person])).toMatch(/permission denied/);expect(await fail("select mes_invitations_locataire(null)")).toMatch(/permission denied/);
 });
});
it("l’état visuel expire à la frontière exacte",()=>{expect(etatInvitation({id:"x",etat:"en_attente",cree_le:"2026-01-01",expire_le:"2026-01-31T00:00:00Z"},Date.parse("2026-01-31T00:00:00Z"))).toBe("expiree");});
