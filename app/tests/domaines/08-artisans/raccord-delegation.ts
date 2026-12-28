import type { Pool } from "pg";
import { expect } from "vitest";
import { chromium } from "@playwright/test";
import { ecranDomaine } from "../../socle/navigateur";
import { consultationTest } from "../../socle/banc-artisans";
import { exemplesRecette } from "@/socle/recette-exemples";
import { lireEspace } from "@/socle/interventions/lecture";
import { executer, type Commande } from "@/socle/interventions/commandes";
import { lireSeuil } from "@/socle/seuil-delegation";

// Monter les deux points d’entrée du socle pour détecter un formulaire
// qui fonctionnerait seul, mais serait absent des pages de l’application.
export async function verifierRaccord(pool: Pool) {
  const b = await consultationTest(pool);
  await b.devis("Alpha", 11000);
  const bravo = await b.devis("Bravo", 12000);
  const afficher = await ecranDomaine("08-artisans", "banc-raccord.tsx", "/banc/comparaison");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    for (const guide of [true, false]) {
      const page = await navigateur.newPage({ viewport: { width: guide ? 390 : 1366, height: 844 } });
      page.setDefaultTimeout(5000);
      if (guide) {
        const exemples = exemplesRecette(new Date("2026-12-21T11:00:00Z"));
        await page.exposeFunction("exemples", () => exemples);
      } else {
        await page.exposeFunction("espace", () => lireEspace(pool, { role: "bailleur", organisationId: b.org }));
        await page.exposeFunction("transmettre", (c: Commande) => executer(pool, c));
      }
      await afficher(page);
      if (guide) {
        await page.getByRole("button", { name: /Incident et facture/ }).click();
        await page.getByRole("button", { name: /Signaler la fuite/ }).click();
      }
      const champ = page.getByLabel("Seuil en euros TTC");
      await champ.fill("110");
      await page.getByRole("button", { name: "Enregistrer le seuil" }).click();
      const confirmation = page.getByText(/Seuil enregistré de 110,00/);
      await confirmation.waitFor();
      if (!guide) {
        await page.reload();
        await confirmation.waitFor();
        expect(await champ.inputValue()).toBe("110,00");
      }
      await page.getByRole("radio", { name: /Alpha/ }).check();
      const accord = page.getByRole("checkbox", { name: /dépassement/ });
      expect(await accord.count()).toBe(0);
      await page.getByRole("radio", { name: /Bravo/ }).check();
      await accord.waitFor();
      expect(await accord.getAttribute("required")).not.toBeNull();
      await page.getByText(/dépassement de 10,00/).waitFor();
      await page.getByRole("checkbox", { name: /mon choix/ }).check();
      const bouton = page.getByRole("button", { name: "Confirmer le choix" });
      await bouton.click();
      expect(await accord.isChecked()).toBe(false);
      expect(await b.missions()).toHaveLength(0);
      expect(await b.faits()).toHaveLength(0);
      await accord.check();
      await bouton.click();
      if (guide) {
        await page.getByText(/Atelier Bravo a accepté/).waitFor();
        expect(await b.missions()).toHaveLength(0);
        expect(await lireSeuil(pool, b.dossier)).toEqual({ centimes: null, version: 0 });
      } else {
        await confirmation.waitFor({ state: "detached" });
        expect(await b.missions()).toMatchObject([{ artisan_id: bravo.artisanId, devis_id: bravo.devisId }]);
        expect(await b.faits()).toHaveLength(1);
      }
      await page.close();
    }
  } finally { await navigateur.close(); }
}
