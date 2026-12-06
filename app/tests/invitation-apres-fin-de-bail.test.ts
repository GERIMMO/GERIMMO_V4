/**
 * Audit des écrans du 05/12/2026, L-06 et L-13 : un locataire dont le bail est terminé lisait « Votre bail n'est pas
 * encore actif », on lui demandait son assurance et son logement « apparaîtrait après l'activation du bail ».
 * Cause : son adhésion était « active » sans bail vivant. La clôture du bail désactive l'adhésion (espace en
 * consultation, décision D2), mais une invitation acceptée APRÈS la clôture la créait active.
 * Migration 20261205160000_invitation_apres_fin_de_bail.sql.
 */
import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_DB_URL; verifierBaseDeTest(url);
const MIGRATION = "supabase/migrations/20261205160000_invitation_apres_fin_de_bail.sql";
const RETOUR = "supabase/retours-arriere/20261205160000_invitation_apres_fin_de_bail.retour.sql";

describe.skipIf(!url)("Invitation acceptée après la fin du bail : l'espace s'ouvre en consultation", () => {
  let db: Client, org: string, owner: string, person: string, lot: string, invite: string, target: string;
  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string) => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
  };
  const account = async () => (await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-fin-bail-'||gen_random_uuid()||'@example.invalid','x',now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','','') returning id`)).rows[0].id;
  const bail = async (etat: string) => (await db.query(
    "insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,date_fin,loyer_hc,charges) values($1,$2,$3,'nu',$4::bail_etat,current_date-400,case when $4::text='termine' then current_date-35 end,560,40) returning id",
    [org, lot, person, etat])).rows[0].id;
  const inviter = async () => {
    await as(owner);
    invite = (await db.query("select public.preparer_invitation_locataire($1,$2) r", [org, person])).rows[0].r.id;
    await admin();
    target = (await db.query("select account_id from invitations_locataires where id=$1", [invite])).rows[0].account_id;
  };
  const accepter = async () => {
    await as(target);
    const r = (await db.query("select public.repondre_invitation_locataire($1,true) r", [invite])).rows[0].r;
    await admin();
    return r;
  };
  const statut = async () => (await db.query("select status from memberships where account_id=$1 and organization_id=$2", [target, org])).rows[0]?.status;

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z0-9_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
  });
  beforeEach(async () => {
    await admin(); await db.query("savepoint scenario");
    owner = await account();
    org = (await db.query("insert into organizations(name,type,status) values('TEST fin de bail','proprietaire_direct','active') returning id")).rows[0].id;
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')", [owner, org]);
    const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'TEST Bien','appartement','1 rue fictive','75001','Paris') returning id", [org])).rows[0].id;
    lot = (await db.query("insert into lots(organization_id,bien_id,nom) values($1,$2,'TEST Lot') returning id", [org, bien])).rows[0].id;
    person = (await db.query("insert into persons(organization_id,nom,email) values($1,'TEST ancien locataire','test-parti-'||gen_random_uuid()||'@example.invalid') returning id", [org])).rows[0].id;
  });
  afterEach(async () => { await db.query("rollback to savepoint scenario"); });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("bail terminé, invitation acceptée ensuite : adhésion en consultation, aucun bail présenté comme à venir", async () => {
    await bail("termine");
    await inviter();
    expect((await accepter()).etat).toBe("acceptee");
    expect(await statut()).toBe("inactive");
    // Ce que lisent les écrans : l'adhésion n'est plus active (accueil « Votre bail est terminé », pas de dépôt
    // d'assurance demandé), et le dernier bail reste lisible pour le décompte et les documents.
    await as(target);
    expect((await db.query("select adhesion_active from public.mon_espace_locataire($1)", [org])).rows[0].adhesion_active).toBe(false);
    expect((await db.query("select * from public.mon_bail_locataire($1)", [org])).rows).toHaveLength(0);
    expect((await db.query("select public.mon_dernier_bail_locataire($1) b", [org])).rows[0].b).not.toBeNull();
  });

  it("invitation envoyée pendant le préavis, acceptée après la clôture : même résultat", async () => {
    const b = await bail("preavis");
    await inviter();
    await db.query("update baux set etat='termine', date_fin=current_date-1 where id=$1", [b]);
    await accepter();
    expect(await statut()).toBe("inactive");
  });

  it("bail actif, bail en préparation ou aucun bail : l'adhésion reste active", async () => {
    for (const cas of [["actif"], ["brouillon"], [], ["termine", "brouillon"]]) {
      await db.query("savepoint cas");
      for (const etat of cas) await bail(etat);
      await inviter();
      await accepter();
      expect({ cas, statut: await statut() }).toEqual({ cas, statut: "active" });
      await db.query("rollback to savepoint cas");
    }
  });

  it("une colocataire dont le seul bail est terminé passe aussi en consultation", async () => {
    const autre = (await db.query("insert into persons(organization_id,nom) values($1,'TEST titulaire') returning id", [org])).rows[0].id;
    const b = (await db.query("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut) values($1,$2,$3,'nu','termine',current_date-400) returning id", [org, lot, autre])).rows[0].id;
    await db.query("insert into bail_personnes(organization_id,bail_id,person_id,role) values($1,$2,$3,'colocataire')", [org, b, person]);
    await inviter();
    await accepter();
    expect(await statut()).toBe("inactive");
  });

  /** Un bail d'un autre locataire, sur un autre lot, dont la fiche est seulement garante. */
  const garantDUnAutreBail = async (etat: string) => {
    const autreLot = (await db.query("insert into lots(organization_id,bien_id,nom) select organization_id,bien_id,'TEST Autre lot' from lots where id=$1 returning id", [lot])).rows[0].id;
    const titulaire = (await db.query("insert into persons(organization_id,nom) values($1,'TEST autre locataire') returning id", [org])).rows[0].id;
    const b = (await db.query("insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges) values($1,$2,$3,'nu',$4::bail_etat,current_date-100,700,50) returning id", [org, autreLot, titulaire, etat])).rows[0].id;
    await db.query("insert into bail_personnes(organization_id,bail_id,person_id,role) values($1,$2,$3,'garant')", [org, b, person]);
  };

  it("être garant d'un autre bail ne compte pas : l'ancien locataire passe en consultation, le simple garant reste comme avant (contre-vérification de Codex, 05/12)", async () => {
    // Ancien locataire, garant d'un bail vivant : il n'est pas locataire en place.
    await db.query("savepoint cas");
    await bail("termine");
    await garantDUnAutreBail("actif");
    await inviter();
    await accepter();
    expect(await statut()).toBe("inactive");
    await db.query("rollback to savepoint cas");
    // Garant d'un bail terminé, sans bail à son nom : il n'est pas un ancien locataire, rien ne change.
    await garantDUnAutreBail("termine");
    await inviter();
    await accepter();
    expect(await statut()).toBe("active");
  });

  it("personne ne lit l'état des baux d'une fiche par la fonction d'aide", async () => {
    await bail("termine");
    await as(owner);
    await db.query("savepoint refus");
    await expect(db.query("select public.statut_adhesion_invitation_locataire($1,$2)", [org, person])).rejects.toThrow(/permission denied/);
    await db.query("rollback to savepoint refus");
    await admin();
  });

  it("rattrapage : une adhésion déjà active sans bail vivant passe en consultation, les autres ne bougent pas ; rejouée, la migration ne fait rien", async () => {
    await bail("termine");
    await garantDUnAutreBail("actif");
    target = await account();
    await db.query("update persons set account_id=$1 where id=$2", [target, person]);
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'locataire')", [target, org]);
    const actifs = (await db.query("select count(*)::int n from memberships where status='active' and account_id<>$1", [target])).rows[0].n;
    await db.query(readFileSync(MIGRATION, "utf8"));
    expect(await statut()).toBe("inactive");
    expect((await db.query("select count(*)::int n from memberships where status='active' and account_id<>$1", [target])).rows[0].n).toBe(actifs);
    await db.query(readFileSync(MIGRATION, "utf8"));
    expect((await db.query("select count(*)::int n from pg_proc where proname='repondre_invitation_locataire' and prosrc like '%statut_adhesion_invitation_locataire(i.organization_id,i.person_id)%'")).rows[0].n).toBe(1);
  });

  it("le retour arrière remet la création d'adhésion d'avant, et la migration se rejoue ensuite", async () => {
    const lire = async () => (await db.query("select prosrc from pg_proc where proname='repondre_invitation_locataire'")).rows[0].prosrc as string;
    await db.query(readFileSync(RETOUR, "utf8"));
    expect(await lire()).toContain("insert into public.memberships(account_id,organization_id,role) values(auth.uid(),i.organization_id,'locataire');");
    expect((await db.query("select to_regprocedure('public.statut_adhesion_invitation_locataire(uuid,uuid)') f")).rows[0].f).toBeNull();
    await db.query(readFileSync(MIGRATION, "utf8"));
    expect(await lire()).toContain("public.statut_adhesion_invitation_locataire(i.organization_id,i.person_id)");
  });
});
