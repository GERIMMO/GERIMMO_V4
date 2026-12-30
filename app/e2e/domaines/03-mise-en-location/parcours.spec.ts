import { expect, test, type Page } from "@playwright/test";
import { adresseEssai, ouvrirEssai } from "../../local/essai-guide";

// Le serveur ordinaire (développement ou build) ne doit jamais pouvoir
// basculer en recette à partir d'une URL, même avec un lien complet.
test("03-20 · pas de dossier ni de visite hors de l’aperçu isolé", async ({ page }) => {
  await page.goto(adresseEssai + "?parcours=location");
  await expect(page.getByRole("heading", { name:"Cette page est introuvable" })).toBeVisible();
  await expect(page.getByText("Un logement se libère")).toHaveCount(0);
  await expect(page.getByRole("button", { name:/Réserver|Voir le dossier|Confirmer mon choix/ })).toHaveCount(0);
});

function bouton(page: Page, name: string) {
  return page.getByRole("button",{ name, exact:true });
}

async function verifierLargeur(page: Page) {
  expect(await page.locator("body").evaluate(b => b.scrollWidth <= window.innerWidth)).toBe(true);
}

async function annonce(page: Page) {
  await ouvrirEssai(page);
  await page.getByRole("link",{ name:"Mises en location" }).click();
  await expect(page.getByRole("heading",{ name:"Un logement se libère" })).toBeVisible();
  await expect(bouton(page,"Voir l’annonce")).toHaveCount(1);
  await bouton(page,"Voir l’annonce").click();
  const logement = page.getByRole("article");
  await expect(logement).toHaveCount(1);
  for (const valeur of [/40 m²/,/820\s*€ par mois charges comprises/,/800\s*€/,/760\s*€/,/60\s*€ par mois/]) {
    await expect(logement).toContainText(valeur);
  }
  await expect(page.getByText("Site 2 · Réponse perdue")).toBeVisible();
  await bouton(page,"Réessayer").click();
  await expect(page.getByText(/Site [12] · Annonce publiée/)).toHaveCount(2);
  await expect(page.getByText("Site 3 · Export manuel")).toBeVisible();
  await expect(page.getByText("Publications sans doublon · 2")).toBeVisible();
  await verifierLargeur(page);
}

async function visiter(page: Page) {
  await bouton(page,"Voir les disponibilités").click();
  const places = page.getByRole("radio");
  await expect(places).toHaveCount(2);
  await expect(page.locator("input:not([type=radio])").filter({ visible:true })).toHaveCount(0);
  await expect(page.getByText("Déposer mon dossier")).toHaveCount(0);
  await places.first().check();
  await bouton(page,"Réserver").click();
  await expect(page.getByText("Votre visite est confirmée.")).toBeVisible();
  await expect(page.getByText("Rendez-vous dans le hall.")).toBeVisible();
  await bouton(page,"Déplacer").click();
  await expect(places).toHaveCount(1);
  await places.check();
  await bouton(page,"Confirmer le déplacement").click();
  await expect(page.getByText(/3 déc.*2026/)).toBeVisible();
  await bouton(page,"Annuler la visite").click();
  await bouton(page,"Confirmer l’annulation").click();
  await expect(places).toHaveCount(2);
  await expect(bouton(page,"Simuler la fin de la visite")).toHaveCount(0);
  await places.first().check();
  await bouton(page,"Réserver").click();
  await expect(page.getByText("Déposer mon dossier")).toHaveCount(0);
  await verifierLargeur(page);
  await bouton(page,"Simuler la fin de la visite").click();
}

async function comparer(page: Page, classique: boolean) {
  await bouton(page, classique ? "Utiliser mon dossier" : "Partager mon dossier DossierFacile").click();
  await expect(page.getByText(/Le justificatif de domicile manque/)).toBeVisible();
  await expect(page.getByText("Comparer les candidatures")).toHaveCount(0);
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await bouton(page,"Transmettre le dossier fictif").click();
  const un = page.getByRole("group",{ name:"Dossier n° 1" });
  const deux = page.getByRole("group",{ name:"Dossier n° 2" });
  for (const dossier of [un,deux]) {
    await expect(dossier).toContainText("Rang 1");
    await expect(dossier).toContainText(/2\s*460\s*€ ÷ 820\s*€ = 3 fois le loyer/);
    await expect(dossier).toContainText(/3 sur 4 \(75\s*%\)/);
  }
  await verifierLargeur(page);
  await expect(bouton(page,"Confirmer mon choix")).toHaveCount(0);
  await un.getByRole("button",{ name:"Voir le dossier" }).click();
  await expect(page.getByText(/Identité, activité et ressources fictives/)).toBeVisible();
  await un.getByRole("button",{ name:"Retenir ce candidat" }).click();
  await bouton(page,"Retour").click();
  await expect(deux).toBeVisible();
  await expect(page.getByText("Votre choix est confirmé")).toHaveCount(0);
  await bouton(page,"Simuler l’échéance du dossier n° 1").click();
  await expect(un).toHaveCount(0);
  await expect(page.getByText(/Identité, activité et ressources fictives/)).toHaveCount(0);
  await expect(bouton(page,"Voir le dossier")).toHaveCount(1);
  await deux.getByRole("button",{ name:"Voir le dossier" }).click();
  await expect(page.getByText(/Dossier n° 2 · Identité/)).toBeVisible();
  await deux.getByRole("button",{ name:"Retenir ce candidat" }).click();
  await expect(page.getByRole("heading",{ name:"Confirmer le locataire" })).toBeVisible();
}

async function conclure(page: Page) {
  // Couper la première réponse du seul serveur fictif, puis vérifier que
  // le double clic de reprise produit une unique seconde demande.
  const origine = new URL(page.url()).origin;
  let appels = 0;
  await page.route(page.url(), async route => {
    const requete = route.request();
    if (new URL(requete.url()).origin !== origine || requete.method() !== "POST"
        || !requete.headers()["next-action"]) return route.fallback();
    appels++;
    if (appels === 1) return route.abort("failed");
    return route.fallback();
  });
  const confirmer = bouton(page,"Confirmer mon choix");
  await confirmer.click();
  await expect(page.getByText("Opération interrompue. Réessayez.")).toBeVisible();
  await expect(bouton(page,"Réessayer le retrait")).toHaveCount(0);
  await confirmer.dblclick();
  await expect(page.getByText(/Dossier n° 2 retenu/)).toBeVisible();
  await expect(page.getByText(/Visites futures annulées.* · 1/)).toBeVisible();
  await expect(bouton(page,"Réserver")).toHaveCount(0);
  await expect(confirmer).toHaveCount(0);
  expect(appels).toBe(2);
  await bouton(page,"Réessayer le retrait").click();
  await expect(page.getByText("Retraits confirmés sans doublon · 2")).toBeVisible();
  await expect(page.getByText(/ancien bail laisse cette annonce en attente/)).toBeVisible();
  await expect(page.getByText("Annonce clôturée")).toHaveCount(0);
  await bouton(page,"Simuler la réception du bail signé").click();
  await expect(page.getByRole("heading",{ name:"Annonce clôturée" })).toBeVisible();
  await verifierLargeur(page);
  await page.reload();
  await expect(bouton(page,"Voir l’annonce")).toBeVisible();
  await expect(page.getByText(/Dossier n° 2 retenu|Annonce clôturée/)).toHaveCount(0);
}

// Comme l’essai de phase 1, ouvrirEssai lance le build de la suite
// intégrale sur un port local distinct, sans accès ni trafic extérieur.
if (process.env.E2E_USE_BUILD === "1") {
  for (const largeur of [390,1280]) {
    test.describe("03-20 · " + largeur + " px", () => {
      test.use({ viewport:{ width:largeur,height:844 }, isMobile:largeur === 390, hasTouch:largeur === 390 });
      test("de la vacance au bon bail, choix humain et reprise", async ({ page }) => {
        await annonce(page);
        await visiter(page);
        await comparer(page,largeur === 1280);
        await conclure(page);
      });
    });
  }
}
