import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";
import { rolldown } from "rolldown";
import type { Page } from "@playwright/test";

// Même charte et composants que l'application. Aucun serveur ni route ouverte.
export async function ecranDomaine(domaine: string, entree: string, chemin?: string) {
  const fichier = resolve("src/app/globals.css");
  const source = readFileSync(fichier, "utf8").replace('@import "tailwindcss";',
    `@import "tailwindcss" source(none);\n@source "../domaines/${domaine}";\n@source "../components/ui";\n@source "../components/champ-fichier.tsx";\n@source "../socle";`);
  const { css: styles } = await postcss([tailwind()]).process(source, { from: fichier });
  const css = `${styles}\n${readFileSync(resolve("src/app/jetons.css"), "utf8")}`;
  const paquet = await rolldown({
    input: resolve(__dirname, "../domaines", domaine, entree),
    platform: "browser",
    resolve: { alias: { "@": resolve("src") } },
    transform: { jsx: "react-jsx", define: { "process.env.NODE_ENV": JSON.stringify("development") } },
  });
  try {
    const { output } = await paquet.generate({ format: "iife" });
    return async (page: Page) => {
      // Avec un chemin d’espace, servir le même écran sur une véritable
      // actualisation du navigateur. Les requêtes externes restent interdites.
      if (chemin) {
        const url = "http://127.0.0.1" + chemin;
        await page.route("**/*",route => {
          switch (route.request().url()) {
            case url: return route.fulfill({ contentType: "text/html; charset=utf-8",
              body: '<html lang="fr"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/banc.css"></head><body><main></main><script src="/banc.js"></script></body></html>' });
            case "http://127.0.0.1/banc.css": return route.fulfill({ contentType: "text/css", body: css });
            case "http://127.0.0.1/banc.js": return route.fulfill({ contentType: "text/javascript; charset=utf-8", body: output[0].code });
            default: return route.abort();
          }
        });
        await page.goto(url);
        return;
      }
      const adresse = "http://127.0.0.1/espace/banc-fictif/loyers";
      await page.route("**/*", (route) => route.request().url() === adresse
        ? route.fulfill({ contentType: "text/html", body: "<html></html>" }) : route.abort());
      await page.goto(adresse);
      await page.setContent('<html lang="fr" style="--font-interface:system-ui;--font-titres:system-ui"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main></main></body></html>');
      await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: output[0].code });
    };
  } finally {
    await paquet.close();
  }
}
