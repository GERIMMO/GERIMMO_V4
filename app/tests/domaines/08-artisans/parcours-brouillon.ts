import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { expect } from "vitest";
import type { Pool } from "pg";
import { logement, session } from "../../socle/banc-intervention";
import { missionTest } from "../../socle/banc-missions";
import { pieceFacture } from "../../socle/banc-factures";
import { ecranDomaine } from "../../socle/navigateur";
import type { SourcesBrouillon } from "@/socle/brouillons-factures";
import { facturationMission } from "@/domaines/08-artisans/facturation-mission";
import type { Visa } from "@/domaines/08-artisans/brouillon";
import { deposerFacture, examinerFacture, traiterFacture } from "@/socle/factures-missions";

export const lignes = [
  { libelle: "Raccord", quantite: 2, prix_unitaire_ht_cents: 2000, tva_bps: 1000 },
  { libelle: "Pose", quantite: 1.5, prix_unitaire_ht_cents: 4000, tva_bps: 1000 },
];

// Les justificatifs sont fictifs. L’écran, les contrôles du registre et les
// écritures en base sont les mêmes que ceux du parcours de facturation.
export function coffreTest(t: Awaited<ReturnType<typeof missionTest>>): SourcesBrouillon {
  const mandat = {
    id: randomUUID(), organisationId: t.b.org, artisanId: t.a.artisanId, acceptePar: t.a.compte, actif: true,
  };
  return {
    photo: t.depot,
    archive: async (_, id) => id !== t.a.devisId ? null : {
      ...t.mission, artisanId: t.a.artisanId, devisId: id, version: 2, lignes,
      empreinte: "a".repeat(64), prive: true, signatureVerifiee: true,
    },
    mandat: async () => mandat,
  };
}

export async function parcoursBrouillon(pool: Pool) {
  const voisin = await logement(pool);
  const t = await missionTest(pool);
  await t.repondre({ accepte: true });
  await t.planifier();
  await t.commencer();
  await t.finir({ ...t.rapport, centimes: 11500 });
  const piece = pieceFacture(t.mission, t.a.compte, t.depot, 11500);
  const sources = coffreTest(t);
  const dossier = facturationMission(pool, t.mission, sources);
  const faits = async () => (await pool.query(
    `select type,donnees from socle.evenements where organization_id=$1
      and type in ('facture.validee','intervention.terminee')`, [t.b.org])).rows;
  const afficher = await ecranDomaine("08-artisans", "banc-facture.tsx", "/banc/brouillon");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    const visas: Visa[] = [];
    const depots: string[] = [];
    await page.exposeFunction("depot", dossier.consulter);
    await page.exposeFunction("confirmerBrouillon", async (visa: Visa) => {
      visas.push(visa);
      const retour = await dossier.confirmer(visa);
      if (visas.length === 1) throw new Error("Réponse perdue après écriture");
      return retour;
    });
    await page.exposeFunction("piece", (octets: number[]) => {
      expect(Buffer.from(octets)).toEqual(piece.document.contenu);
      return piece.documentId;
    });
    await page.exposeFunction("deposer", async (id: string) => {
      depots.push(await deposerFacture(pool, t.mission, id, piece.pieces));
    });
    const copie = (await dossier.consulter()).copie!;
    expect(copie).toMatchObject({ version: 2, devisCentimes: 11000, finalCentimes: 11500, confirme: false });
    expect((await dossier.consulter()).copie).toEqual(copie);
    await afficher(page);
    await page.getByText("Brouillon de facture · devis signé version 2").waitFor();
    expect(await page.getByRole("listitem").allTextContents()).toEqual([
      expect.stringMatching(/Raccord.*2 × 20,00.*TVA 10 %.*44,00/),
      expect.stringMatching(/Pose.*1,5 × 40,00.*TVA 10 %.*66,00/),
    ]);
    await page.getByText(/Écart · \+5,00/).waitFor();
    const bouton = page.getByRole("button", { name: "Confirmer le brouillon" });
    const motif = page.getByLabel("Justification de l’écart");
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await motif.fill("Motif sans accord");
    await bouton.click();
    expect(visas).toEqual([]);
    await page.getByRole("checkbox", { name: /Je confirme le brouillon/ }).check();
    await motif.fill("    ");
    await bouton.click();
    await page.getByText(/Expliquez la différence/).waitFor();
    expect(visas).toEqual([]);
    await motif.fill("  Joint supplémentaire  ");
    await bouton.click();
    await page.getByText(/Confirmation non reçue/).waitFor();
    expect(await motif.inputValue()).toContain("Joint supplémentaire");
    await bouton.click();
    await page.getByText(/Brouillon confirmé/).waitFor();
    expect(visas).toHaveLength(2);
    expect(visas[0]).toEqual({ id: copie.id, version: 2, finalCentimes: 11500,
      mandatId: copie.mandatId, confirme: true, justification: "Joint supplémentaire" });
    expect(visas[1]).toEqual(visas[0]);
    await page.reload();
    await page.getByText("Votre justification · Joint supplémentaire").waitFor();
    await page.getByText(/Aucune facture émise/).waitFor();
    expect(await bouton.count()).toBe(0);
    expect(await page.getByRole("button").count()).toBe(2);
    expect(await page.getByLabel("Choisir le PDF").getAttribute("type")).toBe("file");
    expect(await page.getByRole("button", { name: "Déposer la facture" }).count()).toBe(1);
    expect(depots).toEqual([]);
    expect(await faits()).toEqual([]);
    // Une autre instance du serveur doit retrouver le même accord après la coupure.
    const reprise = facturationMission(pool, t.mission, sources);
    expect((await reprise.consulter()).copie).toEqual({ ...copie, confirme: true, justification: "Joint supplémentaire" });
    await expect(reprise.confirmer({ ...visas[0], justification: "Autre" })).rejects.toThrow("déjà confirmé");

    session.compte = voisin.bailleur;
    await expect(dossier.consulter()).rejects.toThrow("refusé");
    await expect(dossier.confirmer(visas[0])).rejects.toThrow("refusé");
    session.compte = t.a.compte;
    const etranger = facturationMission(pool, { ...t.mission, organisationId: voisin.organisationId }, sources);
    await expect(etranger.consulter()).rejects.toThrow();
    await expect(etranger.confirmer(visas[0])).rejects.toThrow();

    await page.getByLabel("Choisir le PDF").setInputFiles({
      name: "exemple.pdf", mimeType: "application/pdf", buffer: piece.document.contenu,
    });
    await page.getByRole("button", { name: "Déposer la facture" }).click();
    await page.getByText(/En attente du bailleur/).waitFor();
    expect(depots).toHaveLength(1);
    expect((await dossier.consulter()).copie).toBeNull();
    await expect(dossier.confirmer(visas[0])).rejects.toThrow("déjà");
    expect(await faits()).toEqual([]);

    // Aucune réception préalable de 07. Seul le bailleur peut valider le PDF.
    const decision = { factureId: depots[0], centimes: 11500, revision: 1, valider: true, confirme: true } as const;
    const valider = () => traiterFacture(pool, t.mission, decision, piece.pieces);
    for (const compte of [t.a.compte, t.b.locataire, voisin.bailleur]) {
      session.compte = compte;
      await expect(valider()).rejects.toThrow("refusé");
    }
    session.compte = t.b.bailleur;
    expect(await examinerFacture(pool, t.mission, piece.pieces)).toMatchObject({ factureId: depots[0], centimes: 11500 });
    expect(await faits()).toEqual([]);
    expect(await Promise.all([valider(), valider()])).toEqual(["validee", "validee"]);
    expect(await faits()).toEqual([{ type: "facture.validee",
      donnees: { facture_id: depots[0], intervention_id: t.mission.interventionId } }]);
  } finally { await navigateur.close(); }
}
