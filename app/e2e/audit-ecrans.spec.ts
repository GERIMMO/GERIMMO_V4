import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { adresseEssai, ouvrirEssai } from "./local/essai-guide";

// Audit visuel mobile : parcourt la matrice d'écrans par persona, capture
// chaque page à 390×844 et mesure le débordement horizontal (le symptôme
// le plus objectif d'un écran cassé sur téléphone). Produit un rapport JSON
// et des captures ; un écran en erreur, en 404 ou qui déborde fait échouer le run.
type Ecran = { path: string; persona: string; label: string };

const MATRICE: Ecran[] = JSON.parse(
  fs.readFileSync(path.join(__dirname, "matrice-ecrans.json"), "utf8"),
);

const SORTIE = process.env.E2E_AUDIT_DIR ?? path.join(__dirname, ".audit");

const PERSONAS = ["public", "agent", "admin", "locataire", "proprietaire", "superadmin", "artisan"] as const;

for (const persona of PERSONAS) {
  const ecrans = MATRICE.filter((e) => e.persona === persona);
  if (!ecrans.length) continue;

  test(`audit ${persona} (${ecrans.length} écrans)`, async ({ browser }) => {
    test.setTimeout(30_000 + ecrans.length * 25_000);
    const dossier = path.join(SORTIE, persona);
    fs.mkdirSync(dossier, { recursive: true });
    const storageState =
      persona === "public" ? undefined : path.join(__dirname, ".auth", `${persona}.json`);
    const largeur = Number(process.env.E2E_AUDIT_WIDTH ?? 390);
    const context = await browser.newContext({ storageState, viewport: { width: largeur, height: largeur > 800 ? 1000 : 844 }, isMobile: largeur < 800, hasTouch: largeur < 800 });
    const rapport: Array<Record<string, unknown>> = [];

    for (const ecran of ecrans) {
      const page = await context.newPage();
      const erreursConsole: string[] = [];
      const erreursPage: string[] = [];
      page.on("pageerror", (e) => erreursPage.push(e.message.slice(0, 300)));
      page.on("console", (m) => {
        // Le document d'une quittance s'affiche dans un cadre isolé SANS
        // scripts (27/09) : ce que l'outillage du navigateur tente d'y injecter
        // est refusé, et Chrome le dit. C'est la protection voulue, pas une panne.
        // Le banc sert les photos signées en http://127.0.0.1 (émulateur Supabase) ; la politique
        // de sécurité n'admet les images qu'en https, comme l'adresse Supabase de production.
        const imageDuBanc = /^(Refused to load|Loading) the image 'http:\/\/127\.0\.0\.1:/.test(m.text());
        if (m.type() === "error" && !m.text().startsWith("Blocked script execution in 'about:srcdoc'") && !imageDuBanc) {
          erreursConsole.push(m.text().slice(0, 300));
        }
      });
      const slug = ecran.path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "racine";
      try {
        // Tester le véritable écran de recette avec les mêmes contrôles que les autres.
        const reponse = ecran.path === adresseEssai
          ? await ouvrirEssai(page)
          : await page.goto(ecran.path, { waitUntil: "load", timeout: 20_000 });
        await page.locator("h1").first().waitFor({ state: "visible", timeout: 15_000 });
        await page.waitForTimeout(350);
        // Le rappel d'arrivée est testé dans son propre parcours. Pour juger
        // chaque page et ses boutons, fermer son panneau au-dessus du contenu.
        const fermerRappel = page.locator('.fixed.z-50 button[aria-label="Fermer"]').first();
        if (await fermerRappel.isVisible().catch(() => false)) {
          await fermerRappel.click();
        }
        const mesurer = () => page.evaluate(() => {
          const doc = document.documentElement;
          const larges: string[] = [];
          for (const el of Array.from(document.querySelectorAll("body *"))) {
            const r = el.getBoundingClientRect();
            if (r.width > window.innerWidth + 2 || r.right > window.innerWidth + 8) {
              const e = el as HTMLElement;
              larges.push(
                `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.split(" ").slice(0, 3).join(".") : ""} (${Math.round(r.width)}px)`,
              );
              if (larges.length >= 5) break;
            }
          }
          const h1 = document.querySelector("h1")?.textContent?.trim() ?? null;
          const photos = Array.from(document.querySelectorAll<HTMLElement>("body *")).filter((el) => {
            const r = el.getBoundingClientRect();
            if (r.width < 20 || r.height < 20) return false;
            if (el instanceof HTMLImageElement) return el.complete && el.naturalWidth > 0;
            return /url\([^)]*illustrations\//.test(getComputedStyle(el).backgroundImage);
          }).length;
          const commandes = Array.from(document.querySelectorAll<HTMLElement>("button, summary, [role='button']"))
            .filter((el) => {
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              return r.width > 0 && r.height > 0 && style.display !== "none" && style.visibility !== "hidden";
            });
          return {
            overflowPx: Math.max(0, doc.scrollWidth - window.innerWidth),
            hauteurPx: doc.scrollHeight,
            photos,
            boutonsVisibles: commandes.length,
            boutonsSansNom: commandes.filter((el) =>
              !(el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").trim()
            ).length,
            larges,
            titre: document.title,
            h1,
            // Un 404 App Router répond 200 : on le détecte au contenu
            soft404: h1 === "404" || h1 === "Cette page est introuvable" || document.body.innerText.includes("could not be found"),
          };
        });
        const mesure = await mesurer();
        const cheminFinal = new URL(page.url()).pathname;
        // Un titre « Connexion » n'est pas la preuve que le dossier demandé fonctionne.
        const sessionPerdue = persona !== "public" && /^\/(connexion|securite\/verification)(\/|$)/.test(cheminFinal);
        const autreEspace =
          (persona === "proprietaire" && /^\/(admin|agence|artisan|locataire)(\/|$)/.test(cheminFinal)) ||
          (persona === "locataire" && /^\/(admin|agence|espace|artisan)(\/|$)/.test(cheminFinal)) ||
          (persona === "artisan" && /^\/(admin|agence|espace|locataire)(\/|$)/.test(cheminFinal)) ||
          (persona === "superadmin" && ecran.path.startsWith("/admin") && /^\/(agence|espace|artisan|locataire)(\/|$)/.test(cheminFinal));
        await page.screenshot({ path: path.join(dossier, `${slug}.png`), fullPage: true, animations: "disabled" });
        rapport.push({
          ...ecran,
          statut: reponse?.status() ?? 0,
          cheminFinal,
          sessionPerdue,
          autreEspace,
          redirection: cheminFinal !== new URL(ecran.path, page.url()).pathname,
          ...mesure,
          erreursConsole: erreursConsole.slice(0, 5),
          erreursPage: erreursPage.slice(0, 5),
        });
        // Une fiche à onglets ne se réduit pas à son résumé : contrôler chaque rubrique.
        const onglets = page.locator('[data-onglets-dossier] > [role="tablist"] > [role="tab"]');
        for (let index = 0; index < await onglets.count(); index++) {
          const onglet = onglets.nth(index);
          if (await onglet.getAttribute("aria-selected") === "true") continue;
          const titre = await onglet.innerText();
          await onglet.click();
          const panneau = await onglet.getAttribute("aria-controls");
          await page.locator(`[id="${panneau}"]`).waitFor({ state:"visible" });
          const sousMesure = await mesurer();
          await page.screenshot({ path:path.join(dossier, `${slug}--rubrique-${index}.png`), fullPage:true, animations:"disabled" });
          rapport.push({ ...ecran, path:`${ecran.path}#${panneau}`, label:`${ecran.label} — ${titre}`,
            statut:reponse?.status() ?? 0, ...sousMesure, erreursConsole:erreursConsole.slice(0,5), erreursPage:erreursPage.slice(0,5) });
        }
      } catch (err) {
        rapport.push({ ...ecran, statut: "erreur", erreur: String(err).slice(0, 300) });
      }
      await page.close();
    }
    await context.close();
    fs.writeFileSync(
      path.join(SORTIE, `rapport-${persona}.json`),
      JSON.stringify(rapport, null, 2),
    );
    console.log(
      `Audit ${persona} : ${rapport.length} écrans, ${rapport.filter((r) => r.redirection).length} redirections, ` +
      `${rapport.reduce((n, r) => n + Number(r.boutonsVisibles ?? 0), 0)} commandes visibles, ` +
      `${rapport.reduce((n, r) => n + Number(r.boutonsSansNom ?? 0), 0)} sans nom`,
    );
    const casses = rapport.filter((r) =>
      r.statut === "erreur" ||
      (typeof r.statut === "number" && r.statut >= 400) ||
      r.soft404 === true ||
      r.sessionPerdue === true || r.autreEspace === true ||
      !r.h1 ||
      (Array.isArray(r.erreursPage) && r.erreursPage.length > 0) ||
      (Array.isArray(r.erreursConsole) && r.erreursConsole.length > 0) ||
      (typeof r.boutonsSansNom === "number" && r.boutonsSansNom > 0) ||
      (typeof r.overflowPx === "number" && r.overflowPx > 2)
      // Plus d'exigence de photo par écran (24/09) : le porteur a retiré le
      // bandeau photo des espaces, « en trop ». Le compte reste au rapport.
    ).map((r) => ({ path: r.path, cheminFinal: r.cheminFinal, sessionPerdue: r.sessionPerdue, autreEspace: r.autreEspace, statut: r.statut, h1: r.h1, boutonsSansNom: r.boutonsSansNom, soft404: r.soft404, overflowPx: r.overflowPx, photos: r.photos, erreur: r.erreur, erreursPage: r.erreursPage, erreursConsole: r.erreursConsole }));
    expect(casses, `Écrans ${persona} cassés ou débordants`).toEqual([]);
  });
}
