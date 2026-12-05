import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CalculateurIrl } from "@/app/outils/calcul-irl/calculateur-irl";
import { CalculateurRentabilite } from "@/app/outils/rentabilite-locative/calculateur-rentabilite";
import { ComparateurGliVisale } from "@/app/outils/comparateur-gli-visale/comparateur";
import { SimulateurLmnp } from "@/app/outils/simulateur-lmnp/simulateur";

vi.mock("next/font/local", () => ({ default: () => ({ className: "police-document" }) }));

describe("outils publics et explications de saisie", () => {
  it("laisse les dates nécessaires à la lettre IRL au premier plan", () => {
    const html = renderToStaticMarkup(createElement(CalculateurIrl, { serie: null }));
    expect(html).toContain('aria-label="Quelle date indiquer sur la lettre ?"');
    expect(html).toContain("Les indices de l&#x27;Insee n&#x27;ont pas pu être chargés");
    expect(html).toContain("Date d&#x27;effet de la révision");
    expect(html).not.toContain("Par exemple, la date du jour.");
  });

  it("montre l’unité annuelle de la vacance sans imposer l’explication de calcul", () => {
    const html = renderToStaticMarkup(createElement(CalculateurRentabilite));
    expect(html).toMatch(/<label [^>]*for="rt-vacance"[^>]*>Mois sans locataire par an<\/label>/);
    expect(html).toContain('aria-label="Comment les mois sans locataire sont-ils comptés ?"');
    expect(html).not.toContain("En mois de loyer perdus par an.");
  });

  it("laisse la base de calcul de la prime GLI visible", () => {
    const html = renderToStaticMarkup(createElement(ComparateurGliVisale));
    expect(html).toContain("Sur le loyer annuel charges comprises.");
    expect(html).toContain('aria-label="Comprendre le taux de la prime"');
    expect(html).not.toContain("selon le contrat de l&#x27;assureur");
  });

  it("replace les exemples de charges LMNP près du champ et garde l’exclusion du terrain", () => {
    const html = renderToStaticMarkup(createElement(SimulateurLmnp));
    expect(html).toContain('aria-label="Exemples de charges déductibles"');
    expect(html).toContain("Le terrain ne s&#x27;amortit pas.");
    expect(html).not.toContain("Taxe foncière, assurance, intérêts d&#x27;emprunt, copropriété, comptabilité");
  });
});
