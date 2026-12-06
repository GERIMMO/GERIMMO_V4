/**
 * Audit des écrans du 05/12/2026, L-01 : en colocation, l'espace locataire ne disait ni avec qui le bail est partagé,
 * ni la part de chacun, ni que le loyer est appelé une seule fois pour tout le logement. Le locataire ne lit pas
 * bail_personnes : une fonction en lecture seule rend les seuls membres de SON bail unique de colocation.
 * Migration 20261205170000_ma_colocation_locataire.sql.
 */
import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_DB_URL; verifierBaseDeTest(url);
const MIGRATION = "supabase/migrations/20261205170000_ma_colocation_locataire.sql";
const RETOUR = "supabase/retours-arriere/20261205170000_ma_colocation_locataire.retour.sql";

describe.skipIf(!url)("Votre colocation : le locataire voit les membres de son bail, et eux seuls", () => {
  let db: Client, org: string, owner: string, lot: string, nora: string, paul: string, comptes: Record<string, string>;
  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string) => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
  };
  const account = async () => (await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-coloc-'||gen_random_uuid()||'@example.invalid','x',now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','','') returning id`)).rows[0].id;
  /** Une fiche ; avec compte, le locataire est invité et a rejoint l'espace. */
  const personne = async (prenom: string, nom: string, avecCompte = true) => {
    const compte = avecCompte ? await account() : null;
    const id = (await db.query("insert into persons(organization_id,prenom,nom,account_id) values($1,$2,$3,$4) returning id", [org, prenom, nom, compte])).rows[0].id;
    if (compte) { await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'locataire')", [compte, org]); comptes[prenom] = compte; }
    return id as string;
  };
  const bail = async (principal: string, { type = "colocation", epouxPacses = false } = {}) => (await db.query(
    "insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,locataires_epoux_pacses) values($1,$2,$3,$4::bail_type,'actif',current_date-200,1500,150,$5) returning id",
    [org, lot, principal, type, epouxPacses])).rows[0].id as string;
  const membre = (b: string, p: string, role = "colocataire", quotePart: number | null = null, depart: string | null = null) =>
    db.query("insert into bail_personnes(organization_id,bail_id,person_id,role,quote_part,date_depart) values($1,$2,$3,$4,$5,$6::date)", [org, b, p, role, quotePart, depart]);
  const lire = async (compte: string) => {
    await as(compte);
    const r = (await db.query("select nom, moi, principal, quote_part::float8 as quote_part, date_depart::text as date_depart from public.ma_colocation_locataire($1)", [org])).rows;
    await admin();
    return r;
  };

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z0-9_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
  });
  beforeEach(async () => {
    await admin(); await db.query("savepoint scenario");
    comptes = {};
    owner = await account();
    org = (await db.query("insert into organizations(name,type,status) values('TEST colocation','proprietaire_direct','active') returning id")).rows[0].id;
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')", [owner, org]);
    const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'TEST Maison','maison','1 rue fictive','75001','Paris') returning id", [org])).rows[0].id;
    lot = (await db.query("insert into lots(organization_id,bien_id,nom) values($1,$2,'TEST Maison entière') returning id", [org, bien])).rows[0].id;
    nora = await personne("Nora", "Haddad");
    paul = await personne("Paul", "Moreau");
  });
  afterEach(async () => { await db.query("rollback to savepoint scenario"); });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("chaque membre du bail voit le principal puis les colocataires, sa propre ligne marquée ; jamais le garant", async () => {
    const b = await bail(nora);
    const ines = await personne("Inès", "Garcia", false);
    const samir = await personne("Samir", "Haddad", false);
    await membre(b, paul, "colocataire", 40);
    await membre(b, ines, "colocataire", 33.33);
    await membre(b, samir, "garant");
    const attendu = (moi: string) => [
      { nom: "Nora Haddad", moi: moi === "Nora", principal: true, quote_part: null, date_depart: null },
      { nom: "Inès Garcia", moi: false, principal: false, quote_part: 33.33, date_depart: null },
      { nom: "Paul Moreau", moi: moi === "Paul", principal: false, quote_part: 40, date_depart: null },
    ];
    expect(await lire(comptes.Nora)).toEqual(attendu("Nora"));
    expect(await lire(comptes.Paul)).toEqual(attendu("Paul"));
  });

  it("un colocataire parti figure avec sa date de départ ; lui-même ne lit plus rien", async () => {
    const b = await bail(nora);
    await membre(b, paul, "colocataire", 50, "2026-01-31");
    expect(await lire(comptes.Nora)).toEqual([
      { nom: "Nora Haddad", moi: true, principal: true, quote_part: null, date_depart: null },
      { nom: "Paul Moreau", moi: false, principal: false, quote_part: 50, date_depart: "2026-01-31" },
    ]);
    expect(await lire(comptes.Paul)).toEqual([]);
  });

  it("rien hors d'un bail unique de colocation : sans colocataire, bail nu, bail d'époux ou de pacsés ; ni pour un autre locataire, ni pour le propriétaire", async () => {
    const cas = async (options: Parameters<typeof bail>[1], avecColocataire: boolean) => {
      await db.query("savepoint cas");
      const b = await bail(nora, options);
      if (avecColocataire) await membre(b, paul);
      const lu = await lire(comptes.Nora);
      await db.query("rollback to savepoint cas");
      return lu;
    };
    expect(await cas({}, false)).toEqual([]);
    expect(await cas({ type: "nu" }, true)).toEqual([]);
    expect(await cas({ epouxPacses: true }, true)).toEqual([]);
    expect(await cas({}, true)).toHaveLength(2);
    const b = await bail(nora);
    await membre(b, paul);
    await personne("Zoé", "Martin");
    expect(await lire(comptes["Zoé"])).toEqual([]);
    expect(await lire(owner)).toEqual([]);
  });

  it("un visiteur sans compte ne peut pas appeler la fonction", async () => {
    await admin();
    await db.query("savepoint refus");
    await db.query("set local role anon");
    await expect(db.query("select * from public.ma_colocation_locataire($1)", [org])).rejects.toThrow(/permission denied/);
    await db.query("rollback to savepoint refus");
    await admin();
  });

  it("le retour arrière retire la fonction, et la migration se rejoue deux fois sans erreur", async () => {
    const existe = async () => (await db.query("select to_regprocedure('public.ma_colocation_locataire(uuid)') f")).rows[0].f !== null;
    await db.query(readFileSync(RETOUR, "utf8"));
    expect(await existe()).toBe(false);
    await db.query(readFileSync(MIGRATION, "utf8"));
    await db.query(readFileSync(MIGRATION, "utf8"));
    expect(await existe()).toBe(true);
  });
});
