import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import type { Pool } from "pg";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { consultationTest, entreprise, travaux } from "../../socle/banc-artisans";
import { ecranDomaine } from "../../socle/navigateur";
import { traiterUneLivraison } from "@/socle/evenements";
import { mesDemandes } from "@/socle/interventions/acces";
import { livrerConsultation, solliciterArtisan } from "@/socle/consultations-artisans";
import { deposerDevis } from "@/socle/choix-artisan";
import type { Devis } from "@/domaines/08-artisans/choix";
import { posteDevis } from "@/domaines/08-artisans/reperes-devis";

// Les autres incidents ne parviennent à 08 que par les événements du contrat.
async function preparer(pool: Pool) {
  const b = await consultationTest(pool);
  const a = await entreprise(pool, "Entreprise sollicitée");
  const demande = await b.demander(a.artisanId);
  const source = await entreprise(pool, "Auteur confidentiel");
  async function ajouter(centimes: number) {
    const incidentId = randomUUID();
    const cible = { organisationId: b.org, incidentId };
    for (const type of ["incident.signale", "incident.qualifie"] as const) {
      const donnees = type === "incident.signale"
        ? { incident_id: incidentId, lot_id: b.lotId }
        : { incident_id: incidentId, qualification_id: randomUUID() };
      await pool.query("select socle.emettre($1,$2,$3,$4)", [b.org, type, randomUUID(), donnees]);
      expect(await livrerConsultation(pool, b.org, type)).toBe("succes");
    }
    session.compte = b.bailleur;
    const id = await solliciterArtisan(pool, cible, source.artisanId, travaux);
    session.compte = source.compte;
    const offre = { centimes, emisLe: b.jour, valableJusquAu: b.jour };
    const envoyer = () => deposerDevis(pool, cible, id, offre);
    expect(await envoyer()).toBe(await envoyer());
  }
  async function fiche() {
    session.compte = a.compte;
    const demandes = await mesDemandes(pool);
    expect(demandes).toHaveLength(1);
    expect(demandes[0].demande).toBe(demande);
    return demandes[0];
  }
  return { b, a, demande, ajouter, fiche, source };
}

export function scenariosDevisModifiable() {
  test("le poste reprend le métier et la nature demandés sans déduire un prix des libellés", () => {
    const d = { jour: "2026-12-01", demande: "A", medianeCentimes: null };
    expect(posteDevis({ ...d, ...travaux })).toEqual({ libelle: "Plomberie · Entretien courant", montant: "" });
    expect(posteDevis({ ...d, metier: "chauffage", nature: "remplacement_equipement", medianeCentimes: 3451 }))
      .toEqual({ libelle: "Chauffage · Remplacement d’équipement", montant: "34,51" });
  });

  test.skipIf(!url)("quatre devis même rejoués, puis cinq dont un prix extrême et six avec deux valeurs centrales", () =>
    avecBase(async pool => {
      const { b, demande, ajouter, fiche } = await preparer(pool);
      for (const prix of [7600, 100, 3800, 1200]) await ajouter(prix);
      const attendu = { ...travaux, jour: b.jour, dossier: b.dossier, demande, devis: false, mission: null };
      expect(await fiche()).toEqual({ ...attendu, medianeCentimes: null });
      await ajouter(87000000);
      expect(await fiche()).toEqual({ ...attendu, medianeCentimes: 3800 });
      await ajouter(2201);
      expect(await fiche()).toEqual({ ...attendu, medianeCentimes: 3001 });
    }));

  test.skipIf(!url)("refus du devis et de la lecture dans une autre organisation", () => avecBase(async pool => {
    const { b, demande, fiche } = await preparer(pool);
    const voisin = await preparer(pool);
    await fiche();
    const offre = { centimes: 1234, emisLe: b.jour, valableJusquAu: b.jour };
    await expect(deposerDevis(pool, voisin.b.dossier, voisin.demande, offre)).rejects.toThrow("refusé");
    await expect(deposerDevis(pool, { ...b.dossier, organisationId: voisin.b.org }, demande, offre)).rejects.toThrow("refusé");
    expect(await voisin.fiche()).toMatchObject({ devis: false, medianeCentimes: null });
    expect(await fiche()).toMatchObject({ devis: false, medianeCentimes: null });
  }));

  test.skipIf(!url)("saisie préservée malgré une nouvelle médiane et une réponse perdue après dépôt", () =>
    avecBase(parcoursDevis), 30000);
}

async function parcoursDevis(pool: Pool) {
  const { b, demande, ajouter, fiche, source } = await preparer(pool);
  for (const prix of [7600, 100, 3800, 1200]) await ajouter(prix);
  const afficher = await ecranDomaine("08-artisans", "banc-devis-modifiable.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    const essais: Devis[] = [];
    const ids: string[] = [];
    await page.exposeFunction("charger", fiche);
    await page.exposeFunction("deposer", async (offre: Devis) => {
      essais.push(offre);
      ids.push(await deposerDevis(pool, b.dossier, demande, offre));
      if (essais.length === 1) throw new Error("Perte de réponse après écriture");
    });
    const actualiser = () => page.evaluate(() => window.dispatchEvent(new Event("actualiser")));
    await afficher(page);
    const saisie = page.getByLabel("Montant du devis TTC en euros");
    const date = page.getByLabel("Valable jusqu’au");
    const bouton = page.getByRole("button", { name: "Envoyer mon devis" });
    await page.getByRole("heading", { name: "Plomberie · Entretien courant" }).waitFor();
    await page.getByText(/Moins de cinq/).waitFor();
    expect(await saisie.inputValue()).toBe("");
    expect(await bouton.isDisabled()).toBe(true);
    await ajouter(87000000);
    await actualiser();
    await page.getByText(/Prix médian.*38,00/).waitFor();
    expect(await saisie.inputValue()).toBe("38,00");
    const texte = await page.locator("main").innerText();
    expect(texte).not.toContain(source.artisanId);
    expect(texte).not.toContain("Auteur confidentiel");
    expect(essais).toEqual([]);
    for (const invalide of ["0", "-1", "3,456", "1 00"]) {
      await saisie.fill(invalide);
      expect(await bouton.isDisabled()).toBe(true);
    }
    await saisie.fill("34,51");
    await date.fill(b.jour);
    await ajouter(2201);
    await actualiser();
    await page.getByText(/Prix médian.*30,01/).waitFor();
    expect(await saisie.inputValue()).toBe("34,51");
    for (const width of [390, 768, 1366]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    // Deux tentatives synchrones ne doivent produire qu’un envoi.
    await page.locator("form").evaluate(form => {
      (form as HTMLFormElement).requestSubmit();
      (form as HTMLFormElement).requestSubmit();
    });
    await page.getByRole("alert").waitFor();
    expect(essais).toHaveLength(1);
    expect(await saisie.inputValue()).toBe("34,51");
    expect(await date.inputValue()).toBe(b.jour);
    await bouton.click();
    await page.getByText("Devis envoyé.").waitFor();
    const offre = { centimes: 3451, emisLe: b.jour, valableJusquAu: b.jour };
    expect(essais).toEqual([offre, offre]);
    expect(ids).toEqual([ids[0], ids[0]]);
    expect(await fiche()).toMatchObject({ devis: true, medianeCentimes: null });
    await expect(deposerDevis(pool, b.dossier, demande, { ...offre, centimes: 3001 })).rejects.toThrow("déjà");
    session.compte = b.bailleur;
    expect(await b.comparer()).toMatchObject([{ devisId: ids[0], centimes: 3451 }]);
    expect(await b.missions()).toEqual([]);
    const recus: unknown[] = [];
    // Vider les six événements d’historique et celui de cette demande.
    const recevoir = () => traiterUneLivraison(pool, b.org, "07", "devis.envoye", async (_, fait) => {
      if (fait.donnees.incident_id === b.dossier.incidentId) recus.push(fait.donnees);
    });
    for (let i = 0; i < 7; i++) expect(await recevoir()).toBe("succes");
    expect(await recevoir()).toBe("vide");
    expect(recus).toEqual([{ incident_id: b.dossier.incidentId, qualification_id: b.qualification, devis_id: ids[0] }]);
  } finally { await navigateur.close(); }
}
