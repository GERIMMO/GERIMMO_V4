import type { Page } from "@playwright/test";
import { ouvrirRecherche } from "../aides";

// Les détails fermés et les résultats de recherche ne font pas partie du texte de la page initiale.
export async function vuesComplementaires(
  page: Page, chemin: string, capturer: (suffixe: string, titre: string) => Promise<void>,
) {
  if (chemin === "/artisan/facturation") {
    const onglet = page.getByRole("tab", { name: "Mes factures" });
    if (await onglet.isVisible()) await onglet.click();
    const suivi = page.locator("summary").filter({ hasText: "Interventions à facturer" });
    await suivi.click();
    await capturer("suivi", "Suivi détaillé des interventions");
  }
  if (chemin.startsWith("/admin/comptes/")) {
    await page.getByRole("heading", { name: "Actions faites par ce compte" }).click();
    await capturer("actions", "Actions faites par ce compte");
  }
  if (chemin === "/admin/sante") {
    const notifications = page.locator("summary").filter({ hasText: /^Notifications —/ }).first();
    if (await notifications.count()) {
      // Même ouverture des volets parents qu'avec un lien vers un détail.
      await notifications.evaluate(el => {
        for (let parent = el.parentElement; parent; parent = parent.parentElement) {
          if (parent instanceof HTMLDetailsElement) parent.open = true;
        }
      });
      const details = notifications.locator("..").locator("summary").filter({ hasText: "Détails techniques" }).first();
      await details.click();
      await capturer("notification", "Détails de la première notification");
    }
  }
  if (chemin === "/admin/brief") {
    const champ = await ouvrirRecherche(page);
    await champ.fill("admin.alpha");
    await page.locator("[data-resultat]").filter({ hasText: "Compte" }).first().waitFor();
    await capturer("recherche", "Recherche de supervision");
  }
}
