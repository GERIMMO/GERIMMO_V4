/**
 * L'application s'installe sur le téléphone (audit « concurrent hostile » du 01/12/2026) : le manifeste déclare ce
 * qu'exigent les navigateurs pour proposer l'installation (nom, adresse de départ, affichage autonome, icônes de 192 et
 * 512 pixels), et ses icônes existent bien à ces tailles.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

function taillePng(chemin: string): [number, number] {
  const octets = readFileSync(join(process.cwd(), "public", chemin));
  return [octets.readUInt32BE(16), octets.readUInt32BE(20)];
}

describe("manifeste de l'application", () => {
  const m = manifest();
  it("déclare ce qu'il faut pour proposer l'installation", () => {
    expect(m.name).toBeTruthy();
    expect(m.short_name).toBe("Gerimmo");
    expect(m.start_url).toBe("/espaces");
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("fr");
  });
  it("ses icônes existent, aux tailles annoncées", () => {
    const icones = m.icons ?? [];
    expect(icones.map((i) => i.sizes)).toEqual(["192x192", "512x512"]);
    for (const icone of icones) {
      const [l, h] = (icone.sizes ?? "").split("x").map(Number);
      expect(taillePng(icone.src)).toEqual([l, h]);
    }
  });
  // Constaté en production le 02/12/2026 : /manifest.webmanifest répondait 307 vers /connexion, faute d'être déclaré
  // public dans le proxy. Le navigateur ne pouvait pas lire le manifeste.
  it("est public dans le proxy, comme robots.txt et le plan du site", () => {
    const proxy = readFileSync(join(process.cwd(), "src/proxy.ts"), "utf8");
    const liste = proxy.slice(proxy.indexOf("const PUBLIC_PATHS"), proxy.indexOf("const REDIRECT_SI_CONNECTE"));
    expect([...liste.matchAll(/"(\/[^"]*)"/g)].map((m) => m[1])).toContain("/manifest.webmanifest");
  });
});
