import "./reseau";
import { scenariosDevisModifiable } from "./devis-modifiable";
import { scenariosDelegation } from "./delegation";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { describe, expect, test } from "vitest";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { consultationTest, entreprise, travaux } from "../../socle/banc-artisans";
import { ecranDomaine } from "../../socle/navigateur";
import { verifierDevis, type Choix } from "@/domaines/08-artisans/choix";
import { deposerDevis } from "@/socle/choix-artisan";
import { livrerConsultation } from "@/socle/consultations-artisans";
import { consulterSuivi, livrerSuivi } from "@/socle/suivi-incidents";

describe("Seuil fixé par le propriétaire", scenariosDelegation);
describe("08-07 · Devis modifiable", scenariosDevisModifiable);

const jour = "2026-12-21";
const exemple = { centimes: 8400, emisLe: "2026-12-10", valableJusquAu: jour };
test("le dernier jour de validité est inclus", () => {
  expect(() => verifierDevis(exemple, "2026-12-01", jour)).not.toThrow();
});
test.each([{ centimes: 0 }, { centimes: 1.5 }, { centimes: Number.NaN }, { emisLe: "2026-12-22" },
  { emisLe: "2026-11-31" }, { emisLe: "2026-11-30" }, { valableJusquAu: "2026-12-20" }])(
  "un devis incohérent ou expiré est refusé %#", changement => {
    expect(() => verifierDevis({ ...exemple, ...changement }, "2026-12-01", jour)).toThrow();
  });

test.skipIf(!url)("choix artisan SQL, double envoi et deux décisions concurrentes donnent une mission et un fait", () => avecBase(async pool => {
  const b = await consultationTest(pool);
  const a = await b.devis("Alpha", 11000), c = await b.devis("Bravo", 12000);
  expect(await b.missions()).toEqual([]);
  expect(await b.faits()).toEqual([]);
  const resultat = await Promise.allSettled([b.choisir(a.choix), b.choisir(c.choix)]);
  expect(resultat.map(r => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  const gagnant = resultat[0].status === "fulfilled" ? a : c;
  const id = await b.choisir(gagnant.choix);
  expect(await b.missions()).toEqual([{ id, artisan_id: gagnant.artisanId, devis_id: gagnant.devisId, choisi_par: b.bailleur, reponse: null }]);
  expect(await b.faits()).toEqual([{ donnees: {
    artisan_id: gagnant.artisanId, devis_id: gagnant.devisId, incident_id: b.dossier.incidentId,
    qualification_id: b.qualification, intervention_id: id,
  } }]);
  expect(await livrerSuivi(pool, b.org, "artisan.choisi")).toBe("succes");
  expect(await livrerSuivi(pool, b.org, "artisan.choisi")).toBe("vide");
  expect((await consulterSuivi(pool, b.dossier, "bailleur")).etapes.filter(e => e === "Artisan choisi")).toHaveLength(1);
  expect(await b.comparer()).toEqual([]);
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221160232_socle_choix_artisan.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("attendre la qualification et limiter à deux consultations simultanées", () => avecBase(async pool => {
  const b = await consultationTest(pool, false);
  const a = await entreprise(pool), c = await entreprise(pool), d = await entreprise(pool);
  await expect(b.demander(a.artisanId)).rejects.toThrow("refusé");
  await b.imputer();
  await pool.query("select socle.emettre($1,'incident.signale',$2,$3)",
    [b.org,randomUUID(),{ incident_id: b.dossier.incidentId, lot_id: b.lotId }]);
  expect(await livrerConsultation(pool, b.org, "incident.signale")).toBe("succes");
  expect((await pool.query("select 1 from socle.consultations_artisans where organization_id=$1", [b.org])).rowCount).toBe(1);
  const demande = await b.demander(a.artisanId);
  expect(await b.demander(a.artisanId)).toBe(demande);
  const resultat = await Promise.allSettled([b.demander(c.artisanId), b.demander(d.artisanId)]);
  expect(resultat.map(r => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  session.compte = c.compte;
  await expect(deposerDevis(pool, b.dossier, demande, { centimes: 9000, emisLe: b.jour, valableJusquAu: b.jour })).rejects.toThrow("refusé");
  expect(await b.faits()).toEqual([]);
}));

test.skipIf(!url)("métier, zone, profil et justificatifs sont vérifiés en base", () => avecBase(async pool => {
  const b = await consultationTest(pool);
  const a = await entreprise(pool);
  await expect(b.demander(a.artisanId, { ...travaux, metier: "chauffage" })).rejects.toThrow("indisponible");
  await expect(b.demander(a.artisanId, { ...travaux, nature: "gros_oeuvre" })).rejects.toThrow("indisponible");
  const offre = await b.devis("Test", 10000);
  expect((await b.comparer())[0].disponible).toBe(true);
  await pool.query("update public.artisan_zones set code_postal='33' where artisan_id=$1", [offre.artisanId]);
  await expect(b.choisir(offre.choix)).rejects.toThrow("confirmez");
  await pool.query("update public.artisan_zones set code_postal='75001' where artisan_id=$1", [offre.artisanId]);
  expect((await b.comparer())[0].disponible).toBe(true);
  await pool.query("update public.artisans set visibilite='privee' where id=$1", [offre.artisanId]);
  expect((await b.comparer())[0].disponible).toBe(false);
  await expect(b.choisir(offre.choix)).rejects.toThrow("confirmez");
  expect(await b.missions()).toEqual([]);
}));

test.skipIf(!url)("une offre expirée après affichage ou de montant différent ne passe pas", () => avecBase(async pool => {
  const b = await consultationTest(pool);
  const a = await b.devis("Fictif", 10510);
  session.compte = a.compte;
  expect(await deposerDevis(pool, b.dossier, a.demandeId, a.offre)).toBe(a.devisId);
  await expect(deposerDevis(pool, b.dossier, a.demandeId, { ...a.offre, centimes: 1 })).rejects.toThrow("déjà");
  session.compte = b.bailleur;
  for (const changement of [{ confirme: false }, { artisanId: randomUUID() }, { centimes: 1 }]) {
    await expect(b.choisir({ ...a.choix, ...changement })).rejects.toThrow("confirmez");
  }
  await pool.query(`update socle.devis_artisans set demande_le=demande_le-2,emis_le=emis_le-2,
    valable_jusqu_au=valable_jusqu_au-1 where organization_id=$1`, [b.org]);
  await expect(b.choisir(a.choix)).rejects.toThrow("confirmez");
  expect(await b.faits()).toEqual([]);
}));

test.skipIf(!url)("seul le bailleur habilité de ce logement compare et décide", () => avecBase(async pool => {
  const b = await consultationTest(pool);
  const a = await b.devis("Fictif", 7600);
  const autre = await logement(pool);
  for (const compte of [autre.bailleur, b.locataire, a.compte, ""]) {
    session.compte = compte;
    await expect(b.comparer()).rejects.toThrow("refusé");
    await expect(b.choisir(a.choix)).rejects.toThrow("refusé");
  }
  session.compte = b.bailleur;
  await pool.query("update public.detentions set date_fin='2025-01-01' where lot_id=$1", [b.lotId]);
  await expect(b.choisir(a.choix)).rejects.toThrow("refusé");
  for (const table of ["consultations_artisans", "devis_artisans", "missions_artisans"]) {
    const nom = "socle." + table;
    expect((await pool.query("select relrowsecurity from pg_class where oid=$1::regclass", [nom])).rows[0].relrowsecurity).toBe(true);
    for (const role of ["anon", "authenticated", "service_role"]) {
      expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') as acces", [role, nom])).rows[0].acces).toBe(false);
    }
  }
  expect(await b.missions()).toEqual([]);
}));

test.skipIf(!url)("une qualification livrée trop tôt attend le signalement et une reprise tracée", () => avecBase(async pool => {
  const b = await logement(pool);
  const c = { organisationId: b.organisationId, incidentId: randomUUID() };
  const id = randomUUID();
  const { rows: [fait] } = await pool.query("select socle.emettre($1,'incident.qualifie',$2,$3) as id",
    [c.organisationId, id, { incident_id: c.incidentId, qualification_id: id }]);
  const livraison = () => livrerConsultation(pool, c.organisationId, "incident.qualifie");
  expect(await livraison()).toBe("echec");
  await pool.query("select socle.emettre($1,'incident.signale',$2,$3)",
    [c.organisationId, c.incidentId, { incident_id: c.incidentId, lot_id: b.lotId }]);
  expect(await livrerConsultation(pool, c.organisationId, "incident.signale")).toBe("succes");
  expect(await livraison()).toBe("vide");
  await pool.query("select socle.reprendre($1,$2,'08','A1-REPRISE')", [c.organisationId, fait.id]);
  expect(await livraison()).toBe("succes");
  expect((await pool.query(
    "select qualification_id from socle.consultations_artisans where organization_id=$1", [c.organisationId])).rows)
    .toEqual([{ qualification_id: id }]);
  expect((await pool.query(
    "select etat from socle.journal where organization_id=$1 and evenement_id=$2 and domaine='08' order by numero",
    [c.organisationId, fait.id])).rows.map(r => r.etat)).toEqual(["attente", "echec", "reprise", "succes"]);
}));

test.skipIf(!url)("la vérification du SIRET est relue à la confirmation", () => avecBase(async pool => {
  const b = await consultationTest(pool);
  const offre = await b.devis("Fictif", 9500);
  expect((await b.comparer())[0].disponible).toBe(true);
  // Un profil public impose un SIRET vérifié en base. Passer par un
  // contact privé rattaché permet de tester le retrait de cette seule preuve.
  await pool.query("insert into public.artisan_agences(organization_id,artisan_id) values ($1,$2)", [b.org, offre.artisanId]);
  await pool.query("update public.artisans set visibilite='privee' where id=$1", [offre.artisanId]);
  expect((await b.comparer())[0].disponible).toBe(true);
  await pool.query("update public.artisans set siret_etat='non_verifie' where id=$1", [offre.artisanId]);
  await expect(b.choisir(offre.choix)).rejects.toThrow("confirmez");
  expect(await b.faits()).toEqual([]);
}));

test.skipIf(!url)("A1 sur mobile, comparer sans présélection et confirmer explicitement le devis le plus cher", () => avecBase(async pool => {
  const b = await consultationTest(pool);
  await b.devis("Alpha", 11000);
  const c = await b.devis("Bravo", 12000);
  const afficher = await ecranDomaine("08-artisans", "banc-choix.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage();
    page.setDefaultTimeout(4500);
    await page.exposeFunction("comparer", b.comparer);
    await page.exposeFunction("confirmer", (choix: Choix) => b.choisir(choix));
    await afficher(page);
    const bouton = page.getByRole("button", { name: "Confirmer le choix" });
    await bouton.waitFor();
    expect(await bouton.isDisabled()).toBe(true);
    expect(await page.locator("input:checked").count()).toBe(0);
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole("radio", { name: /Alpha.*110,00/ }).check();
    await page.getByRole("checkbox").check();
    await page.getByRole("radio", { name: /Bravo.*120,00/ }).check();
    expect(await page.getByRole("checkbox").isChecked()).toBe(false);
    await bouton.click();
    expect(await b.faits()).toEqual([]);
    await page.getByRole("checkbox", { name: /Bravo/ }).check();
    await bouton.click();
    await page.getByRole("status").waitFor();
    expect(await b.missions()).toMatchObject([{ artisan_id: c.artisanId, devis_id: c.devisId }]);
  } finally { await navigateur.close(); }
}));
