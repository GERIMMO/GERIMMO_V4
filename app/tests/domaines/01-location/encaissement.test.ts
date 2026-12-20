import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool, type PoolClient } from "pg";
import { expect, test, vi } from "vitest";
import { enregistrerEncaissement, type CommandeEncaissement } from "@/socle/encaissements";
import { livrerLoyer } from "@/socle/livraison-loyer";

const session = vi.hoisted(() => ({ compte: "" }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({
      data: { user: session.compte ? { id: session.compte } : null },
      error: null,
    }) },
  }),
}));

async function preparer(db: PoolClient, compte: string) {
  const org = randomUUID(), bien = randomUUID(), lot = randomUUID(), bail = randomUUID();
  const personne = randomUUID(), locataire = randomUUID();
  await db.query(`insert into public.organizations(id,name,type,status)
    values ($1,'Test paiement','proprietaire_direct','active')`, [org]);
  await db.query(`insert into public.memberships(account_id,organization_id,role)
    values ($1,$2,'proprietaire_direct')`, [compte, org]);
  await db.query(`insert into public.persons(id,organization_id,account_id,nom,prenom)
    values ($1,$2,$3,'Test','Bailleur'),($4,$2,null,'Test','Locataire')`, [personne, org, compte, locataire]);
  await db.query(`insert into public.biens(id,organization_id,nom,type,address_line1,postal_code,city)
    values ($1,$2,'Test','appartement','1 rue de Test','75001','Paris')`, [bien, org]);
  await db.query(`insert into public.lots(id,organization_id,bien_id,nom,etat)
    values ($1,$2,$3,'Test','loue')`, [lot, org, bien]);
  await db.query(`insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut)
    values ($1,$2,$3,100,'2024-01-01')`, [org, lot, personne]);
  await db.query(`insert into public.baux(id,organization_id,lot_id,type,etat,loyer_hc,charges,date_debut,locataire_principal)
    values ($1,$2,$3,'nu','actif',800,100,'2024-01-01',$4)`, [bail, org, lot, locataire]);
  await db.query(`insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
    values ($1,$2,'2024-01-01','2024-01-05',800,100,900)`, [org, bail]);
  return { organisationId: org, bailId: bail };
}

// Les deux sessions doivent pouvoir valider la même commande sur une vraie
// base isolée. Les données restent exclusivement sur la copie jetable de CI.
const url = process.env.SOCLE_TEST_DB;
function poolDeTest() {
  const cible = new URL(url!);
  expect(cible.hostname).toBe("127.0.0.1");
  expect(cible.pathname).toBe("/gerimmo_ci_socle");
  expect(cible.search).toBe("");
  return new Pool({ connectionString: url });
}

test.skipIf(!url)("encaissement SQL, double soumission, refus R4 et annulation sur panne", async () => {
  const pool = poolDeTest();
  const compte = randomUUID(), autreCompte = randomUUID();
  try {
    await pool.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
      values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}'),
             ($3,'authenticated','authenticated',$4,'x',now(),'{}','{}')`,
      [compte, `${compte}@test.invalid`, autreCompte, `${autreCompte}@test.invalid`]);
    // Le lot loué et son bail doivent être créés dans la même transaction.
    const db = await pool.connect();
    let a, b;
    try {
      await db.query("begin");
      a = await preparer(db, compte);
      b = await preparer(db, autreCompte);
      await db.query("insert into public.memberships(account_id,organization_id,role) values ($1,$2,'garant')",
        [compte, b.organisationId]);
      await db.query("commit");
    } finally {
      db.release(true);
    }
    const commande: CommandeEncaissement = {
      ...a, cle: randomUUID(), datePaiement: "2024-01-05", montantCentimes: 30_000, mode: "virement",
    };
    const payer = (changement: Partial<CommandeEncaissement> = {}) =>
      enregistrerEncaissement(pool, { ...commande, ...changement });
    const bilan = async () => (await pool.query(
      `select
        (select count(*)::int from public.encaissements where organization_id = $1) paiements,
        (select count(*)::int from public.quittances where organization_id = $1) pieces,
        (select count(*)::int from socle.evenements where organization_id = $1) faits,
        (select count(*)::int from socle.journal where organization_id = $1) traces`,
      [a.organisationId],
    )).rows[0];

    await expect(payer()).rejects.toThrow("Accès refusé");
    session.compte = compte;
    await expect(payer({ bailId: b.bailId })).rejects.toThrow("Accès refusé");
    await expect(payer(b)).rejects.toThrow("Accès refusé");
    for (const montantCentimes of [0, -1, 0.1, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(payer({ montantCentimes })).rejects.toThrow("invalide");
    }
    await expect(payer({ datePaiement: "9999-12-31" })).rejects.toThrow("futur");
    await expect(payer({ datePaiement: "2024-02-31" })).rejects.toThrow("Date civile");
    await expect(payer({ cle: "" })).rejects.toThrow("invalide");
    const compteInjecte = { ...commande, compteId: autreCompte };
    await expect(enregistrerEncaissement(pool, compteInjecte)).rejects.toThrow("invalide");
    expect(await bilan()).toEqual({ paiements: 0, pieces: 0, faits: 0, traces: 0 });

    const [premier, second] = await Promise.all([payer(), payer()]);
    expect(second).toEqual(premier);
    expect(await payer()).toEqual(premier);
    const preuve = await pool.query(
      `select e.donnees, e.cle, q.est_quittance, q.montant::int, l.domaine, l.etat,
              (a.montant_du - p.montant)::int as reste
       from socle.evenements e join socle.livraisons l on l.evenement_id = e.id
       join public.encaissements p on p.organization_id = e.organization_id
         and p.id = (e.donnees->>'encaissement_id')::uuid and p.cle_envoi::text = e.cle
       join public.quittances q on q.organization_id = p.organization_id and q.bail_id = p.bail_id
       join public.appels_loyer a on a.organization_id = q.organization_id and a.id = q.appel_id
       where e.id = $1 and e.type = 'loyer.recu' and e.emetteur = '01' order by l.domaine`,
      [premier.evenementId],
    );
    expect(preuve.rows).toEqual(["01", "02", "05"].map((domaine) => ({
      donnees: { encaissement_id: premier.encaissementId, bail_id: a.bailId },
      cle: commande.cle, est_quittance: false, montant: 300, reste: 600, domaine, etat: "attente",
    })));
    const attendu = { paiements: 1, pieces: 1, faits: 1, traces: 3 };
    expect(await bilan()).toEqual(attendu);
    await expect(payer({ montantCentimes: 30_001 })).rejects.toThrow("incompatible");
    await expect(payer({ mode: "cheque" })).rejects.toThrow("incompatible");
    await expect(payer({ datePaiement: "2024-01-06" })).rejects.toThrow("incompatible");
    expect(await bilan()).toEqual(attendu);
    session.compte = autreCompte;
    const paiementB = await payer(b);
    expect(paiementB).not.toEqual(premier);
    session.compte = compte;

    // Deux organisations existantes et la même clé. La référence du fait
    // de A est interdite sur une imputation de B, même avec le rôle du banc.
    await expect(pool.query(`insert into socle.imputations_loyer
        (organization_id, evenement_id, encaissement_id, bail_id, montant_centimes, date_paiement)
        values ($1,$2,$3,$4,100,'2024-01-05')`,
      [b.organisationId, premier.evenementId, paiementB.encaissementId, b.bailId],
    )).rejects.toMatchObject({ code: "23503" });
    expect(await livrerLoyer(pool, a.organisationId)).toBe("succes");
    const etatB = await pool.query(`select evenement_id, nature from socle.imputations_loyer
      where organization_id=$1 and encaissement_id=$2`, [b.organisationId, paiementB.encaissementId]);
    expect(etatB.rows).toEqual([{ evenement_id: paiementB.evenementId, nature: null }]);

    // Une collision de fait provoque une erreur après l'insertion SQL.
    const cle = randomUUID();
    await pool.query("select socle.emettre($1,'loyer.recu',$2,$3)",
      [a.organisationId, cle, { encaissement_id: randomUUID(), bail_id: a.bailId }]);
    const avant = await bilan();
    await expect(payer({ cle, montantCentimes: 60_000 })).rejects.toMatchObject({ code: "P0002" });
    expect(await bilan()).toEqual(avant);
    expect((await pool.query("select est_quittance, montant::int from public.quittances where bail_id = $1",
      [a.bailId])).rows).toEqual([{ est_quittance: false, montant: 300 }]);

    // Un reçu historique sans événement ne doit pas être repris par le nouveau circuit.
    const ancienneCle = randomUUID();
    await pool.query(`insert into public.encaissements(organization_id,bail_id,cle_envoi,montant,date_paiement,mode)
      values ($1,$2,$3,300,'2024-01-05','virement')`, [b.organisationId, b.bailId, ancienneCle]);
    session.compte = autreCompte;
    await expect(payer({ ...b, cle: ancienneCle })).rejects.toThrow("historique");
    expect((await pool.query("select id from socle.evenements where organization_id = $1",
      [b.organisationId])).rows).toHaveLength(1);
    session.compte = compte;

    await pool.query("update public.memberships set status='inactive' where organization_id=$1", [a.organisationId]);
    await expect(payer()).rejects.toThrow("Accès refusé");
    await pool.query("update public.detentions set date_fin='2024-02-01' where organization_id=$1", [b.organisationId]);
    session.compte = autreCompte;
    await expect(payer(b)).rejects.toThrow("Accès refusé");
    expect(await bilan()).toEqual(avant);
  } finally {
    session.compte = "";
    await pool.end();
  }
}, 30_000);

test.skipIf(!url)("livraison SQL, inversion des paiements, reprise et versement sur deux mois", async () => {
  const pool = poolDeTest();
  const compte = randomUUID();
  try {
    await pool.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
      values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}')`, [compte, `${compte}@test.invalid`]);
    const db = await pool.connect();
    let bail;
    try {
      await db.query("begin");
      bail = await preparer(db, compte);
      await db.query("commit");
    } finally {
      db.release(true);
    }
    const { organisationId, bailId } = bail;
    session.compte = compte;
    const payer = (montantCentimes: number, cle = randomUUID()) => enregistrerEncaissement(pool, {
      organisationId, bailId, cle, datePaiement: "2024-04-04", montantCentimes, mode: "virement",
    });
    const lire = async () => (await pool.query(
      `select a.periode::text, i.montant_centimes::int montant, i.reste_centimes::int reste, i.nature
       from socle.imputations_loyer i left join public.appels_loyer a on a.id = i.appel_id
       where i.organization_id = $1 order by a.periode, i.reste_centimes desc`, [organisationId],
    )).rows;
    const livrer = () => livrerLoyer(pool, organisationId);
    for (const role of ["anon", "authenticated", "service_role"]) {
      expect((await pool.query(`select relrowsecurity and not has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole
        from pg_class where oid = 'socle.imputations_loyer'::regclass`, [role])).rows[0].isole).toBe(true);
    }

    const cle = randomUUID();
    const [premier, double] = await Promise.all([payer(30_000, cle), payer(30_000, cle)]);
    expect(double).toEqual(premier);
    expect(await livrerLoyer(pool, randomUUID())).toBe("vide");
    await payer(60_000);
    const recu = { periode: "2024-01-01", montant: 30_000, reste: 60_000, nature: "recu" };
    const quittance = { periode: "2024-01-01", montant: 60_000, reste: 0, nature: "quittance" };

    // Une session a pris le premier message sans le traiter. L'autre doit
    // terminer le second sans transformer le premier reçu en quittance.
    const verrou = await pool.connect();
    try {
      await verrou.query("begin");
      await verrou.query(`select 1 from socle.livraisons where organization_id = $1 and evenement_id = $2
        and domaine = '01' for update`, [organisationId, premier.evenementId]);
      expect(await livrer()).toBe("succes");
      expect(await lire()).toEqual([{ ...recu, nature: null }, quittance]);
    } finally {
      await verrou.query("rollback");
      verrou.release();
    }
    expect(await livrer()).toBe("succes");
    expect(await livrer()).toBe("vide");
    expect(await lire()).toEqual([recu, quittance]);
    const piece = await pool.query(
      `select q.est_quittance, q.montant::int, a.loyer_hc::int, a.charges::int
       from public.quittances q join public.appels_loyer a on a.id = q.appel_id
       where q.organization_id = $1 and q.bail_id = $2`, [organisationId, bailId],
    );
    expect(piece.rows).toEqual([{ est_quittance: true, montant: 900, loyer_hc: 800, charges: 100 }]);
    expect(await payer(30_000, cle)).toEqual(premier);
    expect(await livrer()).toBe("vide");

    await pool.query(`insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      values ($1,$2,'2024-02-01','2024-02-05',800,100,900),($1,$2,'2024-03-01','2024-03-05',800,100,900)`,
      [organisationId, bailId]);
    const multiple = await payer(110_000);
    // Simuler une répartition incomplète. Aucun mois ne doit être publié.
    const changer = (montant: number) => pool.query(`update socle.imputations_loyer set montant_centimes = $3
      where organization_id = $1 and evenement_id = $2 and reste_centimes > 0`,
      [organisationId, multiple.evenementId, montant]);
    await changer(19_999);
    expect(await livrer()).toBe("echec");
    expect((await lire()).slice(2).map((part) => part.nature)).toEqual([null, null]);
    await changer(20_000);
    await pool.query("select socle.reprendre($1,$2,'01','TEST-08')", [organisationId, multiple.evenementId]);
    expect(await livrer()).toBe("succes");
    const etats = await pool.query(`select etat from socle.journal
      where organization_id = $1 and evenement_id = $2 and domaine = '01' order by numero`,
      [organisationId, multiple.evenementId]);
    expect(etats.rows.map((r) => r.etat)).toEqual(["attente", "echec", "reprise", "succes"]);
    await payer(70_001);
    expect(await livrer()).toBe("succes");
    expect(await lire()).toEqual([recu, quittance,
      { periode: "2024-02-01", montant: 90_000, reste: 0, nature: "quittance" },
      { periode: "2024-03-01", montant: 20_000, reste: 70_000, nature: "recu" },
      { periode: "2024-03-01", montant: 70_000, reste: 0, nature: "quittance" },
      { periode: null, montant: 1, reste: null, nature: "credit" },
    ]);
    // Même si le garde-fou du retour régressait, la transaction serait annulée.
    const retour = await pool.connect();
    try {
      await retour.query("begin");
      const sql = readFileSync("supabase/retours-arriere/20261220170247_socle_imputations_loyer.retour.sql", "utf8");
      await expect(retour.query(sql)).rejects.toThrow("Retour refusé");
    } finally {
      await retour.query("rollback");
      retour.release();
    }
  } finally {
    session.compte = "";
    await pool.end();
  }
}, 30_000);
