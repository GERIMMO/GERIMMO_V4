import { existsSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { expect, it } from "vitest";

const chrome = [process.env.GERIMMO_CHROME, process.env.PLAYWRIGHT_CHROMIUM, chromium.executablePath()]
  .find((chemin): chemin is string => Boolean(chemin && existsSync(chemin)));

it("coupe aussi les transitions et animations hors des composants Maison", async () => {
  const navigateur = await chromium.launch({ executablePath: chrome });
  try {
    const page = await navigateur.newPage({ reducedMotion: "reduce" });
    await page.setContent(`
      <button style="transition: opacity 1s; animation: attente 1s infinite">En cours…</button>
      <style>
        @keyframes attente { to { opacity: .5; } }
        button::before { content: "…"; transition: color 1s; }
      </style>
    `);
    await page.addStyleTag({ content: readFileSync("src/app/systeme.css", "utf8") });
    const bouton = page.getByRole("button");
    const mouvement = () => bouton.evaluate(element => ({
      transition: getComputedStyle(element).transitionDuration,
      animation: getComputedStyle(element).animationName,
      pseudo: getComputedStyle(element, "::before").transitionDuration,
    }));
    expect(await mouvement()).toEqual({ transition: "0s", animation: "none", pseudo: "0s" });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(await mouvement()).toEqual({ transition: "1s", animation: "attente", pseudo: "1s" });
  } finally {
    await navigateur.close();
  }
});
