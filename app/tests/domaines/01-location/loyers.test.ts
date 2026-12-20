import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium, type Browser } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { ContexteBail } from "@/domaines/01-location/acces";
import { LoyersBailleur } from "@/domaines/01-location/loyers-bailleur";
import { loyersBailleur, saisirPaiement, type DossierLoyers, type Saisie } from "@/domaines/01-location/loyers";
import { assemblerEcran } from "./navigateur";

const bail = { organisationId: "organisation-test", bailId: "bail-test" };
const titulaire = { compteId: "compte-test", role: "proprietaire_direct" as const, organisationId: bail.organisationId };
const contexte: ContexteBail = {
  compteId: titulaire.compteId,
  adhesion: { ...titulaire, statut: "active" },
  lien: { ...titulaire, ...bail },
};
const appel = { ...bail, periode: "2024-01-01", dateEcheance: "2024-01-05", du: 90_000, couvert: 0 };
const dossier = { ...bail, logement: "Studio des Tilleuls · Lot 12", aujourdhui: "2024-01-15", appels: [appel] };
const paiement = { cle: randomUUID(), mode: "virement", datePaiement: "2024-01-08", montant: "300" };

test("la saisie attend le chargement du navigateur avant d'autoriser l'envoi", () => {
  const html = renderToStaticMarkup(createElement(LoyersBailleur, {
    initial: loyersBailleur(contexte, dossier), enregistrerAction: vi.fn(),
  }));
  expect(html).toMatch(/<button[^>]*\bdisabled=""[^>]*>Enregistrer le paiement<\/button>/);
  expect(html).toContain("La page finit de se charger.");
});

test("R4, aucun échéancier ni paiement sans droit sur toutes les lignes", async () => {
  const inscrire = vi.fn();
  const etranger = { organisationId: "autre" };
  for (const role of ["garant", "locataire"] as const) {
    const tiers: ContexteBail = {
      ...contexte, adhesion: { ...titulaire, statut: "active", role }, lien: { ...titulaire, ...bail, role },
    };
    expect(() => loyersBailleur(tiers, dossier)).toThrow("Accès refusé");
    await expect(saisirPaiement(tiers, dossier, paiement, inscrire)).rejects.toThrow("Accès refusé");
  }
  for (const autre of [{ ...dossier, ...etranger }, { ...dossier, appels: [{ ...appel, ...etranger }] }]) {
    expect(() => loyersBailleur(contexte, autre)).toThrow("Accès refusé");
    await expect(saisirPaiement(contexte, autre, paiement, inscrire)).rejects.toThrow("Accès refusé");
  }
  expect(inscrire).not.toHaveBeenCalled();
  expect(JSON.stringify(loyersBailleur(contexte, dossier))).not.toContain("-test");
});

test("contrôle côté serveur des champs et de la confirmation d'un montant inhabituel", async () => {
  const inscrire = vi.fn(async () => ({ dossier, repartition: [
    { ...bail, periode: appel.periode, montantCentimes: 90000 }, { ...bail, periode: null, montantCentimes: 270001 },
  ] }));
  const saisir = (champs: Partial<Saisie>) => saisirPaiement(contexte, dossier, { ...paiement, ...champs }, inscrire);
  for (const cas of [{ montant: "0" }, { montant: "-12" }, { datePaiement: "2024-02-31" },
    { datePaiement: "2024-01-16" }, { mode: "inconnu" }, { cle: "" }]) {
    expect(await saisir(cas)).toHaveProperty("erreur");
  }
  expect(await saisir({ montant: "3600,01", confirmation: 360000 })).toHaveProperty("confirmation", 360001);
  expect(inscrire).not.toHaveBeenCalled();
  const confirme = await saisir({ montant: "3600,01", confirmation: 360001 });
  expect(confirme).toMatchObject({ repartition: [
    { periode: appel.periode, montantCentimes: 90000 }, { periode: null, montantCentimes: 270001 },
  ] });
  expect(JSON.stringify(confirme)).not.toContain("-test");
  expect(inscrire).toHaveBeenCalledWith({ ...bail, cle: paiement.cle, montantCentimes: 360001,
    datePaiement: paiement.datePaiement, mode: paiement.mode });
});

test.each([["0,01", 1], ["0,29", 29], ["9999999,99", 999999999]] as const)(
  "préserve la valeur exacte en centimes pour %s €", async (montant, centimes) => {
    const inscrire = vi.fn(async () => ({
      dossier, repartition: [{ ...bail, periode: appel.periode, montantCentimes: centimes }],
    }));
    await saisirPaiement(contexte, dossier, { ...paiement, montant, confirmation: centimes }, inscrire);
    expect(inscrire).toHaveBeenCalledWith(expect.objectContaining({ montantCentimes: centimes }));
  },
);

test("refuse de rendre une répartition incomplète ou d'un autre bail", async () => {
  const part = { ...bail, periode: appel.periode, montantCentimes: 30000 };
  for (const autre of [{ ...part, bailId: "autre" }, { ...part, organisationId: "autre" }]) {
    await expect(saisirPaiement(contexte, dossier, paiement, async () =>
      ({ dossier, repartition: [autre] }))).rejects.toThrow("Accès refusé");
  }
  await expect(saisirPaiement(contexte, dossier, paiement, async () =>
    ({ dossier, repartition: [] }))).rejects.toThrow("Répartition incohérente");
});

describe("Loyers du bailleur dans Chromium", () => {
  let navigateur: Browser;
  let monter: Awaited<ReturnType<typeof assemblerEcran>>;
  beforeAll(async () => {
    monter = await assemblerEcran("banc-loyers.tsx");
    navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  }, 90_000);
  afterAll(async () => { await navigateur?.close(); });

  test.each([390, 768, 1366])("double clic, réponse perdue, répartition et solde à %i px", async (width) => {
    const page = await navigateur.newPage({ viewport: { width, height: 844 }, locale: "fr-FR", hasTouch: width < 1000 });
    const courant: DossierLoyers = structuredClone(dossier);
    let interrompre!: () => void;
    const attente = new Promise<void>((fin) => { interrompre = fin; });
    const messages: Saisie[] = [];
    const ecritures = new Set<string>();
    const erreurs: string[] = [];
    page.on("pageerror", (e) => erreurs.push(e.message));
    try {
      await page.exposeFunction("consulter", () => loyersBailleur(contexte, courant));
      await page.exposeFunction("enregistrer", async (saisie: Saisie) => {
        messages.push(saisie);
        return saisirPaiement(contexte, courant, saisie, async (p) => {
          if (!ecritures.has(p.cle)) {
            ecritures.add(p.cle);
            courant.appels[0].couvert += p.montantCentimes;
            if (ecritures.size === 1) {
              await attente;
              throw new Error("Perte de réponse simulée");
            }
          }
          return { dossier: courant, repartition: [{ ...bail, periode: appel.periode, montantCentimes: p.montantCentimes }] };
        });
      });
      await monter(page);
      const champ = page.getByLabel("Montant reçu");
      const bouton = page.getByRole("button");
      const saisieProtegee = () => page.evaluate(() =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
      await champ.fill("300,001");
      await bouton.click();
      await page.getByText(/deux décimales/).waitFor();
      expect(await saisieProtegee()).toBe(true);
      await champ.fill("84000");
      await bouton.click();
      await page.getByRole("button", { name: /Confirmer 84 000,00 €/ }).waitFor();
      expect(ecritures.size).toBe(0);
      await champ.fill("300,00");
      await page.getByLabel("Date du paiement").fill("2024-01-08");
      await page.getByLabel("Mode de paiement").selectOption("cheque");
      await bouton.dblclick();
      await page.getByRole("button", { name: "Enregistrement…" }).waitFor();
      expect(await bouton.isDisabled()).toBe(true);
      interrompre();
      await page.getByText(/Réponse interrompue/).waitFor();
      expect(await champ.isDisabled()).toBe(true);
      expect(await saisieProtegee()).toBe(true);
      await page.getByRole("button", { name: "Réessayer" }).click();
      await page.getByText("Paiement enregistré · 300,00 €").waitFor();
      expect(messages).toHaveLength(4);
      expect(messages[2]).toEqual(messages[3]);
      expect(messages[3]).toMatchObject({ datePaiement: "2024-01-08", mode: "cheque", montant: "300,00" });
      expect(ecritures.size).toBe(1);
      expect(await champ.inputValue()).toBe("");
      expect(await saisieProtegee()).toBe(false);
      await page.getByText("Reste dû 600,00 €").waitFor();
      await page.getByText("Voir la répartition").click();
      await page.locator("details").getByText("300,00 €").waitFor();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (process.env.CAPTURES_LOYERS) await page.screenshot({
        path: process.env.CAPTURES_LOYERS + "/loyers-" + width + ".png", fullPage: true, animations: "disabled",
      });
      await champ.fill("600");
      await bouton.click();
      await page.getByText("Soldé").waitFor();
      expect(messages[4].cle).not.toEqual(messages[3].cle);
      expect(ecritures.size).toBe(2);
      await page.reload();
      await monter(page);
      await page.getByText("Reste dû 0,00 €").waitFor();
      expect(erreurs).toEqual([]);
    } finally {
      interrompre();
      await page.close();
    }
  });

  test.each([null, { ...dossier, appels: [] }])("données indisponibles ou échéancier vide %#", async (vide) => {
    const page = await navigateur.newPage();
    try {
      await page.exposeFunction("consulter", () => vide && loyersBailleur(contexte, vide));
      await page.exposeFunction("enregistrer", () => { throw new Error("Saisie inattendue"); });
      await monter(page);
      await page.getByText(vide ? "Aucune échéance sur ce bail." : /Échéancier indisponible/).waitFor();
      expect(await page.getByRole("button").count()).toBe(0);
    } finally {
      await page.close();
    }
  });
});
