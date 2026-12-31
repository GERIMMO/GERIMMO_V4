import { existsSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { expect, it } from "vitest";

const chrome = [process.env.GERIMMO_CHROME, process.env.PLAYWRIGHT_CHROMIUM, chromium.executablePath()]
  .find((chemin): chemin is string => Boolean(chemin && existsSync(chemin)));

it("coupe les animations et transitions de la charte quand le mouvement est réduit", async () => {
  const navigateur = await chromium.launch({ executablePath: chrome });
  try {
    const page = await navigateur.newPage({ reducedMotion: "reduce" });
    await page.setContent(`
      <body class="theme-thira">
        <button class="btn-or">Continuer</button>
        <div class="squelette" role="status" aria-label="Chargement"></div>
      </body>
    `);
    await page.addStyleTag({ content: readFileSync("src/app/jetons.css", "utf8") });
    await page.addStyleTag({ content: readFileSync("src/app/globals.css", "utf8") });
    await page.addStyleTag({ content: readFileSync("src/app/composants.css", "utf8") });
    const bouton = page.getByRole("button");
    const squelette = page.getByRole("status");
    const durees = () => bouton.evaluate(element => getComputedStyle(element).transitionDuration.split(", "));
    expect(new Set(await durees())).toEqual(new Set(["0s"]));
    expect(await squelette.evaluate(element => getComputedStyle(element).animationName)).toBe("none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(new Set(await durees())).toEqual(new Set(["0.12s"]));
    expect(await squelette.evaluate(element => getComputedStyle(element).animationDuration)).toBe("0.24s");
  } finally {
    await navigateur.close();
  }
});
