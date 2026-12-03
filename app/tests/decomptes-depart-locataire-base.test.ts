import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

const VERSION = "20261203124000";
const NOM = `${VERSION}_decomptes_depart_locataire`;
const SIGNATURES = ["public.mes_decomptes_depart_locataire(uuid,uuid[])", "public.pdf_decomptes_depart_finalises(uuid,uuid[],boolean)"];
const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

it("le registre et la procédure couvrent l’aller et le retour de la lecture du décompte", () => {
  expect(readFileSync("e2e/local/ordre-migrations.txt", "utf8").split(/\r?\n/).filter(f => f === `${NOM}.sql`)).toHaveLength(1);
  expect(retour.match(/delete from supabase_migrations\.schema_migrations[^;]*;/g)).toEqual([
    `delete from supabase_migrations.schema_migrations where version = '${VERSION}';`,
  ]);
  expect(readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8")).toContain(`${NOM}.retour.sql`);
});

describe.skipIf(!url)("PDF du décompte de départ (base fictive)", () => {
  let db: Client;
  beforeAll(async () => {
    const cible = new URL(url!);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(cible.hostname) || !cible.pathname.includes("ci_")) {
      throw new Error("Une base de recette locale est obligatoire.");
    }
    db = new Client({ connectionString: url });
    await db.connect();
  });
  afterAll(async () => { await db?.end(); });

  it("ne lit que le PDF partagé et accessible du bail dont le terme a été repris", async () => {
    await db.query("begin");
    try {
      const id = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(sql, params)).rows[0].id;
      const compte = () => id(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current)
        values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated',$1,'x',now(),'{}','{}',now(),now(),'','','','','') returning id`, [`${randomUUID()}@example.invalid`]);
      const occupant = await compte(), voisin = await compte(), bailleur = await compte();
      const org = await id("insert into organizations(name,type,status) values('TEST Décompte','proprietaire_direct','active') returning id");
      await db.query("insert into memberships(account_id,organization_id,role,status) values($1,$2,'locataire','inactive'),($3,$2,'locataire','active'),($4,$2,'proprietaire_direct','active')", [occupant, org, voisin, bailleur]);
      const personne = await id("insert into persons(organization_id,nom,account_id) values($1,'TEST Sortant',$2) returning id", [org, occupant]);
      const personneVoisine = await id("insert into persons(organization_id,nom,account_id) values($1,'TEST Autre bail',$2) returning id", [org, voisin]);
      const bien = await id("insert into biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'TEST Bien','appartement','Rue fictive','45000','Orléans') returning id", [org]);
      const lot = await id("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'TEST Lot','disponible') returning id", [org, bien]);
      const bail = await id(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,loyer_hc,charges,jour_echeance)
        values($1,$2,$3,'nu','termine',public.aujourdhui_paris()-120,public.aujourdhui_paris()-1,600,40,1) returning id`, [org, lot, personne]);
      await db.query(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
        select $1,$2,terme,600,40,640,terme from (select (date_trunc('month',public.aujourdhui_paris()) - interval '1 month')::date terme) t`, [org, bail]);
      const restitution = await id(`insert into restitutions(organization_id,bail_id,date_remise_cles,delai_mois,impayes,solde,statut,date_emission)
        values($1,$2,public.aujourdhui_paris()-1,1,640,-640,'finalise',public.aujourdhui_paris()) returning id`, [org, bail]);
      await db.query(`insert into alerts (organization_id,type,titre,details,created_at)
        values($1,'decompte','Décompte à envoyer',jsonb_build_object('restitution_id',$2::text,'bail_id',$3::text), (public.aujourdhui_paris() + time '12:00') at time zone 'Europe/Paris')`, [org, restitution, bail]);
      const document = async (partage: boolean, lienPersonne: string, titre = "Décompte de restitution — TEST Sortant", heure = "13:00") => {
        const doc = await id(`insert into documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte,partage_le,created_at)
          values($1::uuid,'courrier',$2,$1::uuid::text||'/'||gen_random_uuid()||'.pdf','application/pdf',32,$3,case when $4 then now() end,(public.aujourdhui_paris() + $5::time) at time zone 'Europe/Paris') returning id`, [org, titre, randomUUID(), partage, heure]);
        await db.query("insert into document_liens(organization_id,document_id,entite,entite_id) values($1,$2,'bail',$3),($1,$2,'personne',$4)", [org, doc, bail, lienPersonne]);
        return doc;
      };
      await document(true, personne, undefined, "11:00");
      await document(false, personne, undefined, "11:01");
      await document(true, personneVoisine, undefined, "11:02");
      await document(true, personne, "Décompte de charges annuelles — TEST Sortant");
      const lire = async (qui: string | null, baux: string[] = [bail], commeGerant = false) => {
        await db.query("reset role");
        const identite = qui ? { sub: qui } : {};
        await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ ...identite, role: "authenticated", aal: "aal2" })]);
        await db.query("set local role authenticated");
        return (await db.query(commeGerant ? "select * from public.pdf_decomptes_depart_finalises($1,$2,false)"
          : "select * from public.mes_decomptes_depart_locataire($1,$2)", [org, baux])).rows;
      };
      expect(await lire(occupant)).toEqual([]);
      expect(await lire(bailleur, [bail], true)).toEqual([]);
      await db.query("reset role");
      await document(true, personne, "Projet de décompte de restitution — TEST Sortant", "14:00");
      const partage = await document(true, personne);
      expect(await lire(bailleur, [bail], true)).toEqual([{ bail_id: bail, document_id: partage }]);
      expect(await lire(voisin, [bail], true)).toEqual([]);
      expect(await lire(occupant)).toEqual([{ bail_id: bail, document_id: partage }]);
      expect(await lire(occupant, [randomUUID()])).toEqual([]);
      expect(await lire(voisin)).toEqual([]);
      expect(await lire(bailleur)).toEqual([]);
      expect(await lire(null)).toEqual([]);
    } finally { await db.query("rollback"); }
  });

  it("ferme la fonction à anon et permet de rejouer le retour puis la migration", async () => {
    await db.query("begin");
    try {
      for (const signature of SIGNATURES) expect((await db.query("select has_function_privilege('anon',$1,'execute') ok", [signature])).rows[0].ok).toBe(false);
      await db.query("insert into supabase_migrations.schema_migrations(version,name) values($1,$2) on conflict do nothing", [VERSION, NOM]);
      for (let i = 0; i < 2; i++) await db.query(retour);
      for (const signature of SIGNATURES) expect((await db.query("select to_regprocedure($1) presente", [signature])).rows[0].presente).toBeNull();
      expect((await db.query("select version from supabase_migrations.schema_migrations where version = $1", [VERSION])).rows).toEqual([]);
      for (let i = 0; i < 2; i++) await db.query(migration);
      for (const signature of SIGNATURES) expect((await db.query("select has_function_privilege('authenticated',$1,'execute') ok", [signature])).rows[0].ok).toBe(true);
    } finally { await db.query("rollback"); }
  });
});
