import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { missionTest } from "../../socle/banc-missions";
import { autreMission, jourFutur, planningTest, plages } from "../../socle/banc-planning";
import { ecranDomaine } from "../../socle/navigateur";
import { instantParis, lireProposition, type Proposition } from "@/domaines/09-rendez-vous/reservation";
import { livrerPlanning } from "@/socle/planning-missions";
import { proposerDates, consulterPlanning, confirmerDate } from "@/socle/reservations";

test.each(["2027-03-28T02:30","2027-10-31T02:30","2027-02-29T11:00","2027-08-03T24:00","2027-08-02T15:00Z"])(
  "aucune heure impossible ou ambiguë à Paris, %s", d => expect(() => instantParis(d)).toThrow());
test("les créneaux d’hiver et d’été conservent leur heure civile", () => {
  expect(instantParis("2027-01-03T10:00")).toBe("2027-01-03T09:00:00.000Z");
  expect(instantParis("2027-07-03T10:00")).toBe("2027-07-03T08:00:00.000Z");
});
test("trois plages distinctes et ordonnées au minimum", () => {
  const p = plages();
  const [a,b,c] = p.dates;
  for (const dates of [[a,b],[a,a,c],[a,b,{ ...a, debut: a.debut.slice(0,11) + "10:30" }],
    [a,b,{ debut: c.fin, fin: c.debut }]]) expect(() => lireProposition({ ...p, dates })).toThrow();
  expect(lireProposition({ ...p, dates: [b,c,a] })).toEqual(lireProposition(p));
});

test.skipIf(!url)("R1, pas de planning avant acceptation, ni après refus ou pour une organisation voisine", () => avecBase(async pool => {
  const t = await missionTest(pool);
  const org = t.b.org;
  expect(await livrerPlanning(pool,org,"incident.rattache")).toBe("echec");
  expect(await livrerPlanning(pool,org,"incident.signale")).toBe("succes");
  const { rows: [fait] } = await pool.query("select id from socle.evenements where organization_id=$1 and type='incident.rattache'", [org]);
  await pool.query("select socle.reprendre($1,$2,'09','R1-REPRISE')", [org,fait.id]);
  expect(await livrerPlanning(pool,org,"incident.rattache")).toBe("succes");
  expect(await livrerPlanning(pool,org,"artisan.choisi")).toBe("succes");
  await expect(proposerDates(pool,t.mission,plages())).rejects.toThrow("refusé");
  await t.repondre({ accepte: false, motif: "Indisponible" });
  expect(await livrerPlanning(pool,org,"intervention.refusee")).toBe("succes");
  await expect(proposerDates(pool,t.mission,plages())).rejects.toThrow("refusé");
  const u = await planningTest(pool);
  session.compte = u.autre.compte;
  await expect(u.proposer()).rejects.toThrow("refusé");
  session.compte = t.b.locataire;
  await expect(u.consulter()).rejects.toThrow("refusé");
  await expect(consulterPlanning(pool,{ ...u.mission, organisationId: org },"locataire")).rejects.toThrow("refusé");
  session.compte = u.a.compte;
  const [choix] = await u.proposer();
  for (const compte of [u.a.compte,t.b.locataire,u.b.bailleur]) {
    session.compte = compte;
    await expect(u.confirmer(choix.id)).rejects.toThrow("refusé");
  }
  session.compte = u.b.locataire;
  await expect(confirmerDate(pool,t.mission,choix.id)).rejects.toThrow("refusé");
  await expect(u.confirmer(randomUUID())).rejects.toThrow("impossible");
  await pool.query("update public.memberships set status='inactive' where organization_id=$1 and account_id=$2", [u.org,u.b.locataire]);
  await expect(u.confirmer(choix.id)).rejects.toThrow("refusé");
}));

test.skipIf(!url)("R1, semaine type et absence revérifiées juste avant l’accord", () => avecBase(async pool => {
  const t = await planningTest(pool);
  const artisan = t.a.artisanId;
  await expect(t.proposer(plages(-6))).rejects.toThrow("indisponible");
  const p = plages();
  const dates = await t.proposer(p);
  expect(await t.proposer(p)).toEqual(dates);
  await expect(t.proposer({ ...plages(32), cle: p.cle })).rejects.toThrow("différente");
  await pool.query("insert into public.artisan_absences(artisan_id,du,au) values ($1,$2,$2)", [artisan,jourFutur(15)]);
  await expect(t.proposer()).rejects.toThrow("indisponible");
  session.compte = t.b.locataire;
  expect((await t.consulter()).choix).toEqual(dates.slice(1));
  await expect(t.confirmer(dates[0].id)).rejects.toThrow("indisponible");
  await pool.query(`insert into public.artisan_semaine_type(artisan_id,jour,debut,fin)
    values ($1,extract(isodow from $2::date),'09:00','10:30')`, [artisan,jourFutur(16)]);
  expect((await t.consulter()).choix).toEqual([]);
  await expect(t.confirmer(dates[1].id)).rejects.toThrow("indisponible");
  await pool.query("update public.artisan_semaine_type set fin='11:00' where artisan_id=$1", [artisan]);
  expect(await t.confirmer(dates[1].id)).toEqual(dates[1]);
}));

test.skipIf(!url)("réservation SQL, conflit de deux organisations sur un même artisan avec des identifiants distincts", () => avecBase(async pool => {
  const a = await planningTest(pool);
  const b = await autreMission(pool,a.a);
  const [x] = await a.proposer(plages(21));
  const [y] = await b.proposer(plages(21,"10:30","11:30"));
  expect(x.id).not.toBe(y.id);
  // Retenir le verrou d’agenda jusqu’à ce que les DEUX comptes soient
  // authentifiés et attendent en base sur des connexions différentes.
  const pion = await pool.connect();
  let concurrence;
  try {
    await pion.query("begin");
    await pion.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [a.a.artisanId]);
    session.compte = a.b.locataire;
    const un = a.confirmer(x.id);
    await new Promise<void>(fin => setImmediate(fin));
    session.compte = b.b.locataire;
    concurrence = Promise.allSettled([un,b.confirmer(y.id)]);
    await expect.poll(async () => (await pion.query(
      `select count(*)::int as nb from pg_locks attente join pg_locks moi using(locktype,classid,objid,objsubid)
        where moi.pid=pg_backend_pid() and moi.locktype='advisory' and not attente.granted`)).rows[0].nb).toBe(2);
  } finally { await pion.query("rollback"); pion.release(); }
  const resultats = await concurrence;
  expect(resultats.filter(r => r.status === "fulfilled")).toHaveLength(1);
  const premier = resultats[0].status === "fulfilled";
  const perdant = premier ? b : a;
  const abandon = premier ? y : x;
  session.compte = perdant.b.locataire;
  expect((await perdant.consulter()).choix.some(c => c.id === abandon.id)).toBe(false);
  await expect(perdant.confirmer(abandon.id)).rejects.toThrow("indisponible");
  // Même hors service applicatif, la contrainte d’exclusion résiste.
  await expect(pool.query(`update socle.creneaux_planning set statut='confirme',confirme_par=$3,confirme_le=now()
    where organization_id=$1 and id=$2`, [perdant.org,abandon.id,session.compte])).rejects.toMatchObject({ code: "23P01" });
  session.compte = a.a.compte;
  const [suite] = await perdant.proposer(plages(21,premier ? "11:00" : "11:30","12:00"));
  session.compte = perdant.b.locataire;
  expect(await perdant.confirmer(suite.id)).toEqual(suite);
}));

test.skipIf(!url)("R1, un seul horaire retenu pour deux choix simultanés du même locataire", () => avecBase(async pool => {
  const t = await planningTest(pool);
  const [un,deux] = await t.proposer();
  session.compte = t.b.locataire;
  const resultats = await Promise.allSettled([t.confirmer(un.id),t.confirmer(deux.id)]);
  expect(resultats.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect([un,deux]).toContainEqual((await t.consulter()).confirme);
  expect((await pool.query("select id from socle.evenements where organization_id=$1 and type='intervention.planifiee'",
    [t.org])).rowCount).toBe(1);
}));

test.skipIf(!url)("R1, double clic, anciennes propositions, preuve SQL, démarrage puis isolation", () => avecBase(async pool => {
  const t = await planningTest(pool);
  const [ancien] = await t.proposer(plages(40));
  const [x,y] = await t.proposer();
  session.compte = t.b.locataire;
  await expect(t.confirmer(ancien.id)).rejects.toThrow("indisponible");
  expect(await Promise.all([t.confirmer(x.id),t.confirmer(x.id)])).toEqual([x,x]);
  await expect(t.confirmer(y.id)).rejects.toThrow("indisponible");
  const faits = await pool.query("select donnees from socle.evenements where organization_id=$1 and type='intervention.planifiee'", [t.org]);
  expect(faits.rows.map(l => l.donnees)).toEqual([{ intervention_id: t.mission.interventionId, creneau_id: x.id }]);
  session.compte = t.a.compte;
  expect((await t.consulter(true)).confirme).toEqual(x);
  await expect(t.proposer()).rejects.toThrow("déjà");
  expect(await t.livrer()).toBe("succes");
  await t.commencer(x.id);
  expect(await livrerPlanning(pool,t.org,"intervention.demarree")).toBe("succes");
  expect((await pool.query("select demarrage_id from socle.creneaux_planning where organization_id=$1 and id=$2",
    [t.org,x.id])).rows[0].demarrage_id).toBeTruthy();
  for (const table of ["dossiers_planning","missions_planning","creneaux_planning"]) {
    const nom = "socle." + table;
    expect((await pool.query("select relrowsecurity from pg_class where oid=$1::regclass", [nom])).rows[0].relrowsecurity).toBe(true);
    for (const role of ["anon","authenticated","service_role"]) {
      expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') as acces", [role,nom])).rows[0].acces).toBe(false);
    }
  }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221164346_socle_reservations.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("R1, proposition et confirmation mobiles puis relecture de chaque côté", () => avecBase(async pool => {
  const t = await planningTest(pool);
  const afficher = await ecranDomaine("09-rendez-vous","banc-reservation.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(4500);
    const largeurs = async () => {
      for (const width of [1366,768,390]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    };
    await page.exposeFunction("agenda", async () => {
      const artisan = session.compte === t.a.compte;
      return { artisan, planning: await t.consulter(artisan) };
    });
    await page.exposeFunction("proposer", (p: Proposition) => t.proposer(p));
    await page.exposeFunction("confirmer", t.confirmer);
    await afficher(page);
    for (const i of [0,1,2]) {
      await page.getByLabel("Date", { exact: true }).nth(i).fill(jourFutur(15+i));
      await page.getByLabel("Début").nth(i).fill("10:00");
      await page.getByLabel("Fin").nth(i).fill("11:00");
    }
    await largeurs();
    await page.getByRole("button", { name: "Envoyer les propositions" }).click();
    await page.getByText(/Créneaux proposés/).waitFor();
    session.compte = t.b.locataire;
    await afficher(page);
    await page.getByRole("radio").nth(1).check();
    await largeurs();
    await page.getByRole("button", { name: "Confirmer le rendez-vous" }).click();
    await page.getByText("Rendez-vous confirmé").waitFor();
    const texte = await page.getByRole("status").innerText();
    expect(texte).toContain("10:00");
    expect(texte).toContain("11:00");
    for (const compte of [t.b.locataire,t.a.compte]) {
      session.compte = compte;
      await afficher(page);
      expect(await page.getByRole("status").innerText()).toBe(texte);
    }
  } finally { await navigateur.close(); }
}));
