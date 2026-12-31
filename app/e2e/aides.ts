import { expect, type Page } from "@playwright/test";

// La synthèse d'alertes s'ouvre à la première page de chaque session (le
// storageState ne porte pas le sessionStorage) et recouvrirait les gestes
// des specs : on la marque « déjà vue » — son propre mécanisme.
export async function sansSyntheseAlertes(page: Page) {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("gerimmo-synthese-alertes-vue", "1");
    } catch {}
  });
}

/** Entrer directement dans le parcours demandé : /espaces peut rediriger
 * encore après son arrivée dans l'URL, il ne faut pas l'interrompre par goto. */
export async function connecterVers(page: Page, email: string, motDePasse: string, destination: string) {
  await page.goto(`/connexion?suite=${encodeURIComponent(destination)}`);
  await page.locator("#email").fill(email);
  await page.locator("#mot-de-passe").fill(motDePasse);
  // La page de connexion efface ce marqueur à son montage.
  await page.evaluate(() => sessionStorage.setItem("gerimmo-synthese-alertes-vue", "1"));
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  const cible = new URL(destination, page.url());
  await page.waitForURL(url => (url.pathname === cible.pathname && url.search === cible.search)
    || (destination === "/espaces" && /^\/(agence|espace|locataire|proprietaire)\/[0-9a-f-]+(?:\/|$)/.test(url.pathname)), { timeout: 25000 });
}

// Entre dans un espace depuis /espaces : avec une seule adhésion, l'app
// redirige d'elle-même ; sinon on clique le premier lien VISIBLE de l'espace.
// Décision D27 : le propriétaire direct entre par « espace » (/espace/<id>), les
// agences et leurs agents par « agence » (/agence/<id>).
export async function entrerDansEspace(page: Page, prefixe: "agence" | "espace" | "locataire" | "proprietaire") {
  await page.goto("/espaces");
  const motif = new RegExp(`/${prefixe}/([0-9a-f-]+)`);
  try {
    await page.waitForURL(motif, { timeout: 6_000 });
  } catch {
    await page
      .locator(`main a[href*="/${prefixe}/"]:visible, a[href*="/${prefixe}/"]:visible`)
      .first()
      .click();
    await page.waitForURL(motif, { timeout: 20_000 });
  }
  return page.url().match(motif)![1];
}

export async function debordementHorizontal(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/** La liste propriétaire sélectionne d’abord le bâtiment, puis son logement. */
export async function lienLotProprietaire(page: Page, lot: string | RegExp = /Appartement T2/) {
  const biens = page.getByRole("navigation", { name: "Vos biens", exact: true });
  await expect(biens.getByRole("link").first()).toBeVisible();
  // Au-delà de huit biens, la suite s'ouvre d'un clic, comme pour le propriétaire.
  const suite = biens.getByRole("button", { name: /^Voir (?:l’autre bien|les \d+ autres biens)$/ });
  if (await suite.isVisible()) await suite.click();
  await biens.getByRole("link", { name: /Résidence des Lilas/ }).click();
  // Le tableau des lots de l'immeuble (maquette du 30/12/2026) : choisir un lot ouvre son détail, qui mène à sa fiche.
  const choix = page.getByRole("table").locator("button[data-lot]");
  await (typeof lot === "string" ? choix.and(page.locator(`[data-lot="${lot}"]`)) : choix.filter({ hasText: lot })).first().click();
  return page.locator("#fiche-bien").getByRole("link", { name: "Fiche du logement", exact: true });
}

const CHAMP_RECHERCHE = "Nom, ville, e-mail, SIRET ou référence";

/** Ouvre la fenêtre de recherche de la console depuis le point du matin et rend son champ. */
export async function ouvrirRecherche(page: Page) {
  await page.goto("/admin/brief");
  // Au téléphone (une seule barre, 25/09), la recherche vit dans le menu.
  // Sur la construction de production, un clic parti avant l'hydratation est
  // rejoué par React une fois la page vivante : le menu peut se refermer juste
  // après s'être ouvert. On rejoue donc toute la séquence — ouvrir le menu si
  // besoin, puis « Rechercher » — jusqu'à ce que le champ soit réellement là.
  // Le bouton du menu change de nom une fois ouvert (« Fermer le menu ») : on
  // le vise par ce qu'il commande.
  const menu = page.locator('button[aria-controls="menu-supervision"]');
  const champ = page.getByLabel(CHAMP_RECHERCHE);
  await expect(async () => {
    if ((await menu.isVisible()) && (await menu.getAttribute("aria-expanded")) !== "true") await menu.click();
    // Deux boutons portent ce nom (barre haute masquée au téléphone, entrée du menu) : le visible.
    await page.locator("button:visible", { hasText: /Rechercher/ }).first().click({ timeout: 1_000 });
    await expect(champ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  return champ;
}

/** Attend le rendu final sans neutraliser les animations ni les règles axe. */
export async function attendreRenduStable(page: Page) {
  await page.evaluate(async () => {
    let garde: ReturnType<typeof setTimeout> | undefined;
    const rendu = async () => {
      await document.fonts.ready;
      for (;;) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        // Les indicateurs continus (pouls, chargement) ne terminent jamais.
        const finies = document.getAnimations().filter((animation) =>
          animation.playState !== "finished" &&
          Number.isFinite(animation.effect?.getComputedTiming().endTime),
        );
        if (!finies.length) return;
        // Après un changement de viewport, Chromium peut garder une ancienne
        // promesse finished en attente alors que playState vaut déjà finished.
        // Relire l’état à chaque frame conserve le contrôle des animations et la limite de 5 s.
      }
    };
    try {
      await Promise.race([
        rendu(),
        new Promise<never>((_, reject) => {
          garde = setTimeout(() => reject(new Error("Rendu non stabilisé avant l’audit axe (5 s) : " + JSON.stringify({
            polices: document.fonts.status,
            animations: document.getAnimations().map(animation => ({
              etat: animation.playState,
              attente: animation.pending,
              nom: animation instanceof CSSAnimation ? animation.animationName : null,
              temps: animation.currentTime,
              fin: animation.effect?.getComputedTiming().endTime,
            })),
          }))), 5_000);
        }),
      ]);
    } finally {
      clearTimeout(garde);
    }
  });
}

/** Le suivi de réception reste accessible dans le détail natif de l'accueil UX. */
export async function ouvrirSuiviLoyers(page: Page) {
  const detail = page.locator("details").filter({ has: page.locator("#suivi-prioritaire") });
  await expect(detail.locator(":scope > summary")).toBeVisible();
  if (await detail.getAttribute("open") === null) await detail.locator(":scope > summary").click();
  await expect(page.locator("#suivi-prioritaire")).toBeVisible();
}
