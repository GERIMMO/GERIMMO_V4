import { expect, type Page } from "@playwright/test";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

export const adresseEssai = "/outils/recette-phase-1";

// La recette refuse le serveur ordinaire. Démarrer le même build dans un
// processus séparé, sans hériter des accès du banc ni modifier le garde.
// Le port est attribué par le système et le navigateur reste sur la boucle locale.
export async function ouvrirEssai(page: Page) {
  const ref = "tzvlzfmmsaxyeekoslqm";
  const serveur = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start",
    "-H", "127.0.0.1", "-p", "0"], {
    windowsHide: true,
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
      // Mode optimisé de next start, toujours sur 127.0.0.1.
      NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
      VERCEL: "1", VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "recette",
      VERCEL_GIT_REPO_SLUG: "GERIMMO_V4", VERCEL_GIT_REPO_OWNER: "GERIMMO",
      VERCEL_GIT_COMMIT_REF: "socle-00-audit-recette", VERCEL_URL: "gerimmo-v4-fictif.vercel.app",
      GERIMMO_PREPRODUCTION_VALIDEE: "1", GERIMMO_PREVIEW_PROJECT_REF: ref,
      NEXT_PUBLIC_SUPABASE_URL: "https://" + ref + ".supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fictive",
    },
  });
  const arreter = () => serveur.kill();
  page.once("close", arreter);
  try {
    const origine = await new Promise<string>((resolve, reject) => {
      const delai = setTimeout(() => reject(new Error("Serveur de recette local indisponible")), 15_000);
      const lignes = createInterface({ input: serveur.stdout });
      lignes.on("line", ligne => {
        const adresse = ligne.match(/http:\/\/127\.0\.0\.1:\d+/);
        if (adresse) {
          clearTimeout(delai);
          resolve(adresse[0]);
        }
      });
      serveur.once("error", erreur => {
        clearTimeout(delai);
        reject(erreur);
      });
      serveur.once("exit", () => {
        clearTimeout(delai);
        reject(new Error("Le serveur de recette s’est arrêté avant le démarrage"));
      });
    });
    await page.route("**/*", route => new URL(route.request().url()).origin === origine
      ? route.continue() : route.abort());
    const reponse = await page.goto(origine + adresseEssai, { waitUntil: "load", timeout: 20_000 });
    expect(reponse?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Tester les parcours" })).toBeVisible();
    return reponse;
  } catch (erreur) {
    arreter();
    throw erreur;
  }
}
