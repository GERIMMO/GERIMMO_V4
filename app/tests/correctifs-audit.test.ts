/**
 * Tests des correctifs issus de l'audit code vs référentiel (2026-08-01) :
 * prorata de SORTIE (surfacturation du dernier mois), comparatif d'EDL sur
 * lots multi-pièces (produit cartésien), élément amorti (RM-2.4.5), plafond
 * de dépôt d'une colocation meublée (RM-2.1.2).
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin.
 */
import { verifierBaseDeTest } from "./garde-base";
import { couvrirParMandat } from "./fixtures/mandat";
import { requeteProprietaire } from "./fixtures/requete-proprietaire";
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
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated','authenticated',
      'test-cc-'||gen_random_uuid()||'@test.local','x', now(),
      '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb, now(), now(),'','','','','')
    returning id`);
  return id;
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

async function attendreEchec(db: Client, motif: RegExp, sql: string, params: unknown[] = []) {
  await db.query("savepoint e");
  await expect(db.query(sql, params)).rejects.toThrow(motif);
  await db.query("rollback to savepoint e");
}

describe.skipIf(!DB_URL)("Correctifs d'audit", () => {
  let db: Client;
  let orgA: string;
  let gerant: string;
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
    const {
      rows: [{ id: org }],
    } = await db.query(`insert into public.organizations (name, status) values ('CC Audit','active') returning id`);
    orgA = org;
    gerant = await creerUtilisateur(db);
    await db.query(
      `insert into public.memberships (account_id, organization_id, role) values ($1,$2,'admin_agence')`,
      [gerant, orgA]
    );
    const pers = await db.query(
      `insert into public.persons (organization_id, nom) values ($1,'Prop'),($1,'Loc') returning id, nom`,
      [orgA]
    );
    proprietaire = pers.rows.find((p) => p.nom === "Prop")!.id;
    locataire = pers.rows.find((p) => p.nom === "Loc")!.id;
  });

  afterEach(async () => {
    await db.query("rollback");
  });

  async function lot(meuble = false): Promise<string> {
    await simuler(db, gerant);
    const {
      rows: [{ id: bien }],
    } = await db.query(
      `select public.creer_bien_avec_lot($1,'Audit','appartement'::public.bien_type,'9 rue Audit',null,'75001','Paris',1990,false,45,2) as id`,
      [orgA]
    );
    const {
      rows: [{ id: l }],
    } = await db.query(`select id from public.lots where bien_id=$1`, [bien]);
    await db.query(
      `insert into public.detentions (lot_id, organization_id, person_id, quote_part) values ($1,$2,$3,100)`,
      [l, orgA, proprietaire]
    );
    if (meuble) await db.query(`update public.lots set meuble=true where id=$1`, [l]);
    return l;
  }

  it.each([
    ["nu", false, 700], ["nu", true, 700],
    ["meuble", false, 1400], ["meuble", true, 1400],
    ["colocation", false, 700], ["colocation", true, 1400],
  ])("dépôt %s, lot meublé %s : plafond %s, insertion et correction protégées", async (type, meuble, plafond) => {
    const l = await lot(meuble);
    const sql = `insert into public.baux (organization_id, lot_id, locataire_principal, type, loyer_hc, depot_garantie)
      values ($1,$2,$3,$4,700,$5) returning id`;
    await attendreEchec(db, /Dépôt de garantie trop élevé/, sql, [orgA, l, locataire, type, plafond + 0.01]);
    const { rows: [bail] } = await db.query(sql, [orgA, l, locataire, type, plafond]);
    await attendreEchec(db, /Dépôt de garantie trop élevé/,
      `update public.baux set depot_garantie=$2 where id=$1`, [bail.id, plafond + 0.01]);
    const { rows: [apres] } = await db.query(`select depot_garantie from public.baux where id=$1`, [bail.id]);
    expect(Number(apres.depot_garantie)).toBe(plafond);
  });

  it("recontrôle le plafond quand un brouillon de colocation change de logement", async () => {
    const meuble = await lot(true);
    const nu = await lot(false);
    const { rows: [bail] } = await db.query(`insert into public.baux
      (organization_id, lot_id, locataire_principal, type, loyer_hc, depot_garantie)
      values ($1,$2,$3,'colocation',700,1400) returning id`, [orgA, meuble, locataire]);
    await attendreEchec(db, /Dépôt de garantie trop élevé/,
      `update public.baux set lot_id=$2 where id=$1`, [bail.id, nu]);
  });

  it("prorata de SORTIE : le dernier mois n'est pas facturé en plein", async () => {
    const l = await lot();
    // Bail du 1er janvier au 10 avril 2025 → avril = 10/30 jours
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat, loyer_hc, charges,
         date_debut, date_fin)
       values ($1,$2,$3,'termine',600,0,'2025-01-01','2025-04-10') returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    await db.query(`select public.generer_appels_loyer($1)`, [bail]);
    const r = await db.query(
      `select periode, montant_du, prorata from public.appels_loyer
       where bail_id=$1 order by periode`,
      [bail]
    );
    expect(r.rows).toHaveLength(4); // janvier → avril
    // Mois pleins
    expect(Number(r.rows[0].montant_du)).toBe(600);
    expect(r.rows[0].prorata).toBe(false);
    // Avril : 10 jours sur 30 → 600 * 0.3333 = 200
    const avril = r.rows[3];
    expect(avril.prorata).toBe(true);
    expect(Number(avril.montant_du)).toBeCloseTo(200, 0);
  });

  it("prorata d'entrée ET de sortie dans le même mois", async () => {
    const l = await lot();
    // Du 11 au 20 juin 2025 → 10 jours sur 30
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat, loyer_hc, charges,
         date_debut, date_fin)
       values ($1,$2,$3,'termine',900,0,'2025-06-11','2025-06-20') returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    await db.query(`select public.generer_appels_loyer($1)`, [bail]);
    const r = await db.query(`select montant_du from public.appels_loyer where bail_id=$1`, [bail]);
    expect(r.rows).toHaveLength(1);
    expect(Number(r.rows[0].montant_du)).toBeCloseTo(300, 0); // 900 * 10/30
  });

  it("comparatif d'EDL : pas de produit cartésien sur un lot multi-pièces", async () => {
    const l = await lot();
    // Deux pièces → les mêmes libellés (Sols, Murs…) existent dans chacune
    await db.query(
      `insert into public.lot_pieces (organization_id, lot_id, nom, ordre)
       values ($1,$2,'Séjour',1),($1,$2,'Chambre',2)`,
      [orgA, l]
    );
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat) values ($1,$2,$3,'actif') returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    const edls: string[] = [];
    for (const type of ["entree", "sortie"]) {
      const {
        rows: [{ id: edl }],
      } = await db.query(
        `insert into public.etats_des_lieux (organization_id, bail_id, type) values ($1,$2,$3) returning id`,
        [orgA, bail, type]
      );
      await db.query(`select public.generer_grille_edl($1)`, [edl]);
      await db.query(`update public.edl_lignes set etat='bon'::public.etat_element where edl_id=$1`, [edl]);
      edls.push(edl);
    }
    // Une seule dégradation : les Sols de la Chambre
    await db.query(
      `update public.edl_lignes set etat='mauvais' where edl_id=$1 and libelle='Sols' and piece='Chambre'`,
      [edls[1]]
    );
    await db.query(`select public.signer_edl_avec_preuve($1,'pdf_signe',(select organization_id::text from public.etats_des_lieux where id=$1)||'/edl-'||gen_random_uuid()||'.pdf','application/pdf',1000,gen_random_uuid()::text)`, [edls[0]]);
    // Un EDL de SORTIE ne se signe que pendant le préavis : le congé du
    // locataire d'abord (bail nu hors zone tendue → 3 mois, sans justificatif).
    await db.query(
      `select public.enregistrer_conge($1,'locataire',current_date,3::smallint,null,null)`,
      [bail]
    );
    await db.query(`select public.signer_edl_avec_preuve($1,'pdf_signe',(select organization_id::text from public.etats_des_lieux where id=$1)||'/edl-'||gen_random_uuid()||'.pdf','application/pdf',1000,gen_random_uuid()::text)`, [edls[1]]);

    const lignes = await db.query(`select piece, libelle, ecart from public.comparatif_edl($1)`, [bail]);
    const nbLignesEntree = await db.query(
      `select count(*)::int as n from public.edl_lignes where edl_id=$1`,
      [edls[0]]
    );
    // Autant de lignes comparées que de lignes d'EDL : aucun doublon
    expect(lignes.rows.length).toBe(nbLignesEntree.rows[0].n);
    const ecarts = lignes.rows.filter((r) => r.ecart);
    expect(ecarts).toHaveLength(1);
    expect(ecarts[0].piece).toBe("Chambre");
    expect(ecarts[0].libelle).toBe("Sols");
  });

  it("retenue : un élément entièrement amorti est refusé (RM-2.4.5)", async () => {
    const l = await lot();
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat, depot_garantie, loyer_hc)
       values ($1,$2,$3,'termine',700,700) returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    // EDL d'entrée signé (sinon aucune retenue possible)
    const {
      rows: [{ id: edl }],
    } = await db.query(
      `insert into public.etats_des_lieux (organization_id, bail_id, type) values ($1,$2,'entree') returning id`,
      [orgA, bail]
    );
    await db.query(`select public.generer_grille_edl($1)`, [edl]);
    await db.query(`update public.edl_lignes set etat='bon'::public.etat_element where edl_id=$1`, [edl]);
    await db.query(`select public.signer_edl_avec_preuve($1,'pdf_signe',(select organization_id::text from public.etats_des_lieux where id=$1)||'/edl-'||gen_random_uuid()||'.pdf','application/pdf',1000,gen_random_uuid()::text)`, [edl]);

    const {
      rows: [{ id: rst }],
    } = await db.query(`select public.demarrer_restitution($1,current_date,true) as id`, [bail]);
    // Peinture de 7 ans d'âge sur une durée de vie de 7 ans : amortie
    await attendreEchec(
      db,
      /amorti/,
      `select public.ajouter_retenue($1,'Peinture',900,7,7,null)`,
      [rst]
    );
    // 8 ans aussi
    await attendreEchec(
      db,
      /amorti/,
      `select public.ajouter_retenue($1,'Peinture',900,7,8,null)`,
      [rst]
    );
    // Sans justificatif mais non amortie : acceptée ET tracée
    const {
      rows: [{ montant }],
    } = await db.query(`select public.ajouter_retenue($1,'Peinture',900,7,3,null) as montant`, [rst]);
    expect(Number(montant)).toBeCloseTo(514.29, 2);
    const t = await db.query(
      `select sans_justificatif from public.retenues where restitution_id=$1`,
      [rst]
    );
    expect(t.rows[0].sans_justificatif).toBe(true);
    const al = await db.query(
      `select count(*)::int as n from public.alerts
       where organization_id=$1 and type='retenue_sans_justificatif'`,
      [orgA]
    );
    expect(al.rows[0].n).toBe(1);
  });

  // Colocation à bail unique meublée : 2 mois HC pour le logement entier.
  // Vérifié auprès de Service Public F34661/F31269 le 14/09/2026.
  it("plafond du dépôt : une colocation d'un lot MEUBLÉ ouvre 2 mois (RM-2.1.2)", async () => {
    const l = await lot(true); // lot meublé
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat, type, loyer_hc, depot_garantie)
       values ($1,$2,$3,'actif','colocation',700,1400) returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    // 1400 = 2 mois : accepté car le logement est meublé
    const {
      rows: [{ cumul }],
    } = await db.query(
      `select public.encaisser_depot($1,1400,current_date,'virement',null,null) as cumul`,
      [bail]
    );
    expect(Number(cumul)).toBe(1400);
  });

  it("charges au FORFAIT : régularisation refusée (RM-3.9.8)", async () => {
    const l = await lot();
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      // Meublé : le forfait y est libre ; sur un bail nu il est refusé en base
      // (contrat type, section IV.B — audit du 27/09).
      `insert into public.baux (organization_id, lot_id, locataire_principal, type, etat, loyer_hc, charges,
         charges_mode, date_debut)
       values ($1,$2,$3,'meuble','actif',600,50,'forfait','2025-01-01') returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    const {
      rows: [{ id: doc }],
    } = await db.query(
      `insert into public.documents (organization_id, type, titre, storage_path, mime_type, taille_octets, empreinte)
       values ($1,'justificatif','D',$1::uuid::text||'/'||gen_random_uuid()||'.pdf','application/pdf',10,'e-'||gen_random_uuid()) returning id`,
      [orgA]
    );
    await attendreEchec(
      db,
      /forfait/,
      `select public.regulariser_charges($1,2025,1200,$2,null)`,
      [bail, doc]
    );
  });

  it("paiement partiel : un REÇU est émis, pas une quittance (RM-3.4.2)", async () => {
    const l = await lot();
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat, loyer_hc, charges,
         date_debut, date_fin)
       values ($1,$2,$3,'termine',600,0,'2025-01-01','2025-02-28') returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    await db.query(`select public.generer_appels_loyer($1)`, [bail]);
    // Janvier payé en entier, février à moitié
    await db.query(
      `insert into public.encaissements (organization_id, bail_id, montant, date_paiement)
       values ($1,$2,900,current_date)`,
      [orgA, bail]
    );
    await db.query(`select public.emettre_quittances($1)`, [bail]);
    const q = await db.query(
      `select q.est_quittance, q.montant, a.periode from public.quittances q
       join public.appels_loyer a on a.id=q.appel_id
       where q.bail_id=$1 order by a.periode`,
      [bail]
    );
    expect(q.rows).toHaveLength(2);
    expect(q.rows[0].est_quittance).toBe(true);
    expect(Number(q.rows[0].montant)).toBe(600);
    // Février : reçu du montant réellement encaissé (300)
    expect(q.rows[1].est_quittance).toBe(false);
    expect(Number(q.rows[1].montant)).toBe(300);
  });

  it("le dépôt de garantie produit une écriture au journal (encaissement et restitution)", async () => {
    const l = await lot();
    // Bail en PRÉAVIS, l'état réel d'une restitution qui démarre (la remise
    // des clés précède la clôture) : depuis le durcissement du 10/09, le dépôt
    // ne s'encaisse plus sur un bail terminé (RM-2.1.3, migration
    // 20260910171000). Les assertions du test sont inchangées.
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat, loyer_hc, depot_garantie)
       values ($1,$2,$3,'preavis',700,700) returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    await db.query(`select public.encaisser_depot($1,700,current_date,'virement',null,null)`, [bail]);
    const rec = await db.query(
      `select sens, montant from public.ecritures
       where bail_id=$1 and categorie='depot_garantie'`,
      [bail]
    );
    expect(rec.rows).toHaveLength(1);
    expect(rec.rows[0].sens).toBe("recette");
    expect(Number(rec.rows[0].montant)).toBe(700);

    // EDL d'entrée signé puis restitution intégrale
    const {
      rows: [{ id: edl }],
    } = await db.query(
      `insert into public.etats_des_lieux (organization_id, bail_id, type) values ($1,$2,'entree') returning id`,
      [orgA, bail]
    );
    await db.query(`select public.generer_grille_edl($1)`, [edl]);
    await db.query(`update public.edl_lignes set etat='bon'::public.etat_element where edl_id=$1`, [edl]);
    await db.query(`select public.signer_edl_avec_preuve($1,'pdf_signe',(select organization_id::text from public.etats_des_lieux where id=$1)||'/edl-'||gen_random_uuid()||'.pdf','application/pdf',1000,gen_random_uuid()::text)`, [edl]);
    const {
      rows: [{ id: rst }],
    } = await db.query(`select public.demarrer_restitution($1,current_date,true) as id`, [bail]);
    await db.query(`select public.finaliser_decompte($1)`, [rst]);
    const dep = await db.query(
      `select montant from public.ecritures
       where bail_id=$1 and categorie='depot_garantie' and sens='depense'`,
      [bail]
    );
    expect(dep.rows).toHaveLength(1);
    expect(Number(dep.rows[0].montant)).toBe(700);
  });

  it("zone tendue : préavis locataire d'1 mois de plein droit, sans justificatif", async () => {
    // Bien EN ZONE TENDUE
    await simuler(db, gerant);
    const {
      rows: [{ id: bien }],
    } = await db.query(
      `select public.creer_bien_avec_lot($1,'Tendue','appartement'::public.bien_type,'1 rue Tendue',null,'75011','Paris',1990,false,45,2) as id`,
      [orgA]
    );
    await db.query(`update public.biens set zone_tendue=true where id=$1`, [bien]);
    const {
      rows: [{ id: l }],
    } = await db.query(`select id from public.lots where bien_id=$1`, [bien]);
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat, type)
       values ($1,$2,$3,'actif','nu') returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    // Bail NU : hors zone tendue ce serait 3 mois, ou 1 mois sur justificatif.
    // En zone tendue, 1 mois sans justificatif.
    await db.query(
      `select public.enregistrer_conge($1,'locataire',current_date,1::smallint,null,null)`,
      [bail]
    );
    const c = await db.query(
      `select preavis_mois, zone_tendue from public.conges where bail_id=$1`,
      [bail]
    );
    expect(Number(c.rows[0].preavis_mois)).toBe(1);
    expect(c.rows[0].zone_tendue).toBe(true);
  });

  it("hors zone tendue : le préavis réduit exige toujours un justificatif", async () => {
    const l = await lot();
    // Audit 29/09 : une zone jamais qualifiée est « inconnue » (NULL), plus
    // « non » par défaut — le bien est déclaré hors zone tendue ici.
    await db.query(`update public.biens set zone_tendue=false where id=(select bien_id from public.lots where id=$1)`, [l]);
    const {
      rows: [{ id: bail }],
    } = await requeteProprietaire(
      db,
      `insert into public.baux (organization_id, lot_id, locataire_principal, etat, type)
       values ($1,$2,$3,'actif','nu') returning id`,
      [orgA, l, locataire]
    );
    await couvrirParMandat(db, l);
    // 03/12/2026 (migration 20261203110000, audit Codex du 02/12, LA-01) : le refus ne cite plus une liste tronquée de
    // motifs ; il dit « le justificatif du motif de préavis réduit est obligatoire ». La règle est la même.
    await attendreEchec(
      db,
      /justificatif du motif de préavis réduit est obligatoire/,
      `select public.enregistrer_conge($1,'locataire',current_date,1::smallint,null,null)`,
      [bail]
    );
    // Sans demande de réduction : 3 mois
    await db.query(
      `select public.enregistrer_conge($1,'locataire',current_date,3::smallint,null,null)`,
      [bail]
    );
    const c = await db.query(`select preavis_mois from public.conges where bail_id=$1`, [bail]);
    expect(Number(c.rows[0].preavis_mois)).toBe(3);
  });
});
