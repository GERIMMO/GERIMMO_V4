import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);
const version = "20261229200325";
const migration = readFileSync(`supabase/migrations/${version}_zone_tendue_commune_bail.sql`, "utf8");
const retour = readFileSync(`supabase/retours-arriere/${version}_zone_tendue_commune_bail.retour.sql`, "utf8");

describe.skipIf(!url)("Zone tendue du bail à partir de la commune", () => {
  let base: Client;
  let tendu: string, horsZone: string, inconnu: string;

  async function lot(org: string, zone: boolean | null) {
    const bien = (await base.query<{id: string}>(`insert into public.biens (organization_id, nom, type, address_line1, postal_code, city, zone_tendue)
      values ($1,'Bien de test','appartement','Rue fictive','75004','Paris',$2) returning id`, [org, zone])).rows[0].id;
    return (await base.query<{id: string}>(`insert into public.lots (organization_id,bien_id,nom,surface_m2,pieces)
      values ($1,$2,'Lot de test',42,2) returning id`, [org, bien])).rows[0].id;
  }

  async function brouillon(lotId: string, honoraires: string | null) {
    return (await base.query<{id: string; zone_tendue: boolean | null}>(`insert into logement_bail_zone(lot_id,zone_honoraires)
      values ($1,$2) returning id,zone_tendue`, [lotId, honoraires])).rows[0];
  }

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) {
      throw new Error("Une base de test locale dédiée est requise.");
    }
    base = new Client({ connectionString: url });
    await base.connect();
  });
  afterAll(async () => { await base?.end(); });

  beforeEach(async () => {
    await base.query("begin");
    await base.query(migration);
    const org = (await base.query<{id: string}>("insert into public.organizations (name,status,type) values ('TEST zonage','active','proprietaire_direct') returning id")).rows[0].id;
    tendu = await lot(org, true);
    horsZone = await lot(org, false);
    inconnu = await lot(org, null);
    // Appelle le vrai déclencheur avec ses colonnes, indépendamment des autres
    // contrôles et livrables d’un bail engagé dans cette fixture ciblée.
    await base.query(`create temporary table logement_bail_zone (
      id uuid default gen_random_uuid(), lot_id uuid, etat public.bail_etat default 'brouillon',
      zone_honoraires text, zone_tendue boolean
    ); create trigger tester_zonage before insert or update on logement_bail_zone
      for each row execute function public.figer_zone_tendue_bail()`);
  });
  afterEach(async () => { await base.query("rollback"); });

  it("fait primer une commune classée et une commune non classée sur les honoraires", async () => {
    expect((await brouillon(tendu, "autre")).zone_tendue).toBe(true);
    expect((await brouillon(horsZone, "tres_tendue")).zone_tendue).toBe(false);
    expect((await brouillon(tendu, null)).zone_tendue).toBe(true);
  });

  it("conserve le repli historique sur les honoraires ou une zone inconnue", async () => {
    expect((await brouillon(inconnu, "tendue")).zone_tendue).toBe(true);
    expect((await brouillon(inconnu, "autre")).zone_tendue).toBe(false);
    expect((await brouillon(inconnu, null)).zone_tendue).toBeNull();
  });

  it("fige l’état dès que le bail s’engage, même si le bien ou les honoraires changent", async () => {
    const { id } = await brouillon(tendu, "autre");
    await base.query("update logement_bail_zone set etat='actif' where id=$1", [id]);
    expect((await base.query("update logement_bail_zone set lot_id=$1, zone_honoraires='autre' where id=$2 returning zone_tendue", [horsZone, id])).rows[0].zone_tendue).toBe(true);
    await expect(base.query("update logement_bail_zone set zone_tendue=false where id=$1", [id])).rejects.toThrow(/figée au bail/);
  });

  it("retour et rejeu gardent les baux existants et la fermeture du déclencheur", async () => {
    const { id } = await brouillon(tendu, "autre");
    await base.query(retour);
    expect((await brouillon(tendu, "autre")).zone_tendue).toBe(false);
    expect((await base.query("select zone_tendue from logement_bail_zone where id=$1", [id])).rows[0].zone_tendue).toBe(true);
    await base.query(migration);
    await base.query(migration);
    expect((await brouillon(tendu, "autre")).zone_tendue).toBe(true);
    expect((await base.query(`select has_function_privilege('authenticated','public.figer_zone_tendue_bail()','execute') as accord`)).rows[0].accord).toBe(false);
  });
});
