import { readFileSync } from "node:fs";
import type { Client, Pool, PoolClient } from "pg";
import { expect, test, vi } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { planningTest, plages } from "../../socle/banc-planning";
import * as plateforme from "@/lib/supabase/service";
import * as marques from "@/lib/marque-organisation-serveur";
import { clientSurPg } from "../../fixtures/supabase-sur-pg";
import { expedierRappels } from "@/lib/missions-planifiees/rappels";
import { annulerDate, demanderReport, repondreReport, voirReport } from "@/socle/reports";
import { jourParis } from "@/domaines/09-rendez-vous/rappels";
import { preparerRappels } from "@/socle/rappels-planning";

type Ligne = Parameters<typeof expedierRappels>[1][number];

// Modifier le réglage de la console dans une transaction qui n’est jamais validée.
// Les autres tests et les autres connexions ne verront jamais l’interrupteur ouvert.
async function avecService(pool: Pool, action: (db: PoolClient) => Promise<void>) {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("update public.envois_automatiques_reglage set rappel_rendez_vous=true where singleton");
    await action(db);
  } finally { await db.query("rollback"); db.release(); }
}

async function lecture(db: PoolClient, org: string): Promise<Ligne[]> {
  await db.query("set local role service_role");
  const { rows } = await db.query("select * from public.rendez_vous_a_rappeler(200) where organization_id=$1",[org]);
  await db.query("reset role");
  return JSON.parse(JSON.stringify(rows));
}

function horaires(jours: number) {
  const p = plages(jours);
  p.dates = p.dates.map((_,i) => {
    const jour = new Date(Date.parse(jourParis(new Date())) + (jours+i)*86400000).toISOString().slice(0,10);
    return { debut: jour+"T10:00", fin: jour+"T11:00" };
  });
  return p;
}

async function programme(pool: Pool, jours: number) {
  const t = await planningTest(pool);
  const p = horaires(jours);
  await t.proposer(p);
  session.compte = t.b.locataire;
  const rdv = (await t.deposer(horaires(jours))).confirme!;
  await pool.query("update socle.creneaux_planning set confirme_le=now()-interval '2 days' where id=$1",[rdv.id]);
  return { ...t,rdv };
}

async function passe(db: PoolClient, lignes: Ligne[], recus: Map<string,string>, perdreReponse = false) {
  // Aucun accès à un serveur. Le service durable utilise la transaction locale.
  // Seul le fournisseur externe est simulé, au dernier appel réseau.
  await db.query("select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true)");
  const pg = clientSurPg(db as unknown as Client, { transactionnel: true });
  const service = { ...pg, rpc: async (nom: string,p: Record<string,unknown>) => {
    if (perdreReponse && nom === "marquer_rappel_envoye") {
      return { data: null, error: { message: "Accusé perdu après acceptation" } };
    }
    return pg.rpc(nom,p);
  } } as unknown as Parameters<typeof expedierRappels>[0];
  const fournisseur = vi.fn(async (_url: string, options: RequestInit) =>
    new Response(JSON.stringify({ id: "fictif-" + new Headers(options.headers).get("Idempotency-Key") }), { status: 200 }));
  vi.stubGlobal("fetch", fournisseur);
  vi.stubEnv("COURRIELS_CHIFFREMENT_CLE", "ed".repeat(32));
  vi.stubEnv("RESEND_API_KEY", "fictif-sans-service");
  const transport = vi.spyOn(plateforme,"clientDeService").mockReturnValue(service);
  const marque = vi.spyOn(marques,"chargerMarque").mockResolvedValue(null);
  const journal = vi.spyOn(console,"error").mockImplementation(() => {});
  try {
    const bilan = await expedierRappels(service,lignes,Date.now()+15000);
    for (const [,options] of fournisseur.mock.calls) {
      const cle = new Headers(options.headers).get("Idempotency-Key")!;
      const corps = JSON.parse(String(options.body));
      expect(corps.to).toEqual([expect.stringMatching(/@test\.invalid$/)]);
      expect(corps.html).toContain("10");
      expect(cle).toMatch(/^rappel\//);
      // Une seconde requête réelle après reprise serait déjà un doublon.
      expect(recus.has(cle)).toBe(false);
      recus.set(cle,corps.to[0]);
    }
    expect(JSON.stringify(journal.mock.calls)).not.toContain("@");
    return bilan;
  } finally {
    journal.mockRestore(); marque.mockRestore(); transport.mockRestore();
    vi.unstubAllEnvs(); vi.unstubAllGlobals();
  }
}

test.skipIf(!url)("service R3 • J−7 et veille, fermeture Q6, réponse perdue puis même clé et un seul accusé", () => avecBase(async pool => {
  const a = await programme(pool,7), b = await programme(pool,1);
  expect(await preparerRappels(pool,a.mission,() => new Date())).toHaveLength(2);
  const recus = new Map<string,string>();
  await avecService(pool,async db => {
    await db.query("update public.envois_automatiques_reglage set rappel_rendez_vous=false where singleton");
    expect(await lecture(db,a.org)).toEqual([]);
    await db.query("update public.envois_automatiques_reglage set rappel_rendez_vous=true where singleton");
    const sem = await lecture(db,a.org), veille = await lecture(db,b.org);
    expect(sem.map(l => l.echeance)).toEqual(["j7","j7"]);
    expect(veille.map(l => l.echeance)).toEqual(["veille","veille"]);
    expect(sem.map(l => l.destinataire)).toEqual(["artisan","locataire"]);
    const liste = [...sem,...veille];
    expect((await passe(db,liste,recus,true)).echecs).toHaveLength(4);
    expect(recus.size).toBe(4);
    expect((await passe(db,liste,recus)).rappeles).toBe(4);
    expect(recus.size).toBe(4);
    expect(await lecture(db,a.org)).toEqual([]);
    expect(await lecture(db,b.org)).toEqual([]);
    expect((await db.query(
      "select etat,ticket from socle.traces_rappels where organization_id in ($1,$2) and etat='envoye'",[a.org,b.org]
    )).rows).toEqual(Array(4).fill({ etat: "envoye", ticket: null }));
    await expect(db.query(readFileSync("supabase/retours-arriere/20261223150840_socle_rappels_service.retour.sql","utf8"))).rejects.toThrow("Retour refusé");
  });
}));

test.skipIf(!url)("service R3 • annulation et report après sélection, la preuve refuse l’ancien envoi", () => avecBase(async pool => {
  const t = await programme(pool,7);
  const recus = new Map<string,string>();
  await avecService(pool,async db => {
    const avant = await lecture(db,t.org);
    expect(avant).toHaveLength(2);
    const demande = { ...horaires(1),initial: t.rdv.id, motif: "Absence" };
    await demanderReport(pool,t.mission,demande);
    const choix = (await voirReport(pool,t.mission,"locataire")).demande!.dates[0];
    session.compte = t.a.compte;
    expect(await repondreReport(pool,t.mission,{ action: "accepter", demande: demande.cle, choix: choix.id })).toBe("accepte");
    await passe(db,avant,recus);
    expect(recus.size).toBe(0);
    const apres = await lecture(db,t.org);
    expect(apres.map(l => l.intervention_id)).toEqual([choix.id,choix.id]);
    session.compte = t.b.locataire;
    await annulerDate(pool,t.mission,choix.id,"Annulation");
    await passe(db,apres,recus);
    expect(recus.size).toBe(0);
    expect(await lecture(db,t.org)).toEqual([]);
  });
}));

test.skipIf(!url)("service R3 • contact retiré, arrêt d’urgence, pas d’accès depuis le navigateur", () => avecBase(async pool => {
  const t = await programme(pool,1);
  await avecService(pool,async db => {
    await db.query("update auth.users set email_confirmed_at=null where id=$1",[t.b.locataire]);
    expect((await lecture(db,t.org)).map(l => l.destinataire)).toEqual(["artisan"]);
    await db.query(`insert into public.supervision_arrets(cle,arrete,motif,auteur) values('rappels',true,'Arrêt fictif',$1)
      on conflict (cle) do update set arrete=true`,[t.b.bailleur]);
    expect(await lecture(db,t.org)).toEqual([]);
    for (const role of ["anon","authenticated"]) {
      const { rows: [r] } = await db.query(
        `select has_function_privilege($1,'public.rendez_vous_a_rappeler(integer)','execute') as lire,
                has_function_privilege($1,'public.marquer_rappel_envoye(uuid,text,text,text)','execute') as inscrire`,[role]);
      expect(r).toEqual({ lire: false, inscrire: false });
    }
  });
}));

test.skipIf(!url)("service R3 • report après un J−7 accepté, seule la nouvelle date reçoit la veille", () => avecBase(async pool => {
  const t = await programme(pool,7);
  const recus = new Map<string,string>();
  await avecService(pool,async db => {
    const avant = await lecture(db,t.org);
    expect((await passe(db,avant,recus)).rappeles).toBe(2);
    expect(await lecture(db,t.org)).toEqual([]);
    const p = { ...horaires(1),initial: t.rdv.id, motif: "Changement de date" };
    await demanderReport(pool,t.mission,p);
    const choix = (await voirReport(pool,t.mission,"locataire")).demande!.dates[0];
    session.compte = t.a.compte;
    expect(await repondreReport(pool,t.mission,{ action: "accepter", demande: p.cle, choix: choix.id })).toBe("accepte");
    const apres = await lecture(db,t.org);
    expect(apres.map(l => [l.intervention_id,l.echeance])).toEqual([[choix.id,"veille"],[choix.id,"veille"]]);
    expect((await passe(db,apres,recus)).rappeles).toBe(2);
    expect(recus.size).toBe(4);
    expect(await lecture(db,t.org)).toEqual([]);
    for (const role of ["artisan","locataire"]) {
      expect([...recus.keys()].filter(c => c.startsWith("rappel/"+t.rdv.id+"/j7/"+role+"/"))).toHaveLength(1);
      expect([...recus.keys()].filter(c => c.startsWith("rappel/"+choix.id+"/veille/"+role+"/"))).toHaveLength(1);
    }
  });
}));
