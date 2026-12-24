import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { consultationTest, entreprise } from "../../socle/banc-artisans";
import { ecranDomaine } from "../../socle/navigateur";
import { repondreMission } from "@/socle/missions";
import { seuilDepasse, verifierChoix, type Choix, type Proposition } from "@/domaines/08-artisans/choix";

import { fixerSeuil, lireSeuil } from "@/socle/seuil-delegation";
import { parcoursDelegation } from "./parcours-delegation";
import { verifierRaccord } from "./raccord-delegation";

function offre(centimes: number, seuilCentimes: number | null = 10000): Proposition {
  return {
    entreprise: "Plomberie", disponible: true, devisId: "devis", artisanId: "artisan",
    emisLe: "2026-12-01", valableJusquAu: "2027-01-01", centimes, seuilCentimes,
    versionSeuil: seuilCentimes === null ? undefined : 1,
  };
}

// Déclarés dans choix.test.ts pour que les deux suites GitHub exécutent
// ces scénarios sur la base de test, même avec la sélection par fichier.
export function scenariosDelegation() {
  test.skipIf(!url)("délégation SQL, guide et page du bailleur, relecture puis double accord", () =>
    avecBase(verifierRaccord), 30000);

  test.skipIf(!url)("le changement de seuil efface le choix et la reprise conserve le même accord", () => avecBase(async pool => {
    const autre = await logement(pool);
    const b = await consultationTest(pool);
    await b.devis("Alpha", 10001);
    await b.devis("Bravo", 9999);
    session.compte = autre.bailleur;
    await expect(lireSeuil(pool, b.dossier)).rejects.toThrow("refusé");
    await expect(fixerSeuil(pool, b.dossier, 10000, 0)).rejects.toThrow("refusé");
    session.compte = b.bailleur;
    expect(await lireSeuil(pool, b.dossier)).toEqual({ centimes: null, version: 0 });
    await parcoursDelegation({
      lire: async () => ({ ...await lireSeuil(pool, b.dossier), offres: await b.comparer() }),
      enregistrer: (centimes, version) => fixerSeuil(pool, b.dossier, centimes, version),
      choisir: b.choisir,
    });
    expect(await b.missions()).toHaveLength(1);
    expect(await b.faits()).toHaveLength(1);
  }), 30000);
  test.each([9999, 10000, 10001])("délégation, devis de %i centimes et choix toujours humain", centimes => {
    const d = offre(centimes);
    const c: Choix = { devisId: d.devisId, artisanId: d.artisanId, centimes, versionSeuil: 1, confirme: true };
    expect(() => verifierChoix({ ...c, confirme: false, depassementAccepte: 10000 }, d)).toThrow("confirmez");
    const accord = { ...c, ...(centimes > 10000 ? { depassementAccepte: 10000 } : {}) };
    expect(() => verifierChoix(accord, { ...d, versionSeuil: 2 })).toThrow("seuil");
    expect(() => verifierChoix({ ...accord, versionSeuil: undefined }, d)).toThrow("seuil");
    if (centimes <= 10000) {
      expect(seuilDepasse(d)).toBeNull();
      expect(() => verifierChoix(c, d)).not.toThrow();
    } else {
      expect(seuilDepasse(d)).toBe(10000);
      expect(() => verifierChoix(c, d)).toThrow("dépassement");
      expect(() => verifierChoix({ ...c, depassementAccepte: 9999 }, d)).toThrow("dépassement");
      expect(() => verifierChoix({ ...c, depassementAccepte: 10000 }, d)).not.toThrow();
      expect(() => verifierChoix({ ...c, depassementAccepte: 10000 }, offre(centimes, 9900))).toThrow("dépassement");
    }
  });

  test("délégation, zéro ne signifie pas absence de seuil et un seuil invalide ne donne aucun droit", () => {
    expect(seuilDepasse(offre(1, 0))).toBe(0);
    expect(seuilDepasse(offre(1, null))).toBeNull();
    for (const versionSeuil of [0, -1, 0.1, undefined]) {
      expect(() => seuilDepasse({ ...offre(1), versionSeuil })).toThrow("invalide");
    }
    for (const valeur of [-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => seuilDepasse(offre(100, valeur))).toThrow("invalide");
    }
  });

  // Le plafond porte sur les consultations parallèles. Une mission refusée
  // libère une place, sans effacer l’offre ni réutiliser son ancien choix.
  test.skipIf(!url)("deux demandes simultanées, troisième après refus, reprise et refus entre organisations", () => avecBase(async pool => {
    const b = await consultationTest(pool);
    const a = await b.devis("Alpha", 11000);
    await b.devis("Bravo", 13000);
    const c = await entreprise(pool, "Charlie"), d = await entreprise(pool, "Delta");
    await expect(b.demander(c.artisanId)).rejects.toThrow("Deux demandes");
    const interventionId = await b.choisir(a.choix);
    session.compte = a.compte;
    await repondreMission(pool, { organisationId: b.org, interventionId }, { accepte: false, motif: "Indisponible" });
    const voisin = await logement(pool);
    session.compte = voisin.bailleur;
    await expect(b.demander(c.artisanId)).rejects.toThrow("refusé");
    session.compte = b.bailleur;
    await expect(b.demander(c.artisanId).then(() => { throw new Error("réponse perdue"); })).rejects.toThrow("perdue");
    const [un, deux] = await Promise.all([b.demander(c.artisanId), b.demander(c.artisanId)]);
    expect(un).toBe(deux);
    await expect(b.demander(d.artisanId)).rejects.toThrow("Deux demandes");
    expect(await b.faits()).toHaveLength(1);
    expect(await b.missions()).toMatchObject([{ id: interventionId, reponse: "refusee" }]);
  }));

  test.skipIf(!url)("dépassement, deux accords distincts liés à l’offre sur mobile et ordinateur", async () => {
    const afficher = await ecranDomaine("08-artisans", "banc-choix.tsx");
    const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
    try {
      for (const width of [390, 768, 1366]) {
        const page = await navigateur.newPage({ viewport: { width, height: 844 } });
        page.setDefaultTimeout(4500);
        const decisions: Choix[] = [];
        await page.exposeFunction("comparer", () => [offre(10001), { ...offre(10000), devisId: "second", entreprise: "Peinture" }]);
        await page.exposeFunction("confirmer", (c: Choix) => decisions.push(c));
        await afficher(page);
        const choisir = page.getByRole("radio", { name: /Plomberie/ });
        await choisir.check();
        const accord = page.getByRole("checkbox", { name: /dépassement de 0,01/ });
        const personne = page.getByRole("checkbox", { name: /mon choix/ });
        const bouton = page.getByRole("button", { name: "Confirmer le choix" });
        await personne.check();
        await bouton.click();
        expect(decisions).toEqual([]);
        await accord.check();
        await page.getByRole("radio", { name: /Peinture/ }).check();
        expect(await accord.count()).toBe(0);
        await choisir.check();
        expect(await accord.isChecked()).toBe(false);
        expect(await personne.isChecked()).toBe(false);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await accord.check();
        await personne.check();
        await bouton.click();
        await page.getByRole("status").waitFor();
        expect(decisions).toEqual([{
          devisId: "devis", artisanId: "artisan", centimes: 10001, confirme: true, versionSeuil: 1, depassementAccepte: 10000,
        }]);
        await page.close();
      }
    } finally { await navigateur.close(); }
  }, 30000);

  test.skipIf(!url)("saisie du seuil, centimes exacts et relecture après réponse perdue", async () => {
    const afficher = await ecranDomaine("08-artisans", "banc-seuil.tsx", "/banc/seuil");
    const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
    try {
      for (const width of [390, 768, 1366]) {
        const page = await navigateur.newPage({ viewport: { width, height: 844 } });
        page.setDefaultTimeout(4500);
        let seuil: { centimes: number | null; version: number } = { centimes: null, version: 0 };
        const commandes: number[][] = [];
        await page.exposeFunction("lire", () => seuil);
        await page.exposeFunction("enregistrer", (centimes: number, version: number) => {
          commandes.push([centimes, version]);
          if (commandes.length === 1) {
            seuil = { centimes, version: 1 };
            throw new Error("réponse perdue");
          }
          return seuil;
        });
        await afficher(page);
        const champ = page.getByLabel("Seuil en euros TTC");
        const enregistrer = page.getByRole("button", { name: "Enregistrer le seuil" });
        await page.getByText("Aucun seuil enregistré.").waitFor();
        for (const valeur of ["-1", "1e2", "100,005", "90071992547410"]) {
          await champ.fill(valeur);
          await enregistrer.click();
          await page.getByText(/deux décimales/).waitFor();
        }
        expect(commandes).toEqual([]);
        await champ.fill("100,01");
        await enregistrer.click();
        await page.getByText(/Enregistrement non confirmé/).waitFor();
        expect(await champ.inputValue()).toBe("100,01");
        await enregistrer.click();
        await page.getByRole("status").waitFor();
        expect(commandes).toEqual([[10001, 0], [10001, 0]]);
        await page.reload();
        await page.getByText(/Seuil enregistré de 100,01/).waitFor();
        expect(await champ.inputValue()).toBe("100,01");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.close();
      }
    } finally { await navigateur.close(); }
  }, 30000);
}
