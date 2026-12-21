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
  async function preuve(empreinte: string) {
    const { rows: [r] } = await pool.query("select clock_timestamp() as instant");
    const p = { ...cible,empreinte,preuveId:randomUUID(),horodatage:r.instant.toISOString(),transmissionVerifiee:true };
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
  expect(loyerApplicable(accord,b.jour)).toBe(82400);
  expect(await relireMontantIrl(pool,b.cible,b.jour)).toBe(82400);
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

test.skipIf(!url)("révision SQL, la demande du 16 ne change aucun jour antérieur", () => avecBase(async pool => {
  const b = await situation(pool);
  const accord = await b.decider(signature(await b.lire()),"valider");
  if (accord.etat !== "proposition") throw new Error();
  // Calendrier figé pour l'essai, quelle que soit la date de la CI.
  const annee = b.jour.slice(0,4);
  const vue = { ...accord, decideLe:annee+"-04-12", demandeLe:annee+"-04-16" };
  expect(loyerApplicable(vue,annee+"-03-31")).toBe(80000);
  expect(loyerApplicable(vue,annee+"-04-15")).toBe(80000);
  expect(loyerApplicable(vue,annee+"-04-16")).toBe(82400);
  expect(loyerApplicable(vue,annee+"-05-01")).toBe(82400);
  expect(() => loyerApplicable({ ...vue,demandeLe:annee+"-04-11" },b.jour)).toThrow("Dates");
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
  const retour = readFileSync("supabase/retours-arriere/20261221073850_socle_decisions_irl.retour.sql","utf8");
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
      expect(await page.getByRole("link").getAttribute("href")).toBe("https://www.insee.fr/fr/statistiques/serie/001515333");
      const choix = page.getByRole("button",{ name:valider ? "Valider la révision" : "Écarter" });
      await choix.click();
      await page.getByRole("alert").waitFor();
      await choix.click();
      await page.getByText(valider ? /En attente de la preuve/ : /Proposition écartée/).waitFor();
      expect(await page.getByRole("button").count()).toBe(0);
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
