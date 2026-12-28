import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import type { DecisionExclusion, ResultatExclusion } from "@/domaines/08-artisans/exclusion";
import { ecranDomaine } from "../../socle/navigateur";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { consultationTest, entreprise } from "../../socle/banc-artisans";
import { missionTest } from "../../socle/banc-missions";
import { supervisionExclusions } from "../../socle/exclusions-artisans";

export function scenariosExclusion() {
  test.skipIf(!url)("deux organisations, exclusion globale puis levée après perte de réponse", () =>
    avecBase(async pool => {
      const { decider, historique, sa, agir } = await supervisionExclusions(pool);
      const a = await consultationTest(pool);
      const b = await consultationTest(pool);
      const { artisanId } = await entreprise(pool);
      const demandes = (client: typeof a) => {
        session.compte = client.bailleur;
        return client.demander(artisanId);
      };
      await pool.query("insert into public.artisan_agences(organization_id,artisan_id) values ($1,$2)",[a.org,artisanId]);
      await agir(a.bailleur,"select public.artisan_blacklist_locale($1,$2,'Décision locale fictive')",[a.org,artisanId]);
      await expect(demandes(a)).rejects.toThrow("indisponible");
      const premiere = await demandes(b);
      const afficher = await ecranDomaine("08-artisans","banc-exclusion.tsx","/banc/exclusion");
      const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
      try {
        const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
        page.setDefaultTimeout(5000);
        const choix: DecisionExclusion[] = [];
        await page.exposeFunction("ficheEntreprise",async () => {
          const [derniere] = await historique(artisanId);
          return { artisanId, entreprise: "Plomberie de test",
            precedente: derniere?.id ?? null, exclu: derniere?.decision === "blacklist_globale" };
        });
        await page.exposeFunction("transmettre",async (decision: DecisionExclusion) => {
          choix.push(decision);
          const { artisanId, exclure, motif, precedente } = decision;
          await decider(artisanId,exclure,motif,precedente);
          if (choix.length === 1) throw new Error("Perte de réponse après enregistrement");
          return "enregistree";
        });
        await afficher(page);
        const motif = page.getByLabel("Motif de l’exclusion");
        const confirmer = page.getByRole("checkbox");
        const exclure = page.getByRole("button",{ name: "Écarter du réseau" });
        await motif.fill("Pièces incohérentes");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(await confirmer.isChecked()).toBe(false);
        await exclure.click();
        expect(choix).toEqual([]);
        await confirmer.check();
        await motif.fill("   ");
        await exclure.click();
        await page.getByText("Précisez le motif et confirmez la décision.").waitFor();
        expect(choix).toEqual([]);
        await motif.fill("Pièces incohérentes");
        await exclure.evaluate(b => { if (b instanceof HTMLButtonElement) { b.click(); b.click(); } });
        const reprise = page.getByRole("button",{ name: "Renvoyer la même décision" });
        await reprise.waitFor();
        expect(choix).toHaveLength(1);
        expect(await motif.isDisabled()).toBe(true);
        await reprise.click();
        await page.getByText(/Exclusion enregistrée/).waitFor();
        const attendu = { artisanId, exclure: true, precedente: null, motif: "Pièces incohérentes", confirme: true };
        expect(choix).toEqual([attendu,attendu]);
        const lignes = await historique(artisanId);
        expect(lignes).toEqual([{ decision: "blacklist_globale", id: expect.any(String), motif: attendu.motif, decide_par: sa }]);
        for (const client of [a,b]) {
          await expect(demandes(client)).rejects.toThrow("indisponible");
          await expect(decider(artisanId,false,"Levée",lignes[0].id,client.bailleur)).rejects.toThrow("supervision");
          expect(await historique(artisanId,client.bailleur)).toEqual([]);
        }
        await page.setViewportSize({ width: 1366, height: 850 });
        await page.reload();
        await page.getByText(/Une suspension de validation/).waitFor();
        await page.getByLabel("Motif de la levée").fill("Justificatifs contrôlés");
        expect(await confirmer.isChecked()).toBe(false);
        await confirmer.check();
        await page.getByRole("button",{ name: "Lever l’exclusion du réseau" }).click();
        await page.getByText(/Exclusion levée/).waitFor();
        expect(choix.at(-1)).toEqual({ artisanId, exclure: false, precedente: lignes[0].id, motif: "Justificatifs contrôlés", confirme: true });
        expect(await historique(artisanId)).toEqual([
          { decision: "levee_blacklist", id: expect.any(String), motif: "Justificatifs contrôlés", decide_par: sa }, ...lignes,
        ]);
        await expect(demandes(a)).rejects.toThrow("indisponible");
        expect(await demandes(b)).toBe(premiere);
        await page.reload();
        await exclure.waitFor();
        expect(await motif.inputValue()).toBe("");
      } finally { await navigateur.close(); }
    }),30000);

  test("l’écran explique le blocage, garde le motif et ne confirme pas une décision refusée", async () => {
    const afficher = await ecranDomaine("08-artisans","banc-exclusion.tsx","/banc/exclusion");
    const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
    try {
      const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(5000);
      await page.exposeFunction("ficheEntreprise",() => ({
        artisanId: "essai", entreprise: "Artisan fictif", precedente: null, exclu: false,
      }));
      let resultat: ResultatExclusion = "en_cours";
      await page.exposeFunction("transmettre",() => resultat);
      await afficher(page);
      const motif = page.getByLabel("Motif de l’exclusion");
      const bouton = page.getByRole("button",{ name: "Écarter du réseau" });
      await motif.fill("Contrôle fictif");
      await page.getByRole("checkbox").check();
      await bouton.click();
      const alerte = page.getByRole("alert");
      await alerte.waitFor();
      expect(await alerte.innerText()).toContain("Une intervention est en cours");
      expect(await motif.inputValue()).toBe("Contrôle fictif");
      expect(await page.getByRole("status").count()).toBe(0);
      resultat = "obsolete";
      await bouton.click();
      await page.getByText(/La décision a changé/).waitFor();
      expect(await bouton.count()).toBe(0);
      expect(await page.getByRole("status").count()).toBe(0);
      expect(await motif.inputValue()).toBe("Contrôle fictif");
    } finally { await navigateur.close(); }
  },30000);

  test.skipIf(!url)("l’intervention en cours interdit l’exclusion et la levée ne rétablit pas une validation suspendue", () =>
    avecBase(async pool => {
      const { decider, historique, sa, agir } = await supervisionExclusions(pool);
      const t = await missionTest(pool);
      const id = t.a.artisanId;
      await t.repondre({ accepte: true });
      await expect(decider(id,true,"Essai",null)).rejects.toThrow("intervention");
      expect(await historique(id)).toEqual([]);
      await t.planifier();
      await t.commencer();
      const { artisanId } = await entreprise(pool);
      await decider(artisanId,true,"Pièces à vérifier",null);
      await agir(sa,"select public.artisan_decider_plateforme($1,'suspension','Pièces incohérentes')",[artisanId]);
      const [suspension] = await historique(artisanId);
      await decider(artisanId,false,"Retour au contrôle",suspension.id);
      const autre = await consultationTest(pool);
      session.compte = autre.bailleur;
      await expect(autre.demander(artisanId)).rejects.toThrow("indisponible");
      expect((await historique(artisanId)).map(v => v.decision)).toEqual(["levee_blacklist","suspension","blacklist_globale"]);
    }));
}
