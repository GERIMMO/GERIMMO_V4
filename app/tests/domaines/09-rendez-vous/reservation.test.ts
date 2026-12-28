// La suite intégrale et la CI vers socle exécutent toutes deux ce fichier.
import "./arbitrage";
import "./visites";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { missionTest } from "../../socle/banc-missions";
import { autreMission, jourFutur, planningTest, plages } from "../../socle/banc-planning";
import { ecranDomaine } from "../../socle/navigateur";
import { instantParis, lireProposition, plagesCommunes, type Proposition } from "@/domaines/09-rendez-vous/reservation";
import { livrerPlanning } from "@/socle/planning-missions";
import { deposerDisponibilites, consulterPlanning } from "@/socle/reservations";

test.each(["2027-03-28T02:30","2027-10-31T02:30","2027-02-29T11:00","2027-08-03T24:00","2027-08-02T15:00Z"])(
  "aucune heure impossible ou ambiguë à Paris, %s", d => expect(() => instantParis(d)).toThrow());
test("les créneaux d’hiver et d’été conservent leur heure civile", () => {
  expect(instantParis("2027-01-03T10:00")).toBe("2027-01-03T09:00:00.000Z");
  expect(instantParis("2027-07-03T10:00")).toBe("2027-07-03T08:00:00.000Z");
});
test("une seule plage suffit, les dates sont distinctes et ordonnées", () => {
  const p = plages();
  const [a,b,c] = p.dates;
  for (const dates of [[],Array(65).fill(a),[a,a,c],[a,b,{ ...a, debut: a.debut.slice(0,11) + "10:30" }],
    [a,b,{ debut: c.fin, fin: c.debut }]]) expect(() => lireProposition({ ...p, dates })).toThrow();
  expect(lireProposition({ ...p, dates: [a] }).dates).toHaveLength(1);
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
  await expect(deposerDisponibilites(pool,t.mission,"artisan",plages())).rejects.toThrow("refusé");
  await t.repondre({ accepte: false, motif: "Indisponible" });
  expect(await livrerPlanning(pool,org,"intervention.refusee")).toBe("succes");
  await expect(deposerDisponibilites(pool,t.mission,"artisan",plages())).rejects.toThrow("refusé");
  const u = await planningTest(pool);
  session.compte = u.autre.compte;
  await expect(u.proposer()).rejects.toThrow("refusé");
  session.compte = t.b.locataire;
  await expect(u.consulter()).rejects.toThrow("refusé");
  await expect(consulterPlanning(pool,{ ...u.mission, organisationId: org },"locataire")).rejects.toThrow("refusé");
  session.compte = u.a.compte;
  await u.proposer();
  for (const compte of [u.a.compte,t.b.locataire,u.b.bailleur]) {
    session.compte = compte;
    await expect(u.deposer()).rejects.toThrow("refusé");
  }
  session.compte = u.b.locataire;
  await expect(deposerDisponibilites(pool,t.mission,"locataire",plages())).rejects.toThrow("refusé");
  await expect(u.deposer({ ...plages(), cle: "absente" })).rejects.toThrow();
  await pool.query("update public.memberships set status='inactive' where organization_id=$1 and account_id=$2", [u.org,u.b.locataire]);
  await expect(u.deposer()).rejects.toThrow("refusé");
}));

function unique(j = 15, debut = "10:00", fin = "11:00") {
  const p = plages(j,debut,fin);
  return { ...p, dates: [p.dates[0]] };
}

test("croiser des plages, deux bornes qui se touchent ne donnent aucun rendez-vous", () => {
  const a = lireProposition(plages()).dates;
  const b = lireProposition(unique(16,"10:30","12:00")).dates;
  expect(plagesCommunes(a,b)).toEqual([{ debut: b[0].debut, fin: a[1].fin }]);
  expect(plagesCommunes(b,a)).toEqual(plagesCommunes(a,b));
  expect(plagesCommunes(a,lireProposition(plages(15,"11:00","12:00")).dates)).toEqual([]);
});

test.skipIf(!url)("R1, le locataire commence, les deux plages sont privées et l’heure commune est réservée", () => avecBase(async pool => {
  const t = await planningTest(pool);
  session.compte = t.b.locataire;
  const p = unique(15,"09:30","10:30");
  expect(await t.deposer(p)).toEqual({ confirme: null, depose: true, desaccord: false });
  session.compte = t.a.compte;
  expect(await t.consulter(true)).toEqual({ confirme: null, depose: false, desaccord: false });
  expect((await t.proposer(unique())).confirme).toEqual({ id: expect.any(String),
    debut: instantParis(jourFutur(15)+"T10:00"), fin: instantParis(jourFutur(15)+"T10:30") });
  session.compte = t.b.locataire;
  expect(await t.deposer(p)).toEqual(await t.consulter());
}));

test.skipIf(!url)("R1, le départ après dépôt empêche de réserver sur la réponse périmée", () => avecBase(async pool => {
  const t = await planningTest(pool);
  session.compte = t.b.locataire;
  await t.deposer(unique());
  await pool.query("update public.memberships set status='inactive' where organization_id=$1 and account_id=$2", [t.org,t.b.locataire]);
  session.compte = t.a.compte;
  expect(await t.proposer(unique())).toEqual({ confirme: null, depose: true, desaccord: false });
}));

test.skipIf(!url)("R1, semaine type et absence revérifiées juste avant l’accord", () => avecBase(async pool => {
  const t = await planningTest(pool);
  const artisan = t.a.artisanId;
  await expect(t.proposer(plages(-6))).rejects.toThrow("indisponible");
  const p = plages();
  const attente = await t.proposer(p);
  expect(await t.proposer(p)).toEqual(attente);
  await expect(t.proposer({ ...plages(32), cle: p.cle })).rejects.toThrow("différente");
  await pool.query("insert into public.artisan_absences(artisan_id,du,au) values ($1,$2,$2)", [artisan,jourFutur(15)]);
  session.compte = t.b.locataire;
  expect((await t.deposer(unique())).desaccord).toBe(true);
  await pool.query(`insert into public.artisan_semaine_type(artisan_id,jour,debut,fin)
    values ($1,extract(isodow from $2::date),'09:00','10:30')`, [artisan,jourFutur(16)]);
  expect((await t.deposer()).desaccord).toBe(true);
  await pool.query("update public.artisan_semaine_type set fin='11:00' where artisan_id=$1", [artisan]);
  expect((await t.deposer()).confirme?.debut).toBe(instantParis(jourFutur(16)+"T10:00"));
}));

test.skipIf(!url)("réservation SQL, conflit de deux organisations sur un même artisan avec des identifiants distincts", () => avecBase(async pool => {
  const a = await planningTest(pool);
  const b = await autreMission(pool,a.a);
  const x = unique(21), y = unique(21,"10:30","11:30");
  await a.proposer(x);
  await b.proposer(y);
  expect(x.cle).not.toBe(y.cle);
  // Retenir le verrou d’agenda jusqu’à ce que les DEUX comptes soient
  // authentifiés et attendent en base sur des connexions différentes.
  const pion = await pool.connect();
  let concurrence;
  try {
    await pion.query("begin");
    await pion.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [a.a.artisanId]);
    session.compte = a.b.locataire;
    const un = a.deposer(unique(21));
    await new Promise<void>(fin => setImmediate(fin));
    session.compte = b.b.locataire;
    concurrence = Promise.allSettled([un,b.deposer(unique(21,"10:30","11:30"))]);
    await expect.poll(async () => (await pion.query(
      `select count(*)::int as nb from pg_locks attente join pg_locks moi using(locktype,classid,objid,objsubid)
        where moi.pid=pg_backend_pid() and moi.locktype='advisory' and not attente.granted`)).rows[0].nb).toBe(2);
  } finally { await pion.query("rollback"); pion.release(); }
  const resultats = await concurrence;
  const [premiere,seconde] = resultats.map(r => {
    if (r.status === "rejected") throw r.reason;
    return r.value;
  });
  expect([premiere,seconde].filter(v => v.confirme)).toHaveLength(1);
  const perdant = premiere.confirme ? b : a;
  const [abandon] = lireProposition(premiere.confirme ? y : x).dates;
  session.compte = perdant.b.locataire;
  expect((await perdant.consulter()).desaccord).toBe(true);
  // Même hors service applicatif, la contrainte d’exclusion résiste.
  await expect(pool.query(`insert into socle.creneaux_planning
    (organization_id,intervention_id,artisan_id,proposition_id,propose_par,statut,confirme_par,confirme_le,debut,fin)
    values ($1,$2,$3,gen_random_uuid(),$4,'confirme',$5,now(),$6,$7)`,
    [perdant.org,perdant.mission.interventionId,a.a.artisanId,a.a.compte,session.compte,abandon.debut,abandon.fin]))
    .rejects.toMatchObject({ code: "23P01" });
  const debut = premiere.confirme ? "11:00" : "11:30";
  const accord = await perdant.deposer(unique(21,debut,"12:00"));
  session.compte = a.a.compte;
  // Si l’artisan était encore libre jusqu’à 11 h 30, le seul changement
  // du locataire suffit pour retenir 11 h – 11 h 30 après l’autre mission.
  if (premiere.confirme) {
    expect(accord.confirme?.fin).toBe(instantParis(jourFutur(21)+"T11:30"));
  } else {
    expect(accord.confirme).toBeNull();
    await perdant.proposer(unique(21,debut,"12:00"));
  }
  expect((await perdant.consulter(true)).confirme?.debut).toBe(instantParis(jourFutur(21)+"T"+debut));
}));

test.skipIf(!url)("R1, deux dépôts concurrents d’un même rôle ne doublent pas la réservation", () => avecBase(async pool => {
  const t = await planningTest(pool);
  await t.proposer();
  session.compte = t.b.locataire;
  const resultats = await Promise.allSettled([t.deposer(unique()),t.deposer(unique(16))]);
  expect(resultats.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect((await t.consulter()).confirme).not.toBeNull();
  expect((await pool.query("select id from socle.evenements where organization_id=$1 and type='intervention.planifiee'",
    [t.org])).rowCount).toBe(1);
}));

test.skipIf(!url)("R1, double clic, anciennes propositions, preuve SQL, démarrage puis isolation", () => avecBase(async pool => {
  const t = await planningTest(pool);
  const ancien = plages(40);
  await t.proposer(ancien);
  await t.proposer();
  await t.proposer(ancien);
  session.compte = t.b.locataire;
  expect((await t.deposer(plages(40))).desaccord).toBe(true);
  const p = plages();
  const [a,b] = await Promise.all([t.deposer(p),t.deposer(p)]);
  expect(a).toEqual(b);
  const x = a.confirme!;
  expect(x.debut).toBe(instantParis(jourFutur(15)+"T10:00"));
  await expect(t.deposer({ ...plages(30), cle: p.cle })).rejects.toThrow("différente");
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
  for (const table of ["dossiers_planning","missions_planning","creneaux_planning","disponibilites_planning"]) {
    const nom = "socle." + table;
    expect((await pool.query("select relrowsecurity from pg_class where oid=$1::regclass", [nom])).rows[0].relrowsecurity).toBe(true);
    for (const role of ["anon","authenticated","service_role"]) {
      expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') as acces", [role,nom])).rows[0].acces).toBe(false);
    }
  }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261222075349_socle_disponibilites_croisees.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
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
    await page.exposeFunction("deposer", (p: Proposition) => session.compte === t.a.compte ? t.proposer(p) : t.deposer(p));
    const saisir = async (debut: string, fin: string) => {
      await afficher(page);
      await page.getByLabel("Date",{ exact: true }).waitFor();
      expect(await page.getByLabel("Date",{ exact: true }).count()).toBe(1);
      await page.getByLabel("Date",{ exact: true }).fill(jourFutur(15));
      await page.getByLabel("Début").fill(debut);
      await page.getByLabel("Fin").fill(fin);
      await largeurs();
      await page.getByRole("button", { name: "Enregistrer mes disponibilités" }).click();
    };
    await saisir("10:00","12:00");
    await page.getByText(/Disponibilités enregistrées/).waitFor();
    session.compte = t.b.locataire;
    await saisir("09:00","11:00");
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
