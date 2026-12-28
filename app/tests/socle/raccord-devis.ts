import type { Pool } from "pg";
import { expect } from "vitest";
import { chromium } from "@playwright/test";
import { ecranDomaine } from "./navigateur";
import { executer, type Commande } from "@/socle/interventions/commandes";
import { lireEspace } from "@/socle/interventions/lecture";
import { exempleComparables } from "./comparables-devis";
import { session } from "./banc-intervention";

// Le parcours commun doit afficher le formulaire et transmettre au bailleur
// le prix de l’artisan, même si la première réponse du serveur se perd.
export async function verifierPageDevis(pool: Pool) {
  const { b, a, ajouter, demande } = await exempleComparables(pool);
  const voisin = await exempleComparables(pool);
  for (const prix of [9700, 10000, 12500, 10800]) await ajouter(prix);
  const afficher = await ecranDomaine("08-artisans", "banc-raccord.tsx", "/banc/devis");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    session.compte = a.compte;
    await page.exposeFunction("espace", () => lireEspace(pool, { role: "artisan" }));
    const commandes: Commande[] = [];
    await page.exposeFunction("transmettre", async (c: Commande) => {
      commandes.push(c);
      await executer(pool, c);
      if (commandes.length === 1) throw new Error("Perte de réponse après dépôt");
    });
    await afficher(page);
    const prix = page.getByLabel("Montant du devis TTC en euros");
    await page.getByText(/Moins de cinq devis/).waitFor();
    expect(await prix.inputValue()).toBe("");
    await ajouter(87000000);
    await page.reload();
    await page.getByText(/Prix médian.*108,00/).waitFor();
    expect(await prix.inputValue()).toBe("108,00");
    expect(commandes).toEqual([]);
    await prix.fill("114,25");
    await page.getByLabel("Valable jusqu’au").fill(b.jour);
    const soumettre = page.getByRole("button", { name: "Envoyer mon devis" });
    await soumettre.click();
    await page.getByText(/Envoi non confirmé/).waitFor();
    expect(await prix.inputValue()).toBe("114,25");
    await soumettre.click();
    await page.getByText("Devis envoyé.").waitFor();
    await page.reload();
    await page.getByText("Devis envoyé.").waitFor();
    expect(await prix.count()).toBe(0);
    const attendu = { action: "devis", dossier: b.dossier, demande,
      offre: { centimes: 11425, emisLe: b.jour, valableJusquAu: b.jour } };
    expect(commandes).toEqual([attendu, attendu]);
    session.compte = voisin.a.compte;
    await expect(executer(pool, commandes[0])).rejects.toThrow("refusé");
    session.compte = b.bailleur;
    const bailleur = await navigateur.newPage({ viewport: { width: 1366, height: 844 } });
    bailleur.setDefaultTimeout(5000);
    await bailleur.exposeFunction("espace", () => lireEspace(pool, { role: "bailleur", organisationId: b.org }));
    await afficher(bailleur);
    const offre = bailleur.getByRole("radio", { name: /Plomberie de test/ });
    await offre.waitFor();
    expect(await offre.isChecked()).toBe(false);
    expect(await bailleur.getByRole("radio").count()).toBe(1);
    expect(await bailleur.locator("body").innerText()).toContain("114,25");
    expect(await b.comparer()).toMatchObject([{ centimes: 11425 }]);
    expect(await b.missions()).toEqual([]);
  } finally { await navigateur.close(); }
}
