/**
 * En-tête de l'espace locataire — règle validée par le dirigeant le 01/12/2026.
 *
 * Constat : le coin supérieur gauche affichait « Mon espace locataire » dans un cartouche blanc quand l'identité du
 * bailleur manquait, au-dessus de « Espace locataire », déjà écrit juste en dessous. `MarqueOrganisation` affiche le
 * logo personnalisé, sinon le nom fourni, sinon le logo Gerimmo : l'en-tête lui passait toujours un nom, si bien que le
 * logo Gerimmo ne prenait jamais le relais. La règle :
 *  - propriétaire particulier ou SCI → logo Gerimmo ;
 *  - agence avec un logo personnalisé qui s'affiche → logo de l'agence ;
 *  - agence sans logo, ou dont le logo échoue au chargement → logo Gerimmo.
 * « Espace locataire » reste sous le logo ; l'identité du bailleur reste dans « Mon bailleur ». Les autres usages de
 * `MarqueOrganisation` ne changent pas.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { logoEnTeteLocataire, MarqueEnTeteLocataire } from "@/app/locataire/[orgId]/marque-en-tete";

const LOGO = "https://logos.exemple.fr/agence-fictive.png";
const rendu = (p: { agence: boolean; logoUrl?: string | null; nomAgence?: string | null }) =>
  renderToStaticMarkup(createElement(MarqueEnTeteLocataire, p));

describe("logo de l'en-tête locataire", () => {
  it("propriétaire particulier ou SCI : logo Gerimmo, même si un logo est enregistré ; jamais un nom en texte", () => {
    for (const logoUrl of [null, LOGO]) {
      const html = rendu({ agence: false, logoUrl, nomAgence: "SCI des Tilleuls" });
      expect(html).toContain("marque-gerimmo");
      expect(html).toContain("Gerimmo — L’immobilier en confiance");
      expect(html).not.toContain("SCI des Tilleuls");
      expect(html).not.toContain("Mon espace locataire");
    }
    expect(logoEnTeteLocataire({ agence: false, logoUrl: LOGO })).toBeNull();
  });

  it("agence avec un logo personnalisé : le logo de l'agence, son nom en texte de remplacement", () => {
    const html = rendu({ agence: true, logoUrl: LOGO, nomAgence: "Agence Fictive" });
    expect(html).toContain(`src="${LOGO}"`);
    expect(html).toContain('alt="Agence Fictive"');
    expect(html).not.toContain("marque-gerimmo");
  });

  it("agence sans logo, ou au logo invalide : logo Gerimmo, jamais le nom de l'agence ni « Mon espace locataire »", () => {
    for (const logoUrl of [null, undefined, "", "http://logos.exemple.fr/non-chiffre.png", "javascript:alert(1)"]) {
      const html = rendu({ agence: true, logoUrl, nomAgence: "Agence Fictive" });
      expect(html, String(logoUrl)).toContain("marque-gerimmo");
      expect(html, String(logoUrl)).not.toContain("Agence Fictive");
    }
  });

  it("logo qui échoue au chargement : le composant retombe sur le logo Gerimmo (repli posé sur l'erreur de l'image)", () => {
    const source = readFileSync("src/app/locataire/[orgId]/marque-en-tete.tsx", "utf8");
    expect(source).toContain("onError={() => setEchec(logo)}");
    expect(source).toMatch(/if \(logo && echec !== logo\)/);
    expect(source).toContain("return <MarqueGerimmo tuile />;");
  });

  it("l'en-tête locataire l'utilise ; « Espace locataire » reste dessous ; les autres usages de MarqueOrganisation sont intacts", () => {
    const layout = readFileSync("src/app/locataire/[orgId]/layout.tsx", "utf8");
    expect(layout).toContain("<MarqueEnTeteLocataire agence={identite.agence} logoUrl={apparence?.logo_url}");
    expect(layout).not.toContain("MarqueOrganisation");
    const enTete = layout.slice(layout.indexOf('<div className="loc-logo'), layout.indexOf("<SidebarLocataire"));
    expect(enTete).not.toContain("Mon espace locataire");
    expect(enTete).toMatch(/<span className="loc-logo-texte eyebrow">\s*Espace locataire\s*<\/span>/);
    const composant = readFileSync("src/components/marque-organisation.tsx", "utf8");
    expect(composant).toContain("if (nom) return <span title={nom}");
  });
});
