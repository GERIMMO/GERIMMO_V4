import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool, PoolClient } from "pg";
import { chromium } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import { test, expect, vi } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { planningTest, plages } from "../../socle/banc-planning";
import * as supabase from "@/lib/supabase/server";
import type { Creneau } from "@/domaines/09-rendez-vous/reservation";
import { lireProposition } from "@/domaines/09-rendez-vous/reservation";
import { DatesPartagees } from "@/domaines/09-rendez-vous/dates-partagees";
import { chargerAgendaPartage } from "@/socle/agenda-partage";
import { annulerDate, demanderReport, repondreReport, voirReport } from "@/socle/reports";

// Les lectures et l’écriture du carnet externe passent par le rôle réel du navigateur.
async function enSession<T>(pool: Pool, compte: string, action: (db: PoolClient) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("select set_config('request.jwt.claims',$1,true),set_config('request.jwt.claim.sub',$2,true)",
      [{ sub: compte, role: "authenticated", aal: "aal2" },compte]);
    await db.query("set local role authenticated");
    const resultat = await action(db);
    await db.query("commit");
    return resultat;
  } catch (e) {
    await db.query("rollback");
    throw e;
  } finally { db.release(); }
}

function lire(pool: Pool, compte: string, role: string, org: string | null) {
  return enSession(pool, compte, async db => (await db.query(
    "select * from public.mes_dates_intervention($1,$2)",[role,org])).rows);
}

async function preparer(pool: Pool) {
  const t = await planningTest(pool);
  const { rows: [chantier] } = await pool.query(
    `with client as (
       insert into public.artisan_clients(artisan_id,nom,type,adresse)
         values($1,'Client privé témoin','particulier','Adresse secrète') returning id
     ) insert into public.artisan_chantiers(artisan_id,client_id,titre,adresse,description,statut)
       select $1,id,'Privé','Adresse secrète','Travaux','accepte' from client returning id`,[t.a.artisanId]);
  const p = plages();
  p.dates = p.dates.slice(0,1);
  const plage = lireProposition(p).dates[0];
  const externe = (horaire = plage) => enSession(pool,t.a.compte, db => db.query(
    "select public.artisan_externe_ecrire('planning',$1,1,$2,$3)",
    [chantier.id,{ ...horaire, conflit_motif: "Maintien explicite par une seconde équipe" },randomUUID()]));
  await t.proposer(p);
  session.compte = t.b.locataire;
  const confirmer = () => t.deposer({ ...p, cle: randomUUID() });
  const lecteurs = [
    { compte: t.b.locataire, role: "locataire", orgId: t.org },
    { compte: t.b.bailleur, role: "proprietaire_direct", orgId: t.org },
    { compte: t.a.compte, role: "artisan", orgId: null },
  ] as const;
  const relire = () => Promise.all(lecteurs.map(l => lire(pool,l.compte,l.role,l.orgId)));
  return { ...t, lecteurs, relire, externe, confirmer, plage };
}

test.skipIf(!url)("agendas • chantier privé le premier, aucun détail visible et aucune confirmation", () => avecBase(async pool => {
  const t = await preparer(pool);
  await t.externe();
  expect(await t.confirmer()).toEqual({ confirme: null, depose: true, desaccord: true });
  expect(await t.relire()).toEqual([[],[],[]]);
}));

test.skipIf(!url)("agendas • mission la première, même un motif ne permet pas le doublon, bornes adjacentes libres", () => avecBase(async pool => {
  const t = await preparer(pool);
  expect((await t.confirmer()).confirme).not.toBeNull();
  await expect(t.externe()).rejects.toMatchObject({ code: "23P01" });
  await t.externe({ debut: t.plage.fin, fin: new Date(Date.parse(t.plage.fin) + 3600000).toISOString() });
  for (const dates of await t.relire()) {
    expect(dates).toHaveLength(1);
    expect(JSON.stringify(dates)).not.toMatch(/témoin|secrète|Maintien|Privé/);
  }
}));

test.skipIf(!url)("agendas • en concurrence une seule des deux écritures occupe l’horaire", () => avecBase(async pool => {
  const t = await preparer(pool);
  const [agenda,chantier] = await Promise.all([t.confirmer(),t.externe().then(() => "ok", e => e.code)]);
  expect(chantier).toBe(agenda.confirme ? "23P01" : "ok");
  const { rows: [r] } = await pool.query(
    `select (select count(*) from public.artisan_rendez_vous where artisan_id=$1 and statut='retenu')
          + (select count(*) from socle.creneaux_planning where artisan_id=$1 and statut='confirme') as total`,
    [t.a.artisanId]);
  expect(Number(r.total)).toBe(1);
}));

test.skipIf(!url)("agendas • les trois lecteurs retrouvent la dernière date du dossier après report et annulation", () => avecBase(async pool => {
  const t = await preparer(pool);
  expect(await t.relire()).toEqual([[],[],[]]);
  const initial = (await t.confirmer()).confirme!;
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  const page = await navigateur.newPage();
  const verifier = async (date: Creneau, etat: string, libelle: string) => {
    for (const lecteur of t.lecteurs) {
      // Seul le transport HTTP est remplacé. L’écran appelle la fonction SQL avec sa session.
      const client = { rpc: async (nom: string, p: { p_espace: string; p_org: string | null }) => {
        expect(nom).toBe("mes_dates_intervention");
        const data = await lire(pool,lecteur.compte,p.p_espace,p.p_org);
        expect(data).toEqual([{ intervention: t.mission.interventionId, debut: new Date(date.debut), fin: new Date(date.fin), etat }]);
        return { data: JSON.parse(JSON.stringify(data)), error: null };
      } };
      const espion = vi.spyOn(supabase,"createClient").mockResolvedValue(client as unknown as Awaited<ReturnType<typeof supabase.createClient>>);
      try {
        const html = renderToStaticMarkup(await chargerAgendaPartage(lecteur.role === "artisan"
          ? { role: lecteur.role } : { role: lecteur.role, orgId: lecteur.orgId }));
        expect(espion).toHaveBeenCalledOnce();
        expect(html).not.toMatch(/témoin|secrète|Maintien|Privé|motif/);
        await page.setContent(html);
        expect(await page.getByRole("listitem").count()).toBe(1);
        expect(await page.locator("time").getAttribute("datetime")).toBe(date.debut);
        expect(await page.locator("strong").innerText()).toContain(libelle);
        for (const width of [390,768,1366]) {
          await page.setViewportSize({ width, height: 844 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
      } finally { espion.mockRestore(); }
    }
  };
  try {
    await verifier(initial,"confirme","Confirmé");
    const p = { ...plages(30), initial: initial.id, motif: "motif privé" };
    await demanderReport(pool,t.mission,p);
    const choix = (await voirReport(pool,t.mission,"locataire")).demande!.dates[0];
    await verifier(initial,"confirme","Confirmé");
    session.compte = t.a.compte;
    expect(await repondreReport(pool,t.mission,{ action: "accepter", demande: p.cle, choix: choix.id })).toBe("accepte");
    await verifier(choix,"reporte","Reporté");
    session.compte = t.b.locataire;
    await annulerDate(pool,t.mission,choix.id,"motif privé");
    await verifier(choix,"annule","Annulé");
    await t.externe({ debut: choix.debut, fin: choix.fin });
  } finally { await navigateur.close(); }
}));

test.skipIf(!url)("agendas • fausse organisation, rôle usurpé, droits retirés et accès bruts", () => avecBase(async pool => {
  const t = await preparer(pool);
  await t.confirmer();
  const autre = await planningTest(pool);
  for (const l of t.lecteurs) {
    expect(await lire(pool,l.compte,l.role,autre.org)).toEqual([]);
    expect(await lire(pool,autre.b.bailleur,l.role,l.orgId)).toEqual([]);
  }
  expect(await lire(pool,t.b.locataire,"proprietaire_direct",t.org)).toEqual([]);
  await pool.query("update public.memberships set status='inactive' where organization_id=$1",[t.org]);
  expect(await lire(pool,t.b.bailleur,"proprietaire_direct",t.org)).toEqual([]);
  expect(await lire(pool,t.b.locataire,"locataire",t.org)).toEqual([]);
  const { rows: [droits] } = await pool.query(
    `select has_schema_privilege('authenticated','socle','usage') as schema,
      has_schema_privilege('authenticated','agenda_prive','usage') as prive,
      has_function_privilege('anon','agenda_prive.agenda_interventions(text,uuid)','execute') as fonction_privee,
      has_function_privilege('anon','public.mes_dates_intervention(text,uuid)','execute') as anonyme,
      has_function_privilege('authenticated','socle.proteger_planning_externe()','execute') as ecriture`);
  expect(droits).toEqual({ schema: false, prive: false, fonction_privee: false, anonyme: false, ecriture: false });
}));

test("agendas • les trois points d’entrée conservent une lecture séparée et signalent une erreur", () => {
  const page = (chemin: string) => readFileSync("src/app/" + chemin + "/page.tsx","utf8");
  expect(page("agence/[orgId]/agenda")).toContain('await chargerAgendaPartage({ role: "proprietaire_direct", orgId }, ');
  expect(page("locataire/[orgId]/demandes")).toContain('await chargerAgendaPartage({ role: "locataire", orgId })');
  expect(page("artisan/agenda")).toContain('await chargerAgendaPartage({ role: "artisan" })');
  expect(renderToStaticMarkup(<DatesPartagees dates={null} />)).toContain("Impossible de lire");
  expect(renderToStaticMarkup(<DatesPartagees dates={[]} />)).toBe("");
});
