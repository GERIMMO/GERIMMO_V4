import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";
import { rolldown } from "rolldown";
import type { Page } from "@playwright/test";

// Même charte et composants que l'application. Aucun serveur ni route ouverte.
export async function ecranDomaine(domaine: string, entree: string) {
  const fichier = resolve("src/app/globals.css");
  const source = readFileSync(fichier, "utf8").replace('@import "tailwindcss";',
    `@import "tailwindcss" source(none);\n@source "../domaines/${domaine}";\n@source "../components/ui";\n@source "../socle";`);
  const { css } = await postcss([tailwind()]).process(source, { from: fichier });
  const paquet = await rolldown({
    input: resolve(__dirname, "../domaines", domaine, entree),
    platform: "browser",
    resolve: { alias: { "@": resolve("src") } },
    transform: { jsx: "react-jsx", define: { "process.env.NODE_ENV": JSON.stringify("development") } },
  });
  try {
    const { output } = await paquet.generate({ format: "iife" });
    return async (page: Page) => {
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
