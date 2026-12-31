import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { contraste } from "../src/lib/marque-organisation";

const feuilleJetons = "src/app/jetons.css";
// Seule exception, une fois : le texte des conditions est archivé AVEC ses classes et leur empreinte (lib/conditions-versions.ts).
// Changer cette classe ferait refuser l'archivage de la version en vigueur sans qu'un mot ait changé. À reprendre avec la
// prochaine version du texte.
const texteContractuel = "src/app/conditions/page.tsx";

function fichiersInterface(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap(entree => {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) return fichiersInterface(chemin);
    return /\.(css|tsx)$/.test(entree.name) ? [chemin] : [];
  });
}

it("réserve les couleurs littérales et les tailles de texte aux jetons de la charte", () => {
  const couleurs = /#[\da-f]{3,8}(?![\w-])|\b(?:rgb|rgba|hsl|hsla|oklch)\(\s*[-.\d]/i;
  const taille = /\b(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|pt)\b/i;
  const valeursDirectes: string[] = [];

  for (const chemin of fichiersInterface("src")) {
    if (chemin === feuilleJetons) continue;
    const source = readFileSync(chemin, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

    if (chemin.endsWith(".css")) {
      for (const [, propriete, valeur] of source.matchAll(/(?:^|[;{])\s*([\w-]+):\s*([^;{}]+)/gm)) {
        const valeurSansUrls = valeur.replace(/url\([^)]+\)/g, "");
        if (couleurs.test(valeurSansUrls) || (/^font(?:-size)?$/.test(propriete) && taille.test(valeur)) || /!important\b/.test(valeur)) {
          valeursDirectes.push(`${chemin} · ${propriete}: ${valeur}`);
        }
      }
    } else {
      const arbitraires = (chemin === texteContractuel ? source.replace("text-[13px]", "") : source).match(/\btext-\[\s*\d+(?:\.\d+)?(?:px|rem|em|pt)\]|\b(?:bg|text|border|fill|stroke|ring)-\[#[\da-f]{3,8}\]/gi);
      if (arbitraires) valeursDirectes.push(`${chemin} · ${arbitraires.join(", ")}`);
    }
  }

  expect(valeursDirectes).toEqual([]);
});

it("les couleurs de texte du tableau de bord dépassent un contraste de 4,5", () => {
  const source = readFileSync(feuilleJetons, "utf8");
  const palette = new Map(
    [...source.matchAll(/--palette-([\w-]+):\s*(#[\da-f]{6});/gi)].map(([, nom, valeur]) => [nom, valeur]),
  );
  const paires = [
    ["blanc", "nuit"],
    ["encre", "papier"],
    ["texte-doux", "blanc"],
    ["texte-doux", "sauge-clair"],
    ["texte-doux", "creme-dore"],
    ["sauge", "sauge-clair"],
    ["terre", "terre-claire"],
    ["or-texte", "creme-dore"],
  ];
  for (const [texte, fond] of paires) {
    expect(contraste(palette.get(texte)!, palette.get(fond)!), `${texte} sur ${fond}`).toBeGreaterThanOrEqual(4.5);
  }
});
