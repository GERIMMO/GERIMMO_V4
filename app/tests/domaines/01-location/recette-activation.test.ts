import { readFile } from "node:fs/promises";
import { chromium, type Page } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, pdf, preparer, session } from "./banc-signature";
import { lireAvantSignature, repondreInvitation, type Invitation } from "@/socle/signature-bail";
import { mesExemplaires } from "@/socle/activation-bail";
import { url } from "./banc-paiement";
import { assemblerEcran } from "./navigateur";

async function obtenir(page: Page, nom: string) {
  const [fichier] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("button", { name: nom }).click(),
  ]);
  return readFile(await fichier.path());
}

test.skipIf(!url)("recette activation, du document figé aux copies du bailleur et du locataire", () => avecBase(async pool => {
  const b = await preparer(pool);
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const afficher = await assemblerEcran("banc-activation.tsx");
    const original = b.dossier.bail.pdf;
    const signe = pdf(b.dossier.bail.documentId + " signé");
    for (const compte of [b.proprietaire,b.locataire]) {
      const { p } = await b.invitation(compte);
      const invitation = { invitationId: p.invitationId, versionId: p.versionId };
      session.compte = compte === b.proprietaire ? b.locataire : b.proprietaire;
      await expect(lireAvantSignature(pool,b.source,p)).rejects.toThrow("Invitation indisponible");
      session.compte = compte;
      const page = await navigateur.newPage({ viewport: { width: compte === b.locataire ? 390 : 1280, height: 800 } });
      page.setDefaultTimeout(5000);
      let panne = true;
      await page.exposeFunction("charger", () => ({ etat: "a_signer", invitation }));
      await page.exposeFunction("lire", async (cible: Invitation) => {
        if (panne) { panne = false; throw new Error("Accès interrompu"); }
        return [...await lireAvantSignature(pool,b.source,{ ...b.cible, ...cible })];
      });
      await page.exposeFunction("repondre", async (cible: Invitation, decision: string) => {
        expect(decision).toBe("signature");
        // Seul le banc du prestataire connaît la référence de la preuve.
        return (await repondreInvitation(pool,b.source,{ ...b.cible,...cible },p.preuveId,b.activation)).etat;
      });
      await page.exposeFunction("copie", async () => [...(await mesExemplaires(pool,b.cible))[0].pdf]);
      await afficher(page);
      const signer = page.getByRole("button", { name: "Signer", exact: true });
      expect(await signer.isDisabled()).toBe(true);
      await page.getByRole("button", { name: "Lire le bail" }).click();
      await page.getByRole("alert").waitFor();
      expect(await obtenir(page,"Lire le bail")).toEqual(original);
      await page.getByRole("checkbox").check();
      await signer.click();
      if (compte === b.proprietaire) {
        await page.getByText(/attend les autres signatures/).waitFor();
        expect(await page.getByText("Télécharger mon exemplaire").count()).toBe(0);
      } else {
        expect(await obtenir(page,"Télécharger mon exemplaire")).toEqual(signe);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.close();
    }

    session.compte = b.proprietaire;
    const retour = await navigateur.newPage();
    await retour.exposeFunction("charger", async () => (await mesExemplaires(pool,b.cible)).length ? { etat: "actif" } : null);
    await retour.exposeFunction("copie", async () => [...(await mesExemplaires(pool,b.cible))[0].pdf]);
    await retour.exposeFunction("repondre", () => { throw new Error(); });
    await afficher(retour);
    expect(await obtenir(retour,"Télécharger mon exemplaire")).toEqual(signe);
    const vide = await navigateur.newPage();
    await vide.exposeFunction("charger", () => null);
    await vide.exposeFunction("repondre", () => { throw new Error(); });
    await afficher(vide);
    await vide.getByText("Aucun bail à consulter.").waitFor();
    expect(await vide.getByRole("button").count()).toBe(0);
  } finally { await navigateur.close(); }
}), 30_000);
