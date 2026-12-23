import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, url } from "../../socle/banc-intervention";
import { factureTest } from "../../socle/banc-factures";
import { ecranDomaine } from "../../socle/navigateur";
import { calculerDevis } from "@/lib/devis-structure";
import { facturationMission, type Registre } from "@/domaines/08-artisans/facturation-mission";
import { visaArtisan, verifierConfirmation, type Brouillon } from "@/domaines/08-artisans/brouillon";
import { lignes, parcoursBrouillon } from "./parcours-brouillon";

function exemple(): Brouillon {
  return {
    id: randomUUID(), version: 2, mandatId: randomUUID(), lignes: calculerDevis(lignes).lignes,
    devisCentimes: 11000, finalCentimes: 11500, confirme: false, justification: null,
  };
}

export function scenariosBrouillon() {
  test("validation explicite, mandat actif et écart justifié sans modifier les lignes de la copie", () => {
    const b = exemple();
    const avant = structuredClone(b);
    expect(() => visaArtisan(b, false, "Matériel")).toThrow("Confirmation");
    for (const invalide of [{ mandatId: null }, { confirme: true }]) {
      expect(() => visaArtisan({ ...b, ...invalide }, true, "Matériel")).toThrow("Confirmation");
    }
    for (const motif of ["", "  ", "x".repeat(501)]) {
      expect(() => visaArtisan(b, true, motif)).toThrow("écart");
    }
    const egal = { ...b, finalCentimes: 11000 };
    expect(() => visaArtisan(egal, true, "Inutile")).toThrow("écart");
    expect(visaArtisan(egal, true, "").justification).toBe("");
    expect(() => visaArtisan({ ...b, finalCentimes: 10999 }, true, "")).toThrow("écart");
    expect(visaArtisan(b, true, "x".repeat(500)).justification).toHaveLength(500);
    expect(b).toEqual(avant);
  });

  test("une réponse différente ou non confirmée ne donne jamais un succès", () => {
    const b = exemple();
    const visa = visaArtisan(b, true, "Matériel");
    const relu = { ...b, confirme: true, justification: "Matériel" };
    expect(() => verifierConfirmation(visa, relu)).not.toThrow();
    for (const autre of [{ id: randomUUID() }, { version: 3 }, { mandatId: null },
      { finalCentimes: 11501 }, { confirme: false }, { justification: "Autre" }]) {
      expect(() => verifierConfirmation(visa, { ...relu, ...autre })).toThrow("non reconnue");
    }
  });

  test.skipIf(!url)("devis signé, réponse perdue puis PDF validé une seule fois sans réception des travaux", () =>
    avecBase(pool => parcoursBrouillon(pool, () => {
      // Copie de test du registre de 00, sans signer ni créer de facture.
      const copie = exemple();
      return {
        ouvrir: async () => ({ ...copie }),
        confirmer: async (_, visa) => {
          copie.confirme = true;
          copie.justification = visa.justification;
          return { ...copie };
        },
      };
    })), 30000);

  test.skipIf(!url)("mandat manquant ou archive indisponible, le dépôt externe reste possible", () =>
    avecBase(async pool => {
      const t = await factureTest(pool);
      const v = t.version();
      const copie = { ...exemple(), mandatId: null, finalCentimes: 11000 };
      let indisponible = false;
      const registre: Registre = {
        ouvrir: async () => {
          if (indisponible) throw new Error("Information privée du coffre");
          return copie;
        },
        confirmer: async () => { throw new Error("Aucun mandat"); },
      };
      const dossier = facturationMission(pool, t.mission, registre);
      const afficher = await ecranDomaine("08-artisans", "banc-facture.tsx", "/banc/externe");
      const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
      try {
        const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
        page.setDefaultTimeout(4500);
        await page.exposeFunction("depot", dossier.consulter);
        await page.exposeFunction("confirmerBrouillon", dossier.confirmer);
        await page.exposeFunction("piece", () => v.documentId);
        await page.exposeFunction("deposer", v.deposer);
        await afficher(page);
        await page.getByText(/Sans mandat de facturation actif/).waitFor();
        expect(await page.getByRole("checkbox").count()).toBe(0);
        expect(await page.getByRole("button").count()).toBe(2);
        expect(await page.getByLabel("Choisir le PDF").getAttribute("type")).toBe("file");
        expect(await page.getByRole("button", { name: "Déposer la facture" }).count()).toBe(1);
        indisponible = true;
        await page.reload();
        await page.getByText(/Brouillon indisponible/).waitFor();
        expect(await page.getByText(/Information privée/).count()).toBe(0);
        await page.getByLabel("Choisir le PDF").setInputFiles({
          name: "externe.pdf", mimeType: "application/pdf", buffer: v.document.contenu,
        });
        await page.getByRole("button", { name: "Déposer la facture" }).click();
        await page.getByText(/En attente du bailleur/).waitFor();
        expect(await dossier.consulter()).toMatchObject({ statut: "deposee", copie: null });
      } finally { await navigateur.close(); }
    }), 30000);
}
