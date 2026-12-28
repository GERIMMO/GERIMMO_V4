import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { chromium } from "@playwright/test";
import { assemblerEcran } from "./navigateur";
import { avecBase, nouveauCompte, session } from "./banc-signature";
import { preparerPlan, examinerPlan } from "@/domaines/01-location/plan";
import { suivreAccord } from "@/domaines/01-location/suivi-plan";
import { rattacherAccord, voirSuivi, simulerRemise } from "@/socle/suivi-plan";
import { enregistrerEncaissement } from "@/socle/encaissements";
import { livrerLoyer } from "@/socle/livraison-loyer";
import { bailDeTest, url } from "./banc-paiement";

async function situation(pool: Pool, retard = 5) {
  const compte = randomUUID();
  session.compte = compte;
  const bail = await bailDeTest(pool,compte);
  const { organisationId,bailId } = bail;
  const locataire = await nouveauCompte(pool,organisationId,"locataire");
  await pool.query("update public.persons set account_id=$2 where id=(select locataire_principal from public.baux where id=$1)",
    [bailId,locataire]);
  const { rows: [a] } = await pool.query(`select id, date_echeance::text as echeance,
    public.aujourdhui_paris()::text as jour,(public.aujourdhui_paris()-30)::text as arret,
    (public.aujourdhui_paris()-$2::int)::text as premiere
    from public.appels_loyer where bail_id=$1`,[bailId,retard]);
  const planId = randomUUID(), cycleId = randomUUID();
  const cible = { ...bail, planId };
  const id = { compteId: compte, organisationId, role: "proprietaire_direct" as const };
  const contexte = { compteId: compte, lien: { ...id,bailId }, adhesion: { ...id,statut: "active" as const } };
  const plan = preparerPlan(contexte,{
    ...cible, arreteLe: a.arret, autrePlanVivant: false,
    parties: [{ ...id,bailId },{ ...bail,compteId: locataire,role: "locataire" }],
    restes: [{ ...bail,appelId: a.id,echeance: a.echeance,resteCentimes: 90000 }],
  },{ acompteCentimes: 10000, nombreTranches: 4, premiereEcheance: a.premiere, toleranceJours: 3 });
  const etat = examinerPlan(contexte,plan,[]);
  if (etat.etat !== "a_signer") throw new Error("Plan absent");
  const preuves = plan.parties.map(({ compteId }) => ({
    ...cible,compteId,preuveId: randomUUID(),empreinte: etat.empreinte,decision: "signature" as const,
  }));
  // Plan déjà accepté dans le passé. Les versements seront faits à la date
  // du banc, sans modifier l'horloge ni les fonctions historiques.
  await pool.query(`insert into public.plans_apurement(id,organization_id,bail_id,etat,date_arrete,
    dette_initiale,acompte,mensualite,nombre_tranches,premiere_echeance,tolerance_jours,date_acceptation,created_by,activated_at)
    values ($1,$2,$3,'actif',$4,900,100,200,4,$5,3,$4,$6,$4::date)`,[planId,organisationId,bailId,a.arret,a.premiere,compte]);
  for (const [i,t] of plan.tranches.entries()) {
    await pool.query(`insert into public.plan_apurement_tranches(organization_id,plan_id,rang,echeance,montant)
      values ($1,$2,$3,$4,200)`,[organisationId,planId,i+1,t.echeance]);
  }
  const bareme = { rappel: { retardJours: 2, minimumCentimes: 1000 }, detail: { retardJours: 9, minimumCentimes: 2000 } };
  const source = async () => ({ plan, preuves, cycleId, bareme });
  const inscrire = () => rattacherAccord(pool,cible,source);
  const payer = (montantCentimes: number, cle = randomUUID()) => enregistrerEncaissement(pool,{
    ...bail, cle, datePaiement: a.jour, montantCentimes, mode: "virement",
  });
  const livrer = () => livrerLoyer(pool,organisationId);
  const suivre = () => voirSuivi(pool,bail);
  return { compte,locataire,bail,cible,plan,preuves,cycleId,contexte,jour:a.jour,source,inscrire,payer,livrer,suivre };
}

test.skipIf(!url)("suivi SQL, R6, paiement rejoué et une seule relance sur la tranche nette", () => avecBase(async pool => {
  const b = await situation(pool);
  const { organisationId,bailId } = b.bail;
  const reprises = await Promise.all([b.inscrire(),b.inscrire()]);
  expect(reprises.map(r => r.reprise).sort()).toEqual([false,true]);
  const cle = randomUUID();
  const [un,deux] = await Promise.all([b.payer(15000,cle),b.payer(15000,cle)]);
  expect(un).toEqual(deux);
  expect(await b.livrer()).toBe("succes");
  expect(await b.livrer()).toBe("vide");
  const relire = () => pool.query("select reste_centimes::int as reste from socle.suivis_plan where plan_id=$1",
    [b.cible.planId]);
  expect((await relire()).rows).toEqual([{ reste: 75000 }]);
  const vue = await b.suivre();
  expect(vue?.resteCentimes).toBe(75000);
  expect(vue?.lignes.map(l => l.resteCentimes)).toEqual([0,15000,20000,20000,20000]);
  expect(vue?.intention).toMatchObject({ palier: "rappel", montantCentimes: 15000 });
  const envoyer = () => simulerRemise(pool,vue!.intention!);
  await b.payer(5000);
  const essais = await Promise.all([envoyer(),envoyer()]);
  expect(essais.filter(Boolean)).toEqual([{ ...vue!.intention!,montantCentimes:10000 }]);
  expect((await b.suivre())?.simulees).toEqual(["rappel"]);
  expect((await b.suivre())?.intention).toBeNull();
  await b.payer(70000);
  expect(await b.livrer()).toBe("succes");
  expect((await relire()).rows).toEqual([{ reste: 0 }]);
  expect(await b.livrer()).toBe("succes");
  expect((await b.suivre())?.resteCentimes).toBe(0);
  expect((await pool.query("select montant_du::int from public.appels_loyer where bail_id=$1",[bailId])).rows)
    .toEqual([{ montant_du: 900 }]);
  expect((await pool.query("select 1 from socle.relances_plan where organization_id=$1",[organisationId])).rowCount).toBe(1);
}));

test.skipIf(!url)("suivi SQL, R6, silence sous tolérance et reprise sur le reliquat sans pénalité", () => avecBase(async pool => {
  const b = await situation(pool,3);
  await b.inscrire();
  await b.payer(10000);
  await b.livrer();
  const vue = await b.suivre();
  expect(vue?.intention).toBeNull();
  expect(vue?.resteCentimes).toBe(80000);
  expect(vue?.lignes[1].statut).toBe("a_regler");
  const demain = new Date(b.jour);
  demain.setUTCDate(demain.getUTCDate()+1);
  const aujourdHui = demain.toISOString().slice(0,10);
  const appels = [{ ...b.plan.restes[0], resteCentimes: 75000 }];
  const calcul = () => suivreAccord(b.contexte,b.plan,b.preuves,b.plan.arreteLe,aujourdHui,appels);
  expect(calcul().exigibles.map(l => l.resteCentimes)).toEqual([15000]);
  appels[0].resteCentimes = 60000;
  expect(calcul().exigibles).toEqual([]);
  appels.push({ ...appels[0],appelId: randomUUID(),resteCentimes: 50000 });
  expect(calcul()).toMatchObject({ resteCentimes:60000, horsPlanCentimes:50000 });
  expect(calcul().exigibles.map(l => l.resteCentimes)).toEqual([50000]);
  appels.shift();
  expect(calcul).toThrow("Appel du plan absent");
}));

test.skipIf(!url)("suivi SQL, une commande préparée avant paiement ne relance jamais une tranche réglée", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.inscrire();
  await b.payer(10000);
  const ancien = (await b.suivre())!.intention!;
  expect(ancien.montantCentimes).toBe(20000);
  await b.payer(20000);
  expect(await simulerRemise(pool,ancien)).toBeNull();
  expect((await pool.query("select etat from socle.relances_plan where cycle_id=$1",[b.cycleId])).rows)
    .toEqual([{ etat: "annulee" }]);
  expect((await b.suivre())?.simulees).toEqual([]);
}));

test.skipIf(!url)("suivi SQL, R4, locataire sans délégation et accès privé des deux tables", () => avecBase(async pool => {
  const b = await situation(pool);
  expect(await b.suivre()).toBeNull();
  await b.inscrire();
  session.compte = b.locataire;
  expect((await b.suivre())?.intention).toBeNull();
  expect((await pool.query("select 1 from socle.relances_plan where cycle_id=$1",[b.cycleId])).rowCount).toBe(0);
  session.compte = b.compte;
  const demande = (await b.suivre())!.intention!;
  session.compte = b.locataire;
  expect(await b.suivre()).toMatchObject({ resteCentimes: 90000, intention: null, simulees: [] });
  await expect(b.inscrire()).rejects.toThrow("Accès refusé");
  await expect(simulerRemise(pool,demande)).rejects.toThrow("Accès refusé");
  for (const role of ["locataire","garant"] as const) {
    session.compte = await nouveauCompte(pool,b.bail.organisationId,role);
    await expect(b.suivre()).rejects.toThrow("Accès refusé");
  }
  const autre = await situation(pool);
  await expect(b.suivre()).rejects.toThrow("Accès refusé");
  await expect(rattacherAccord(pool,autre.cible,b.source)).rejects.toThrow("Accès refusé");
  await expect(voirSuivi(pool,{ ...b.bail,organisationId:autre.bail.organisationId })).rejects.toThrow("Accès refusé");
  for (const role of ["anon","authenticated","service_role"]) {
    const { rows } = await pool.query(`select relrowsecurity and not
      has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class where oid in
      ('socle.suivis_plan'::regclass,'socle.relances_plan'::regclass)`,[role]);
    expect(rows).toEqual([{ isole:true },{ isole:true }]);
  }
  const retour = readFileSync("supabase/retours-arriere/20261221071326_socle_suivi_plan.retour.sql","utf8");
  await expect(pool.query(retour)).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("suivi SQL, refus du plan sans preuve et reprise sans dupliquer l'accord", () => avecBase(async pool => {
  const b = await situation(pool);
  await expect(rattacherAccord(pool,b.cible,async () => ({ ...await b.source(), preuves:[] })))
    .rejects.toThrow("Accord incomplet");
  const plan = structuredClone(b.plan);
  plan.tranches[0].montantCentimes = 1;
  await expect(rattacherAccord(pool,b.cible,async () => ({ ...await b.source(), plan })))
    .rejects.toThrow("Échéancier signé différent");
  expect(await b.suivre()).toBeNull();
  expect((await b.inscrire()).reprise).toBe(false);
  await expect(rattacherAccord(pool,b.cible,async () => ({ ...await b.source(), cycleId:randomUUID() })))
    .rejects.toThrow("Accord déjà enregistré");
  expect((await b.inscrire()).reprise).toBe(true);
}));

test.skipIf(!url)("suivi SQL, écran du bailleur et du locataire sur Chromium", () => avecBase(async pool => {
  const b = await situation(pool);
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const afficher = await assemblerEcran("banc-impayes.tsx");
    const page = await navigateur.newPage({ viewport:{ width:390, height:844 } });
    page.setDefaultTimeout(5000);
    await page.exposeFunction("lire",b.suivre);
    await afficher(page);
    const actualiser = () => page.getByRole("button",{ name:"Actualiser" }).click();
    await page.getByText("Aucun plan à suivre.").waitFor();
    await b.inscrire();
    await b.payer(15000);
    await b.livrer();
    await actualiser();
    await page.getByText(/Reste du plan · 750/).waitFor();
    await page.getByText(/Rappel amiable à préparer · 150/).waitFor();
    await page.getByText(/En retard · reste 150/).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await b.payer(5000);
    await b.livrer();
    await actualiser();
    await page.getByText(/Rappel amiable à préparer · 100/).waitFor();
    session.compte = b.locataire;
    await actualiser();
    await page.getByText(/Rappel amiable/).waitFor({ state:"detached" });
    await page.getByText(/Reste du plan · 700/).waitFor();
    session.compte = randomUUID();
    await actualiser();
    await page.getByRole("alert").waitFor();
    expect(await page.getByText(/Reste du plan/).count()).toBe(0);
  } finally { await navigateur.close(); }
}), 30_000);

test.skipIf(!url)("suivi SQL, second palier après le rappel et refus après retrait des droits", () => avecBase(async pool => {
  const b = await situation(pool,12);
  await b.inscrire();
  await b.payer(10000);
  const premier = (await b.suivre())!.intention!;
  expect(premier.palier).toBe("rappel");
  expect(await simulerRemise(pool,premier)).toEqual(premier);
  const second = (await b.suivre())!.intention!;
  expect(second).toMatchObject({ palier:"detail", montantCentimes:20000 });
  expect(await simulerRemise(pool,premier)).toBeNull();
  expect(await simulerRemise(pool,second)).toEqual(second);
  expect(await simulerRemise(pool,second)).toBeNull();
  expect(await b.suivre()).toMatchObject({ intention:null, simulees:["rappel","detail"] });
  await pool.query("update public.persons set account_id=null where organization_id=$1 and account_id=$2",
    [b.bail.organisationId,b.locataire]);
  session.compte = b.locataire;
  await expect(b.suivre()).rejects.toThrow("Accès refusé");
}));
