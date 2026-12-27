import type { Client } from "pg";
import { expect, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { rapportTexte, type VueTexte } from "./rapport-texte";
import { releverTexteBrut, texteAffiche } from "./texte-brut";

// Utiliser le dossier créé par le parcours de l’artisan. Un agenda vide ou
// la fiche d’un autre lot ne doivent jamais pouvoir valider ces trois vues.
export async function auditerDossierProprietaire(db: Client, page: Page, org: string, incident: string) {
  // Choisir la photo du signalement pour tester le libellé de rattachement
  // sans confondre l’interface avec les numéros imprimés sur une pièce PDF.
  const { rows: [d] } = await db.query(`
    select i.numero, i.lot_id, l.bien_id, d.document_id,
           (m.debut_prevu at time zone 'Europe/Paris')::date::text jour
      from incidents i join lots l on l.id=i.lot_id and l.organization_id=i.organization_id
      join incident_interventions m on m.incident_id=i.id and m.organization_id=i.organization_id
      join document_liens d on d.entite='incident' and d.entite_id=i.id and d.organization_id=i.organization_id
      join documents photo on photo.id=d.document_id and photo.organization_id=i.organization_id
     where photo.mime_type like 'image/%' and i.organization_id=$1 and i.id=$2 and m.debut_prevu is not null
     order by photo.created_at, photo.id limit 1`, [org, incident]);
  expect(d, "Un incident avec rendez-vous et photo doit être présent").toBeTruthy();
  const [, annee, rang] = /^INC-(\d{4})-(\d+)$/.exec(d.numero)!;
  const repere = `Dossier n° ${rang} de ${annee}`;
  const base = `/espace/${org}`;
  const sortie = process.env.E2E_AUDIT_DIR ?? path.join(__dirname, "..", ".audit");
  for (const largeur of [390, 768, 1440]) {
    const vues: VueTexte[] = [];
    await page.setViewportSize({ width: largeur, height: largeur > 800 ? 1000 : 844 });
    async function verifier(ecran: string, nom: string) {
      const capture = `proprietaire/dossier-${nom}-${largeur}.png`;
      const texte = await page.evaluate(texteAffiche);
      vues.push({ ecran, capture, defauts: releverTexteBrut(texte) });
      await page.screenshot({ path: path.join(sortie, capture), fullPage: true, animations: "disabled" });
      expect.soft(texte, ecran).toContain(repere);
      expect.soft(texte, ecran).not.toContain(d.numero);
      expect.soft(vues.at(-1)?.defauts, ecran).toEqual([]);
    }

    await page.goto(`${base}/agenda?vue=mois&mois=${d.jour.slice(0, 7)}&jour=${d.jour}`, { waitUntil: "networkidle" });
    await expect(page.locator(`a[href="${base}/incidents/${incident}"]`).first()).toBeVisible();
    await verifier("Agenda du bailleur — Jour de l’intervention", "agenda");

    await page.goto(`${base}/parc/${d.bien_id}/lots/${d.lot_id}`, { waitUntil: "networkidle" });
    const lien = page.locator(`#incidents-lot a[href*="sel=${incident}"]`);
    const historique = page.locator("#incidents-lot details").filter({ has: page.locator(`a[href*="sel=${incident}"]`) });
    if (await historique.count() && !await lien.isVisible()) await historique.locator("summary").click();
    await expect(lien).toBeVisible();
    await verifier("Fiche du logement — Incident", "lot");

    await page.goto(`${base}/documents?sel=${d.document_id}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Lier à une fiche", exact: true }).click();
    await expect(page.getByText("Déjà lié à", { exact: true })).toBeVisible();
    await verifier("Document du bailleur — Rattachement à l’incident", "document");

    const prefixe = path.join(sortie, `texte-brut-proprietaire-dossier-${largeur}`);
    writeFileSync(prefixe + ".json", JSON.stringify({ persona: "proprietaire", largeur, vues }, null, 2));
    writeFileSync(prefixe + ".html", rapportTexte("proprietaire", largeur, vues));
  }
}
