import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

// Registre des immobilisations LMNP (20261129120000) : écriture par fonction seulement, propriétaire direct seul,
// double envoi sans doublon, trace de chaque geste, retrait sans effacement, espaces séparés.
describe.skipIf(!url)("LMNP au réel : registre des immobilisations", () => {
  let db: Client, owner: string, other: string, org: string, orgB: string, personne: string, lot: string, lotSansDetention: string, etranger: string, lotEtranger: string;
  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string) => { await admin(); await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]); await db.query("set local role authenticated"); };
  const refus = async (sql: string, params: unknown[]) => { await db.query("savepoint refus"); try { await db.query(sql, params); return ""; } catch (e) { await db.query("rollback to savepoint refus"); return (e as Error).message; } finally { await db.query("release savepoint refus"); } };
  const compte = async () => (await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-lmnp-'||gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`)).rows[0].id;
  const ENREGISTRER = "select public.enregistrer_immobilisation_lmnp($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id";
  const mobilier = (id: string, patch: Partial<Record<"personne" | "lot" | "nature" | "libelle" | "valeur" | "acquis" | "service" | "duree" | "sortie", unknown>> = {}) => {
    const v = { personne, lot, nature: "mobilier", libelle: "Mobilier du séjour", valeur: 700_000, acquis: "2026-06-15", service: "2026-07-01", duree: 10, sortie: null, ...patch };
    return [id, v.personne, v.lot, v.nature, v.libelle, v.valeur, v.acquis, v.service, v.duree, v.sortie];
  };

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
    owner = await compte(); other = await compte();
    org = (await db.query("insert into organizations(name,status,type) values('TEST LMNP A','active','proprietaire_direct') returning id")).rows[0].id;
    orgB = (await db.query("insert into organizations(name,status,type) values('TEST LMNP B','active','proprietaire_direct') returning id")).rows[0].id;
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$4,'proprietaire_direct')", [owner, org, other, orgB]);
    const creerLot = async (o: string) => {
      const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'TEST Bien meublé','appartement','1 rue TEST','75001','Paris') returning id", [o])).rows[0].id;
      return (await db.query("insert into lots(organization_id,bien_id,nom,meuble) values($1,$2,'TEST Studio',true) returning id", [o, bien])).rows[0].id as string;
    };
    personne = (await db.query("insert into persons(organization_id,nom,qualite) values($1,'TEST loueur','Personne physique') returning id", [org])).rows[0].id;
    lot = await creerLot(org); lotSansDetention = await creerLot(org);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2025-01-01')", [org, lot, personne]);
    etranger = (await db.query("insert into persons(organization_id,nom,qualite) values($1,'TEST autre loueur','Personne physique') returning id", [orgB])).rows[0].id;
    lotEtranger = await creerLot(orgB);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2025-01-01')", [orgB, lotEtranger, etranger]);
  });
  beforeEach(async () => { await admin(); await db.query("savepoint scenario"); });
  afterEach(async () => { await db.query("rollback to savepoint scenario"); });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("enregistre une immobilisation, sans doublon au second envoi, et trace la création", async () => {
    const id = randomUUID();
    await as(owner);
    expect((await db.query(ENREGISTRER, mobilier(id))).rows[0].id).toBe(id);
    expect((await db.query(ENREGISTRER, mobilier(id))).rows[0].id).toBe(id);
    expect((await db.query("select nature,libelle,valeur_cents,duree_annees,auteur from lmnp_immobilisations")).rows)
      .toEqual([{ nature: "mobilier", libelle: "Mobilier du séjour", valeur_cents: "700000", duree_annees: "10.00", auteur: owner }]);
    await admin();
    expect((await db.query("select details->>'operation' operation from audit_log where action='lmnp_immobilisation' and organization_id=$1", [org])).rows).toEqual([{ operation: "creation" }]);
  });

  it("une modification garde la même ligne et trace les valeurs d'avant", async () => {
    const id = randomUUID();
    await as(owner); await db.query(ENREGISTRER, mobilier(id)); await db.query(ENREGISTRER, mobilier(id, { duree: 7 }));
    expect((await db.query("select count(*)::int n, max(duree_annees) d from lmnp_immobilisations")).rows[0]).toEqual({ n: 1, d: "7.00" });
    await admin();
    const traces = (await db.query("select details from audit_log where action='lmnp_immobilisation' and organization_id=$1 order by created_at, id", [org])).rows.map(r => r.details);
    expect(traces.map(t => t.operation).sort()).toEqual(["creation", "modification"]);
    expect(traces.find(t => t.operation === "modification").avant.duree_annees).toBe(10);
  });

  it("le terrain n'a pas de durée, tout autre élément en a une, et les dates restent cohérentes", async () => {
    await as(owner);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { nature: "terrain", libelle: "Terrain", duree: 50 }))).toMatch(/terrain ne s.amortit pas/);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { duree: null }))).toMatch(/terrain ne s.amortit pas/);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { acquis: "2026-08-01" }))).toMatch(/mise en service/);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { sortie: "2026-06-30" }))).toMatch(/sortie/);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { valeur: -1 }))).toMatch(/Montant invalide/);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { nature: "voiture" }))).toMatch(/Nature/);
    const terrain = randomUUID();
    expect((await db.query(ENREGISTRER, mobilier(terrain, { nature: "terrain", libelle: "Terrain", valeur: 3_000_000, duree: null }))).rows[0].id).toBe(terrain);
  });

  it("refuse un logement que ce propriétaire ne détient pas", async () => {
    await as(owner);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { lot: lotSansDetention }))).toMatch(/ne détient pas ce logement/);
  });

  it("le retrait garde la ligne et sa trace, et ferme sa modification", async () => {
    const id = randomUUID();
    await as(owner); await db.query(ENREGISTRER, mobilier(id));
    await db.query("select public.retirer_immobilisation_lmnp($1)", [id]);
    await db.query("select public.retirer_immobilisation_lmnp($1)", [id]);
    expect((await db.query("select retiree_le is not null retiree from lmnp_immobilisations where id=$1", [id])).rows).toEqual([{ retiree: true }]);
    expect(await refus(ENREGISTRER, mobilier(id, { duree: 5 }))).toMatch(/Accès refusé/);
    await admin();
    expect((await db.query("select count(*)::int n from audit_log where action='lmnp_immobilisation' and details->>'operation'='retrait' and organization_id=$1", [org])).rows[0].n).toBe(1);
  });

  it("aucune lecture croisée, aucune écriture pour un autre espace ni écriture directe", async () => {
    const id = randomUUID();
    await as(owner); await db.query(ENREGISTRER, mobilier(id));
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { personne: etranger, lot: lotEtranger }))).toMatch(/Accès refusé/);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { lot: lotEtranger }))).toMatch(/Accès refusé/);
    expect(await refus("update lmnp_immobilisations set valeur_cents=1 where id=$1", [id])).toMatch(/permission denied/);
    expect(await refus("insert into lmnp_immobilisations(id,organization_id,person_id,lot_id,nature,libelle,valeur_cents,acquis_le,mise_en_service,duree_annees,auteur) values(gen_random_uuid(),$1,$2,$3,'mobilier','TEST',1,'2026-01-01','2026-01-01',1,$4)", [org, personne, lot, owner])).toMatch(/permission denied/);
    await as(other);
    expect((await db.query("select * from lmnp_immobilisations where organization_id=$1", [org])).rows).toHaveLength(0);
    expect(await refus(ENREGISTRER, mobilier(id))).toMatch(/Accès refusé/);
    expect(await refus("select public.retirer_immobilisation_lmnp($1)", [id])).toMatch(/Accès refusé/);
  });

  it("un locataire du même espace ne lit pas le registre", async () => {
    await as(owner); await db.query(ENREGISTRER, mobilier(randomUUID()));
    await admin(); const locataire = await compte();
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'locataire')", [locataire, org]);
    await as(locataire);
    expect((await db.query("select * from lmnp_immobilisations")).rows).toHaveLength(0);
    expect(await refus(ENREGISTRER, mobilier(randomUUID()))).toMatch(/Accès refusé/);
  });

  it("abonnement fermé : plus d'écriture, registre toujours lisible", async () => {
    const id = randomUUID();
    await as(owner); await db.query(ENREGISTRER, mobilier(id));
    await admin(); await db.query("select public.tache_systeme()"); await db.query("update organizations set status='suspendue' where id=$1", [org]); await db.query("select set_config('gerimmo.systeme','',true)");
    await as(owner);
    expect(await refus(ENREGISTRER, mobilier(randomUUID()))).toMatch(/Abonnement suspendu|n.enregistre plus/);
    expect((await db.query("select count(*)::int n from lmnp_immobilisations")).rows[0].n).toBe(1);
  });

  it("classement d'une dépense : versionné, sans doublon, réservé à l'espace, valeurs contrôlées", async () => {
    const piece = (await db.query("insert into ecritures(organization_id,lot_id,categorie,sens,montant,date_piece,libelle) values($1,$2,'travaux','depense',2400,'2026-05-02','TEST chauffe-eau') returning id", [org, lot])).rows[0].id;
    const etrangere = (await db.query("insert into ecritures(organization_id,lot_id,categorie,sens,montant,date_piece,libelle) values($1,$2,'travaux','depense',100,'2026-05-02','TEST autre') returning id", [orgB, lotEtranger])).rows[0].id;
    await as(owner);
    await db.query("select public.classer_ecriture_lmnp($1,'charge')", [piece]);
    await db.query("select public.classer_ecriture_lmnp($1,'charge')", [piece]);
    await db.query("select public.classer_ecriture_lmnp($1,'immobilisation')", [piece]);
    expect((await db.query("select version, classement from lmnp_classements_ecritures order by version")).rows).toEqual([{ version: 1, classement: "charge" }, { version: 2, classement: "immobilisation" }]);
    expect(await refus("select public.classer_ecriture_lmnp($1,'autre')", [piece])).toMatch(/Classement invalide/);
    await admin();
    const recette = (await db.query("insert into ecritures(organization_id,lot_id,categorie,sens,montant,date_piece,libelle) values($1,$2,'loyer','recette',650,'2026-05-02','TEST loyer') returning id", [org, lot])).rows[0].id;
    await as(owner);
    expect(await refus("select public.classer_ecriture_lmnp($1,'charge')", [recette])).toMatch(/Seule une dépense/);
    expect(await refus("select public.classer_ecriture_lmnp($1,'charge')", [etrangere])).toMatch(/Accès refusé/);
    expect(await refus("insert into lmnp_classements_ecritures(organization_id,ecriture_id,classement,version,auteur) values($1,$2,'charge',9,$3)", [org, piece, owner])).toMatch(/permission denied/);
    await as(other);
    expect((await db.query("select * from lmnp_classements_ecritures")).rows).toHaveLength(0);
    await admin();
    expect((await db.query("select count(*)::int n from audit_log where action='lmnp_classement_ecriture' and organization_id=$1", [org])).rows[0].n).toBe(2);
  });

  it("reports d'avant Gerimmo : versionnés, déficits contrôlés (dix années précédentes, une fois chacune)", async () => {
    const REPORTS = "select public.enregistrer_reports_lmnp($1,2026,$2,$3::jsonb,$4) id";
    await as(owner);
    const a = await db.query(REPORTS, [personne, 120000, JSON.stringify([{ annee: 2024, montant_cents: 30000 }]), "Liasse 2031 de 2025"]);
    const b = await db.query(REPORTS, [personne, 120000, JSON.stringify([{ annee: 2024, montant_cents: 30000 }]), "Liasse 2031 de 2025"]);
    expect(a.rows[0].id).toBe(b.rows[0].id);
    await db.query(REPORTS, [personne, 150000, JSON.stringify([]), "Correction du comptable"]);
    expect((await db.query("select version, amortissements_differes_cents d from lmnp_reports_initiaux order by version")).rows).toEqual([{ version: 1, d: "120000" }, { version: 2, d: "150000" }]);
    for (const deficits of [[{}], [5], ["x"], [null], [{ annee: 2024 }], [{ annee: 2015, montant_cents: 1 }], [{ annee: 2026, montant_cents: 1 }], [{ annee: 2024, montant_cents: 1 }, { annee: 2024, montant_cents: 2 }], [{ annee: 2024.5, montant_cents: 1 }], [{ annee: 2024, montant_cents: 0 }]]) {
      expect(await refus(REPORTS, [personne, 0, JSON.stringify(deficits), "Source vérifiée"])).toMatch(/dix précédentes/);
    }
    expect(await refus(REPORTS, [personne, 0, "[]", ""])).toMatch(/source/);
    expect(await refus(REPORTS, [etranger, 0, "[]", "Source vérifiée"])).toMatch(/Accès refusé/);
    await as(other);
    expect((await db.query("select * from lmnp_reports_initiaux")).rows).toHaveLength(0);
  });

  it("charges liées à l'activité : par année, sans doublon, modifiables, retirées sans effacement", async () => {
    const CHARGE = "select public.enregistrer_charge_activite_lmnp($1,$2,2026,$3,$4) id";
    const id = randomUUID();
    await as(owner);
    await db.query(CHARGE, [id, personne, "Honoraires du comptable", 48000]);
    await db.query(CHARGE, [id, personne, "Honoraires du comptable", 48000]);
    await db.query(CHARGE, [id, personne, "Honoraires du comptable", 52000]);
    expect((await db.query("select count(*)::int n, max(montant_cents) m from lmnp_charges_activite")).rows[0]).toEqual({ n: 1, m: "52000" });
    expect(await refus(CHARGE, [randomUUID(), personne, "Zéro", 0])).toMatch(/Montant invalide/);
    expect(await refus(CHARGE, [randomUUID(), etranger, "Étrangère", 100])).toMatch(/Accès refusé/);
    await db.query("select public.retirer_charge_activite_lmnp($1)", [id]);
    expect((await db.query("select retiree_le is not null r from lmnp_charges_activite where id=$1", [id])).rows[0].r).toBe(true);
    expect(await refus(CHARGE, [id, personne, "Après retrait", 100])).toMatch(/Accès refusé/);
    expect(await refus("update lmnp_charges_activite set montant_cents=1", [])).toMatch(/permission denied/);
    await as(other);
    expect(await refus("select public.retirer_charge_activite_lmnp($1)", [id])).toMatch(/Accès refusé/);
    await admin();
    expect((await db.query("select details->>'operation' o from audit_log where action='lmnp_charge_activite' and organization_id=$1 order by created_at, id", [org])).rows.map(r => r.o).sort()).toEqual(["creation", "modification", "retrait"]);
  });

  it("dates hors bornes refusées", async () => {
    await as(owner);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { service: "12026-01-01" }))).toMatch(/Date invalide|out of range|invalid/i);
    expect(await refus(ENREGISTRER, mobilier(randomUUID(), { sortie: "2301-01-01" }))).toMatch(/Date invalide/);
  });

  it("adhésion inactive et appel anonyme ne peuvent rien enregistrer", async () => {
    await db.query("update memberships set status='inactive' where account_id=$1", [owner]); await as(owner);
    expect(await refus(ENREGISTRER, mobilier(randomUUID()))).toMatch(/Accès refusé/);
    await admin(); await db.query("set local role anon");
    expect(await refus(ENREGISTRER, mobilier(randomUUID()))).toMatch(/permission denied/);
    expect(await refus("select * from lmnp_immobilisations", [])).toMatch(/permission denied/);
  });
});
