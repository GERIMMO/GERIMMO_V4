import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { expect } from "vitest";

export async function preparer(db: PoolClient, compte: string) {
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
export const url = process.env.SOCLE_TEST_DB;
export function poolDeTest() {
  const cible = new URL(url!);
  expect(cible.hostname).toBe("127.0.0.1");
  expect(cible.pathname).toBe("/gerimmo_ci_socle");
  expect(cible.search).toBe("");
  return new Pool({ connectionString: url });
}

export async function bailDeTest(pool: Pool, compte: string) {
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
  return bail;
}
