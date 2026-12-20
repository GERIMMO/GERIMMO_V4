import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { expect, test, vi } from "vitest";
import { enregistrerEncaissement, type CommandeEncaissement } from "@/socle/encaissements";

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
test.skipIf(!url)("encaissement SQL, double soumission, refus R4 et annulation sur panne", async () => {
  const cible = new URL(url!);
  expect(cible.hostname).toBe("127.0.0.1");
  expect(cible.pathname).toBe("/gerimmo_ci_socle");
  expect(cible.search).toBe("");
  const pool = new Pool({ connectionString: url });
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
    expect(await payer(b)).not.toEqual(premier);
    session.compte = compte;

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
