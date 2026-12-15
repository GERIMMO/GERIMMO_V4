// Rendu HTML → PDF (sprint « Documents-0 »).
//
// Un seul navigateur Chromium, réutilisé entre les générations (démarrage
// ~1 s, rendu ~150 ms ensuite) :
//  - en local : le Chrome installé (GERIMMO_CHROME pour surcharger) ;
//  - sur Vercel : le Chromium serverless de @sparticuz/chromium.
// Le pied (Réf · Modèle · Empreinte · pagination · marque) est répété sur
// chaque page par le moteur d'impression — comme sur les épreuves.

import fs from "node:fs";
import type { Browser } from "puppeteer-core";
import type { DocumentAssemble } from "./gabarit";
import { refusDocumentIncomplet } from "./completude";

const CHEMINS_CHROME_LOCAL = [
  process.env.GERIMMO_CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter((c): c is string => Boolean(c));

// En développement les routes et les actions peuvent recharger ce module séparément.
const moteur = globalThis as typeof globalThis & { gerimmoMoteurPdf?: Promise<Browser> };

function obtenirNavigateur(): Promise<Browser> {
  if (!moteur.gerimmoMoteurPdf) {
    const lancement = lancerNavigateur();
    moteur.gerimmoMoteurPdf = lancement;
    const oublier = () => {
      if (moteur.gerimmoMoteurPdf === lancement) delete moteur.gerimmoMoteurPdf;
    };
    lancement.then(b => b.once("disconnected", oublier), oublier);
  }
  return moteur.gerimmoMoteurPdf;
}

/** Anticiper le démarrage coûteux sur le serveur local, sans fabriquer ni stocker de courrier. */
export function preparerMoteurPdfLocal() {
  if (process.env.NODE_ENV === "development" && !process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
    void obtenirNavigateur().catch(() => undefined);
  }
}

async function lancerNavigateur(): Promise<Browser> {
  const puppeteer = await import("puppeteer-core");
  // Environnement serverless (Vercel / AWS) : Chromium embarqué
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const chromium = (await import("@sparticuz/chromium")).default;
    return puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
    });
  }
  const chemin = CHEMINS_CHROME_LOCAL.find((c) => fs.existsSync(c));
  if (!chemin) {
    throw new Error(
      "Chrome introuvable pour le rendu PDF : installez Google Chrome ou renseignez GERIMMO_CHROME."
    );
  }
  return puppeteer.launch({
    executablePath: chemin,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
  });
}

export async function rendrePdf(doc: DocumentAssemble): Promise<Uint8Array> {
  const refus = refusDocumentIncomplet(doc);
  if (refus) throw new Error(`Rendu PDF refusé : ${refus.manquants.join(" · ")}`);
  const navigateur = await obtenirNavigateur();
  const page = await navigateur.newPage();
  try {
    await page.setContent(doc.html, { waitUntil: "load" });
    // Les polices base64 sont décodées de façon asynchrone
    await page.evaluate(() => (document as Document & { fonts: FontFaceSet }).fonts.ready);
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: doc.piedHtml,
      // Le gabarit réserve 44 pt en haut de CHAQUE page via @page ;
      // un padding du corps seul ne protégeait que la première feuille.
      // Le bas est réservé au pied.
      margin: { top: "0", bottom: "58px", left: "0", right: "0" },
    });
    return new Uint8Array(pdf);
  } finally {
    await page.close().catch(() => undefined);
  }
}

export async function rendreImageMarketing(html: string): Promise<Uint8Array> {
  const navigateur = await obtenirNavigateur();
  const page = await navigateur.newPage();
  try {
    await page.setViewport({ width: 1080, height: 1350, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: "load", timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    return await page.screenshot({ type: "jpeg", quality: 87 });
  } finally {
    await page.close().catch(() => undefined);
  }
}

// En développement : copie de travail sur disque pour vérifier le rendu à
// l'œil sans passer par le Storage (GERIMMO_DEBUG_PDF_DIR=chemin).
export function copieDeTravail(nom: string, octets: Uint8Array): void {
  const dossier = process.env.GERIMMO_DEBUG_PDF_DIR;
  if (!dossier || process.env.NODE_ENV === "production") return;
  try {
    fs.mkdirSync(dossier, { recursive: true });
    fs.writeFileSync(`${dossier}/${nom}`, octets);
  } catch {
    // outil de confort uniquement
  }
}
