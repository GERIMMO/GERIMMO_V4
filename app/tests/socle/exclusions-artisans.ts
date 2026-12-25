import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { expect } from "vitest";
import { session } from "./banc-intervention";
import { consultationTest, entreprise } from "./banc-artisans";
import { missionTest } from "./banc-missions";
import { pieceFacture } from "./banc-factures";
import { deposerFacture, traiterFacture } from "@/socle/factures-missions";
import { dansTransaction } from "@/socle/transaction";

export async function supervisionExclusions(pool: Pool) {
  const sa = (await entreprise(pool,"Compte de supervision fictif")).compte;
  await pool.query("insert into public.memberships(account_id,role) values($1,'super_admin')",[sa]);
  async function agir(compte: string, sql: string, params: unknown[], aal = "aal2") {
    return dansTransaction(pool,async db => {
      await db.query("select set_config('request.jwt.claims',$1,true)",[
        JSON.stringify({ sub: compte, role: "authenticated", aal })]);
      await db.query("set local role authenticated");
      return (await db.query(sql,params)).rows;
    });
  }
  function decider(id: string, exclure: boolean, motif: string, avant: string | null, compte = sa, aal = "aal2") {
    return agir(compte,"select public.decider_exclusion_artisan($1,$2,$3,$4)",[id,exclure,motif,avant],aal);
  }
  function historique(id: string, compte = sa) {
    return agir(compte,`select id,decision,motif,decide_par from public.artisan_validations
      where artisan_id=$1 order by created_at desc,id desc`,[id]);
  }
  return { sa, agir, decider, historique };
}

// L'autre base jetable du même serveur ne doit pas activer la commande.
// Aucun compte ni aucune fiche ne sont créés dans cette seconde base.
export async function verifierLimiteExclusion() {
  const cible = new URL(process.env.SOCLE_TEST_DB!);
  expect(cible.hostname).toBe("127.0.0.1");
  expect(cible.pathname).toBe("/gerimmo_ci_socle");
  expect(cible.search).toBe("");
  cible.pathname = "/gerimmo_ci_sql";
  const autre = new Pool({ connectionString: cible.href });
  try {
    await expect(autre.query("select public.decider_exclusion_artisan(null,true,'Essai',null)"))
      .rejects.toThrow("banc local");
  } finally { await autre.end(); }
}

export async function verifierExclusion(pool: Pool) {
  const { sa, agir, decider, historique } = await supervisionExclusions(pool);
  const a = await consultationTest(pool);
  const b = await consultationTest(pool);
  const pro = await entreprise(pool);
  const id = pro.artisanId;
  const motif = "Justificatif fictif incohérent";
  for (const compte of [a.bailleur,b.bailleur,pro.compte]) {
    await expect(decider(id,true,motif,null,compte)).rejects.toThrow("supervision");
  }
  await expect(decider(id,true,motif,null,sa,"aal1")).rejects.toThrow("supervision");
  await expect(decider(id,true," \n\t ",null)).rejects.toThrow("motif");
  expect(await historique(id)).toEqual([]);
  await pool.query("insert into public.artisan_agences(organization_id,artisan_id) values ($1,$2)",[a.org,id]);
  await agir(a.bailleur,"select public.artisan_blacklist_locale($1,$2,'Décision locale fictive')",[a.org,id]);
  const demander = (c: typeof a) => { session.compte = c.bailleur; return c.demander(id); };
  await expect(demander(a)).rejects.toThrow("indisponible");
  const premiere = await demander(b);
  // Même le rôle de service ne doit pas recevoir un accès direct à la décision.
  const signature = "public.decider_exclusion_artisan(uuid,boolean,text,uuid)";
  const droits = await pool.query(
    `select has_function_privilege('authenticated',$1,'execute') membre,
       has_function_privilege('anon',$1,'execute') visiteur,
       has_function_privilege('service_role',$1,'execute') service`,[signature]);
  expect(droits.rows).toEqual([{ membre: true, visiteur: false, service: false }]);
  await Promise.all([decider(id,true,motif,null),decider(id,true,motif,null)]);
  await decider(id,true,motif,null);
  await expect(decider(id,true,"Motif différent",null)).rejects.toThrow("changé");
  const lignes = await historique(id);
  expect(lignes).toEqual([{ id: expect.any(String),decision: "blacklist_globale",motif,decide_par: sa }]);
  for (const client of [a,b]) {
    await expect(demander(client)).rejects.toThrow("indisponible");
    expect(await historique(id,client.bailleur)).toEqual([]);
  }
  const decision = lignes[0].id;
  await expect(agir(sa,"select public.artisan_decider_plateforme($1,'levee_blacklist',null)",[id]))
    .rejects.toThrow("motif");
  expect(await historique(id)).toEqual(lignes);
  await expect(decider(id,false,"",decision)).rejects.toThrow("motif");
  await expect(decider(id,false,"Après examen",decision,b.bailleur)).rejects.toThrow("supervision");
  await decider(id,false,"Après examen",decision);
  await decider(id,false,"Après examen",decision);
  await expect(decider(id,true,motif,null)).rejects.toThrow("changé");
  expect(await historique(id)).toEqual([
    { id: expect.any(String),decision: "levee_blacklist",motif: "Après examen",decide_par: sa }, ...lignes,
  ]);
  const traces = await pool.query(
    `select details from public.audit_log where account_id=$1 and action='examen_inscription_artisan' order by created_at`,[sa]);
  expect(traces.rows).toEqual([
    { details: { artisan_id: id, operation_demandee: "blacklist_globale" } },
    { details: { artisan_id: id, operation_demandee: "levee_blacklist" } },
  ]);
  expect(await demander(b)).toBe(premiere);
  await expect(demander(a)).rejects.toThrow("indisponible");
  // Lever l'exclusion ne rétablit jamais une validation suspendue.
  const [levee] = await historique(id);
  await decider(id,true,motif,levee.id);
  await agir(sa,"select public.artisan_decider_plateforme($1,'suspension','Pièces à revoir')",[id]);
  const [suspension] = await historique(id);
  await decider(id,false,"Retour au contrôle",suspension.id);
  const etat = await pool.query("select statut_plateforme,blacklist_globale_le from public.artisans where id=$1",[id]);
  expect(etat.rows).toEqual([{ statut_plateforme: "en_attente", blacklist_globale_le: null }]);
  const nom = "20261225101128_socle_exclusions_artisans";
  const retour = readFileSync(`supabase/retours-arriere/${nom}.retour.sql`,"utf8");
  const migration = readFileSync(`supabase/migrations/${nom}.sql`,"utf8");
  const avantRetour = await historique(id);
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query(retour);
    await db.query(retour);
    expect((await db.query("select to_regprocedure($1) presente",[signature])).rows).toEqual([{ presente: null }]);
    await db.query(migration);
    await db.query(migration);
    const historiqueApres = await db.query(
      `select id,decision,motif,decide_par from public.artisan_validations
        where artisan_id=$1 order by created_at desc,id desc`,[id]);
    expect(historiqueApres.rows).toEqual(avantRetour);
  } finally { await db.query("rollback"); db.release(); }
  await expect(demander(b)).rejects.toThrow("indisponible");
}

export async function verifierMissionProtegee(pool: Pool) {
  const { decider, historique, agir, sa } = await supervisionExclusions(pool);
  const t = await missionTest(pool);
  const id = t.a.artisanId;
  await t.repondre({ accepte: true });
  const exclusion = () => decider(id,true,"Motif fictif",null);
  await expect(exclusion()).rejects.toThrow("intervention");
  await expect(agir(sa,"select public.artisan_decider_plateforme($1,'blacklist_globale','Essai')",[id]))
    .rejects.toThrow("intervention");
  await pool.query("insert into public.artisan_agences(organization_id,artisan_id) values ($1,$2)",[t.b.org,id]);
  await expect(agir(t.b.bailleur,"select public.artisan_blacklist_locale($1,$2,'Essai')",[t.b.org,id]))
    .rejects.toThrow("intervention");
  await t.planifier();
  await t.commencer();
  await t.finir();
  const p = pieceFacture(t.mission,t.a.compte,t.depot);
  const factureId = await deposerFacture(pool,t.mission,p.documentId,p.pieces);
  await expect(exclusion()).rejects.toThrow("intervention");
  expect(await historique(id)).toEqual([]);
  session.compte = t.b.bailleur;
  await traiterFacture(pool,t.mission,{ factureId,revision: 1,centimes: 11000,valider: false,motif: "Pièce à corriger" },p.pieces);
  await expect(exclusion()).rejects.toThrow("intervention");
  session.compte = t.a.compte;
  const correction = pieceFacture(t.mission,t.a.compte,t.depot);
  const seconde = await deposerFacture(pool,t.mission,correction.documentId,correction.pieces);
  session.compte = t.b.bailleur;
  await traiterFacture(pool,t.mission,{
    factureId: seconde,revision: 2,centimes: 11000,valider: true,confirme: true,
  },correction.pieces);
  await exclusion();
  expect(await historique(id)).toHaveLength(1);
}

export async function verifierCourseExclusion(pool: Pool) {
  const { decider, historique } = await supervisionExclusions(pool);
  const t = await missionTest(pool);
  const id = t.a.artisanId;
  const resultats = await Promise.allSettled([decider(id,true,"Exclusion fictive",null),t.repondre({ accepte: true })]);
  expect(resultats.map(r => r.status).sort()).toEqual(["fulfilled","rejected"]);
  const exclu = resultats[0].status === "fulfilled";
  expect(await historique(id)).toHaveLength(exclu ? 1 : 0);
  expect((await t.b.missions())[0].reponse).toBe(exclu ? null : "acceptee");
}
