import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { test, expect } from "vitest";
import { chromium } from "@playwright/test";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { planningTest, plages, jourFutur } from "../../socle/banc-planning";
import { ecranDomaine } from "../../socle/navigateur";
import { alerteBailleur, arbitrerPlanning } from "@/socle/arbitrages-planning";
import type { Accord } from "@/domaines/09-rendez-vous/arbitrage";

async function desaccord(pool: Pool) {
  const t = await planningTest(pool);
  const voir = () => alerteBailleur(pool,t.mission);
  const decider = (accord: Accord) => arbitrerPlanning(pool,t.mission,accord);
  const journal = async () => (await pool.query(
    `select id,revision,decision,arbitre_id,creneau_id,cloture from socle.arbitrages_planning
      where organization_id=$1 and intervention_id=$2`,[t.org,t.mission.interventionId])).rows;
  await t.proposer();
  session.compte = t.b.bailleur;
  expect(await voir()).toBeNull();
  session.compte = t.b.locataire;
  const p = plages(25);
  const [un,deux] = await Promise.all([t.deposer(p),t.deposer(p)]);
  expect(un).toEqual({ confirme: null, desaccord: true, depose: true });
  expect(deux).toEqual(un);
  session.compte = t.b.bailleur;
  const alerte = (await voir())!;
  expect(alerte).toEqual({ id: expect.any(String), revision: 1 });
  const accord = { ...alerte, ...plages(30).dates[0], confirme: true };
  return { ...t, voir, decider, journal, accord };
}

test.skipIf(!url)("désaccord SQL, une seule alerte et une seule réservation malgré le double envoi", () => avecBase(async pool => {
  const t = await desaccord(pool);
  expect(await t.journal()).toHaveLength(1);
  await expect(t.decider({ ...t.accord, confirme: false })).rejects.toThrow("accord");
  await expect(t.decider({ ...t.accord, ...plages(-3).dates[0] })).rejects.toThrow("indisponible");
  const [a,b] = await Promise.all([t.decider(t.accord),t.decider(t.accord)]);
  expect(a).toEqual(b);
  expect(await t.voir()).toBeNull();
  await expect(t.decider({ ...t.accord, ...plages(40).dates[0] })).rejects.toThrow("clos");
  expect(await t.journal()).toEqual([{
    id: t.accord.id, revision: 1, decision: "arbitrage", arbitre_id: t.b.bailleur,
    creneau_id: a.id, cloture: expect.any(Date),
  }]);
  const { rows } = await pool.query(
    `select donnees from socle.evenements where organization_id=$1 and type='intervention.planifiee'`, [t.org]);
  expect(rows).toEqual([{ donnees: { creneau_id: a.id, intervention_id: t.mission.interventionId } }]);
  session.compte = t.a.compte;
  expect((await t.consulter(true)).confirme).toEqual(a);
  session.compte = t.b.locataire;
  expect((await t.consulter()).confirme).toEqual(a);
}));

test.skipIf(!url)("désaccord actualisé puis résolu sans arbitrage, ancienne décision sans effet", () => avecBase(async pool => {
  const t = await desaccord(pool);
  session.compte = t.b.locataire;
  await t.deposer(plages(35));
  session.compte = t.b.bailleur;
  expect(await t.voir()).toEqual({ id: t.accord.id, revision: 2 });
  await expect(t.decider(t.accord)).rejects.toThrow("actualisée");
  session.compte = t.a.compte;
  const rdv = (await t.proposer(plages(35))).confirme!;
  session.compte = t.b.bailleur;
  expect(await t.voir()).toBeNull();
  expect(await t.journal()).toEqual([expect.objectContaining({ decision: "accord", arbitre_id: null, creneau_id: rdv.id })]);
  await expect(t.decider({ ...t.accord, revision: 2 })).rejects.toThrow("clos");
}));

test.skipIf(!url)("désaccord privé, autre bailleur, artisan, locataire et droits retirés", () => avecBase(async pool => {
  const t = await desaccord(pool);
  const autre = await planningTest(pool);
  for (const compte of [autre.b.bailleur,t.a.compte,t.b.locataire]) {
    session.compte = compte;
    await expect(t.voir()).rejects.toThrow("refusé");
    await expect(t.decider(t.accord)).rejects.toThrow("refusé");
  }
  session.compte = t.b.bailleur;
  await pool.query("insert into public.artisan_absences(artisan_id,du,au) values ($1,$2,$2)",[t.a.artisanId,jourFutur(30)]);
  await expect(t.decider(t.accord)).rejects.toThrow("indisponible");
  expect(await t.voir()).not.toBeNull();
  await pool.query("update public.memberships set status='inactive' where organization_id=$1 and account_id=$2",[t.org,t.b.locataire]);
  expect(await t.voir()).toBeNull();
  await expect(t.decider(t.accord)).rejects.toThrow("caduc");
  expect((await pool.query(
    `select relrowsecurity from pg_class where oid='socle.arbitrages_planning'::regclass`)).rows[0].relrowsecurity).toBe(true);
  for (const role of ["anon","authenticated","service_role"]) {
    expect((await pool.query(
      `select has_table_privilege($1,'socle.arbitrages_planning','select,insert,update,delete') as acces`,[role])).rows[0].acces).toBe(false);
  }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261222081814_socle_arbitrages_planning.retour.sql","utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("désaccord mobile, dépôt de l’accord et disparition de l’alerte après relecture", () => avecBase(async pool => {
  const t = await desaccord(pool);
  const afficher = await ecranDomaine("09-rendez-vous","banc-arbitrage.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(4500);
    await page.exposeFunction("consulter", t.voir);
    await page.exposeFunction("arbitrer", t.decider);
    await afficher(page);
    await page.getByLabel("Date",{ exact: true }).fill(jourFutur(30));
    await page.getByLabel("Début").fill("10:00");
    await page.getByLabel("Fin").fill("11:00");
    for (const width of [1366,768,390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole("checkbox").check();
    await page.getByRole("button",{ name: "Enregistrer l’accord" }).click();
    await page.getByText(/L’alerte est close/).waitFor();
    await afficher(page);
    await page.getByText("Aucun arbitrage en attente.").waitFor();
  } finally { await navigateur.close(); }
}));
