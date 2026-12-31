/**
 * Tests d'intégration Sprint 2 — parc : biens, lots, détentions, diagnostics,
 * clé de répartition, machine à états, alertes d'expiration.
 * Directement contre Postgres (comme socle.test.ts) : simulation des rôles
 * par set_config + set local role, transaction annulée à la fin.
 *
 * Nécessite SUPABASE_DB_URL. Sans elle, tests ignorés avec avertissement.
 */
import { verifierBaseDeTest } from "./garde-base";
import { couvrirParMandat } from "./fixtures/mandat";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

config({ path: ".env.local" });

const DB_URL = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(DB_URL);

async function creerUtilisateur(db: Client): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query(`
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token,
      email_change, email_change_token_new, email_change_token_current
    ) values (
      '00000000-0000-0000-0000-000000000000', gen_random_uuid(),
      'authenticated', 'authenticated',
      'test-s2-' || gen_random_uuid() || '@test.local',
      'x', now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{}'::jsonb, now(), now(), '', '', '', '', ''
    ) returning id
  `);
  return id;
}

// Un échec attendu avorterait toute la transaction du test : on l'isole dans
// un savepoint pour pouvoir continuer après l'erreur.
async function attendreEchec(
  db: Client,
  motif: RegExp,
  sql: string,
  params: unknown[] = []
) {
  await db.query("savepoint echec_attendu");
  await expect(db.query(sql, params)).rejects.toThrow(motif);
  await db.query("rollback to savepoint echec_attendu");
}

async function simuler(db: Client, accountId: string | null, role = "authenticated") {
  await db.query("reset role");
  if (accountId) {
    await db.query(
      `select set_config('request.jwt.claims',
         json_build_object('sub', $1::text, 'role', 'authenticated')::text, true)`,
      [accountId]
    );
  } else {
    await db.query(`select set_config('request.jwt.claims', '', true)`);
  }
  await db.query(`set local role ${role}`);
}

describe.skipIf(!DB_URL)("Sprint 2 — le parc : biens, lots, diagnostics", () => {
  let db: Client;
  let orgA: string;
  let orgB: string;
  let adminA: string;
  let agentA: string;
  let adminB: string;
  let proprietaire: string;
  let locataire: string;

  beforeAll(async () => {
    db = new Client({ connectionString: DB_URL });
    await db.connect();
  });

  afterAll(async () => {
    await db?.end();
  });

  beforeEach(async () => {
    await db.query("begin");
    const orgs = await db.query(`
      insert into public.organizations (name, status)
      values ('S2 Alpha', 'active'), ('S2 Beta', 'active')
      returning id, name
    `);
    orgA = orgs.rows.find((o) => o.name === "S2 Alpha")!.id;
    orgB = orgs.rows.find((o) => o.name === "S2 Beta")!.id;

    adminA = await creerUtilisateur(db);
    agentA = await creerUtilisateur(db);
    adminB = await creerUtilisateur(db);
    await db.query(
      `insert into public.memberships (account_id, organization_id, role) values
       ($1, $2, 'admin_agence'), ($3, $2, 'agent'), ($4, $5, 'admin_agence')`,
      [adminA, orgA, agentA, adminB, orgB]
    );
    const pers = await db.query(
      `insert into public.persons (organization_id, nom, prenom)
       values ($1, 'Martin', 'Paul'), ($1, 'Leroy', 'Anne') returning id, nom`,
      [orgA]
    );
    proprietaire = pers.rows.find((p) => p.nom === "Martin")!.id;
    locataire = pers.rows.find((p) => p.nom === "Leroy")!.id;
  });

  afterEach(async () => {
    await db.query("rollback");
  });

  // Crée un bien complet (via le RPC, comme l'app) en tant qu'ADMIN d'Alpha.
  // Depuis le périmètre du portefeuille (2026-09-09), c'est l'admin d'agence qui
  // constitue le parc puis confie les mandats ; un agent sans mandat ne peut ni
  // voir ni créer de bien (policy restrictive `biens_agent_portefeuille`).
  async function creerBien(type = "appartement"): Promise<{ bien: string; lot: string }> {
    await simuler(db, adminA);
    const {
      rows: [{ id: bien }],
    } = await db.query(
      `select public.creer_bien_avec_lot(
         $1, '12 rue des Tests', $2::public.bien_type,
         '12 rue des Tests', null, '75001', 'Paris', 1990, false, 45.5, 2) as id`,
      [orgA, type]
    );
    const {
      rows: [{ id: lot }],
    } = await db.query(`select id from public.lots where bien_id = $1`, [bien]);
    return { bien, lot };
  }

  // Met un lot dans le portefeuille de l'agent : un mandat dont il est TITULAIRE
  // (mandats.agent_account_id) + une ligne ouverte sur le lot. L'écriture est
  // faite sous l'identité admin — le titulaire est posé par l'admin (RM-18.1.4)
  // et la garde `garde_portefeuille_agent` interdit les mandats à l'agent.
  async function confierAuPortefeuille(lot: string): Promise<string> {
    await simuler(db, adminA);
    const {
      rows: [{ id: mandat }],
    } = await db.query(
      `insert into public.mandats (organization_id, person_id, etat, agent_account_id)
       values ($1, $2, 'actif', $3) returning id`,
      [orgA, proprietaire, agentA]
    );
    await db.query(
      `insert into public.mandat_lignes (organization_id, mandat_id, lot_id, taux_honoraires)
       values ($1, $2, $3, 7.0)`,
      [orgA, mandat, lot]
    );
    return mandat;
  }

  async function detenirA100(lot: string) {
    await db.query(
      `insert into public.detentions (lot_id, organization_id, person_id, quote_part)
       values ($1, $2, $3, 100)`,
      [lot, orgA, proprietaire]
    );
  }

  // « Loué » ne se décrète pas : depuis « l'état du lot adossé au bail »
  // (20260803), le lot suit le bail. On crée donc un vrai bail (PDF signé +
  // locataire) et on l'active — le lot passe en loué tout seul.
  async function louerLeLot(lot: string, acteur: string): Promise<string> {
    const {
      rows: [{ id: doc }],
    } = await db.query(
      `insert into public.documents (organization_id, type, titre, storage_path,
                                     mime_type, taille_octets, empreinte, deposited_by)
       values ($1, 'bail', 'Bail signé',
               $1::uuid::text || '/' || gen_random_uuid() || '.pdf',
               'application/pdf', 1000, 'e-' || gen_random_uuid(), $2)
       returning id`,
      [orgA, acteur]
    );
    const {
      rows: [{ id: bail }],
    } = await db.query(
      `insert into public.baux (organization_id, lot_id, locataire_principal,
                                document_signe, loyer_hc, charges, jour_echeance, date_debut)
       values ($1, $2, $3, $4, 750, 50, 5, current_date) returning id`,
      [orgA, lot, locataire, doc]
    );
    await couvrirParMandat(db, lot);
    await db.query(`select public.activer_bail($1)`, [bail]);
    return bail;
  }

  async function deposerDiagnosticsValides(bien: string, lot: string) {
    await db.query(
      `insert into public.diagnostics (organization_id, lot_id, type, date_realisation, date_expiration)
       values ($1, $2, 'dpe', current_date, current_date + 365)`,
      [orgA, lot]
    );
    await db.query(
      `insert into public.diagnostics (organization_id, bien_id, type, date_realisation, date_expiration)
       values ($1, $2, 'erp', current_date, current_date + 180)`,
      [orgA, bien]
    );
  }

  it("créer un bien crée son lot unique en brouillon (RM-0.1.2)", async () => {
    const { bien } = await creerBien();
    const lots = await db.query(
      `select nom, etat, surface_m2 from public.lots where bien_id = $1`,
      [bien]
    );
    expect(lots.rows).toHaveLength(1);
    expect(lots.rows[0].nom).toBe("Lot unique");
    expect(lots.rows[0].etat).toBe("brouillon");
    expect(Number(lots.rows[0].surface_m2)).toBe(45.5);
  });

  it("le parc est isolé par agence (RM-A1.7 étendue au module 0)", async () => {
    const { bien, lot } = await creerBien();
    await detenirA100(lot);

    await simuler(db, adminB);
    const vue = await db.query(
      `select
         (select count(*) from public.biens where id = $1) as biens,
         (select count(*) from public.lots where bien_id = $1) as lots,
         (select count(*) from public.detentions where lot_id = $2) as detentions`,
      [bien, lot]
    );
    expect(Number(vue.rows[0].biens)).toBe(0);
    expect(Number(vue.rows[0].lots)).toBe(0);
    expect(Number(vue.rows[0].detentions)).toBe(0);

    // Écriture croisée refusée : l'admin de Beta ne crée rien chez Alpha
    await attendreEchec(
      db,
      /row-level security/,
      `insert into public.biens (organization_id, nom, type, address_line1, postal_code, city)
       values ($1, 'Intrusion', 'maison', '1 rue X', '75001', 'Paris')`,
      [orgA]
    );

    // Rattachement inter-agences bloqué par FK composite (revue S2) : une
    // détention ou un diagnostic de Beta ne peut pas viser un lot d'Alpha,
    // même avec un organization_id valide pour l'attaquant
    await db.query("reset role");
    const {
      rows: [{ id: persB }],
    } = await db.query(
      `insert into public.persons (organization_id, nom) values ($1, 'Durand') returning id`,
      [orgB]
    );
    await simuler(db, adminB);
    await attendreEchec(
      db,
      /foreign key/,
      `insert into public.detentions (lot_id, organization_id, person_id, quote_part)
       values ($1, $2, $3, 100)`,
      [lot, orgB, persB]
    );
    await attendreEchec(
      db,
      /foreign key/,
      `insert into public.diagnostics (organization_id, lot_id, type, date_realisation)
       values ($1, $2, 'dpe', current_date)`,
      [orgB, lot]
    );
  });

  it("la somme des quote-parts actives ne dépasse jamais 100 % (RM-0.2.1) et ne se supprime pas (RM-0.2.3)", async () => {
    const { lot } = await creerBien();
    await simuler(db, adminA);
    await db.query(
      `insert into public.detentions (lot_id, organization_id, person_id, quote_part)
       values ($1, $2, $3, 60)`,
      [lot, orgA, proprietaire]
    );
    await attendreEchec(
      db,
      /100/,
      `insert into public.detentions (lot_id, organization_id, person_id, quote_part)
       values ($1, $2, $3, 50)`,
      [lot, orgA, proprietaire]
    );

    await db.query(
      `insert into public.detentions (lot_id, organization_id, person_id, quote_part)
       values ($1, $2, $3, 40)`,
      [lot, orgA, proprietaire]
    );

    // Jamais de DELETE : privilège révoqué pour les clients
    await attendreEchec(
      db,
      /permission denied/,
      `delete from public.detentions where lot_id = $1`,
      [lot]
    );
  });

  it("démo du sprint : DPE expiré = mise en location bloquée ; le dépôt d'un DPE valide lève seul le blocage (RM-0.7.3, RM-0.8.5)", async () => {
    const { bien, lot } = await creerBien();
    await detenirA100(lot);
    // ERP valide, mais DPE expiré
    await db.query(
      `insert into public.diagnostics (organization_id, bien_id, type, date_realisation, date_expiration)
       values ($1, $2, 'erp', current_date, current_date + 180)`,
      [orgA, bien]
    );
    const {
      rows: [{ id: dpeExpire }],
    } = await db.query(
      `insert into public.diagnostics (organization_id, lot_id, type, date_realisation, date_expiration)
       values ($1, $2, 'dpe', current_date - 400, current_date - 10) returning id`,
      [orgA, lot]
    );

    const blocages = await db.query(
      `select unnest(public.lot_blocages_location($1)) as blocage`,
      [lot]
    );
    expect(blocages.rows.map((r) => r.blocage).join(" ")).toMatch(/DPE/);
    await attendreEchec(
      db,
      /DPE/,
      `update public.lots set etat = 'disponible' where id = $1`,
      [lot]
    );

    // Dépôt du remplaçant : l'ancien est archivé, le blocage tombe, le lot passe
    await db.query(
      `insert into public.diagnostics (organization_id, lot_id, type, date_realisation, date_expiration)
       values ($1, $2, 'dpe', current_date, current_date + 3650)`,
      [orgA, lot]
    );
    const ancien = await db.query(
      `select archived_at from public.diagnostics where id = $1`,
      [dpeExpire]
    );
    expect(ancien.rows[0].archived_at).not.toBeNull();

    await db.query(`update public.lots set etat = 'disponible' where id = $1`, [lot]);
    const etat = await db.query(`select etat from public.lots where id = $1`, [lot]);
    expect(etat.rows[0].etat).toBe("disponible");
  });

  it("machine à états : transitions interdites refusées, verrouillage du lot loué (RM-0.5.1), réactivation admin seul (RM-0.9.4)", async () => {
    const { bien, lot } = await creerBien();
    await detenirA100(lot);
    await deposerDiagnosticsValides(bien, lot);
    // Le test porte sur les gestes de l'AGENT (dont le refus de réactivation) :
    // l'admin lui confie donc le lot avant de lui passer la main.
    await confierAuPortefeuille(lot);
    await simuler(db, agentA);

    // brouillon → loué : toujours refusé à la main. Depuis la décision B du 20/11/2026 la transition existe (elle sert au
    // bail déjà en cours, activé par son contrat signé — tests/bail-deja-en-cours-base.test.ts), mais un lot ne devient
    // « loué » que si un bail actif vit dessus : sans bail, le refus tombe toujours, avec le geste à faire.
    await attendreEchec(
      db,
      /Ce lot n'a pas de bail : créez le bail et activez-le/,
      `update public.lots set etat = 'loue' where id = $1`,
      [lot]
    );
    // Les autres sauts restent des transitions interdites.
    await attendreEchec(
      db,
      /Transition interdite : brouillon → preavis/,
      `update public.lots set etat = 'preavis' where id = $1`,
      [lot]
    );

    await db.query(`update public.lots set etat = 'disponible' where id = $1`, [lot]);
    // disponible → loué passe par le bail : c'est son activation qui bascule le lot
    const bail = await louerLeLot(lot, agentA);
    const loue = await db.query(`select etat from public.lots where id = $1`, [lot]);
    expect(loue.rows[0].etat).toBe("loue");

    // Lot loué : surface verrouillée (avenant au bail requis)
    await attendreEchec(
      db,
      /verrouillées/,
      `update public.lots set surface_m2 = 50 where id = $1`,
      [lot]
    );
    // Adresse du bien verrouillée aussi
    await attendreEchec(
      db,
      /verrouillée/,
      `update public.biens set address_line1 = 'Ailleurs' where id = $1`,
      [bien]
    );

    // loué → préavis → disponible, puis archivage. Le préavis non plus ne se
    // décrète pas : il naît du congé, et le lot suit le bail.
    await db.query(
      `select public.enregistrer_conge($1, 'locataire'::public.conge_par, current_date, 3::smallint)`,
      [bail]
    );
    const preavis = await db.query(`select etat from public.lots where id = $1`, [lot]);
    expect(preavis.rows[0].etat).toBe("preavis");
    // Le départ ne se décrète pas non plus depuis le lot : tant que le bail
    // court, le lot ne se libère pas à la main (cohérence lot/bail,
    // 20260910176000). Il se libère quand le bail se clôture — état des lieux
    // de sortie signé (RM-3.11.2).
    const {
      rows: [{ id: edlSortie }],
    } = await db.query(
      `insert into public.etats_des_lieux (organization_id, bail_id, type)
       values ($1, $2, 'sortie') returning id`,
      [orgA, bail]
    );
    await db.query(`select public.generer_grille_edl($1)`, [edlSortie]);
    await db.query(
      `update public.edl_lignes set etat = 'bon'::public.etat_element where edl_id = $1`,
      [edlSortie]
    );
    await db.query(`select public.signer_edl_avec_preuve($1,'pdf_signe',(select organization_id::text from public.etats_des_lieux where id=$1)||'/edl-'||gen_random_uuid()||'.pdf','application/pdf',1000,gen_random_uuid()::text)`, [edlSortie]);
    // Clôture le jour du congé, avant la fin du préavis : à confirmer (décision D34 du 14/10).
    await db.query(`select public.terminer_bail($1, null, true)`, [bail]);
    const libere = await db.query(`select etat from public.lots where id = $1`, [lot]);
    expect(libere.rows[0].etat).toBe("disponible");
    await db.query(`update public.lots set etat = 'archive' where id = $1`, [lot]);

    // Réactivation : refusée à l'agent, réservée à l'admin de l'agence
    await attendreEchec(
      db,
      /admin/,
      `update public.lots set etat = 'brouillon' where id = $1`,
      [lot]
    );
    await simuler(db, adminA);
    await db.query(`update public.lots set etat = 'brouillon' where id = $1`, [lot]);
    const etat = await db.query(`select etat from public.lots where id = $1`, [lot]);
    expect(etat.rows[0].etat).toBe("brouillon");
  });

  it("découpage : héritage des propriétaires (RM-0.3.6), clé invalidée (RM-0.3.3), bien découpable malgré un lot loué (variante V3)", async () => {
    const { bien, lot } = await creerBien();
    await detenirA100(lot);

    await db.query(
      `select public.decouper_bien($1, $2::jsonb)`,
      [bien, JSON.stringify([{ nom: "Lot 2 — RDC gauche", surface_m2: "20" }])]
    );
    const lots = await db.query(
      `select id, nom, etat from public.lots where bien_id = $1 order by created_at`,
      [bien]
    );
    expect(lots.rows).toHaveLength(2);
    // now() est identique pour toute la transaction : created_at ne départage pas ces deux lots.
    const nouveau = lots.rows.find((l) => l.id !== lot)!;
    // Le nouveau lot hérite du propriétaire actif du lot d'origine
    const heritage = await db.query(
      `select person_id, quote_part from public.detentions where lot_id = $1 and date_fin is null`,
      [nouveau.id]
    );
    expect(heritage.rows).toHaveLength(1);
    expect(heritage.rows[0].person_id).toBe(proprietaire);
    expect(Number(heritage.rows[0].quote_part)).toBe(100);

    // Multi-lots sans clé valide : mise en location bloquée
    const blocages = await db.query(
      `select unnest(public.lot_blocages_location($1)) as blocage`,
      [lot]
    );
    expect(blocages.rows.map((r) => r.blocage).join(" ")).toMatch(/Clé de répartition/);

    // Clé fausse (99 %) rejetée, clé juste validée (RM-0.4.1)
    await attendreEchec(
      db,
      /100/,
      `select public.valider_cle_repartition($1, 'surface', $2::jsonb)`,
      [
        bien,
        JSON.stringify([
          { lot_id: lot, pourcentage: 60 },
          { lot_id: nouveau.id, pourcentage: 39 },
        ]),
      ]
    );
    const parts = JSON.stringify([{lot_id: lot, pourcentage: 60}, {lot_id: nouveau.id, pourcentage: 40}]);
    await attendreEchec(db, /tantièmes/, "select public.valider_cle_repartition($1,'tantiemes',$2::jsonb,public.aujourdhui_paris())", [bien,parts]);
    await attendreEchec(db, /date/, "select public.valider_cle_repartition($1,'surface',$2::jsonb,public.aujourdhui_paris()+1)", [bien,parts]);
    const premier = await db.query("select public.valider_cle_repartition($1,'surface',$2::jsonb,public.aujourdhui_paris()-90) id", [bien,parts]);
    expect((await db.query("select date_effet=public.aujourdhui_paris()-90 ok from public.cles_repartition where id=$1", [premier.rows[0].id])).rows[0].ok).toBe(true);
    await attendreEchec(
      db,
      /Seule la première clé de cette catégorie peut être antidatée/,
      "select public.valider_cle_repartition($1,'surface',$2::jsonb,public.aujourdhui_paris()-50)",
      [bien,parts]
    );
    const {
      rows: [{ valider_cle_repartition: cle }],
    } = await db.query(`select public.valider_cle_repartition($1, 'surface', $2::jsonb)`, [
      bien,
      JSON.stringify([
        { lot_id: lot, pourcentage: 69.45 },
        { lot_id: nouveau.id, pourcentage: 30.55 },
      ]),
    ]);

    // Immuabilité (RM-0.4.4) : ni les lignes ni l'en-tête (mode, date d'effet)
    // d'une clé ne se modifient — seule invalidated_at est accessible (revue S2)
    await attendreEchec(
      db,
      /permission denied/,
      `update public.cle_repartition_lignes set pourcentage = 50 where cle_id = $1`,
      [cle]
    );
    await attendreEchec(
      db,
      /permission denied/,
      `update public.cles_repartition set mode = 'tantiemes' where id = $1`,
      [cle]
    );

    // Variante V3 (arbitrage B, 2026-07-31) : un lot loué n'empêche PAS de
    // découper le bien. Le lot loué garde son bail (état inchangé) ; le nouveau
    // lot naît en brouillon. Seule la scission du lot loué lui-même reste
    // interdite (RM-0.3.8), ce que decouper_bien ne fait jamais.
    await deposerDiagnosticsValides(bien, lot);
    await db.query(`update public.lots set etat = 'disponible' where id = $1`, [lot]);
    await louerLeLot(lot, adminA);
    const {
      rows: [{ decouper_bien: lot3 }],
    } = await db.query(`select public.decouper_bien($1, $2::jsonb) as decouper_bien`, [
      bien,
      JSON.stringify([{ nom: "Lot 3" }]),
    ]);
    // Le lot loué conserve son bail (état loué inchangé)
    const origine = await db.query(`select etat from public.lots where id = $1`, [lot]);
    expect(origine.rows[0].etat).toBe("loue");
    // Le nouveau lot naît en brouillon
    const cree = await db.query(`select etat from public.lots where id = $1`, [lot3]);
    expect(cree.rows[0].etat).toBe("brouillon");
  });

  it("alertes d'expiration : J-90/J-30/J+0, une par diagnostic et par seuil, refusées à un compte d'agence", async () => {
    const { bien, lot } = await creerBien();
    // Trois diagnostics : expiré (J+0), sous 30 j, sous 90 j
    await db.query(
      `insert into public.diagnostics (organization_id, lot_id, type, date_realisation, date_expiration)
       values ($1, $2, 'dpe', current_date - 400, current_date - 1)`,
      [orgA, lot]
    );
    await db.query(
      `insert into public.diagnostics (organization_id, bien_id, type, date_realisation, date_expiration)
       values ($1, $2, 'erp', current_date, current_date + 20)`,
      [orgA, bien]
    );
    await db.query(
      `insert into public.diagnostics (organization_id, bien_id, type, date_realisation, date_expiration)
       values ($1, $2, 'termites', current_date, current_date + 80)`,
      [orgA, bien]
    );

    // Un compte d'agence ne déclenche pas la génération (réservée cron/SA)
    await simuler(db, agentA);
    await attendreEchec(db, /super admin/, `select public.generer_alertes_diagnostics()`);

    // Le cron (pas de session) génère : 3 alertes, aux bons seuils
    await simuler(db, null, "postgres");
    const {
      rows: [{ generer_alertes_diagnostics: crees }],
    } = await db.query(`select public.generer_alertes_diagnostics()`);
    expect(Number(crees)).toBe(3);

    const alertes = await db.query(
      `select criticite, details->>'seuil' as seuil from public.alerts
       where organization_id = $1 and type = 'diagnostic_expiration'
       order by case details->>'seuil' when 'J-90' then 1 when 'J-30' then 2 when 'J+0' then 3 end`,
      [orgA]
    );
    expect(alertes.rows).toEqual([
      { criticite: "informative", seuil: "J-90" },
      { criticite: "normale", seuil: "J-30" },
      { criticite: "critique", seuil: "J+0" },
    ]);

    // Idempotence : une seconde passe ne crée rien
    const {
      rows: [{ generer_alertes_diagnostics: seconde }],
    } = await db.query(`select public.generer_alertes_diagnostics()`);
    expect(Number(seconde)).toBe(0);
  });
});

if (!DB_URL) {
  console.warn(
    "⚠ SUPABASE_DB_URL absente : tests Sprint 2 ignorés. " +
      "Renseignez-la dans app/.env.local pour les exécuter."
  );
}
