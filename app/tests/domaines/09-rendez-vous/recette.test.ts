// La suite intégrale énumère cette entrée pour la recette mobile sur base isolée.
import { parcoursTroisEspaces } from "./parcours-espaces";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { exemplesRecette, recetteDisponible } from "@/socle/recette-exemples";
import { ecranDomaine } from "../../socle/navigateur";
import { avecBase, url } from "../../socle/banc-intervention";
import { interventionMobile } from "../../socle/recette-intervention";

// Le parcours de contestation s’exécute dans les deux modes. Seule la
// connexion au compte dépend de la présence du serveur Next local.
test.skipIf(!url)("R4 • trois espaces sur mobile, contestation privée, indisponibilité, réexamen après diagnostic, réponse du locataire, justificatif privé, rechargements, même date et facture, panne de 07 et reprise unique",
  parcoursTroisEspaces, 90000);

test.skipIf(!url)("recette intervention SQL, du signalement à la facture sur mobile, panne et reprise avec ticket",
  () => avecBase(interventionMobile), 90000);

test("accès réservé exclusivement à la recette Vercel validée et isolée", () => {
  const ref = "tzvlzfmmsaxyeekoslqm";
  const env = {
    NODE_ENV: "production" as const, VERCEL: "1", VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "recette",
    GERIMMO_PREPRODUCTION_VALIDEE: "1", GERIMMO_PREVIEW_PROJECT_REF: ref,
    NEXT_PUBLIC_SUPABASE_URL: "https://" + ref + ".supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fictive",
    VERCEL_GIT_REPO_SLUG: "GERIMMO_V4", VERCEL_GIT_REPO_OWNER: "GERIMMO",
    VERCEL_GIT_COMMIT_REF: "socle-09-recette", VERCEL_URL: "gerimmo-v4-fictif.vercel.app",
  };
  expect(recetteDisponible(env)).toBe(true);
  for (const erreur of [{ VERCEL_ENV: "production" },{ VERCEL_GIT_COMMIT_REF: "main" },
    { VERCEL_TARGET_ENV: "preview" },{ GERIMMO_PREPRODUCTION_VALIDEE: "" },
    { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" },{ GERIMMO_RELAIS_EMAILS: "1" }]) {
    expect(recetteDisponible({ ...env,...erreur })).toBe(false);
  }
});

test("l’aperçu isolé fait essayer le paiement, le refus de facture et la reprise sans requête externe", async () => {
  const exemples = exemplesRecette(new Date("2026-12-21T11:00:00Z"));
  expect(exemples.reprise).toBe(exemples.quittance);
  expect(exemples.quittance).toContain("900,00 €");
  const afficher = await ecranDomaine("09-rendez-vous","banc-recette.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(4500);
    const requetes: string[] = [];
    await page.exposeFunction("exemples",() => exemples);
    await afficher(page);
    page.on("request", r => requetes.push(r.method()));
    const largeurs = async () => {
      for (const width of [1366,768,390]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    };
    const cliquer = (name: RegExp) => page.getByRole("button",{ name }).click();
    await cliquer(/Loyer et quittance/);
    await cliquer(/Enregistrer 300/);
    await page.getByText(/Reçu partiel/).waitFor();
    expect(await page.getByRole("article").count()).toBe(0);
    await cliquer(/Enregistrer le solde/);
    await cliquer(/Rejouer le dernier/);
    expect(await page.getByRole("article").count()).toBe(1);
    expect(await page.getByRole("article").textContent()).toContain(exemples.quittance);
    await largeurs();
    await cliquer(/Revenir aux deux/);
    await cliquer(/Incident et facture/);
    await cliquer(/Signaler la fuite/);
    await page.getByRole("radio",{ name: /Bravo/ }).check();
    await page.getByRole("checkbox").check();
    await cliquer(/Confirmer le choix/);
    await page.getByText(/Atelier Bravo a accepté/).waitFor();
    await cliquer(/Enregistrer mes disponibilités/);
    await page.getByText(/10:00.*11:00/).waitFor();
    await page.getByText(/facture de 120/).waitFor();
    await cliquer(/Simuler la fin/);
    await page.getByLabel("Refuser la facture").check();
    await page.getByLabel("Motif du refus").fill("Exemple fictif");
    await cliquer(/Enregistrer la décision/);
    await cliquer(/Simuler un nouveau/);
    await page.getByLabel("Valider la facture").check();
    await page.getByLabel(/Je confirme la version 2/).check();
    await largeurs();
    await cliquer(/Enregistrer la décision/);
    await page.getByText(/Panne simulée/).waitFor();
    await cliquer(/Reprendre le suivi/);
    await page.getByText(/Suivi rétabli/).waitFor();
    expect((await page.getByRole("listitem").allTextContents()).filter(e => e === "Facture validée")).toHaveLength(1);
    await largeurs();
    expect(requetes).toEqual([]);
  } finally { await navigateur.close(); }
});
