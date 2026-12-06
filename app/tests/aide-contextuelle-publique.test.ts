import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import PageVitrine from "@/app/page";
import { FormulaireMotDePasse } from "@/app/compte/formulaire-mot-de-passe";
import { CalculateurIrl } from "@/app/outils/calcul-irl/calculateur-irl";
import { CalculateurRentabilite } from "@/app/outils/rentabilite-locative/calculateur-rentabilite";
import { ComparateurGliVisale } from "@/app/outils/comparateur-gli-visale/comparateur";
import { SimulateurLmnp } from "@/app/outils/simulateur-lmnp/simulateur";

vi.mock("next/font/local", () => ({ default: () => ({ className: "police-document" }) }));
vi.mock("@/components/chrome-public", () => ({ EnTetePublic: () => null, PiedPublic: () => null }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({ limit: async () => ({ data: [], error: null }) }),
        }),
      }),
    }),
  }),
}));

describe("explications utiles sans ouvrir de bulle", () => {
  it("explique dans la vitrine comment évolue le réseau et où la gestion est disponible", async () => {
    const html = renderToStaticMarkup(await PageVitrine());
    expect(html).toContain("Le réseau d’artisans grandit avec ses inscrits et dépend de la zone et du métier.");
    expect(html).toContain("La gestion locative reste accessible partout en France.");
    expect(html).toContain('href="/artisan/inscription"');
  });

  it("met l’aide du mot de passe à côté du champ actuel, au sein du formulaire", () => {
    const html = renderToStaticMarkup(createElement(FormulaireMotDePasse));
    expect(html).toContain('for="mot_de_passe_actuel">Mot de passe actuel</label>');
    expect(html).toMatch(/<input [^>]*id="mot_de_passe_actuel"[^>]*><button [^>]*aria-label="Pourquoi saisir le mot de passe actuel \?"/);
  });
});

describe("outils publics et explications de saisie", () => {
  it("laisse les dates nécessaires à la lettre IRL au premier plan", () => {
    const html = renderToStaticMarkup(createElement(CalculateurIrl, { serie: null }));
    expect(html).toContain('aria-label="Quelle date indiquer sur la lettre ?"');
    expect(html).toContain("Les indices de l&#x27;Insee n&#x27;ont pas pu être chargés");
    expect(html).toContain("Date d&#x27;effet de la révision");
  });

  it("montre l’unité annuelle de la vacance sans imposer l’explication de calcul", () => {
    const html = renderToStaticMarkup(createElement(CalculateurRentabilite));
    expect(html).toMatch(/<label [^>]*for="rt-vacance"[^>]*>Mois sans locataire par an<\/label>/);
    expect(html).toContain('aria-label="Comment les mois sans locataire sont-ils comptés ?"');
    expect(html).toMatch(/data-testid="rt-manque"[^>]*>[^<]*le nombre de mois sans locataire par an/);
  });

  it("rend visibles la base du taux GLI, la limite de l’estimation et le conseil de comparaison", () => {
    const html = renderToStaticMarkup(createElement(ComparateurGliVisale));
    expect(html).toContain("Sur le loyer annuel charges comprises.");
    expect(html).toContain("Le taux saisi est un point de départ.");
    expect(html).toContain("Comparez les contrats de GLI selon leurs garanties, leurs franchises et leurs conditions de revenus.");
  });

  it("replace les exemples de charges LMNP près du champ et garde l’exclusion du terrain", () => {
    const html = renderToStaticMarkup(createElement(SimulateurLmnp));
    expect(html).toContain('aria-label="Exemples de charges déductibles"');
    expect(html).toContain("Le terrain ne s&#x27;amortit pas.");
  });
});
