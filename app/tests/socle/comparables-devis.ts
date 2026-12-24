import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect } from "vitest";
import { chromium } from "@playwright/test";
import { ecranDomaine } from "./navigateur";
import { executer, type Commande } from "@/socle/interventions/commandes";
import { lireEspace } from "@/socle/interventions/lecture";
import { MAX_TOTAL_DEVIS_CENTS } from "@/lib/devis-structure";
import { mesDemandes } from "@/socle/interventions/acces";
import { deposerDevis } from "@/socle/choix-artisan";
import { consultationTest, entreprise, travaux } from "./banc-artisans";
import { session } from "./banc-intervention";

// Seul l’historique fictif est préparé en SQL. Pour la demande étudiée,
// la lecture, le dépôt et le rejeu passent par les services de 00.
async function exemple(pool: Pool) {
  const b = await consultationTest(pool);
  const a = await entreprise(pool);
  const demande = await b.demander(a.artisanId);
  const source = await entreprise(pool, "Entreprise historique");
  async function ajouter(centimes: number, metier = "plomberie", nature = "entretien_courant") {
    const incident = randomUUID();
    await pool.query(
      `insert into socle.consultations_artisans(organization_id,incident_id,lot_id,qualification_id,metier,nature)
       values ($1,$2,$3,$4,$5,$6)`, [b.org, incident, b.lotId, randomUUID(), metier, nature]);
    await pool.query(
      `insert into socle.devis_artisans
       (organization_id,incident_id,artisan_id,demande_par,demande_le,devis_id,depose_par,montant_centimes,emis_le,valable_jusqu_au)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$5,$5)`,
      [b.org, incident, source.artisanId, b.bailleur, b.jour, randomUUID(), source.compte, centimes]);
  }
  async function lire() {
    session.compte = a.compte;
    return mesDemandes(pool);
  }
  return { b, a, ajouter, lire, demande };
}

export async function verifierComparables(pool: Pool) {
  const { b, a, ajouter, lire, demande } = await exemple(pool);
  const voisin = await exemple(pool);
  // Même métier dans une autre organisation, autre métier, autre nature,
  // offre concurrente du même dossier et montant hors saisie.
  await voisin.ajouter(300);
  await ajouter(400, "chauffage");
  await ajouter(500, "plomberie", "remplacement_equipement");
  await ajouter(MAX_TOTAL_DEVIS_CENTS + 1);
  // Une seconde consultation pour le même dossier et les mêmes travaux
  // doublerait les montants dans la jointure. La clé primaire l’interdit.
  await expect(pool.query(
    `insert into socle.consultations_artisans(organization_id,incident_id,lot_id,qualification_id,metier,nature)
     values ($1,$2,$3,$4,$5,$6)`,
    [b.org, b.dossier.incidentId, b.lotId, randomUUID(), travaux.metier, travaux.nature],
  )).rejects.toMatchObject({ code: "23505" });
  await b.devis("Seconde entreprise", 600);
  for (const prix of [3200, 1000, 1400, 3200]) await ajouter(prix);
  const attendu = { dossier: b.dossier, demande, devis: false, jour: b.jour, ...travaux, mission: null };
  expect(await lire()).toEqual([{ ...attendu, medianeCentimes: null }]);
  await ajouter(87000000);
  expect(await lire()).toEqual([{ ...attendu, medianeCentimes: 3200 }]);
  await ajouter(1101);
  // 1000, 1101, 1400, 3200, 3200, 87000000.
  expect(await lire()).toEqual([{ ...attendu, medianeCentimes: 2300 }]);
  session.compte = voisin.a.compte;
  expect(await mesDemandes(pool)).toEqual([expect.objectContaining({
    dossier: voisin.b.dossier, demande: voisin.demande, medianeCentimes: null,
  })]);
  session.compte = b.bailleur;
  expect(await mesDemandes(pool)).toEqual([]);
  await pool.query("delete from public.artisan_zones where artisan_id=$1", [a.artisanId]);
  expect(await lire()).toEqual([]);
}

export async function verifierRepriseChiffrage(pool: Pool) {
  const { b, ajouter, lire, demande } = await exemple(pool);
  for (const prix of [9999, 1701, 2400, 1100, 500, 3000]) await ajouter(prix);
  const faits = async () => (await pool.query(
    "select donnees from socle.evenements where organization_id=$1 and type='devis.envoye'", [b.org])).rows;
  for (let i = 0; i < 2; i++) expect((await lire())[0].medianeCentimes).toBe(2051);
  expect(await faits()).toEqual([]);
  const envoyer = () => deposerDevis(pool, b.dossier, demande, {
    centimes: 3451, emisLe: b.jour, valableJusquAu: b.jour,
  });
  const devisId = await envoyer();
  // Après une réponse perdue, le prix choisi est figé. La proposition disparaît.
  expect(await lire()).toMatchObject([{ devis: true, medianeCentimes: null }]);
  expect(await envoyer()).toBe(devisId);
  expect(await faits()).toEqual([{ donnees: {
    incident_id: b.dossier.incidentId, qualification_id: b.qualification, devis_id: devisId,
  } }]);
  session.compte = b.bailleur;
  expect(await b.comparer()).toMatchObject([{ devisId, centimes: 3451 }]);
  expect(await b.missions()).toEqual([]);
}

// Le parcours commun doit afficher le formulaire et transmettre au bailleur
// le prix de l’artisan, même si la première réponse du serveur se perd.
export async function verifierPageDevis(pool: Pool) {
  const { b, a, ajouter, demande } = await exemple(pool);
  const voisin = await exemple(pool);
  for (const prix of [9700, 10000, 12500, 10800]) await ajouter(prix);
  const afficher = await ecranDomaine("08-artisans", "banc-raccord.tsx", "/banc/devis");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    session.compte = a.compte;
    await page.exposeFunction("espace", () => lireEspace(pool, { role: "artisan" }));
    const commandes: Commande[] = [];
    await page.exposeFunction("transmettre", async (c: Commande) => {
      commandes.push(c);
      await executer(pool, c);
      if (commandes.length === 1) throw new Error("Perte de réponse après dépôt");
    });
    await afficher(page);
    const prix = page.getByLabel("Montant du devis TTC en euros");
    await page.getByText(/Moins de cinq devis/).waitFor();
    expect(await prix.inputValue()).toBe("");
    await ajouter(87000000);
    await page.reload();
    await page.getByText(/Prix médian.*108,00/).waitFor();
    expect(await prix.inputValue()).toBe("108,00");
    expect(commandes).toEqual([]);
    await prix.fill("114,25");
    await page.getByLabel("Valable jusqu’au").fill(b.jour);
    const soumettre = page.getByRole("button", { name: "Envoyer mon devis" });
    await soumettre.click();
    await page.getByText(/Envoi non confirmé/).waitFor();
    expect(await prix.inputValue()).toBe("114,25");
    await soumettre.click();
    await page.getByText("Devis envoyé.").waitFor();
    await page.reload();
    await page.getByText("Devis envoyé.").waitFor();
    expect(await prix.count()).toBe(0);
    const attendu = { action: "devis", dossier: b.dossier, demande,
      offre: { centimes: 11425, emisLe: b.jour, valableJusquAu: b.jour } };
    expect(commandes).toEqual([attendu, attendu]);
    session.compte = voisin.a.compte;
    await expect(executer(pool, commandes[0])).rejects.toThrow("refusé");
    session.compte = b.bailleur;
    const bailleur = await navigateur.newPage({ viewport: { width: 1366, height: 844 } });
    bailleur.setDefaultTimeout(5000);
    await bailleur.exposeFunction("espace", () => lireEspace(pool, { role: "bailleur", organisationId: b.org }));
    await afficher(bailleur);
    const offre = bailleur.getByRole("radio", { name: /Plomberie de test/ });
    await offre.waitFor();
    expect(await offre.isChecked()).toBe(false);
    expect(await bailleur.getByRole("radio").count()).toBe(1);
    expect(await bailleur.locator("body").innerText()).toContain("114,25");
    expect(await b.comparer()).toMatchObject([{ centimes: 11425 }]);
    expect(await b.missions()).toEqual([]);
  } finally { await navigateur.close(); }
}
