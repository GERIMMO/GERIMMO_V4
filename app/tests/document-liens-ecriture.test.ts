import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

it("les écritures dans document_liens n'utilisent pas upsert avec la lecture implicite du lien", () => {
  const appels = readdirSync("src", { recursive: true, withFileTypes: true })
    .filter((fichier) => fichier.isFile() && /\.tsx?$/.test(fichier.name))
    .map((fichier) => join(fichier.parentPath, fichier.name))
    .filter((chemin) => /\.from\s*\(\s*["']document_liens["']\s*\)\s*\.upsert\s*\(/.test(readFileSync(chemin, "utf8")));
  expect(appels).toEqual([]);
});
