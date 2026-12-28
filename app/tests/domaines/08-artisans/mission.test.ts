import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { describe, expect, test } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { missionTest } from "../../socle/banc-missions";
import { ecranDomaine } from "../../socle/navigateur";
import { preparerRapport, lireReponse, type CompteRendu, type Reponse } from "@/domaines/08-artisans/mission";
import { rapportBailleur, terminerMission } from "@/socle/rapport-mission";
import { verrouillerConfirmation } from "@/socle/confirmation-intervention";
import { dansTransaction } from "@/socle/transaction";
import { livrerSuivi } from "@/socle/suivi-incidents";
import { scenariosAvis } from "./avis";

describe("08-10 · Avis", scenariosAvis);

test("le refus exige un motif", () => {
  expect(() => lireReponse({ accepte: false, motif: " " })).toThrow("Précision");
});
test.each([{ travaux: " " }, { cause: "" }, { centimes: 0 }, { centimes: 0.1 }, { photoId: "" }])(
  "un compte rendu incomplet ne termine pas les travaux %#", erreur => {
    expect(() => preparerRapport({ travaux: "Test", cause: "Usure", causeDifferente: false,
      centimes: 1000, photoId: randomUUID(), ...erreur })).toThrow();
  });

test.skipIf(!url)("mission SQL, refus du seul artisan retenu et nouvelle décision explicite", () => avecBase(async pool => {
  const t = await missionTest(pool);
  session.compte = t.autre.compte;
  await expect(t.repondre({ accepte: true })).rejects.toThrow("refusé");
  session.compte = t.b.bailleur;
  await expect(t.repondre({ accepte: true })).rejects.toThrow("refusé");
  session.compte = t.a.compte;
  const refuser = () => t.repondre({ accepte: false, motif: "Indisponible" });
  expect(await Promise.all([refuser(),refuser()])).toEqual(["refusee","refusee"]);
  await expect(t.repondre({ accepte: true })).rejects.toThrow("déjà");
  await expect(t.commencer()).rejects.toThrow("non acceptée");
  await expect(t.finir()).rejects.toThrow("non acceptée");
  expect(await livrerSuivi(pool, t.b.org, "artisan.choisi")).toBe("succes");
  expect(await livrerSuivi(pool, t.b.org, "intervention.refusee")).toBe("succes");
  session.compte = t.b.bailleur;
  expect(await t.b.faits()).toHaveLength(1);
  await expect(t.b.choisir(t.a.choix)).rejects.toThrow("indisponible");
  const id = await t.b.choisir(t.autre.choix);
  expect(id).not.toBe(t.mission.interventionId);
  expect(await t.b.faits()).toHaveLength(2);
  expect(await livrerSuivi(pool, t.b.org, "artisan.choisi")).toBe("succes");
  session.compte = t.a.compte;
  await expect(t.commencer()).rejects.toThrow("non acceptée");
}));

test.skipIf(!url)("le démarrage respecte l’annulation même avant livraison et après report", () => avecBase(async pool => {
  const t = await missionTest(pool);
  await t.repondre({ accepte: true });
  await expect(t.commencer()).rejects.toThrow("indisponible");
  await t.planifier();
  await t.emettre(t.date, true);
  await expect(t.commencer()).rejects.toThrow("libéré");
  expect(await t.livrer(true)).toBe("succes");
  await expect(t.commencer()).rejects.toThrow("indisponible");
  const suivant = randomUUID();
  await t.emettre(suivant);
  expect(await t.livrer()).toBe("succes");
  await expect(t.commencer()).rejects.toThrow("indisponible");
  const dates = await Promise.all([t.commencer(suivant), t.commencer(suivant)]);
  expect(dates[0]).toEqual(dates[1]);
  await expect(dansTransaction(pool, db => verrouillerConfirmation(db, t.mission, suivant, "09"))).rejects.toThrow("commencée");
  const faits = await pool.query(
    "select donnees from socle.evenements where organization_id=$1 and type='intervention.demarree'", [t.b.org]);
  expect(faits.rows).toEqual([{ donnees: { intervention_id: t.mission.interventionId, creneau_id: suivant } }]);
}));

test.skipIf(!url)("deux sessions ne peuvent pas démarrer et annuler le même rendez-vous", () => avecBase(async pool => {
  const t = await missionTest(pool);
  await t.repondre({ accepte: true });
  await t.planifier();
  // Simuler le producteur de 09 avec le verrou commun prévu au contrat.
  const annuler = () => dansTransaction(pool, async db => {
    await verrouillerConfirmation(db, t.mission, t.date, "09");
    await db.query("select socle.emettre($1,'creneau.libere',$2,$3)", [t.b.org, t.date, {
      intervention_id: t.mission.interventionId, creneau_id: t.date,
    }]);
  });
  const resultats = await Promise.allSettled([annuler(), t.commencer()]);
  expect(resultats.map(r => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  const faits = await pool.query(
    "select type from socle.evenements where organization_id=$1 and type in ('creneau.libere','intervention.demarree')",
    [t.b.org]);
  expect(faits.rows).toEqual([{ type: resultats[0].status === "fulfilled" ? "creneau.libere" : "intervention.demarree" }]);
}));

test.skipIf(!url)("une libération livrée en avance ne ressuscite pas l’ancien créneau", () => avecBase(async pool => {
  const t = await missionTest(pool);
  await t.repondre({ accepte: true });
  await t.emettre();
  await t.emettre(t.date, true);
  expect(await t.livrer(true)).toBe("succes");
  expect(await t.livrer()).toBe("succes");
  await expect(t.commencer()).rejects.toThrow("indisponible");
}));

test.skipIf(!url)("photo privée après travaux, rapport figé et alerte au bailleur habilité", () => avecBase(async pool => {
  const t = await missionTest(pool);
  await t.repondre({ accepte: true });
  await t.planifier();
  await expect(t.finir()).rejects.toThrow("Démarrage");
  session.compte = t.autre.compte;
  await expect(t.commencer()).rejects.toThrow("refusé");
  session.compte = t.a.compte;
  await t.commencer();
  for (const defaut of [
    { etape: "avant" as const }, { prive: false }, { auteurId: t.b.bailleur },
    { interventionId: randomUUID() }, { organisationId: randomUUID() }, { contenu: Buffer.from("%PDF-1.7") },
  ]) await expect(terminerMission(pool, t.mission, t.rapport, async () => ({ ...t.photo, ...defaut }))).rejects.toThrow("Photo");
  await expect(t.finir({ ...t.rapport, photoId: randomUUID() })).rejects.toThrow("Photo");
  expect(await t.finir()).toEqual(await t.finir());
  await expect(t.finir({ ...t.rapport, centimes: 1 })).rejects.toThrow("différent");
  session.compte = t.b.locataire;
  await expect(rapportBailleur(pool, t.mission)).rejects.toThrow("refusé");
  session.compte = t.b.bailleur;
  expect(await rapportBailleur(pool, t.mission)).toMatchObject({ centimes: 11000, alerte: "Cause différente. Imputation à revoir." });
  for (const table of ["dates_missions", "suivi_missions"]) {
    const nom = "socle." + table;
    expect((await pool.query("select relrowsecurity from pg_class where oid=$1::regclass", [nom])).rows[0].relrowsecurity).toBe(true);
    for (const role of ["anon", "authenticated", "service_role"]) {
      expect((await pool.query("select has_table_privilege($1,$2,'select,insert,update,delete') as acces", [role, nom])).rows[0].acces).toBe(false);
    }
  }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221161647_socle_suivi_missions.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("A2 sur téléphone, accepter puis démarrer et déposer la photo avec le compte rendu", () => avecBase(async pool => {
  const t = await missionTest(pool);
  const afficher = await ecranDomaine("08-artisans", "banc-mission.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(4500);
    let etat = "proposee";
    await page.exposeFunction("etat", () => etat);
    await page.exposeFunction("repondre", (r: Reponse) => t.repondre(r));
    await page.exposeFunction("commencer", () => t.commencer());
    await page.exposeFunction("photo", (octets: number[]) => {
      t.photo.contenu = Buffer.from(octets);
      return t.photo.photoId;
    });
    await page.exposeFunction("finir", (r: CompteRendu) => t.finir(r));
    await afficher(page);
    await page.getByLabel("Accepter la mission").check();
    await page.getByRole("button", { name: "Confirmer la réponse" }).click();
    await page.getByText("Mission acceptée", { exact: false }).waitFor();
    await t.planifier();
    etat = "confirmee";
    await afficher(page);
    await page.getByRole("button", { name: "Commencer les travaux" }).click();
    await page.getByLabel("Travaux réalisés").fill(t.rapport.travaux);
    await page.getByLabel("Cause constatée").fill(t.rapport.cause);
    await page.getByRole("combobox").selectOption("non");
    await page.getByLabel("Montant final TTC en euros").fill("110,00");
    await page.getByLabel("Photo après travaux").setInputFiles({
      name: "exemple.png", mimeType: "image/png", buffer: await page.screenshot(),
    });
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole("button", { name: "Enregistrer le compte rendu" }).click();
    await page.getByText("Compte rendu enregistré.").waitFor();
    session.compte = t.b.bailleur;
    expect(await rapportBailleur(pool, t.mission)).toMatchObject({ centimes: 11000, alerte: null });
  } finally { await navigateur.close(); }
}));
