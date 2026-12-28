import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { chromium } from "@playwright/test";
import { assemblerEcran } from "./navigateur";
import { avecBase, session } from "./banc-signature";
import { bailDeTest, url } from "./banc-paiement";
import { loyerApplicable, type VueRevision } from "@/domaines/01-location/validation-irl";
import type { DossierIrl } from "@/domaines/01-location/irl";
import { lireRevision, relireMontantIrl, deciderRevision, constaterDemande, type SourceRevision } from "@/socle/decisions-irl";

async function situation(pool: Pool) {
  const compte = randomUUID();
  session.compte = compte;
  const bail = await bailDeTest(pool,compte);
  const { rows: [{ jour }] } = await pool.query<{ jour: string }>("select public.aujourdhui_paris()::text as jour");
  const annee = Number(jour.slice(0,4));
  const cible = { ...bail, echeance:annee + "-01-01" };
  const dossier: DossierIrl = {
    ...cible, etat:"actif", regime:"nu", loyerHcCentimes:80000, debut:"2024-01-01", signeLe:"2023-12-20",
    territoire:"continent", dernierContrat:"2023-12-20", dpe:"C", derniereEcheanceAppliquee:null, aujourdhui:jour,
    clause:{ premiereRevision:null, reference:{ trimestre:3,annee:2023 } },
    indices:[...new Set([2023,annee-2,annee-1])].map(a => ({
      serie:"001515333", trimestre:3, annee:a, publieLe:a+"-10-15", centiemes:a===annee-1 ? 10300 : 10000,
    })),
  };
  type Preuve = NonNullable<Awaited<ReturnType<SourceRevision["transmission"]>>>;
  const pieces = new Map<string,Preuve>();
  const source: SourceRevision = {
    dossier: async () => dossier,
    transmission: async (_,id) => pieces.get(id) ?? null,
  };
  const lire = () => lireRevision(pool,source,cible);
  const decider = (empreinte: string, choix: "valider" | "ecarter") => deciderRevision(pool,source,cible,empreinte,choix);
  async function preuve(empreinte: string, instant?: string) {
    // Une Date JavaScript perd les microsecondes. La preuve fictive pourrait
    // alors précéder la décision, même si PostgreSQL vient de la produire.
    const { rows: [r] } = await pool.query<{ horodatage: string }>(
      `select to_char(coalesce($1::timestamptz, clock_timestamp()) at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as horodatage`, [instant]);
    const p = { ...cible,empreinte,preuveId:randomUUID(),horodatage:r.horodatage,transmissionVerifiee:true };
    pieces.set(p.preuveId,p);
    return p;
  }
  const transmettre = (p: Preuve) => constaterDemande(pool,source,cible,p.empreinte,p.preuveId);
  return { compte,cible,dossier,jour,lire,decider,preuve,transmettre,pieces };
}

function signature(vue: VueRevision) {
  if (vue.etat !== "proposition") throw new Error(vue.motif);
  return vue.empreinte;
}

test.skipIf(!url)("révision SQL, la preuve conserve les microsecondes de PostgreSQL", () => avecBase(async pool => {
  const b = await situation(pool);
  // Même milliseconde pour la décision et la preuve, mais 80 microsecondes d’écart.
  const p = await b.preuve(signature(await b.lire()), "2026-04-16T13:00:00.123890+02:00");
  expect(p.horodatage).toBe("2026-04-16T11:00:00.123890Z");
  const { rows: [ordre] } = await pool.query(
    `select $1::timestamptz between '2026-04-16T11:00:00.123810Z'::timestamptz
      and '2026-04-16T11:00:00.123995Z'::timestamptz as valide`, [p.horodatage]);
  expect(ordre.valide).toBe(true);
}));

test.skipIf(!url)("révision SQL, R7, validation et transmission sont deux faits distincts", () => avecBase(async pool => {
  const b = await situation(pool);
  const empreinte = signature(await b.lire());
  const avant = await b.preuve(empreinte);
  await expect(b.transmettre(avant)).rejects.toThrow("Validation préalable");
  const [un,deux] = await Promise.all([b.decider(empreinte,"valider"),b.decider(empreinte,"valider")]);
  expect(un).toEqual(deux);
  expect(un).toMatchObject({ choix:"valider", propositionCentimes:82400, demandeLe:null });
  expect(loyerApplicable(un,b.jour)).toBe(80000);
  expect(await relireMontantIrl(pool,b.cible,b.jour)).toBe(80000);
  await expect(b.transmettre(avant)).rejects.toThrow("Date de transmission");
  const preuve = await b.preuve(empreinte);
  const [accord,reprise] = await Promise.all([b.transmettre(preuve),b.transmettre(preuve)]);
  expect(reprise).toEqual(accord);
  b.pieces.clear();
  expect(await b.transmettre(preuve)).toEqual(accord);
  expect(accord).toMatchObject({ decideLe:b.jour, demandeLe:b.jour });
  expect(loyerApplicable(accord,b.jour)).toBe(80000);
  expect(await relireMontantIrl(pool,b.cible,b.jour)).toBe(80000);
  const suivant = new Date(b.jour.slice(0,7) + "-01T00:00:00Z");
  suivant.setUTCMonth(suivant.getUTCMonth()+1);
  expect(await relireMontantIrl(pool,b.cible,suivant.toISOString().slice(0,10))).toBe(82400);
  expect(await relireMontantIrl(pool,b.cible,"2023-12-20")).toBeNull();
  await expect(b.transmettre(await b.preuve(empreinte))).rejects.toThrow("déjà transmise");
  const { rows } = await pool.query(`select choix,clause,proposition->'nouveau' as indice,preuve_id from socle.decisions_irl
    where organization_id=$1 and bail_id=$2`,[b.cible.organisationId,b.cible.bailId]);
  expect(rows).toEqual([{ choix:"valider",clause:b.dossier.clause,indice:b.dossier.indices.at(-1),preuve_id:preuve.preuveId }]);
  expect((await pool.query("select loyer_hc::int from public.appels_loyer where bail_id=$1",[b.cible.bailId])).rows)
    .toEqual([{ loyer_hc:800 }]);
  expect((await pool.query("select id from public.revisions_loyer where bail_id=$1",[b.cible.bailId])).rowCount).toBe(0);
}));

test.skipIf(!url)("révision SQL, R7 bis, sans clause ou après refus le loyer est inchangé", () => avecBase(async pool => {
  const b = await situation(pool);
  const empreinte = signature(await b.lire());
  const refus = await b.decider(empreinte,"ecarter");
  expect(loyerApplicable(refus,b.jour)).toBe(80000);
  expect(await relireMontantIrl(pool,b.cible,b.jour)).toBe(80000);
  expect(await b.decider(empreinte,"ecarter")).toEqual(refus);
  await expect(b.decider(empreinte,"valider")).rejects.toThrow("Décision déjà");
  await expect(b.transmettre(await b.preuve(empreinte))).rejects.toThrow("Validation préalable");
  const autre = await situation(pool);
  await pool.query("update public.baux set revision_irl=false where id=$1",[autre.cible.bailId]);
  expect(await autre.lire()).toMatchObject({ etat:"sans_proposition", loyerHcCentimes:80000 });
  await expect(autre.decider(empreinte,"valider")).rejects.toThrow("Aucune révision");
  expect((await pool.query("select 1 from socle.decisions_irl where bail_id=$1",[autre.cible.bailId])).rowCount).toBe(0);
}));

test.skipIf(!url)("révision SQL, Q133, la demande du 16 ne change pas le mois en cours", () => avecBase(async pool => {
  const b = await situation(pool);
  const accord = await b.decider(signature(await b.lire()),"valider");
  if (accord.etat !== "proposition") throw new Error();
  // Calendrier figé pour l'essai, quelle que soit la date de la CI.
  const annee = b.jour.slice(0,4);
  const vue = { ...accord, decideLe:annee+"-04-12", demandeLe:annee+"-04-16" };
  expect(loyerApplicable(vue,annee+"-03-31")).toBe(80000);
  expect(loyerApplicable(vue,annee+"-04-15")).toBe(80000);
  expect(loyerApplicable(vue,annee+"-04-16")).toBe(80000);
  expect(loyerApplicable(vue,annee+"-04-30")).toBe(80000);
  expect(loyerApplicable(vue,annee+"-05-01")).toBe(82400);
  expect(() => loyerApplicable({ ...vue,demandeLe:annee+"-04-11" },b.jour)).toThrow("Dates");
}));

test.skipIf(!url)("révision SQL, Q133, seul le mois qui suit la transmission compte, même à la date limite", () => avecBase(async pool => {
  const b = await situation(pool);
  const accord = await b.decider(signature(await b.lire()),"valider");
  if (accord.etat !== "proposition") throw new Error();
  const calendrier = { ...accord, echeance:"2024-01-01", dateLimite:"2024-12-31", decideLe:"2024-01-01" };
  for (const [demandeLe,fin,debut] of [
    ["2024-02-01","2024-02-29","2024-03-01"],
    ["2024-02-29","2024-02-29","2024-03-01"],
    ["2024-08-31","2024-08-31","2024-09-01"],
    ["2024-12-31","2024-12-31","2025-01-01"],
  ]) {
    const vue = { ...calendrier, demandeLe };
    expect(loyerApplicable(vue,demandeLe)).toBe(80000);
    expect(loyerApplicable(vue,fin)).toBe(80000);
    expect(loyerApplicable(vue,debut)).toBe(82400);
    expect(loyerApplicable(calendrier,debut)).toBe(80000);
  }
  expect(() => loyerApplicable({ ...calendrier, demandeLe:"2025-01-01" },"2025-02-01")).toThrow("Dates");
}));

test.skipIf(!url)("révision SQL, une preuve du dernier jour autorisé couvre encore le premier mois complet", () => avecBase(async pool => {
  const b = await situation(pool);
  const vue = await b.lire();
  const cible = { ...b.cible, echeance:"2025-12-17" };
  // Décision passée fictive pour tester la relecture indépendamment du jour du serveur.
  await pool.query(`insert into socle.decisions_irl
    (organization_id,bail_id,echeance,compte_id,choix,decide_le,empreinte,proposition,clause,preuve_id,demande_le,recue_le)
    values ($1,$2,$3,$4,'valider','2026-12-12',$5,$6,$7,$8,'2026-12-16','2026-12-16T12:00Z')`,
  [cible.organisationId,cible.bailId,cible.echeance,b.compte,signature(vue),
    { ...vue, echeance:cible.echeance, dateLimite:"2026-12-16" }, b.dossier.clause,randomUUID()]);
  expect(await relireMontantIrl(pool,cible,"2026-12-31")).toBe(80000);
  expect(await relireMontantIrl(pool,cible,"2027-01-01")).toBe(82400);
  expect(await relireMontantIrl(pool,cible,"2027-01-31")).toBe(82400);
  expect(await relireMontantIrl(pool,cible,"2027-02-01")).toBeNull();
}));

test.skipIf(!url)("révision SQL, décision périmée, panne et preuves incomplètes ou étrangères", () => avecBase(async pool => {
  const b = await situation(pool);
  const cle = signature(await b.lire());
  b.dossier.dpe = "D";
  await expect(b.decider(cle,"valider")).rejects.toThrow("Proposition modifiée");
  b.dossier.dpe = "F";
  b.dossier.dernierContrat = "2024-01-01";
  await expect(b.decider(cle,"valider")).rejects.toThrow("Aucune révision");
  b.dossier.dpe = "C";
  b.dossier.dernierContrat = b.dossier.signeLe;
  await b.decider(cle,"valider");
  const p = await b.preuve(cle);
  b.pieces.clear();
  await expect(b.transmettre(p)).rejects.toThrow("Transmission non attestée");
  for (const champs of [{ empreinte:"modifiée" },{ preuveId:randomUUID() },{ transmissionVerifiee:false },
    { bailId:randomUUID() },{ organisationId:randomUUID() },{ echeance:"2001-01-01" },{ horodatage:"invalide" }]) {
    b.pieces.set(p.preuveId,{ ...p,...champs });
    await expect(b.transmettre(p)).rejects.toThrow("Transmission non attestée");
  }
  b.pieces.set(p.preuveId,{ ...p,horodatage:"2099-12-31T12:00:00Z" });
  await expect(b.transmettre(p)).rejects.toThrow("Date de transmission");
  expect(await b.lire()).toMatchObject({ demandeLe:null });
  b.pieces.set(p.preuveId,p);
  expect(await b.transmettre(p)).toMatchObject({ demandeLe:b.jour });
}));

test.skipIf(!url)("révision SQL, R4, droit retiré, autre organisation et retour protégé", () => avecBase(async pool => {
  const b = await situation(pool);
  const cle = signature(await b.lire());
  await situation(pool);
  await expect(b.lire()).rejects.toThrow("Accès refusé");
  await expect(b.decider(cle,"valider")).rejects.toThrow("Accès refusé");
  session.compte = b.compte;
  await b.decider(cle,"valider");
  const p = await b.preuve(cle);
  await pool.query("update public.detentions set date_fin='2024-12-01' where organization_id=$1",[b.cible.organisationId]);
  await expect(b.transmettre(p)).rejects.toThrow("Accès refusé");
  await expect(relireMontantIrl(pool,b.cible,b.jour)).rejects.toThrow("Accès refusé");
  for (const role of ["anon","authenticated","service_role"]) {
    const { rows } = await pool.query(`select relrowsecurity and not
      has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class
      where oid='socle.decisions_irl'::regclass`,[role]);
    expect(rows).toEqual([{ isole:true }]);
  }
  const retour = readFileSync("supabase/retours-arriere/20261223133441_socle_decisions_irl.retour.sql","utf8");
  await expect(pool.query(retour)).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("révision SQL, les deux choix sur téléphone et l'attente de la transmission", () => avecBase(async pool => {
  const afficher = await assemblerEcran("banc-revision.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    for (const valider of [false,true]) {
      const b = await situation(pool);
      const page = await navigateur.newPage({ viewport:{ width:390, height:844 } });
      page.setDefaultTimeout(5000);
      let panne = true;
      await page.exposeFunction("lire", b.lire);
      await page.exposeFunction("decider", async (cle: string, choix: "valider" | "ecarter") => {
        if (panne) { panne = false; throw new Error("Indisponible"); }
        return b.decider(cle,choix);
      });
      await afficher(page);
      await page.getByText(/800.*103,00.*100,00.*824/).waitFor();
      await page.getByText(/mois suivant la demande.*sans prorata/i).waitFor();
      expect(await page.getByRole("link").getAttribute("href")).toBe("https://www.insee.fr/fr/statistiques/serie/001515333");
      const choix = page.getByRole("button",{ name:valider ? "Valider la révision" : "Écarter" });
      await choix.click();
      await page.getByRole("alert").waitFor();
      await choix.click();
      await page.getByText(valider ? /En attente de la preuve/ : /Proposition écartée/).waitFor();
      expect(await page.getByRole("button").count()).toBe(0);
      if (valider) {
        await b.transmettre(await b.preuve(signature(await b.lire())));
        await afficher(page);
        const debut = new Date(b.jour.slice(0,7)+"-01T00:00:00Z");
        debut.setUTCMonth(debut.getUTCMonth()+1);
        const premier = debut.toISOString().slice(0,10).split("-").reverse().join("/");
        await page.getByRole("status").filter({ hasText:"Demande transmise" }).waitFor();
        const message = await page.getByRole("status").innerText();
        expect(message).toContain(b.jour.split("-").reverse().join("/"));
        expect(message).toContain(premier);
        expect(message.replace(/\s+/g," ")).toMatch(/800.*824.*sans prorata/);
        for (const width of [1366,768,390]) {
          await page.setViewportSize({ width, height:844 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.close();
    }
    const vide = await navigateur.newPage();
    await vide.exposeFunction("lire", () => null);
    await vide.exposeFunction("decider", () => { throw new Error(); });
    await afficher(vide);
    await vide.getByText("Aucune révision à examiner.").waitFor();
  } finally { await navigateur.close(); }
}), 30_000);
