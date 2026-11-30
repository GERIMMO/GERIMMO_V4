import { readFileSync } from "node:fs";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);
const nom = "20261129102500_mois_versement_caf";
const oct = "2026-10-01";
const nov = "2026-11-01";

describe.skipIf(!url)("versements CAF et quittances, sur la base fictive", () => {
  let db: Client;
  let org: string, bail: string;
  beforeAll(async () => { db = new Client({ connectionString: url }); await db.connect(); });
  afterAll(async () => { await db?.end(); });
  beforeEach(async () => {
    await db.query("begin");
    org = (await db.query(`insert into organizations(name,type,status,essai_fin)
      values('Recette CAF fictive','proprietaire_direct','essai',public.aujourdhui_paris()+30) returning id`)).rows[0].id;
    const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'Chêne fictif','appartement','1 rue fictive','75001','Paris') returning id", [org])).rows[0].id;
    const lot = (await db.query("insert into lots(organization_id,bien_id,nom) values($1,$2,'Logement fictif') returning id", [org, bien])).rows[0].id;
    const locataire = (await db.query("insert into persons(organization_id,nom) values($1,'Locataire fictif') returning id", [org])).rows[0].id;
    bail = (await db.query(`insert into baux(organization_id,lot_id,locataire_principal,etat,date_debut,loyer_hc,charges)
      values($1,$2,$3,'actif',$4,560,40) returning id`, [org, lot, locataire, oct])).rows[0].id;
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
      values($1,$2,$3,560,40,600,$3),($1,$2,$4,500,100,600,$4)`, [org, bail, oct, nov]);
  });
  afterEach(async () => { await db.query("rollback"); });
  async function verser(montant: number, date: string, mode: string, mois?: string) {
    return (await db.query(`insert into encaissements(organization_id,bail_id,montant,date_paiement,mode,mois_caf)
      values($1,$2,$3,$4,$5,$6) returning id`, [org, bail, montant, date, mode, mois ?? null])).rows[0].id as string;
  }
  async function couverts() {
    return (await db.query("select montant_couvert::float8 as montant from public.etat_loyers_bail_brut($1)", [bail])).rows.map(r => r.montant);
  }
  async function lirePreuve(encaissement: string) {
    return (await db.query(`select c.appels, c.loyer_hc::float8, c.charges::float8, c.non_ventile::float8
      from public.ecritures x join public.fiscal_encaissements_composantes c on c.ecriture_id=x.id
      where x.encaissement_id=$1 and x.categorie='loyer' and x.contre_ecriture_de is null`, [encaissement])).rows[0];
  }

  it("garde le virement de novembre sur novembre et ajoute 210 € CAF au seul mois d’octobre", async () => {
    await verser(390, oct, "virement");
    await verser(390, nov, "virement");
    await verser(210, "2026-11-05", "caf", oct);
    expect(await couverts()).toEqual([600, 390]);
    const { rows } = await db.query(`select q.est_quittance, q.montant::float8 as montant from quittances q
      join appels_loyer a on a.id=q.appel_id where q.bail_id=$1 order by a.periode`, [bail]);
    expect(rows).toEqual([{ est_quittance: true, montant: 600 }, { est_quittance: false, montant: 390 }]);
    await db.query("select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true)");
    const { rows: [doc] } = await db.query(`select public.quittance_document(q.id) as source from quittances q
      join appels_loyer a on a.id=q.appel_id where q.bail_id=$1 and a.periode=$2`, [bail, oct]);
    expect(doc.source.encaissements.filter((e: { mode: string }) => e.mode === "caf")).toEqual([
      expect.objectContaining({ date_paiement: "2026-11-05", mois_caf: oct, montant: 210 }),
    ]);
    expect(doc.source.encaissements[0]).not.toHaveProperty("mois_caf");
  });

  it("ventile le virement CAF arrivé après les deux virements et respecte la couverture de trois mois", async () => {
    const dec = "2026-12-01";
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
      values($1,$2,$3,480,120,600,$3)`, [org, bail, dec]);
    await verser(390, oct, "virement");
    const novembre = await verser(390, nov, "virement");
    const preuveNovembre = await lirePreuve(novembre);
    expect(preuveNovembre.appels).toMatchObject([
      { periode: oct, couvert_avant: 390, couvert_apres: 600 },
      { periode: nov, couvert_avant: 0, couvert_apres: 180 },
    ]);

    const caf = await verser(210, "2026-11-05", "caf", oct);
    expect(await lirePreuve(caf)).toEqual({
      appels: [expect.objectContaining({ periode: nov, couvert_avant: 180, couvert_apres: 390, loyer_hc: 175, charges: 35 })],
      loyer_hc: 175, charges: 35, non_ventile: 0,
    });
    expect(await lirePreuve(novembre)).toEqual(preuveNovembre);
    const { rows } = await db.query(`select l.periode::text, l.montant_couvert::float8,
          coalesce(sum((d.valeur->>'loyer_hc')::numeric+(d.valeur->>'charges')::numeric),0)::float8 as capte
        from public.etat_loyers_bail_brut($1) l
        left join (
          select valeur from public.ecritures x
          join public.fiscal_encaissements_composantes c on c.ecriture_id=x.id
          cross join lateral jsonb_array_elements(c.appels) as detail(valeur)
          where x.bail_id=$1 and x.categorie='loyer' and x.contre_ecriture_de is null
        ) d on d.valeur->>'appel_id'=l.appel_id::text
        group by l.periode,l.montant_couvert order by l.periode`, [bail]);
    expect(rows).toEqual([
      { periode: oct, montant_couvert: 600, capte: 600 },
      { periode: nov, montant_couvert: 390, capte: 390 },
      { periode: dec, montant_couvert: 0, capte: 0 },
    ]);
  });

  it("garde l’aide de novembre sur novembre, y compris quand octobre reste dû, sans fausse ventilation fiscale", async () => {
    const caf = await verser(210, "2026-11-05", "caf", nov);
    expect(await couverts()).toEqual([0, 210]);
    const virement = await verser(600, "2026-11-06", "virement");
    expect(await couverts()).toEqual([600, 210]);
    const { rows } = await db.query(`select x.encaissement_id, c.loyer_hc::float8, c.charges::float8, c.non_ventile::float8
      from public.ecritures x join public.fiscal_encaissements_composantes c on c.ecriture_id=x.id
      where x.encaissement_id in ($1,$2)`, [caf, virement]);
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining([
      { encaissement_id: caf, loyer_hc: 175, charges: 35, non_ventile: 0 },
      { encaissement_id: virement, loyer_hc: 560, charges: 40, non_ventile: 0 },
    ]));
  });

  it("refuse de défaire le calcul dès qu’une quittance repose sur un mois CAF confirmé", async () => {
    await verser(210, "2026-11-05", "caf", nov);
    await db.query("savepoint retour");
    await expect(db.query(readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8")))
      .rejects.toThrow(/Retour refusé/);
    await db.query("rollback to retour");
    expect(await couverts()).toEqual([0, 210]);
  });

  it("refuse le montant cumulatif excédentaire et accepte une saisie distincte par mois", async () => {
    await verser(390, nov, "caf", nov);
    await db.query("savepoint excedent");
    await expect(verser(250, "2026-11-05", "caf", nov)).rejects.toThrow(/dépasse le montant encore attribuable.*par mois/);
    await db.query("rollback to excedent");
    expect(await couverts()).toEqual([0, 390]);
    await verser(210, "2026-11-05", "caf", nov);
    await verser(40, "2026-11-05", "caf", oct);
    expect(await couverts()).toEqual([40, 600]);
  });

  it("répartit le reliquat CAF après réduction du dernier terme sans perdre d’argent", async () => {
    await verser(210, "2026-11-05", "caf", nov);
    await db.query("update baux set date_fin='2026-11-05' where id=$1", [bail]);
    await db.query(`update appels_loyer set loyer_hc=83.33, charges=16.67, montant_du=100, prorata=true,
      base_loyer_hc=500, base_charges=100 where bail_id=$1 and periode=$2`, [bail, nov]);
    const { rows } = await db.query(`select montant_du::float8 as du, montant_couvert::float8 as couvert
      from public.etat_loyers_bail_brut($1) order by periode`, [bail]);
    expect(rows).toEqual([{ du: 600, couvert: 110 }, { du: 100, couvert: 100 }]);
    expect((await db.query("select public.dette_echue_bail($1)::float8 as dette", [bail])).rows[0].dette).toBe(490);
    expect((await db.query("select impayes::float8, trop_percu::float8 from public.montants_reels_bail($1)", [bail])).rows[0])
      .toEqual({ impayes: 490, trop_percu: 0 });
  });

  it("capture en priorité le mois CAF malgré un trou fiscal sur un terme antérieur", async () => {
    // Une hausse d’appel après la première capture n'écrit pas une nouvelle preuve rétroactive.
    await db.query("delete from appels_loyer where bail_id=$1 and periode=$2", [bail, nov]);
    await db.query("update appels_loyer set montant_du=100,loyer_hc=60,charges=40 where bail_id=$1 and periode=$2", [bail, oct]);
    const octobre = await verser(390, oct, "virement");
    expect((await lirePreuve(octobre)).appels[0]).toMatchObject({ periode: oct, couvert_apres: 100 });
    await db.query("update appels_loyer set montant_du=600,loyer_hc=560,charges=40 where bail_id=$1 and periode=$2", [bail, oct]);
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
      values($1,$2,$3,500,100,600,$3)`, [org, bail, nov]);
    const caf = await verser(210, nov, "caf", nov);
    expect(await couverts()).toEqual([390, 210]);
    expect((await lirePreuve(caf)).appels).toMatchObject([{ periode: nov, couvert_apres: 210 }]);
  });

  it("garde le surplus fiscal non ventilé quand la CAF suit le paiement intégral", async () => {
    await verser(1200, oct, "virement");
    const caf = await verser(210, "2026-11-05", "caf", nov);
    expect(await couverts()).toEqual([600, 600]);
    expect(await lirePreuve(caf)).toEqual({ appels: [], charges: 0, loyer_hc: 0, non_ventile: 210 });
  });

  it("plafonne chaque capture fiscale au montant du versement même en présence d’un trou antérieur", async () => {
    await db.query("delete from appels_loyer where bail_id=$1 and periode=$2", [bail, nov]);
    await db.query("update appels_loyer set montant_du=100,loyer_hc=60,charges=40 where bail_id=$1 and periode=$2", [bail, oct]);
    const virement = await verser(590, oct, "virement");
    expect((await lirePreuve(virement)).non_ventile).toBe(490);
    await db.query("update appels_loyer set montant_du=600,loyer_hc=560,charges=40 where bail_id=$1 and periode=$2", [bail, oct]);
    const aide = await verser(50, nov, "caf", oct);
    expect(await couverts()).toEqual([600]);
    const preuve = await lirePreuve(aide);
    expect(preuve.appels).toMatchObject([{ periode: oct, couvert_avant: 100, couvert_apres: 150 }]);
    expect(preuve.loyer_hc + preuve.charges).toBe(50);
    expect(preuve.non_ventile).toBe(0);
  });

  it("refuse un mois d’aide au logement sur un virement ordinaire", async () => {
    await db.query("savepoint mode");
    await expect(verser(210, nov, "virement", nov)).rejects.toThrow(/mois concerné est réservé/);
    await db.query("rollback to mode");
    expect(await couverts()).toEqual([0, 0]);
  });

  it("plafonne la preuve à la couverture même quand la base mensuelle est plus haute", async () => {
    await verser(600, oct, "virement");
    await db.query("update baux set date_fin='2026-11-30' where id=$1", [bail]);
    await db.query(`update appels_loyer set montant_du=100,loyer_hc=90,charges=10,prorata=true,base_loyer_hc=500,base_charges=100
      where bail_id=$1 and periode=$2`, [bail, nov]);
    const caf = await verser(210, "2026-11-05", "caf", oct);
    expect(await couverts()).toEqual([600, 100]);
    expect(await lirePreuve(caf)).toMatchObject({
      appels: [{ periode: nov, montant_du: 600, couvert_apres: 100 }],
      non_ventile: 110,
    });
  });

  it("contre-passe la preuve initiale à la suppression et libère la couverture du terme", async () => {
    const caf = await verser(210, nov, "caf", nov);
    const preuve = await lirePreuve(caf);
    await db.query("select set_config('app.motif_correction','Vérification fictive du mois',true)");
    await db.query("delete from encaissements where id=$1", [caf]);
    expect(await couverts()).toEqual([0, 0]);
    const { rows } = await db.query(`select c.appels,c.loyer_hc::float8,c.charges::float8,c.non_ventile::float8
      from ecritures x join ecritures y on y.id=x.contre_ecriture_de
      join fiscal_encaissements_composantes c on c.ecriture_id=x.id
      where y.bail_id=$1 and y.categorie='loyer'`, [bail]);
    expect(rows).toEqual([preuve]);
    const nouvelleAide = await verser(210, nov, "caf", nov);
    expect(await lirePreuve(nouvelleAide)).toEqual(preuve);
  });

  it("refuse un mois postérieur à la fin du bail et ne capture aucun paiement sur ce terme", async () => {
    await db.query("update baux set date_fin='2026-10-31' where id=$1", [bail]);
    // Terme existant issu d’un dossier où la date de fin a ensuite été renseignée.
    expect((await db.query("select montant_du::float8 as du from appels_loyer where bail_id=$1 and periode=$2", [bail, nov])).rows[0].du).toBe(600);
    await db.query("savepoint fin");
    await expect(verser(210, nov, "caf", nov)).rejects.toThrow(/échéance due de ce bail/);
    await db.query("rollback to fin");
    const virement = await verser(810, nov, "virement");
    expect(await couverts()).toEqual([600, 0]);
    expect(await lirePreuve(virement)).toMatchObject({ appels: [expect.objectContaining({ periode: oct })], non_ventile: 210 });
  });

  it("refuse une nouvelle aide sans mois et conserve l’imputation d’une aide historique après retour et rejeu", async () => {
    await db.query("savepoint saisie");
    await expect(verser(210, "2026-11-05", "caf")).rejects.toThrow(/Choisissez le mois/);
    await db.query("rollback to saisie");
    await db.query("savepoint autre_echeance");
    await expect(verser(210, "2026-11-05", "caf", "2026-09-01")).rejects.toThrow(/échéance due de ce bail/);
    await db.query("rollback to autre_echeance");
    await db.query(readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8"));
    const historique = await verser(210, "2026-11-05", "caf");
    await db.query(readFileSync(`supabase/migrations/${nom}.sql`, "utf8"));
    await db.query(readFileSync(`supabase/migrations/${nom}.sql`, "utf8"));
    expect(await couverts()).toEqual([210, 0]);
    expect((await db.query("select mois_caf from encaissements where id=$1", [historique])).rows[0].mois_caf).toBeNull();
  });

  it("rattache les aides historiques sans double écriture ni déplacement de l’exercice fiscal", async () => {
    const dec = "2025-12-01";
    await db.query("update baux set date_debut=$2 where id=$1", [bail, dec]);
    await db.query(`insert into appels_loyer(organization_id,bail_id,periode,loyer_hc,charges,montant_du,date_echeance)
      values($1,$2,$3,560,40,600,$3)`, [org, bail, dec]);
    await db.query(readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8"));
    const historique = (await db.query(`insert into encaissements(organization_id,bail_id,montant,date_paiement,mode)
      values($1,$2,210,'2026-01-05','caf') returning id`, [org, bail])).rows[0].id;
    const preuve = await lirePreuve(historique);
    await db.query(`update quittances set email_envoye_at='2026-01-06T12:00:00Z'
      where bail_id=$1 and appel_id in (select id from appels_loyer where bail_id=$1 and periode=$2)`, [bail, dec]);
    await db.query(readFileSync(`supabase/migrations/${nom}.sql`, "utf8"));
    const proprietaire = (await db.query(`insert into auth.users(id,aud,role,email,email_confirmed_at)
      values(gen_random_uuid(),'authenticated','authenticated',concat(gen_random_uuid(),'@exemple.test'),now()) returning id`)).rows[0].id;
    await db.query("insert into memberships(organization_id,account_id,role,status) values($1,$2,'proprietaire_direct','active')", [org, proprietaire]);
    const rattacher = (mois: string) => db.query("select public.rattacher_versement_caf($1,$2,$3,$4)", [org, bail, historique, mois]);
    await db.query("select set_config('request.jwt.claims',json_build_object('sub',$1::text,'role','authenticated','aal','aal2')::text,true)", [proprietaire]);
    await db.query("set local role authenticated");
    await db.query("savepoint refuse");
    await expect(db.query("select public.rattacher_versement_caf(gen_random_uuid(),$1,$2,$3)", [bail, historique, dec])).rejects.toThrow(/Accès refusé/);
    await db.query("rollback to refuse");
    await expect(rattacher(dec)).resolves.toBeDefined();
    await expect(rattacher(dec)).resolves.toBeDefined();
    await db.query("savepoint ancien");
    await expect(rattacher(oct)).rejects.toThrow(/déjà renseigné/);
    await db.query("rollback to ancien");
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims','{}',true)");
    await verser(210, nov, "caf", nov);
    expect(await couverts()).toEqual([210, 0, 210]);
    const { rows } = await db.query(`select e.mois_caf::text, e.date_paiement::text, e.montant::float8, x.date_piece::text
      from encaissements e join ecritures x on x.encaissement_id=e.id where e.id=$1 and x.categorie='loyer'`, [historique]);
    expect(rows).toEqual([{ mois_caf: dec, date_paiement: "2026-01-05", montant: 210, date_piece: "2026-01-05" }]);
    expect(await lirePreuve(historique)).toEqual(preuve);
    const audit = (await db.query("select action,details from audit_log where details->>'encaissement_id'=$1 order by action", [historique])).rows;
    expect(audit).toMatchObject([
      { action: "mois_aide_logement_rattache", details: { mois: dec, date_paiement: "2026-01-05" } },
      { action: "repartition_aide_quittances_a_verifier", details: { documents: [{ periode: dec, montant: 210 }] } },
    ]);
    expect((await db.query("select count(*)::int as envoyes from quittances where bail_id=$1 and email_envoye_at is not null", [bail])).rows[0].envoyes).toBe(1);
  });

  it.each([
    ["locataire", "locataire", false, false],
    ["propriétaire d’un autre espace", "proprietaire_direct", true, false],
    ["agent hors portefeuille", "agent", false, false],
    ["propriétaire d’un espace en lecture seule", "proprietaire_direct", false, true],
  ])("refuse le rattachement à un %s sans modifier l’aide d’origine", async (_cas, role, autreEspace, lectureSeule) => {
    await db.query(readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8"));
    const aide = await verser(210, nov, "caf");
    await db.query(readFileSync(`supabase/migrations/${nom}.sql`, "utf8"));
    const compte = (await db.query(`insert into auth.users(id,aud,role,email,email_confirmed_at)
      values(gen_random_uuid(),'authenticated','authenticated',concat(gen_random_uuid(),'@exemple.test'),now()) returning id`)).rows[0].id;
    const espace = autreEspace ? (await db.query(`insert into organizations(name,type,status,essai_fin)
      values('Autre espace fictif','proprietaire_direct','essai',public.aujourdhui_paris()+30) returning id`)).rows[0].id : org;
    await db.query("insert into memberships(organization_id,account_id,role,status) values($1,$2,$3,'active')", [espace, compte, role]);
    if (lectureSeule || role === "agent") {
      await db.query("select public.tache_systeme()");
      if (lectureSeule) await db.query("update organizations set status='suspendue' where id=$1", [org]);
      if (role === "agent") await db.query("update organizations set type='agence' where id=$1", [org]);
      await db.query("select set_config('gerimmo.systeme','',true)");
    }
    await db.query("select set_config('request.jwt.claims',json_build_object('sub',$1::text,'role','authenticated','aal','aal2')::text,true)", [compte]);
    await db.query("set local role authenticated");
    await db.query("savepoint refus");
    await expect(db.query("select public.rattacher_versement_caf($1,$2,$3,$4)", [org, bail, aide, nov]))
      .rejects.toMatchObject({ code: "42501", message: "Accès refusé." });
    await db.query("rollback to refus");
    await db.query("reset role");
    expect((await db.query("select mois_caf from encaissements where id=$1", [aide])).rows).toEqual([{ mois_caf: null }]);
  });
});
