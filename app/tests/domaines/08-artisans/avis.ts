import { chromium } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { interventionPourAvis } from "../../socle/avis-missions";
import { ecranDomaine } from "../../socle/navigateur";
import { AvisArtisan, NoteArtisan } from "@/domaines/08-artisans/avis";
import { demandeAvis, maNote, type InvitationAvis, type Notes } from "@/socle/interventions/avis";
import { executer } from "@/socle/interventions/commandes";

export function scenariosAvis() {
  test("seuls trois avis non retirés rendent la moyenne visible", () => {
    const bilan = (nombre: number, moyenne: number | null) =>
      renderToStaticMarkup(createElement(NoteArtisan,{ note: { nombre, moyenne } }));
    expect(bilan(0,null)).toContain("Encore 3 avis");
    expect(bilan(2,3.67)).not.toContain("sur 5");
    expect(bilan(2,3.67)).toContain("Encore un avis");
    expect(bilan(3,3.67)).toContain("3,7 sur 5");
    expect(bilan(4,4)).toContain("4 sur 5");
    expect(bilan(3,null)).toContain("Moyenne indisponible");
  });

  test("l’auteur lit le motif du retrait sans pouvoir noter à nouveau", () => {
    for (const role of ["bailleur","locataire"] as const) {
      const rendu = renderToStaticMarkup(createElement(AvisArtisan,{
        role, avis: { etat: "retire", motif: "Erreur de dossier fictive" }, noterAction: async () => {},
      }));
      expect(rendu).toContain("Erreur de dossier fictive");
      expect(rendu).not.toContain("<form");
    }
  });

  test.skipIf(!url)("clôture, deux rôles, perte de réponse, double envoi et refus entre organisations", () =>
    avecBase(async pool => {
      const { b, a, accord, cloture, noter, deposer } = await interventionPourAvis(pool);
      const autre = await logement(pool);
      const afficher = await ecranDomaine("08-artisans","banc-avis.tsx","/essai-avis");
      const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
      try {
        const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
        page.setDefaultTimeout(4500);
        let role: "bailleur" | "locataire" = "locataire";
        const envois: { invitation: InvitationAvis; notes: Notes }[] = [];
        await page.exposeFunction("initialiser",async () => ({ role, avis: await demandeAvis(pool,b.dossier,role) }));
        await page.exposeFunction("noter",async (invitation: InvitationAvis, notes: Notes) => {
          envois.push({ invitation, notes });
          await executer(pool,{ action: "noter", dossier: b.dossier, role, invitation, notes });
          if (envois.length === 1) throw new Error("Simulation de réponse perdue");
        });
        await accord();
        await afficher(page);
        await page.getByText("Aucune demande d’avis").waitFor();
        await cloture();
        session.compte = autre.locataire;
        await expect(demandeAvis(pool,b.dossier,"locataire")).rejects.toThrow("Accès refusé");
        await expect(executer(pool,deposer)).rejects.toThrow("Accès refusé");
        session.compte = b.locataire;
        await page.reload();
        await page.getByText("Votre avis sur Alpha").waitFor();
        expect(await page.getByRole("radio").count()).toBe(5);
        expect(await page.getByText("Prix de la prestation").count()).toBe(0);
        expect(await page.locator("input:checked").count()).toBe(0);
        const envoyer = page.getByRole("button",{ name: "Envoyer mon avis" });
        const choisir = async (nom: string, valeur: number) => {
          const groupe = page.getByRole("group",{ name: nom, exact: true });
          const cible = groupe.locator("label").nth(valeur-1);
          const taille = await cible.boundingBox();
          expect(taille?.height).toBeGreaterThanOrEqual(44);
          expect(taille?.width).toBeGreaterThanOrEqual(44);
          await cible.click();
          expect(await groupe.getByRole("radio",{ name: valeur+" sur 5" }).isChecked()).toBe(true);
        };
        await choisir("Satisfaction générale",1);
        await page.locator("input:checked").evaluate(champ => { (champ as HTMLInputElement).value = "1e0"; });
        await envoyer.click();
        await page.getByText("Choisissez une note de 1 à 5 pour chaque ligne.").waitFor();
        expect(envois).toHaveLength(0);
        await choisir("Satisfaction générale",4);
        await envoyer.click();
        await page.getByText(/Envoi non confirmé/).waitFor();
        expect(await page.locator("input:checked").inputValue()).toBe("4");
        await page.getByRole("button",{ name: "Renvoyer le même avis" }).click();
        await page.getByText("Votre avis est enregistré.").waitFor();
        expect(envois).toEqual(Array(2).fill({ invitation: deposer.invitation, notes: { globale: 4 } }));
        await page.reload();
        await page.getByText("Votre avis est enregistré.").waitFor();
        expect(await envoyer.count()).toBe(0);

        role = "bailleur";
        session.compte = b.bailleur;
        await page.reload();
        await page.getByText("Prix de la prestation").waitFor();
        await choisir("Qualité des travaux",5);
        await choisir("Respect des délais",4);
        await envoyer.click();
        expect(envois).toHaveLength(2);
        await choisir("Prix de la prestation",3);
        for (const width of [390,768,1366]) {
          await page.setViewportSize({ width, height: 844 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
        await envoyer.click();
        await page.getByText("Votre avis est enregistré.").waitFor();
        expect(envois[2]).toEqual({ invitation: noter.invitation, notes: noter.notes });
        session.compte = a.compte;
        expect(await maNote(pool)).toEqual({ nombre: 2, moyenne: null });
      } finally { await navigateur.close(); }
    }),30000);

  test.skipIf(!url)("écran artisan, deux avis puis trois puis deux, sans identité ni motif", async () => {
    // Ces projections reproduisent les trois retours du test SQL de 00 avec retrait réel.
    const afficher = await ecranDomaine("08-artisans","banc-avis.tsx","/essai-moyenne");
    const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
    try {
      const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(4500);
      let nombre = 2;
      await page.exposeFunction("initialiser",() => ({ role: "artisan",
        note: { nombre, moyenne: nombre === 3 ? 3.67 : null, auteur: "Auteur fictif", motif: "Confidentiel" } }));
      await afficher(page);
      for (const n of [2,3,2]) {
        nombre = n;
        await page.reload();
        await page.getByText(n === 3 ? "3,7 sur 5" : "Encore un avis",{ exact: false }).waitFor();
        const texte = await page.locator("main").innerText();
        expect(texte.includes("sur 5")).toBe(n === 3);
        expect(texte).not.toMatch(/Auteur fictif|Confidentiel/);
      }
    } finally { await navigateur.close(); }
  },30000);
}
