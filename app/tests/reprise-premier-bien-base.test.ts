import { readFile } from "node:fs/promises";
import { SQL_LANCEMENT_TERMINE } from "./aide/lancement-termine";
import { Client } from "pg";
import { expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
import { creerPremierBienFictif, preparerEssaiExpireSansBien } from "./fixtures/reprise-premier-bien";

const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

it.skipIf(!url)("rouvre une seule fois l’essai expiré du titulaire sans bien, avec une trace", async () => {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("begin");
    await db.query(SQL_LANCEMENT_TERMINE); // Thira, phase 5 : la règle de fin d'essai vaut après le lancement gratuit.
    const { compte, org, autre, commeTitulaire } = await preparerEssaiExpireSansBien(db);
    const fin = (await db.query("select (public.aujourdhui_paris()+6)::text as fin")).rows[0].fin;
    await commeTitulaire();
    const admissible = async (id: string) => (await db.query("select public.reprise_premier_bien_possible($1) as possible", [id])).rows[0].possible;
    const rouvrir = async (id: string) => (await db.query("select public.rouvrir_essai_premier_bien($1)::text as fin", [id])).rows[0].fin;
    const ouvert = async () => (await db.query("select ecriture_ouverte as ouvert from public.etat_abonnement($1)", [org])).rows[0].ouvert;
    expect(await ouvert()).toBe(false);
    expect(await admissible(autre)).toBe(false);
    expect(await rouvrir(autre)).toBeNull();
    expect(await admissible(org)).toBe(true);
    expect(await rouvrir(org)).toBe(fin);
    expect(await ouvert()).toBe(true);
    expect(await rouvrir(org)).toBeNull();

    await db.query("savepoint modification_directe");
    await expect(db.query("update public.organizations set essai_fin=current_date+30 where id=$1", [org]))
      .rejects.toThrow(/seul le super admin|permission denied/i);
    await db.query("rollback to savepoint modification_directe");

    await db.query("savepoint ajout");
    const creation = await creerPremierBienFictif(db, org);
    expect(creation).toMatchObject({ bien_id: expect.any(String), lot_unique_id: expect.any(String) });
    expect((await db.query("select unites_a_couvrir from public.etat_abonnement($1)", [org])).rows[0].unites_a_couvrir).toBe(1);
    await db.query("rollback to savepoint ajout");

    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims','{}',true)");
    await db.query("select set_config('gerimmo.systeme','on',true)");
    const trace = await db.query("select account_id, details from public.audit_log where organization_id=$1 and action='reprise_essai_premier_bien'", [org]);
    expect(trace.rows).toEqual([{ account_id: compte, details: { jours: 7, essai_fin: fin } }]);
    await db.query("update public.organizations set essai_fin=public.aujourdhui_paris()-1 where id=$1", [org]);
    await db.query("select set_config('gerimmo.systeme','off',true)");
    await commeTitulaire();
    expect(await ouvert()).toBe(false);
    expect(await admissible(org)).toBe(false);
    expect(await rouvrir(org)).toBeNull();
  } finally {
    await db.query("rollback");
    await db.end();
  }
});

it.skipIf(!url)("applique, retire puis remet la migration en conservant la réouverture accordée et consommée", async () => {
  const nom = "20261127210000_reprise_essai_premier_bien";
  const [migration, retour] = await Promise.all([
    readFile(new URL(`../supabase/migrations/${nom}.sql`, import.meta.url), "utf8"),
    readFile(new URL(`../supabase/retours-arriere/${nom}.retour.sql`, import.meta.url), "utf8"),
  ]);
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("begin");
    await db.query(SQL_LANCEMENT_TERMINE); // Thira, phase 5 : la règle de fin d'essai vaut après le lancement gratuit.
    await db.query(migration);
    const { org, commeTitulaire } = await preparerEssaiExpireSansBien(db);
    await commeTitulaire();
    const { rows: [{ fin }] } = await db.query("select public.rouvrir_essai_premier_bien($1)::text as fin", [org]);
    expect(fin).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await db.query("reset role");
    await db.query(retour);

    const dateEtPreuve = async () => (await db.query(`select o.essai_fin::text, r.fin::text as preuve
      from public.organizations o join support_interne.reprises_premier_bien r on r.organization_id = o.id
      where o.id = $1`, [org])).rows;
    expect(await dateEtPreuve()).toEqual([{ essai_fin: fin, preuve: fin }]);
    expect((await db.query(`select to_regprocedure('public.rouvrir_essai_premier_bien(uuid)') as geste,
      exists (select from supabase_migrations.schema_migrations where version = '20261127210000') as consigne`)).rows[0])
      .toEqual({ geste: null, consigne: false });

    await db.query(migration);
    expect(await dateEtPreuve()).toEqual([{ essai_fin: fin, preuve: fin }]);
    await db.query("select set_config('gerimmo.systeme','on',true)");
    await db.query("update public.organizations set essai_fin=public.aujourdhui_paris()-1 where id=$1", [org]);
    await db.query("select set_config('gerimmo.systeme','off',true)");
    await commeTitulaire();
    expect((await db.query("select public.rouvrir_essai_premier_bien($1) as fin", [org])).rows[0].fin).toBeNull();
  } finally {
    await db.query("rollback");
    await db.end();
  }
});
