import { defineConfig } from "@playwright/test";
import path from "node:path";

const adresseBanc = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const origineBanc = new URL(adresseBanc);
const bancLocal = origineBanc.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origineBanc.hostname);
export const prechargerBanFictive = `--require=${JSON.stringify(path.resolve(__dirname, "local/ban-fictive.cjs"))}`;

// Suite E2E mobile : tout tourne au gabarit téléphone (390×844, tactile).
// Le serveur visé est le dev local (npm run dev) ; les comptes sont ceux du
// seed de démo (app/supabase/seed.sql).
export default defineConfig({
  testDir: ".",
  // Les captures de référence sont révisées après les changements de design ;
  // la CI teste les parcours et l'audit mobile sur sa base isolée.
  // La recette de production (recette-production/) a sa propre configuration,
  // ses comptes réels et sa cible : elle ne tourne jamais dans cette suite.
  testIgnore: [
    /recette-production\//,
    ...(process.env.E2E_INVITATION_ISOLEE === "0" ? [/^.*\/invitation-artisan\.spec\.ts$/] : []),
    // Ces trois parcours exigent un fournisseur fictif, lancé dans la passe dédiée.
    /lot2-(?:pilote|artisan|invitations)\.spec\.ts/,
    /premiere-location-continue\.spec\.ts/,
    /(?:inscription-premier-bien|envoi-groupe-quittances)\.courriels\.spec\.ts/,
    ...(process.env.E2E_CI === "1" ? [/visuel\.spec\.ts/] : []),
  ],
  outputDir: "./.results",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 2,
  retries: 1,
  // Dans GitHub Actions, les échecs sont aussi annotés sur le job (lisibles par l'API, sans télécharger l'artefact).
  reporter: process.env.E2E_CI ? [["list"], ["github"]] : [["list"]],
  use: {
    // Environnements à Chromium pré-installé (Claude Code web) : pointer
    // PLAYWRIGHT_CHROMIUM sur le binaire ; sur un poste normal, laisser vide.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM }
      : {},
    // LA SUITE VISE LE SERVEUR DE DÉV — ET IL PEUT MENTIR. Le 12/09, toutes
    // les fiches de lot y renvoyaient 404 sans que la page ne s'exécute
    // (sonde posée dedans : aucun log), alors que la MÊME base et le MÊME code
    // les servaient en 200 sous `next start`. Neuf tests au rouge pour un
    // défaut de résolution de routes de Turbopack, pas du produit.
    // Avant de conclure qu'un écran est cassé : rejouer contre la production —
    //   npm run build && npx next start -p 3002
    //   E2E_BASE_URL=http://localhost:3002 npm run test:e2e
    baseURL: adresseBanc,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "mobile",
      testMatch: /.*\.spec\.ts/,
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: process.env.E2E_USE_BUILD === "1" ? "npm run start -- -p 3100" : "npm run dev",
    url: new URL("/connexion", adresseBanc).toString(),
    ...(bancLocal ? {
      env: { NODE_OPTIONS: [process.env.NODE_OPTIONS, prechargerBanFictive].filter(Boolean).join(" ") },
    } : {}),
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
