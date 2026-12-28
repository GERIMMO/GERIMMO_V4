import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect } from "vitest";
import { logement, session } from "./banc-intervention";
import { demandeAvis, maNote } from "@/socle/interventions/avis";
import { executer } from "@/socle/interventions/commandes";
import { distribuer } from "@/socle/interventions/distribution";
import { changerCloture } from "@/socle/recidives";
import { repondreTravaux } from "@/socle/reponses-travaux";
import { dansTransaction } from "@/socle/transaction";
import { missionTest } from "./banc-missions";

const migration = "20261224212507_socle_avis_missions";

export async function interventionPourAvis(pool: Pool) {
  const t = await missionTest(pool);
  const { b, mission } = t;
  await t.repondre({ accepte: true });
  await t.planifier();
  await t.commencer();
  await t.finir({ ...t.rapport, causeDifferente: false });
  await distribuer(pool,b.org);
  const accord = async () => {
    session.compte = b.locataire;
    await repondreTravaux(pool,b.dossier,{ reponse: "accord" });
    await distribuer(pool,b.org);
  };
  const cloture = async (numero = 1, rouvrir = false) => {
    session.compte = b.bailleur;
    await changerCloture(pool,b.dossier,{ geste: rouvrir ? "rouvrir" : "resolu", numero });
  };
  const invitation = { intervention: mission.interventionId, periode: 1 };
  const deposer = { action: "noter", dossier: b.dossier, role: "locataire", invitation, notes: { globale: 4 } } as const;
  const noter = { ...deposer, role: "bailleur", notes: { qualite: 5, delai: 4, prix: 3 } } as const;
  return { ...t, accord, cloture, noter, deposer };
}

export async function verifierInvitations(pool: Pool) {
  const { b, a, autre: concurrent, accord, cloture, deposer } = await interventionPourAvis(pool);
  const lire = () => demandeAvis(pool,b.dossier,"locataire");
  await cloture();
  session.compte = b.locataire;
  expect(await lire()).toBeNull();
  await expect(executer(pool,deposer)).rejects.toThrow("Invitation");
  await accord();
  const invitation = { etat: "invite", invitation: deposer.invitation, entreprise: "Alpha" };
  expect(await lire()).toEqual(invitation);
  await cloture(1,true);
  session.compte = b.locataire;
  expect(await lire()).toBeNull();
  await cloture(2);
  session.compte = b.locataire;
  await expect(executer(pool,deposer)).rejects.toThrow("Invitation");
  const actuelle = { ...deposer, invitation: { ...deposer.invitation, periode: 2 } };
  expect(await lire()).toEqual({ ...invitation, invitation: actuelle.invitation });
  await expect(executer(pool,{ ...actuelle, notes: { globale: 6 } })).rejects.toThrow("1 à 5");
  await expect(executer(pool,{ ...actuelle, notes: { globale: 3, prix: 1 } })).rejects.toThrow("1 à 5");
  await expect(executer(pool,{ ...actuelle, role: "bailleur", notes: { qualite: 5, delai: 5, prix: 5 } }))
    .rejects.toThrow("Accès refusé");
  const autre = await logement(pool);
  session.compte = autre.locataire;
  await expect(lire()).rejects.toThrow("Accès refusé");
  await expect(executer(pool,actuelle)).rejects.toThrow("Accès refusé");
  await expect(executer(pool,{ ...actuelle, dossier: { ...b.dossier, organisationId: autre.organisationId } }))
    .rejects.toThrow("Accès refusé");
  session.compte = a.compte;
  await expect(lire()).rejects.toThrow("Accès refusé");
  session.compte = b.locataire;
  const inserer = (org: string, artisan: string) => pool.query(
    `insert into public.artisan_evaluations(organization_id,mission_id,artisan_id,source,note_globale,evaluateur_account_id)
       values ($1,$2,$3,'locataire',3,$4)`,[org,actuelle.invitation.intervention,artisan,b.locataire]);
  await expect(inserer(autre.organisationId,a.artisanId)).rejects.toMatchObject({ code: "23503" });
  await expect(inserer(b.org,concurrent.artisanId)).rejects.toMatchObject({ code: "23503" });
  const droits = await pool.query(
    `select relrowsecurity and not has_table_privilege('authenticated',oid,'insert, update, delete')
       and not has_column_privilege('authenticated',oid,'retrait_motif','select')
       and not has_column_privilege('authenticated',oid,'mission_id','select')
       and not has_any_column_privilege('anon',oid,'select')
       and not has_table_privilege('authenticated','socle.avis_missions','select, insert, update, delete')
       and not has_table_privilege('anon','socle.avis_missions','select, insert, update, delete')
       and not has_table_privilege('service_role','socle.avis_missions','select, insert, update, delete')
       and not exists (select 1 from information_schema.columns where table_schema='socle'
                       and table_name='avis_missions' and column_name='retrait_motif') protegee
       from pg_class where oid='public.artisan_evaluations'::regclass`);
  expect(droits.rows).toEqual([{ protegee: true }]);
  await Promise.all([executer(pool,actuelle),executer(pool,actuelle)]);
  // La réponse n'est jamais arrivée. Le même envoi reste sans effet supplémentaire.
  await executer(pool,actuelle);
  const compte = await pool.query(
    "select count(*)::int n from public.artisan_evaluations where organization_id=$1 and mission_id=$2",
    [b.org,actuelle.invitation.intervention]);
  expect(compte.rows).toEqual([{ n: 1 }]);
  expect(await lire()).toEqual({ etat: "depose" });
  await expect(executer(pool,{ ...actuelle, notes: { globale: 3 } })).rejects.toThrow("déjà");
  await expect(pool.query(readFileSync(`supabase/retours-arriere/${migration}.retour.sql`,"utf8"))).rejects.toThrow("Retour refusé");
}

// Sous le vrai rôle connecté, avec sa session fictive. Les appels de la
// supervision passent par la contestation de l'artisan, jamais par un UPDATE.
export function agir(pool: Pool, compte: string, sql: string, params: string[] = []) {
  return dansTransaction(pool,async db => {
    await db.query("select set_config('request.jwt.claims',$1,true)",[
      JSON.stringify({ sub: compte, role: "authenticated", aal: "aal2", session_id: compte })]);
    await db.query("set local role authenticated");
    return (await db.query(sql,params)).rows;
  });
}

export async function verifierRetrait(pool: Pool) {
  const { b, a, autre, accord, cloture, noter, deposer } = await interventionPourAvis(pool);
  await accord();
  expect(await demandeAvis(pool,b.dossier,"locataire")).toBeNull();
  await cloture();
  await executer(pool,noter);
  session.compte = b.locataire;
  await executer(pool,deposer);
  session.compte = a.compte;
  expect(await maNote(pool)).toEqual({ nombre: 2, moyenne: null });
  // Un avis historique pour le même artisan. Le décompte reste commun.
  const { rows: [ancien] } = await pool.query(
    `insert into public.incidents(organization_id,numero,lot_id,canal,categorie,description,etat,imputation,imputation_justification)
     values ($1,$2,$3,'agence','plomberie_canalisation','Fuite fictive','qualifie','proprietaire','Essai fictif') returning id`,
    [b.org,"TEST-"+randomUUID().slice(0,8),b.lotId]);
  await pool.query(
    `with intervention as (
       insert into public.incident_interventions(organization_id,incident_id,artisan_id,nature_travaux,statut)
       values ($1,$2,$3,'entretien_courant','acceptee') returning id)
     insert into public.artisan_evaluations(organization_id,intervention_id,artisan_id,source,note_globale,evaluateur_account_id)
       select $1,id,$3,'locataire',2,$4 from intervention`,[b.org,ancien.id,a.artisanId,b.locataire]);
  expect(await maNote(pool)).toEqual({ nombre: 3, moyenne: 3.67 });
  const sa = randomUUID();
  await pool.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
    values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}')`,[sa,sa+"@test.invalid"]);
  await pool.query("insert into public.memberships(account_id,organization_id,role) values ($1,null,'super_admin')",[sa]);
  await pool.query("insert into auth.sessions(id,user_id) select x,x from unnest($1::uuid[]) x",[[sa,a.compte,b.locataire,b.bailleur]]);
  const [retour] = await agir(pool,a.compte,
    "select public.soumettre_retour(gen_random_uuid(),'contestation','Demande fictive','Contestations de test sur la prestation.',null,'/artisan/note',null,'navigation') id");
  const consulter = () => agir(pool,sa,"select * from public.evaluations_contestation($1)",[retour.id]);
  const details = await consulter();
  expect(details).toHaveLength(3);
  const gerant = details.find(l => l.source === "gerant")!;
  expect(gerant).toMatchObject({ note_globale: 4, note_qualite: 5, note_delai: 4, note_prix: 3 });
  const motif = "Retrait fictif demandé après examen.";
  const retrait = (compte: string) => agir(pool,compte,"select public.retirer_evaluation_contestee($1,$2,$3)",
    [retour.id,gerant.evaluation_id,motif]);
  await expect(retrait(a.compte)).rejects.toThrow("Accès refusé");
  await retrait(sa);
  expect(await maNote(pool)).toEqual({ nombre: 2, moyenne: null });
  expect(JSON.stringify(await consulter())).not.toContain(motif);
  const motifs = (compte: string) => agir(pool,compte,"select retrait_motif from public.retraits_de_mes_notes($1)",[b.org]);
  expect(await motifs(b.bailleur)).toEqual([{ retrait_motif: motif }]);
  for (const compte of [b.locataire, a.compte, autre.compte, sa]) expect(await motifs(compte)).toEqual([]);
  session.compte = b.bailleur;
  expect(await demandeAvis(pool,b.dossier,"bailleur")).toEqual({ etat: "retire", motif });
  await executer(pool,noter);
  session.compte = b.locataire;
  expect(await demandeAvis(pool,b.dossier,"locataire")).toEqual({ etat: "depose" });
  session.compte = a.compte;
  expect(await maNote(pool)).toEqual({ nombre: 2, moyenne: null });
}
