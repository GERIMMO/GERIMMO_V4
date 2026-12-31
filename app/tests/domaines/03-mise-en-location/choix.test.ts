import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { expect, test, vi } from "vitest";
import { ecranDomaine } from "../../socle/navigateur";
import { cycle } from "./exemple-annonce";
import {
  confirmerChoix, voirChoix, voirJustificatifs,
  type Confirmation, type LectureChoix, type ReferenceChoix,
} from "@/domaines/03-mise-en-location/choix";
import type { LectureDepot } from "@/domaines/03-mise-en-location/dossier";

const contexte = {
  organisationId: cycle.organisationId, lotId: cycle.lotId, evenementVacanceId: cycle.evenementVacanceId,
  offreId: randomUUID(), usage: "essai",
} as const;
const a = {
  ...contexte, candidatureId: randomUUID(), candidatId: randomUUID(), partageId: randomUUID(),
  numero: 62, revision: 3, etat: "active" as const, necessaires: ["A","B","C","D"], satisfaites: ["A","B","D"],
  ressourcesJustifiees: [{ id: randomUUID(), mensuelCentimes: 246_000 }],
};
const b = { ...a, candidatureId: randomUUID(), candidatId: randomUUID(), partageId: null, numero: 53, ressourcesJustifiees: null };
const retiree = { ...a, candidatureId: randomUUID(), candidatId: randomUUID(), numero: 14, etat: "retiree" as const };
const source: LectureChoix = {
  ...contexte, proprietaireAutorise: true, logement: "Studio des Lilas", ouverte: true, revisionOffre: 5,
  totalChargesComprisesCentimes: 82_000, candidatures: [b, retiree, a],
};
const partage: LectureDepot = {
  ...contexte, candidatId: a.candidatId, version: a.revision, visiteEffectuee: true, offreOuverte: true,
  autorise: true, piecesProposees: [], partage: { id: a.partageId, accord: true, etat: "actif", mode: "classique" },
};
const reference = { offreId: contexte.offreId, revisionOffre: 5, candidatureId: a.candidatureId, revision: 3 };
const confirmation: Confirmation = { ...reference, confirmation: true };

test("présenter les dossiers actifs sans identité, référence de partage, pièce ou choix prérempli", () => {
  const vue = voirChoix(contexte, source)!;
  expect(vue.lignes.map(l => [l.numero, l.rang])).toEqual([[62,1], [53,null]]);
  expect(vue.lignes[0].reference).toEqual(reference);
  for (const valeur of [a.candidatId, a.partageId, a.ressourcesJustifiees[0].id, retiree.candidatureId]) {
    expect(JSON.stringify(vue)).not.toContain(valeur);
  }
  expect(voirChoix(contexte, { ...source, candidatures: [retiree] })?.lignes).toEqual([]);
  expect(voirChoix(contexte, { ...source, candidatures: [a, { ...b, numero: a.numero }] })).toBeNull();
});

test("relecture au clic, refus après retrait, hors offre, hors organisation, hors essais ou sans droit", async () => {
  const commander = vi.fn(async () => {});
  for (const changement of [
    { proprietaireAutorise: false }, { ouverte: false }, { revisionOffre: 6 },
    { candidatures: [{ ...a, etat: "retiree" as const }] }, { candidatures: [{ ...a, revision: 4 }] },
    { candidatures: [] }, { offreId: randomUUID() }, { organisationId: randomUUID() },
    { lotId: randomUUID() }, { evenementVacanceId: randomUUID() }, { candidatures: [{ ...a, offreId: randomUUID() }] },
  ]) {
    const relire = async () => ({ ...source, ...changement });
    expect(await confirmerChoix(contexte, confirmation, relire, commander)).toBe(false);
    expect(await voirJustificatifs(contexte, reference, relire, async () => partage, commander)).toBe(false);
  }
  const relire = vi.fn(async () => source);
  const reel = { ...contexte, usage: "reel" as const };
  expect(voirChoix(reel, { ...source, ...reel })).toBeNull();
  expect(await confirmerChoix(reel, confirmation, relire, commander)).toBe(false);
  expect(await voirJustificatifs(reel, reference, relire, async () => partage, commander)).toBe(false);
  for (const invalide of [reference, { ...confirmation, confirmation: false }, { ...confirmation, rang: 1 }]) {
    expect(await confirmerChoix(contexte, invalide as Confirmation, relire, commander)).toBe(false);
  }
  expect(relire).not.toHaveBeenCalled();
  expect(commander).not.toHaveBeenCalled();
});

test("une consultation vérifie le partage du bon candidat sans retenir personne", async () => {
  const ouvrir = vi.fn(async () => {});
  for (const etat of [partage, { ...partage, candidatId: b.candidatId }, { ...partage, partage: null },
    { ...partage, partage: { ...partage.partage!, etat: "revoque" as const } }]) {
    const lireDepot = vi.fn(async () => etat);
    expect(await voirJustificatifs(contexte, reference, async () => source, lireDepot, ouvrir)).toBe(etat === partage);
    expect(lireDepot).toHaveBeenCalledWith(a.candidatId);
  }
  expect(ouvrir).toHaveBeenCalledExactlyOnceWith(a.partageId, a.revision);
});

test("comparaison, aller-retour, retrait, panne et confirmation explicite sur un dossier sans rang", async () => {
  const monter = await ecranDomaine("03-mise-en-location", "banc-choix.tsx", "/espace/essai/candidatures");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    for (const width of [390, 1280]) {
      const page = await navigateur.newPage({ viewport: { width, height: 844 } });
      let courante = source;
      let panne = true;
      const relire = async () => courante;
      const commander = vi.fn(async () => {});
      const ouvrir = vi.fn(async () => {});
      await page.exposeFunction("listeChoix", () => voirChoix(contexte, courante));
      await page.exposeFunction("ouvrirJustificatifs", (ref: ReferenceChoix) =>
        voirJustificatifs(contexte, ref, relire, async () => partage, ouvrir));
      await page.exposeFunction("confirmerLocataire", (demande: Confirmation) =>
        confirmerChoix(contexte, demande, async () => {
          if (panne) { panne = false; throw new Error("Indisponible"); }
          return courante;
        }, commander));
      await monter(page);
      const bouton = (name: string) => page.getByRole("button", { name, exact: true });
      const retenir = (numero: number) => page.getByRole("group", { name: "Dossier n° " + numero })
        .getByRole("button", { name: "Retenir ce candidat" });
      await retenir(62).waitFor();
      // 44 px sur téléphone ; 32 px à la souris sur un poste (densité validée par le propriétaire le 30/12/2026).
      const boutonsLisibles = () => page.locator("button").evaluateAll((boutons, minimum) =>
        boutons.length > 0 && boutons.every(b => b.getBoundingClientRect().height >= minimum), width === 390 ? 44 : 32);
      expect(await boutonsLisibles()).toBe(true);
      const texte = (await page.locator("main").innerText()).replace(/\s+/g, " ");
      expect(texte).toContain("2 460 € ÷ 820 € = 3 fois le loyer");
      expect(texte).toContain("3 sur 4 (75 %)");
      expect(texte).toContain("À compléter");
      expect(texte).not.toMatch(/Dossier n° 14|[\da-f]{8}-|undefined|NaN|centimes|_/i);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (process.env.CAPTURES_LOYERS) await page.screenshot({
        path: join(process.env.CAPTURES_LOYERS, "choix-" + width + ".png"), fullPage: true,
      });
      await bouton("Voir le dossier").click();
      await page.getByText("Dossier ouvert.").waitFor();
      expect(ouvrir).toHaveBeenCalledTimes(1);
      await retenir(62).click();
      await bouton("Retour").waitFor();
      expect(await boutonsLisibles()).toBe(true);
      await bouton("Retour").click();
      await retenir(62).click();
      expect(commander).not.toHaveBeenCalled();
      const confirmer = bouton("Confirmer mon choix");
      await confirmer.click();
      await page.getByText("Opération interrompue.", { exact: false }).waitFor();
      courante = { ...source, candidatures: [b, { ...a, etat: "retiree" }] };
      await confirmer.click();
      await page.getByText("La candidature ou l’offre a changé.", { exact: false }).waitFor();
      expect(commander).not.toHaveBeenCalled();
      await page.reload();
      await retenir(53).click();
      await page.getByRole("heading", { name: "Dossier n° 53" }).waitFor();
      expect(await page.locator("main").innerText()).toContain(source.logement);
      expect(await retenir(62).count()).toBe(0);
      if (process.env.CAPTURES_LOYERS) await page.screenshot({
        path: join(process.env.CAPTURES_LOYERS, "recapitulatif-" + width + ".png"), fullPage: true,
      });
      await confirmer.evaluate(el => { (el as HTMLElement).click(); (el as HTMLElement).click(); });
      await page.getByText("Votre choix est confirmé. Dossier n° 53.").waitFor();
      expect(commander).toHaveBeenCalledExactlyOnceWith({
        ...contexte, candidatureId: b.candidatureId, revision: b.revision, revisionOffre: source.revisionOffre,
      });
      expect(await page.getByRole("button").count()).toBe(0);
      await page.close();
    }
  } finally { await navigateur.close(); }
}, 90000);
