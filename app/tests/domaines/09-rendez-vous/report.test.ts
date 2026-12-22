// La suite intégrale énumère report.test.ts. Importer ici les scénarios de l’agenda
// garantit la même collecte dans cette suite et dans les tests de domaine vers socle.
import "./agendas";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { planningTest, plages, autreMission, jourFutur } from "../../socle/banc-planning";
import { ecranDomaine } from "../../socle/navigateur";
import { delais, lireDemande, type DemandeReport, type DecisionReport } from "@/domaines/09-rendez-vous/report";
import { annulerDate, demanderReport, repondreReport, voirReport } from "@/socle/reports";

const heure = 3600000;
test.each([23,24,25])("durées réelles de part et d’autre du changement d’heure, %i h", heures => {
  const maintenant = new Date("2027-03-27T09:00:00Z");
  const { tardive, expire } = delais(new Date(+maintenant + heures * heure),maintenant,24,48);
  expect(tardive).toBe(heures < 24);
  expect(expire.toISOString()).toBe("2027-03-29T09:00:00.000Z");
});
test("le motif et les trois propositions sont obligatoires", () => {
  const p = { ...plages(), initial: randomUUID(), motif: "Absence" };
  for (const erreur of [{ motif: " " },{ motif: "a".repeat(1001) },{ dates: p.dates.slice(1) },
    { dates: [...p.dates,plages(30).dates[0]] }]) expect(() => lireDemande({ ...p,...erreur })).toThrow();
});

async function situation(pool: Pool) {
  const t = await planningTest(pool);
  await t.proposer();
  session.compte = t.b.locataire;
  const saisie = plages();
  const ancien = (await t.deposer(saisie)).confirme!;
  const initial = ancien.id;
  const demande = () => ({ ...plages(30), initial, motif: "Absent ce jour-là" });
  const soumettre = (d: DemandeReport) => demanderReport(pool,t.mission,d);
  const reponse = (d: DecisionReport) => repondreReport(pool,t.mission,d);
  const annuler = (motif = "Empêchement") => annulerDate(pool,t.mission,initial,motif);
  const vue = () => voirReport(pool,t.mission,session.compte === t.a.compte ? "artisan" : "locataire");
  const enAttente = async () => {
    const d = demande();
    expect(await soumettre(d)).toBe("attente");
    const choix = (await vue()).demande!.dates[0];
    const accord = { action: "accepter" as const, demande: d.cle, choix: choix.id };
    return { d, choix, accord };
  };
  const faits = async () => (await pool.query(
    `select type,donnees->>'creneau_id' as id from socle.evenements where organization_id=$1
      and type in ('creneau.libere','intervention.planifiee') order by cree_le`, [t.org])).rows;
  return { ...t, ancien, saisie, initial, demande, soumettre, reponse, annuler, vue, enAttente, faits };
}

test.skipIf(!url)("report SQL, double demande et accord unique, ancien horaire caduc même après rejeu", () => avecBase(async pool => {
  const t = await situation(pool);
  const { d,choix,accord } = await t.enAttente();
  expect(await t.soumettre(d)).toBe("attente");
  await expect(t.soumettre({ ...d,motif: "Autre" })).rejects.toThrow("différente");
  await expect(t.soumettre(t.demande())).rejects.toThrow("en attente");
  await expect(t.reponse(accord)).rejects.toThrow("refusé");
  await expect(t.deposer({ ...plages(30), cle: choix.id })).rejects.toThrow("déjà");
  expect((await t.consulter()).confirme).toEqual(t.ancien);
  const dates = await pool.query("select demande_le,expire_le from socle.reports_planning where organization_id=$1", [t.org]);
  expect(dates.rowCount).toBe(1);
  expect(dates.rows[0].expire_le - dates.rows[0].demande_le).toBe(48 * heure);

  session.compte = t.autre.compte;
  await expect(t.reponse(accord)).rejects.toThrow("refusé");
  session.compte = t.a.compte;
  await expect(t.reponse({ ...accord, choix: t.initial })).rejects.toThrow("impossible");
  expect(await Promise.all([t.reponse(accord),t.reponse(accord)])).toEqual(["accepte","accepte"]);
  expect((await t.consulter(true)).confirme).toEqual(choix);
  session.compte = t.b.locataire;
  expect(await t.soumettre(d)).toBe("accepte");
  expect((await t.deposer(t.saisie)).confirme?.id).not.toBe(t.initial);
  expect((await t.consulter()).confirme).toEqual(choix);
  expect(await t.faits()).toEqual([{ type: "intervention.planifiee", id: t.initial },
    { type: "creneau.libere", id: t.initial },{ type: "intervention.planifiee", id: choix.id }]);

  session.compte = t.a.compte;
  // La libération peut arriver avant la première confirmation chez 08.
  expect(await t.livrer(true)).toBe("succes");
  expect(await t.livrer()).toBe("succes");
  expect(await t.livrer()).toBe("succes");
  await expect(t.commencer(t.initial)).rejects.toThrow("Rendez-vous indisponible");
  await t.commencer(choix.id);
  for (const table of ["reports_planning","liberations_planning"]) {
    const nom = "socle." + table;
    expect((await pool.query("select relrowsecurity from pg_class where oid=$1::regclass", [nom])).rows[0].relrowsecurity).toBe(true);
    for (const role of ["anon","authenticated","service_role"]) {
      expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') as acces", [role,nom])).rows[0].acces).toBe(false);
    }
  }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221165643_socle_reports.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("R2, retrait puis refus comptent deux demandes, sans perdre la première réservation", () => avecBase(async pool => {
  const t = await situation(pool);
  const un = await t.enAttente();
  const retrait = { action: "retirer" as const, demande: un.d.cle };
  expect(await t.reponse(retrait)).toBe("retire");
  expect(await t.reponse(retrait)).toBe("retire");
  const deux = await t.enAttente();
  session.compte = t.a.compte;
  await expect(t.reponse(un.accord)).rejects.toThrow("traitée");
  expect(await t.reponse({ action: "refuser", demande: deux.d.cle })).toBe("refuse");
  await expect(t.reponse(deux.accord)).rejects.toThrow("traitée");
  session.compte = t.b.locataire;
  await expect(t.soumettre(t.demande())).rejects.toThrow("Limite");
  expect(await t.vue()).toMatchObject({ initial: t.ancien, reportPossible: false, statut: "refuse" });
  expect(await t.faits()).toHaveLength(1);
}));

test.skipIf(!url)("R2, une réponse hors délai expire sans changement de date", () => avecBase(async pool => {
  const t = await situation(pool);
  const { accord } = await t.enAttente();
  await pool.query(`update socle.reports_planning set demande_le=clock_timestamp()-interval '48 hours',
    expire_le=clock_timestamp() where organization_id=$1`, [t.org]);
  session.compte = t.a.compte;
  expect(await t.reponse(accord)).toBe("expire");
  expect(await t.vue()).toMatchObject({ initial: t.ancien, demande: null, statut: "expire" });
  expect(await t.faits()).toHaveLength(1);
}));

test.skipIf(!url)("R2, indisponibilité après la demande et accès retiré du demandeur", () => avecBase(async pool => {
  const t = await situation(pool);
  const { accord } = await t.enAttente();
  const u = await autreMission(pool,t.a);
  await u.proposer(plages(30));
  session.compte = u.b.locataire;
  await expect(t.vue()).rejects.toThrow("refusé");
  await expect(t.annuler()).rejects.toThrow("refusé");
  expect((await u.deposer(plages(30))).confirme).not.toBeNull();
  session.compte = t.a.compte;
  await pool.query("update public.memberships set status='inactive' where organization_id=$1 and account_id=$2", [t.org,t.b.locataire]);
  await expect(t.reponse(accord)).rejects.toThrow("refusé");
  await pool.query("update public.memberships set status='active' where organization_id=$1 and account_id=$2", [t.org,t.b.locataire]);
  expect(await t.reponse(accord)).toBe("conflit");
  expect((await t.consulter(true)).confirme).toEqual(t.ancien);
  expect(await t.faits()).toHaveLength(1);
}));

test.skipIf(!url)("R2, une panne de publication de la nouvelle date annule également la libération", () => avecBase(async pool => {
  const t = await situation(pool);
  const { accord } = await t.enAttente();
  // Collision délibérée sur la clé du futur fait, uniquement sur cette base jetable.
  await pool.query("select socle.emettre($1,'intervention.planifiee',$2,$3)",
    [t.org,accord.choix,{ intervention_id: randomUUID(), creneau_id: accord.choix }]);
  session.compte = t.a.compte;
  await expect(t.reponse(accord)).rejects.toMatchObject({ code: "P0002" });
  expect((await t.faits()).filter(l => l.type === "creneau.libere")).toHaveLength(0);
  expect(await t.vue()).toMatchObject({ initial: t.ancien, statut: "attente" });
  expect((await pool.query("select 1 from socle.liberations_planning where organization_id=$1",[t.org])).rowCount).toBe(0);
}));

test.skipIf(!url)("R2, moins de 24 h, seule l’annulation motivée est permise et tracée une fois", () => avecBase(async pool => {
  const t = await situation(pool);
  await pool.query(`update socle.creneaux_planning set debut=now()+interval '22 hours',fin=now()+interval '23 hours'
    where organization_id=$1 and id=$2`, [t.org,t.initial]);
  await expect(t.soumettre(t.demande())).rejects.toThrow("Limite");
  await expect(t.annuler(" ")).rejects.toThrow("Motif");
  expect(await Promise.all([t.annuler(),t.annuler()])).toEqual([{ tardive: true },{ tardive: true }]);
  await expect(t.annuler("Autre")).rejects.toThrow("incompatible");
  expect((await t.deposer(t.saisie)).confirme?.id).not.toBe(t.initial);
  expect((await t.consulter()).confirme).toBeNull();
  expect((await pool.query("select motif,tardive from socle.liberations_planning where organization_id=$1", [t.org])).rows)
    .toEqual([{ motif: "Empêchement", tardive: true }]);
  expect(await t.faits()).toHaveLength(2);
  session.compte = t.a.compte;
  await t.proposer(plages(20));
  session.compte = t.b.locataire;
  const nouveau = (await t.deposer(plages(20))).confirme!;
  expect(nouveau.id).not.toBe(t.initial);
  await t.annuler();
  expect((await t.consulter()).confirme).toEqual(nouveau);
}));

test.skipIf(!url)("R2, annuler ferme aussi la demande en cours", () => avecBase(async pool => {
  const t = await situation(pool);
  const { accord } = await t.enAttente();
  expect(await t.annuler()).toEqual({ tardive: false });
  session.compte = t.a.compte;
  await expect(t.reponse(accord)).rejects.toThrow("traitée");
  expect((await t.consulter(true)).confirme).toBeNull();
}));

test.skipIf(!url)("R2, démarrage même non livré, ni annulation ni déplacement", () => avecBase(async pool => {
  const t = await situation(pool);
  const { accord } = await t.enAttente();
  session.compte = t.a.compte;
  await t.livrer();
  await t.commencer(t.initial);
  await expect(t.reponse(accord)).rejects.toThrow("commencée");
  session.compte = t.b.locataire;
  await expect(t.annuler()).rejects.toThrow("commencée");
  expect(await t.faits()).toHaveLength(1);
}));

test.skipIf(!url)("R2, accord et refus simultanés ne produisent qu’une décision", () => avecBase(async pool => {
  const t = await situation(pool);
  const { accord,choix } = await t.enAttente();
  session.compte = t.a.compte;
  const reponses = await Promise.allSettled([t.reponse(accord),t.reponse({ action: "refuser", demande: accord.demande })]);
  expect(reponses.filter(r => r.status === "fulfilled")).toHaveLength(1);
  const accepte = reponses[0].status === "fulfilled";
  expect((await t.vue()).statut).toBe(accepte ? "accepte" : "refuse");
  expect((await t.consulter(true)).confirme).toEqual(accepte ? choix : t.ancien);
  expect(await t.faits()).toHaveLength(accepte ? 3 : 1);
}));

test.skipIf(!url)("R2, demander et accepter sur téléphone, vérifier la nouvelle date puis annuler", () => avecBase(async pool => {
  const t = await situation(pool);
  const afficher = await ecranDomaine("09-rendez-vous","banc-report.tsx");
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
    await page.exposeFunction("etat", async () => ({ artisan: session.compte === t.a.compte, vue: await t.vue() }));
    await page.exposeFunction("demander", t.soumettre);
    await page.exposeFunction("repondre", t.reponse);
    await page.exposeFunction("annuler", (id: string, motif: string) => annulerDate(pool,t.mission,id,motif));
    await afficher(page);
    const confirmer = page.getByRole("button",{ name: "Confirmer la décision" });
    await page.getByLabel("Demander un report").check();
    for (const i of [0,1,2]) {
      await page.getByLabel("Date", { exact: true }).nth(i).fill(jourFutur(30+i));
      await page.getByLabel("Début").nth(i).fill("14:00");
      await page.getByLabel("Fin").nth(i).fill("15:00");
    }
    await page.getByLabel("Motif").fill("Empêchement");
    await largeurs();
    await confirmer.click();
    await page.getByText(/Demande enregistrée/).waitFor();
    session.compte = t.a.compte;
    await afficher(page);
    await page.getByRole("radio").first().check();
    await largeurs();
    await confirmer.click();
    await page.getByText(/Report accepté/).waitFor();
    session.compte = t.b.locataire;
    await afficher(page);
    await page.getByText(/14:00/).waitFor();
    await page.getByLabel("Annuler le rendez-vous").check();
    await page.getByLabel("Motif").fill("Empêchement");
    await page.getByLabel(/Je confirme la libération/).check();
    await confirmer.click();
    await page.getByText(/Rendez-vous annulé/).waitFor();
    expect((await t.consulter()).confirme).toBeNull();
  } finally { await navigateur.close(); }
}));
