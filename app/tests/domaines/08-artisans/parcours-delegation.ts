import { chromium } from "@playwright/test";
import { expect } from "vitest";
import { ecranDomaine } from "../../socle/navigateur";
import type { Choix, Proposition } from "@/domaines/08-artisans/choix";
import type { Seuil } from "@/domaines/08-artisans/seuil-delegation";

// Deux propositions existent avant le réglage. Le propriétaire modifie
// le seuil après avoir lu l'une d'elles. Aucune case ne doit rester cochée.
export async function parcoursDelegation(actions: {
  lire: () => Promise<Seuil & { offres: Proposition[] }>;
  enregistrer: (centimes: number, version: number) => Promise<Seuil>;
  choisir: (choix: Choix) => Promise<unknown>;
}) {
  const afficher = await ecranDomaine("08-artisans", "banc-seuil.tsx", "/banc/delegation");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    const decisions: Choix[] = [];
    await page.exposeFunction("lire", actions.lire);
    await page.exposeFunction("enregistrer", actions.enregistrer);
    await page.exposeFunction("choisir", async (d: Choix) => {
      decisions.push(d);
      await actions.choisir(d);
      if (decisions.length === 1) throw new Error("réponse perdue");
    });
    await afficher(page);
    const alpha = page.getByRole("radio", { name: /Alpha/ });
    const champ = page.getByLabel("Seuil en euros TTC");
    const depassement = page.getByRole("checkbox", { name: /dépassement/ });
    const personne = page.getByRole("checkbox", { name: /mon choix/ });
    const enregistrer = page.getByRole("button", { name: "Enregistrer le seuil" });
    await alpha.check();
    await personne.check();
    expect(await depassement.count()).toBe(0);
    await champ.fill("100");
    expect(await alpha.count()).toBe(0);
    await enregistrer.click();
    expect(await alpha.isChecked()).toBe(false);
    await alpha.check();
    expect(await personne.isChecked()).toBe(false);
    await depassement.check();
    await personne.check();
    await champ.fill("99,99");
    await enregistrer.click();
    await page.getByText(/Seuil enregistré de 99,99/).waitFor();
    await page.reload();
    await page.getByText(/Seuil enregistré de 99,99/).waitFor();
    expect(await alpha.isChecked()).toBe(false);
    await alpha.check();
    expect(await personne.isChecked()).toBe(false);
    expect(await depassement.isChecked()).toBe(false);
    expect(decisions).toEqual([]);
    await personne.check();
    await depassement.check();
    const bouton = page.getByRole("button", { name: "Confirmer le choix" });
    await bouton.click();
    await page.getByText(/Choix non confirmé/).waitFor();
    await bouton.click();
    await page.getByText(/Choix enregistré/).waitFor();
    expect(await enregistrer.count()).toBe(0);
    expect(decisions).toHaveLength(2);
    expect(decisions[0]).toMatchObject({ centimes: 10001, versionSeuil: 2, depassementAccepte: 9999, confirme: true });
    expect(decisions[1]).toEqual(decisions[0]);
  } finally { await navigateur.close(); }
}
