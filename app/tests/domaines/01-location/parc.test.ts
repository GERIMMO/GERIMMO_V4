import { randomUUID } from "node:crypto";
import { chromium, type Browser } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  ajouterLot, lireParc,
  type ContexteParc, type DossierParc, type RetourLot, type SaisieLot,
} from "@/domaines/01-location/parc";
import { assemblerEcran } from "./navigateur";

const compte = { compteId: "titulaire", organisationId: "espace" };
const droit = { ...compte, bienId: "bien" };
const adhesion = { ...compte, statut: "active", role: "proprietaire_direct" } as const;
const contexte = { compteId: compte.compteId, adhesion, habilitation: droit };
const initial: DossierParc = {
  bien: { id: "bien", organisationId: "espace", nom: "Les Tilleuls", type: "immeuble", adresse: "5 rue du Test, 75001 Paris" },
  lots: [],
};
const studio = { bienId: "bien", cle: randomUUID(), nom: "Studio", surface: "28,50", pieces: "1", meuble: true };
const duplex = { ...studio, cle: randomUUID(), nom: "Duplex", surface: "75", pieces: "3", meuble: false };

function ajouter(dossier: DossierParc, saisie: SaisieLot) {
  const resultat = ajouterLot(contexte, dossier, saisie);
  if ("erreur" in resultat) throw new Error(resultat.erreur);
  return resultat.dossier;
}

test("deux lots, une seule adresse, aucune modification du premier lot ou de son état", () => {
  const premier = ajouter(initial, studio);
  const occupe: DossierParc = { ...premier, lots: [{ ...premier.lots[0], etat: "loue" }] };
  const parc = ajouter(occupe, duplex);
  expect(initial.lots).toEqual([]);
  expect(occupe.lots).toHaveLength(1);
  expect(parc.lots[0].id).not.toBe(parc.lots[1].id);
  expect(parc.lots[0]).toEqual(occupe.lots[0]);
  const vue = lireParc(contexte, { ...parc, bien: { ...parc.bien, adresse: "Adresse rectifiée" } });
  expect(vue.adresse).toBe("Adresse rectifiée");
  expect(vue.lots).toEqual([
    { id: parc.lots[0].id, nom: "Studio", etat: "loue", surface: 28.5, pieces: 1, meuble: true },
    { id: parc.lots[1].id, nom: "Duplex", etat: "brouillon", surface: 75, pieces: 3, meuble: false },
  ]);
  for (const lot of parc.lots) {
    expect(lot).toMatchObject({ organisationId: "espace", bienId: "bien" });
    expect(lot).not.toHaveProperty("adresse");
  }
  expect(ajouterLot(contexte, parc, studio)).toEqual({ dossier: parc, dejaPresent: true });
  expect(ajouterLot(contexte, parc, { ...studio, nom: "Autre" })).toEqual({ erreur: expect.stringMatching(/autre lot/) });
});

test.each(["appartement", "parking"] as const)("un seul lot pour un bien de type %s, y compris au rejeu", type => {
  const seul = ajouter({ ...initial, bien: { ...initial.bien, type } }, studio);
  expect(lireParc(contexte, seul).ajoutPossible).toBe(false);
  expect(ajouterLot(contexte, seul, studio)).toEqual({ dossier: seul, dejaPresent: true });
  expect(ajouterLot(contexte, seul, duplex)).toEqual({ erreur: expect.stringMatching(/seul lot/) });
});

test.each([
  { nom: " " }, { surface: "0" }, { surface: "1,005" }, { pieces: "-1" }, { pieces: "2.5" },
  { surface: "100000" }, { surface: "1e2" }, { pieces: "2147483648" }, { pieces: "0x03" },
  { etat: "loue" }, { adresse: "autre" }, { organisationId: "autre" }, { cle: "" },
])("saisie rejetée sans écriture %#", modification => {
  expect(ajouterLot(contexte, initial, { ...studio, ...modification })).toEqual({ erreur: expect.any(String) });
  expect(initial.lots).toEqual([]);
});

function verifierRefus(acteur: ContexteParc | null, dossier: DossierParc) {
  expect(() => lireParc(acteur, dossier)).toThrow("Accès refusé");
  expect(() => ajouterLot(acteur, dossier, studio)).toThrow("Accès refusé");
}

test("R4, identité, adhésion et habilitation vérifiées même lors d'une reprise", () => {
  const parc = ajouter(initial, studio);
  verifierRefus(null, parc);
  verifierRefus({ ...contexte, compteId: "intrus" }, parc);
  verifierRefus({ ...contexte, adhesion: null }, parc);
  verifierRefus({ ...contexte, habilitation: null }, parc);
  for (const ecart of [{ compteId: "intrus" }, { organisationId: "ailleurs" }]) {
    verifierRefus({ ...contexte, adhesion: { ...adhesion, ...ecart } }, parc);
    verifierRefus({ ...contexte, habilitation: { ...droit, ...ecart } }, parc);
  }
  for (const role of ["garant", "locataire"] as const) {
    verifierRefus({ ...contexte, adhesion: { ...adhesion, role } }, parc);
  }
  verifierRefus({ ...contexte, adhesion: { ...adhesion, statut: "inactive" } }, parc);
  verifierRefus({ ...contexte, habilitation: { ...droit, bienId: "autre" } }, parc);
});

test("R4, substitution de bien, de lot ou d'organisation", () => {
  expect(() => ajouterLot(contexte, initial, { ...studio, bienId: "autre" })).toThrow("Accès refusé");
  verifierRefus(contexte, { ...initial, bien: { ...initial.bien, organisationId: "ailleurs" } });
  verifierRefus(contexte, { ...initial, bien: { ...initial.bien, id: "autre" } });
  const lot = ajouter(initial, studio).lots[0];
  verifierRefus(contexte, { ...initial, lots: [{ ...lot, bienId: "autre" }] });
  verifierRefus(contexte, { ...initial, lots: [{ ...lot, organisationId: "ailleurs" }] });
});

describe("parc du bailleur dans Chromium", () => {
  let navigateur: Browser;
  let monter: Awaited<ReturnType<typeof assemblerEcran>>;
  beforeAll(async () => {
    monter = await assemblerEcran("banc-parc.tsx");
    navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  }, 90_000);
  afterAll(async () => { await navigateur?.close(); });

  test.each([390, 768, 1366])("ajout de deux lots, reprise et relecture à %i px", async width => {
    const page = await navigateur.newPage({ viewport: { width, height: 844 }, locale: "fr-FR", hasTouch: width < 1000 });
    let parc = initial;
    let coupure = true;
    const envois: string[] = [];
    try {
      await page.exposeFunction("consulter", () => lireParc(contexte, parc));
      await page.exposeFunction("ajouter", (saisie: SaisieLot): RetourLot => {
        const resultat = ajouterLot(contexte, parc, saisie);
        if ("erreur" in resultat) return resultat;
        envois.push(saisie.cle);
        parc = resultat.dossier;
        if (coupure) {
          coupure = false;
          throw new Error("Réponse perdue");
        }
        return { vue: lireParc(contexte, parc), dejaPresent: resultat.dejaPresent };
      });
      await monter(page);
      await page.getByText("Ajoutez le premier lot de ce bien.").waitFor();
      const nom = page.getByLabel("Nom du lot");
      const surface = page.getByLabel("Surface en m²");
      const pieces = page.getByLabel("Nombre de pièces");
      const enregistrer = page.getByRole("button", { name: "Enregistrer" });
      await nom.fill(studio.nom);
      await surface.fill("0");
      await pieces.fill(studio.pieces);
      await page.getByLabel("Logement meublé").check();
      await enregistrer.click();
      await page.getByText(/Indiquez une surface/).waitFor();
      expect(await nom.inputValue()).toBe(studio.nom);
      await surface.fill(studio.surface);
      await enregistrer.dblclick();
      await page.getByText(/Réponse interrompue/).waitFor();
      expect(await surface.isDisabled()).toBe(true);
      expect(envois).toHaveLength(1);
      await page.getByRole("button", { name: "Réessayer" }).click();
      await page.getByText(/Aucun doublon/).waitFor();
      expect(envois[0]).toBe(envois[1]);
      expect(await nom.inputValue()).toBe("");
      expect(await page.getByLabel("Logement meublé").isChecked()).toBe(false);
      await nom.fill(duplex.nom);
      await surface.fill(duplex.surface);
      await pieces.fill(duplex.pieces);
      await enregistrer.click();
      await page.getByText("Lot enregistré.", { exact: true }).waitFor();
      expect(envois[2]).not.toBe(envois[0]);
      expect(parc.lots).toHaveLength(2);
      parc = { ...parc, lots: [{ ...parc.lots[0], etat: "loue" }, parc.lots[1]] };
      await monter(page);
      await page.getByText("Lots du bien (2)").waitFor();
      expect(await page.getByText(initial.bien.adresse).count()).toBe(1);
      const lignes = page.getByRole("listitem");
      expect((await lignes.nth(0).innerText()).replace(/\s+/g, " ")).toMatch(/Studio.*Loué.*28,5.*1 pièce.*Meublé/i);
      expect((await lignes.nth(1).innerText()).replace(/\s+/g, " ")).toMatch(/Duplex.*En préparation.*75.*3 pièces.*Non meublé/i);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    } finally { await page.close(); }
  }, 45_000);

  test("bien indisponible, aucune action", async () => {
    const page = await navigateur.newPage();
    try {
      await page.exposeFunction("consulter", () => null);
      await page.exposeFunction("ajouter", () => { throw new Error("Ajout inattendu"); });
      await monter(page);
      await page.getByText(/Bien indisponible/).waitFor();
      expect(await page.getByRole("button").count()).toBe(0);
    } finally { await page.close(); }
  });
});
