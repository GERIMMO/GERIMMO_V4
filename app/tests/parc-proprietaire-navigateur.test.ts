import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { rolldown } from "rolldown";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

const racine = resolve(__dirname, "..");
const chrome = [process.env.GERIMMO_CHROME, process.env.PLAYWRIGHT_CHROMIUM, chromium.executablePath()].find((p): p is string => Boolean(p && existsSync(p)));
describe.skipIf(!chrome)("Biens et locations : l'immeuble, ses lots et le lot choisi sur une seule page", () => {
  let navigateur: Browser, contexte: BrowserContext, page: Page, script: string;
  let erreurs: string[];
  const css = ["src/components/liste-fiche.module.css", "src/app/agence/[orgId]/parc/parc-proprietaire.module.css"].map(f => readFileSync(resolve(racine, f), "utf8")).join("\n");
  beforeAll(async () => {
    const paquet = await rolldown({ input: resolve(racine, "tests/fixtures/navigateur/banc-parc-proprietaire.tsx"), platform: "browser",
      plugins: [{ name: "liens-sans-serveur", resolveId(id) {
        if (id === "next/link") return "\0lien";
        if (id.endsWith("/ui/indicateur-lien")) return "\0indicateur";
        if (id.endsWith(".module.css")) return "\0css";
      }, load(id) {
        if (id === "\0lien") return 'import {createElement} from "react"; export default function Link(props){return createElement("a",props)}';
        if (id === "\0indicateur") return "export const IndicateurLien = () => null";
        if (id === "\0css") return 'export default new Proxy({},{get:(_,cle)=>cle})';
      } }], resolve: { alias: { "@": resolve(racine, "src") } },
      transform: { jsx: "react-jsx", define: { "process.env.NODE_ENV": JSON.stringify("development") } }, logLevel: "silent" });
    try { script = (await paquet.generate({ format: "iife" })).output[0].code; } finally { await paquet.close(); }
    navigateur = await chromium.launch({ executablePath: chrome });
  }, 120000);
  afterAll(async () => { await navigateur?.close(); });
  beforeEach(async () => {
    contexte = await navigateur.newContext({ locale: "fr-FR", viewport: { width: 390, height: 844 } });
    page = await contexte.newPage(); page.setDefaultTimeout(3000);
    erreurs = []; page.on("pageerror", erreur => erreurs.push(erreur.message));
    await page.route("http://localhost/**", route => route.fulfill(new URL(route.request().url()).pathname === "/banc.js"
      ? { contentType: "text/javascript; charset=utf-8", body: script }
      : { contentType: "text/html; charset=utf-8", body: `<!doctype html><html lang="fr"><head><title>Parc fictif</title><style>*{box-sizing:border-box}body{margin:0;font:16px system-ui;color:#172d43;--trait:#dce3e9;--texte-secondaire:#536272;--encre:#172d43;--surface:white;--marque:#1c3b57;--or-filet:#e8dcc3;--or-clair:#fcf8f0}main{max-width:1200px;margin:auto;padding:16px}a{color:inherit;text-decoration:none}h1,h2,p,ul,dl,dd{margin:0}ul{padding:0;list-style:none}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}${css}</style></head><body><div id="racine"></div><script src="/banc.js"></script></body></html>` }));
    await page.goto("http://localhost/espace/fictif/parc");
    await page.getByRole("heading", { name: "Biens et locations" }).waitFor();
  });
  afterEach(async () => { await contexte?.close(); expect(erreurs).toEqual([]); });
  for (const largeur of [390, 1440]) it(`ouvre sur le lot qui demande quelque chose, puis suit le lot choisi à ${largeur}px`, async () => {
    await page.setViewportSize({ width: largeur, height: 900 });
    const fiche = page.locator("#fiche-bien"), lots = page.getByRole("table").locator("button[data-lot]");
    expect(await lots.allTextContents()).toEqual(["Duplex familial", "Appartement partagé", "Studio cour"]);
    await fiche.getByRole("heading", { name: "Appartement partagé", exact: true }).waitFor();
    expect(await fiche.getByText("2 sur 3", { exact: true }).count()).toBe(1);
    // Au clavier : le nom du lot est un vrai bouton, et la fiche nomme le locataire et ses gestes.
    await lots.first().focus();
    await page.keyboard.press("Enter");
    await fiche.getByRole("heading", { name: "Duplex familial", exact: true }).waitFor();
    expect(await lots.first().getAttribute("aria-pressed")).toBe("true");
    expect(await fiche.getByRole("link", { name: "Écrire à Camille Martin" }).getAttribute("href")).toBe("/espace/fictif/messages?personne=personne-b1");
    expect(await fiche.getByRole("link", { name: "Fiche du logement" }).getAttribute("href")).toBe("/espace/fictif/parc/residence/lots/duplex");
    // La fiche se place sous le tableau au téléphone : on y est mené. À côté, le focus ne bouge pas.
    await page.waitForFunction(attendu => document.activeElement?.id === "fiche-bien" === attendu, largeur === 390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
  it("les filtres comptent et trient ; un lot libre dit ce qui manque et mène au bail", async () => {
    await page.getByRole("button", { name: "Libres, 1", exact: true }).click();
    const lots = page.getByRole("table").locator("button[data-lot]");
    expect(await lots.allTextContents()).toEqual(["Studio cour"]);
    const fiche = page.locator("#fiche-bien");
    // Sans autre clic : la fiche suit la liste filtrée, elle ne reste pas sur un lot loué que la liste ne montre plus.
    await fiche.getByRole("heading", { name: "Studio cour", exact: true }).waitFor();
    expect(await lots.first().getAttribute("aria-pressed")).toBe("true");
    expect(await fiche.getByRole("link", { name: "À compléter : Diagnostics" }).getAttribute("href")).toBe("/espace/fictif/parc/residence/lots/studio#diagnostics");
    expect(await fiche.getByRole("link", { name: "Créer une location" }).getAttribute("href")).toBe("/espace/fictif/parc/residence/lots/studio#contrats-lot");
    expect(await fiche.getByRole("link", { name: "Voir le bail" }).count()).toBe(0);
  });
  it("recherche un bien, un lot ou un locataire sans accents, et permet de sortir d'une sélection vide", async () => {
    const recherche = page.getByLabel("Rechercher un bien, un lot ou un locataire", { exact: true });
    const liens = page.getByRole("navigation", { name: "Vos biens" }).getByRole("link");
    expect(await liens.count()).toBe(5);
    await recherche.fill("leo petit");
    expect(await liens.count()).toBe(1);
    expect(await page.getByRole("status").textContent()).toBe("1 bien sur 5");
    await recherche.fill("introuvable");
    await page.getByText("Aucun bien ne correspond.").waitFor();
    await page.getByRole("button", { name: "Afficher tous les biens" }).click();
    expect(await recherche.inputValue()).toBe("");
    expect(await liens.count()).toBe(5);
  });
  it("un grand patrimoine montre deux rangées de cartes, le reste à la demande", async () => {
    await page.goto("http://localhost/espace/fictif/parc?grand");
    const liens = page.getByRole("navigation", { name: "Vos biens" }).getByRole("link");
    await liens.first().waitFor();
    expect(await liens.count()).toBe(8);
    await page.getByRole("button", { name: "Voir les 5 autres biens" }).click();
    expect(await liens.count()).toBe(13);
  });
});
