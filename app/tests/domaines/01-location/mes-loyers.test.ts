import { readFile } from "node:fs/promises";
import { chromium, type Browser } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { ContexteBail } from "@/domaines/01-location/acces";
import {
  mesLoyers, modifierReception, telechargerPiece, type ChoixReception, type DossierLocataire,
} from "@/domaines/01-location/mes-loyers";
import { assemblerEcran } from "./navigateur";

const bail = { organisationId: "organisation-test", bailId: "bail-test" };
const titulaire = { compteId: "compte-test", role: "locataire" as const, organisationId: bail.organisationId };
const contexte: ContexteBail = {
  compteId: titulaire.compteId,
  adhesion: { ...titulaire, statut: "active" },
  lien: { ...titulaire, ...bail },
};
const appel = { ...bail, appelId: "appel-test" };
const destinataire = { ...appel, personneId: "personne-test" };
const avant = "2024-01-15T13:08:00Z";
const apres = "2024-01-16T18:17:00Z";
const accord = { numerique: true, adresse: "locataire@test.invalid" };
const dossier: DossierLocataire = {
  ...bail, compteId: titulaire.compteId, personneId: destinataire.personneId,
  logement: "Studio des Tilleuls · Lot 12", adresse: accord.adresse, peutAccepter: true,
  reception: { numerique: false, modifieLe: null },
  termes: [{
    ...appel, periode: "2024-01-01", montantDuCentimes: 90000, resteCentimes: 0,
    versements: [
      { ...appel, encaissementId: "e1", datePaiement: "2024-01-08", montantCentimes: 30000, ordre: 1 },
      { ...appel, encaissementId: "e2", datePaiement: "2024-01-15", montantCentimes: 60000, ordre: 2 },
    ],
    pieces: [
      { ...destinataire, documentId: "q", nature: "quittance", date: "2024-01-15", montantCentimes: 90000,
        texte: "Quittance de loyer\nLoyer hors charges · 800,00 €\nCharges · 100,00 €\nTotal reçu · 900,00 €" },
      { ...destinataire, documentId: "r", nature: "recu", date: "2024-01-08", montantCentimes: 30000,
        texte: "Reçu de paiement partiel\nReçu le 08/01/2024 · 300,00 €" },
    ],
  }],
};

test("R4, liste, choix et téléchargements limités au locataire et à ses propres pièces", async () => {
  const enregistrer = vi.fn();
  const tiers = structuredClone(dossier);
  tiers.termes[0].pieces[0].personneId = "autre";
  const etranger = structuredClone(dossier);
  etranger.termes[0].versements[1].organisationId = "autre";
  const horsBail = structuredClone(dossier);
  horsBail.termes[0].pieces[1].bailId = "autre";
  for (const d of [tiers, etranger, horsBail, { ...dossier, compteId: "autre" }, { ...dossier, organisationId: "autre" }]) {
    expect(() => mesLoyers(contexte, d)).toThrow("Accès refusé");
    expect(() => telechargerPiece(contexte, d, "q")).toThrow("Accès refusé");
    await expect(modifierReception(contexte, d, accord, enregistrer)).rejects.toThrow("Accès refusé");
  }
  for (const role of ["garant", "proprietaire_direct"] as const) {
    const autre: ContexteBail = {
      ...contexte, adhesion: { ...titulaire, statut: "active", role }, lien: { ...titulaire, ...bail, role },
    };
    expect(() => mesLoyers(autre, dossier)).toThrow("Accès refusé");
    expect(() => telechargerPiece(autre, dossier, "r")).toThrow("Accès refusé");
    await expect(modifierReception(autre, dossier, accord, enregistrer)).rejects.toThrow("Accès refusé");
  }
  expect(enregistrer).not.toHaveBeenCalled();
  expect(() => telechargerPiece(contexte, dossier, "inconnu")).toThrow("Accès refusé");
  expect(JSON.stringify(mesLoyers(contexte, dossier))).not.toMatch(/-test|texte|hors charges/);
});

test("aucune quittance sur un terme non soldé ou pour le seul montant du solde", () => {
  const copie = structuredClone(dossier);
  copie.termes[0].resteCentimes = 60000;
  expect(() => mesLoyers(contexte, copie)).toThrow("Quittance incohérente");
  copie.termes[0].resteCentimes = 0;
  copie.termes[0].pieces[0].montantCentimes = 60000;
  expect(() => telechargerPiece(contexte, copie, "q")).toThrow("Quittance incohérente");
  copie.termes[0].pieces[0].montantCentimes = 90000;
  copie.termes[0].pieces.push({ ...copie.termes[0].pieces[0], documentId: "doublon" });
  expect(() => mesLoyers(contexte, copie)).toThrow("Quittance incohérente");
});

test("accord explicite sur l'adresse courante, preuve datée et retrait même après le départ", async () => {
  const enregistrer = vi.fn(async () => ({ numerique: false, modifieLe: apres }));
  for (const modif of [{ adresse: null }, { adresse: "nouvelle@test.invalid" }, { peutAccepter: false }]) {
    await expect(modifierReception(contexte, { ...dossier, ...modif }, accord, enregistrer)).rejects.toThrow("indisponible");
  }
  expect(enregistrer).not.toHaveBeenCalled();
  await expect(modifierReception(contexte, dossier, accord, async () =>
    ({ numerique: true, modifieLe: null }))).rejects.toThrow("non confirmé");
  const ancien = { ...dossier, peutAccepter: false, adresse: null, reception: { numerique: true, modifieLe: avant } };
  const retrait = await modifierReception(contexte, ancien, { numerique: false, adresse: null }, enregistrer);
  expect(retrait).toEqual({ numerique: false, modifieLe: apres });
  expect(enregistrer).toHaveBeenCalledOnce();
});

describe("Mes loyers dans Chromium", () => {
  let navigateur: Browser;
  let monter: Awaited<ReturnType<typeof assemblerEcran>>;
  beforeAll(async () => {
    monter = await assemblerEcran("banc-mes-loyers.tsx");
    navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  }, 90_000);
  afterAll(async () => { await navigateur?.close(); });

  test.each([390, 768, 1366])("retrouver les deux pièces et dater le choix à %i px", async (width) => {
    const page = await navigateur.newPage({ viewport: { width, height: 844 }, locale: "fr-FR", hasTouch: width < 1000 });
    const courant = structuredClone(dossier);
    const changements: ChoixReception[] = [];
    let interrompre!: () => void;
    const attente = new Promise<void>((fin) => { interrompre = fin; });
    let coupure = true;
    try {
      await page.exposeFunction("consulter", () => mesLoyers(contexte, courant));
      await page.exposeFunction("telecharger", (id: string) => {
        if (coupure) {
          coupure = false;
          throw new Error("Coupure fictive");
        }
        return telechargerPiece(contexte, courant, id);
      });
      await page.exposeFunction("modifier", (choix: ChoixReception) =>
        modifierReception(contexte, courant, choix, async (_cible, valeur) => {
          changements.push(valeur);
          courant.reception = { numerique: valeur.numerique, modifieLe: valeur.numerique ? avant : apres };
          if (changements.length === 1) {
            await attente;
            throw new Error("Réponse perdue");
          }
          return courant.reception;
        }));
      await monter(page);
      await page.getByText("Quittance gratuite · 900,00 €").waitFor();
      await page.getByText("Reçu partiel · 300,00 €").waitFor();
      await page.getByText("Voir le détail").click();
      await page.getByText("Versement du 15/01/2024 600,00 €").waitFor();
      await page.getByText("Télécharger la quittance").click();
      await page.getByText("Document indisponible. Réessayez.").waitFor();
      for (const piece of courant.termes[0].pieces) {
        const action = piece.nature === "quittance" ? "Télécharger la quittance" : "Télécharger le reçu";
        const [copie] = await Promise.all([page.waitForEvent("download"), page.getByText(action).click()]);
        expect(await readFile(await copie.path(), "utf8")).toBe(piece.texte);
      }
      const ouvrir = page.getByText("Modifier mon mode de réception");
      await ouvrir.click();
      expect(changements).toHaveLength(0);
      const accepter = page.getByRole("button", { name: "J’accepte l’envoi par e-mail" });
      await accepter.dblclick();
      await page.getByRole("button", { name: "Enregistrement…" }).waitFor();
      interrompre();
      await page.getByText(/Choix non confirmé/).waitFor();
      await accepter.click();
      await page.getByText(/Choix du 15\/01\/2024.*14:08/).waitFor();
      expect(changements).toEqual([accord]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (process.env.CAPTURES_LOYERS) await page.screenshot({
        path: process.env.CAPTURES_LOYERS + "/mes-loyers-" + width + ".png", fullPage: true, animations: "disabled",
      });
      await page.reload();
      await monter(page);
      await page.getByText("Par e-mail", { exact: true }).waitFor();
      await ouvrir.click();
      await page.getByText("Revenir au papier").click();
      await page.getByText("Sur papier").waitFor();
      await page.getByText(/Choix du 16\/01\/2024.*19:17/).waitFor();
      expect(changements).toEqual([accord, { numerique: false, adresse: null }]);
    } finally {
      interrompre();
      await page.close();
    }
  });

  test("dossier inaccessible, vide puis quittance en attente", async () => {
    const page = await navigateur.newPage();
    try {
      let courant: DossierLocataire | null = null;
      await page.exposeFunction("consulter", () => courant && mesLoyers(contexte, courant));
      await page.exposeFunction("telecharger", () => "");
      await page.exposeFunction("modifier", () => null);
      await monter(page);
      await page.getByText(/loyers sont indisponibles/).waitFor();
      expect(await page.getByRole("button").count()).toBe(0);
      courant = { ...dossier, termes: [] };
      await page.reload();
      await monter(page);
      await page.getByText("Aucune échéance sur ce bail.").waitFor();
      courant = structuredClone(dossier);
      courant.termes[0].pieces.shift();
      await page.reload();
      await monter(page);
      await page.getByText("Votre quittance est en préparation.").waitFor();
      expect(await page.getByText("Télécharger la quittance").count()).toBe(0);
      await page.getByText("Télécharger le reçu").waitFor();
    } finally {
      await page.close();
    }
  });
});
