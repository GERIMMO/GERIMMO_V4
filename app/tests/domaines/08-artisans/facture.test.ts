import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { describe, expect, test } from "vitest";
import { avecBase, session, url, logement } from "../../socle/banc-intervention";
import { missionTest } from "../../socle/banc-missions";
import { factureTest, pieceFacture } from "../../socle/banc-factures";
import { ecranDomaine } from "../../socle/navigateur";
import { deciderFacture, type DecisionFacture, type ReferenceFacture } from "@/domaines/08-artisans/facture";
import { deposerFacture, examinerFacture, etatDepot } from "@/socle/factures-missions";
import { consulterSuivi, livrerSuivi } from "@/socle/suivi-incidents";
import { livrerFacture } from "@/socle/decompte-charges";
import { scenariosBrouillon } from "./brouillon-facture";

// Le fichier A3 est lancé sur PostgreSQL dans les deux suites GitHub.
describe("08-09 · Devis signé et facture", scenariosBrouillon);

const ref = { factureId: randomUUID(), revision: 1, centimes: 11000 };
const accord = (f: ReferenceFacture) => ({
  factureId: f.factureId, revision: f.revision, centimes: f.centimes, valider: true, confirme: true,
} as const);
test.each([{ confirme: false }, { valider: "oui" }, { valider: false, motif: "  " },
  { valider: false, motif: "a".repeat(501) }, { revision: 2 }, { centimes: 1 }, { factureId: randomUUID() }])(
  "décision incomplète ou référence différente %#", d => {
    expect(() => deciderFacture({ ...accord(ref), ...d } as DecisionFacture, ref, 11000)).toThrow();
  });

test.skipIf(!url)("A3, mission terminée et pièce privée de son auteur obligatoires", () => avecBase(async pool => {
  const t = await missionTest(pool);
  const p = pieceFacture(t.mission, t.a.compte, t.depot);
  const deposer = () => deposerFacture(pool, t.mission, p.documentId, p.pieces);
  await t.repondre({ accepte: true });
  await t.planifier();
  await t.commencer();
  await expect(deposer()).rejects.toThrow("terminée");
  await t.finir();
  session.compte = t.autre.compte;
  await expect(deposer()).rejects.toThrow("refusé");
  session.compte = t.a.compte;
  const original = { ...p.document };
  for (const erreur of [{ auteurId: t.autre.compte }, { prive: false }, { verifie: false },
    { organisationId: randomUUID() }, { interventionId: randomUUID() }, { documentId: randomUUID() },
    { contenu: Buffer.from("%PDF-1.7") }, { contenu: t.photo.contenu }, { centimes: 0 }, { centimes: 1.5 }]) {
    Object.assign(p.document, original, erreur);
    await expect(deposer()).rejects.toThrow("privée");
  }
  Object.assign(p.document, original);
  const id = await deposer();
  expect(await deposer()).toBe(id);
  p.document.centimes++;
  await expect(deposer()).rejects.toThrow("modifiée");
}));

test.skipIf(!url)("A3, droits du bailleur et intégrité des pièces revérifiés avant l’accord", () => avecBase(async pool => {
  const t = await factureTest(pool);
  const v = t.version();
  await v.deposer();
  session.compte = t.b.bailleur;
  const d = accord(await v.examiner());
  const autre = await logement(pool);
  for (const compte of [t.b.locataire, t.a.compte, autre.bailleur]) {
    session.compte = compte;
    if (compte !== t.a.compte) await expect(etatDepot(pool, t.mission)).rejects.toThrow("refusé");
    await expect(v.examiner()).rejects.toThrow("refusé");
    await expect(v.traiter(d)).rejects.toThrow("refusé");
  }
  await expect(examinerFacture(pool, { ...t.mission, organisationId: autre.organisationId }, v.pieces)).rejects.toThrow();
  session.compte = t.b.bailleur;
  t.photo.prive = false;
  await expect(v.traiter(d)).rejects.toThrow("Photo");
  t.photo.prive = true;
  v.document.contenu = Buffer.from("%PDF-1.7\n% autre\n%%EOF");
  await expect(v.examiner()).rejects.toThrow("modifiée");
  await expect(v.traiter(d)).rejects.toThrow("modifiée");
  expect(await v.traiter({ ...d, valider: false, motif: "Pièce retirée" })).toBe("refusee");
  expect(await livrerFacture(pool,t.b.org)).toBe("vide");
}));

test.skipIf(!url)("facture artisan SQL, refus, correction, accord concurrent et reprise de 07 sans doubler 01", () => avecBase(async pool => {
  const t = await factureTest(pool);
  const org = t.b.org;
  const v1 = t.version(11400), v2 = t.version();
  const id1 = await v1.deposer();
  await expect(v2.deposer()).rejects.toThrow("vigueur");
  session.compte = t.b.bailleur;
  const d1 = accord(await v1.examiner());
  await expect(v1.traiter(d1)).rejects.toThrow("Montant");
  const refus = { ...d1, valider: false as const, motif: " Écart de montant " };
  expect(await v1.traiter(refus)).toBe("refusee");
  expect(await v1.traiter(refus)).toBe("refusee");
  expect(await livrerFacture(pool, org)).toBe("vide");

  session.compte = t.a.compte;
  const [id, copie] = await Promise.all([v2.deposer(), v2.deposer()]);
  expect(copie).toBe(id);
  expect(await v1.deposer()).toBe(id1);
  session.compte = t.b.bailleur;
  await expect(v1.traiter(refus)).rejects.toThrow("changé");
  const d2 = accord(await v2.examiner());
  expect(d2).toMatchObject({ factureId: id, revision: 2, centimes: 11000 });
  await expect(v2.traiter({ ...d2, factureId: id1 })).rejects.toThrow("changé");
  expect(await Promise.all([v2.traiter(d2), v2.traiter(d2)])).toEqual(["validee","validee"]);
  await expect(v2.traiter({ ...refus, ...d2, valider: false })).rejects.toThrow("déjà");
  const historique = await pool.query(
    "select id,statut,motif from socle.factures_missions where organization_id=$1 order by revision", [org]);
  expect(historique.rows).toEqual([{ id: id1, statut: "refusee", motif: "Écart de montant" },
    { id, statut: "validee", motif: null }]);
  const faits = await pool.query("select id,donnees from socle.evenements where organization_id=$1 and type='facture.validee'", [org]);
  expect(faits.rows.map(f => f.donnees)).toEqual([{ intervention_id: t.mission.interventionId, facture_id: id }]);

  expect(await livrerSuivi(pool, org, "facture.validee")).toBe("echec");
  expect(await livrerFacture(pool, org)).toBe("succes");
  expect(await livrerFacture(pool, org)).toBe("vide");
  for (const nature of ["artisan.choisi","intervention.acceptee","intervention.planifiee"] as const) {
    expect(await livrerSuivi(pool, org, nature)).toBe("succes");
  }
  await pool.query("select socle.reprendre($1,$2,'07','A3-REPRISE')", [org, faits.rows[0].id]);
  expect(await livrerSuivi(pool, org, "facture.validee")).toBe("succes");
  expect(await livrerSuivi(pool, org, "facture.validee")).toBe("vide");
  const suivi = await consulterSuivi(pool, t.b.dossier, "bailleur");
  expect(suivi.etapes.filter(e => e === "Facture validée")).toHaveLength(1);
  expect((await pool.query("select facture_id from socle.references_facture where organization_id=$1", [org])).rows)
    .toEqual([{ facture_id: id }]);
  const nom = "socle.factures_missions";
  expect((await pool.query("select relrowsecurity from pg_class where oid=$1::regclass", [nom])).rows[0].relrowsecurity).toBe(true);
  for (const role of ["anon", "authenticated", "service_role"]) {
    expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') as acces", [role, nom])).rows[0].acces).toBe(false);
  }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221162926_socle_factures_missions.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("A3 sur téléphone, refus motivé, téléchargement privé et résultat après rechargement", () => avecBase(async pool => {
  const t = await factureTest(pool);
  let v = t.version(12000);
  await v.deposer();
  session.compte = t.b.bailleur;
  const afficher = await ecranDomaine("08-artisans", "banc-facture.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(4500);
    let depots = 0, essais = 0;
    await page.exposeFunction("depot", () => session.compte === t.a.compte ? etatDepot(pool, t.mission) : null);
    await page.exposeFunction("piece", (octets: number[]) => {
      depots++;
      expect(Buffer.from(octets)).toEqual(v.document.contenu);
      return v.documentId;
    });
    await page.exposeFunction("deposer", async (id: string) => {
      await deposerFacture(pool, t.mission, id, v.pieces);
      if (++essais === 1) throw new Error("Réponse perdue");
    });
    await page.exposeFunction("examiner", () => v.examiner());
    await page.exposeFunction("traiter", (d: DecisionFacture) => v.traiter(d));
    await afficher(page);
    const valider = page.getByLabel("Valider la facture");
    const envoyer = page.getByRole("button", { name: "Enregistrer la décision" });
    expect(await valider.isDisabled()).toBe(true);
    await page.getByLabel("Refuser la facture").check();
    await page.getByLabel("Motif du refus").fill("Écart de montant");
    await envoyer.click();
    await page.getByText(/Facture refusée/).waitFor();
    session.compte = t.a.compte;
    v = t.version();
    await afficher(page);
    await page.getByText(/Motif du refus précédent — Écart de montant/).waitFor();
    await page.getByLabel("Choisir le PDF").setInputFiles({
      name: "facture.pdf", mimeType: "application/pdf", buffer: v.document.contenu,
    });
    const deposer = page.getByRole("button", { name: "Déposer la facture" });
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await deposer.click();
    await page.getByText(/Dépôt non confirmé/).waitFor();
    await deposer.click();
    await page.getByText(/Facture déposée/).waitFor();
    expect([depots, essais]).toEqual([1, 2]);
    session.compte = t.b.bailleur;
    await afficher(page);
    await page.getByText(/La cause a changé/).waitFor();
    const bouton = page.getByRole("button", { name: /Télécharger/ });
    session.compte = t.b.locataire;
    await bouton.click();
    await page.getByText(/Document indisponible/).waitFor();
    session.compte = t.b.bailleur;
    const telechargement = page.waitForEvent("download");
    await bouton.click();
    const pdf = await telechargement;
    expect(pdf.suggestedFilename()).toBe("facture-v2.pdf");
    expect(readFileSync(await pdf.path())).toEqual(v.document.contenu);
    await valider.check();
    await page.getByLabel(/Je confirme la version 2/).check();
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await envoyer.click();
    await page.getByText(/Facture validée/).waitFor();
    await afficher(page);
    await page.getByText(/Aucun paiement effectué/).waitFor();
    expect(await envoyer.count()).toBe(0);
  } finally { await navigateur.close(); }
}));
