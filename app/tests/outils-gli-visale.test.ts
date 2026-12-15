/**
 * Outil gratuit « Comparateur GLI / Visale » (29/09). Règles Visale vérifiées
 * le 29/09/2026 (Action Logement), à revérifier chaque janvier.
 *
 * Audit Codex du 02/12/2026 (SP-02) : l'outil opposait « moins de 30 ans » à « 30 ans ou plus » et demandait une
 * situation à un locataire de 30 ans, qu'il excluait avec « Autre ». La tranche jeune de Visale va jusqu'à 30 ans
 * inclus : service-public.gouv.fr, fiche F33453 (« Vérifié le 23 janvier 2026 », lue le 03/12/2026), sections
 * « Locataire de 30 ans et moins » et « Locataire de 31 ans et plus ». Les entrées de ce fichier disent désormais la
 * tranche (`tranche`) au lieu de `moinsDe30Ans`.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/local", () => ({ default: () => ({ className: "police-document" }) }));

import { ComparateurGliVisale } from "../src/app/outils/comparateur-gli-visale/comparateur";
import {
  COUVERTURE_VISALE,
  LIMITE_VISALE,
  DATE_VERIFICATION_VISALE,
  PLAFONDS_VISALE_2026,
  SITUATIONS_TRENTE_PLUS,
  TRANCHES_AGE_VISALE,
  coutGli,
  evaluerVisale,
  trancheAgeVisale,
} from "../src/lib/outils/gli-visale";
import { formaterEuros } from "../src/lib/outils/nombres";

describe("coût d'une GLI", () => {
  it("970 € × 12 × 2,7 % = 314,28 € brut, 165,94 € net à TMI 30 %", () => {
    const r = coutGli({ loyerCc: 970, taux: 0.027, tmi: 0.3 });
    expect(r?.brutAnnuel).toBe(314.28);
    expect(r?.netAnnuel).toBe(165.94);
    expect(formaterEuros(r!.netAnnuel)).toBe("165,94 €");
  });

  it("sans loyer, pas de coût", () => {
    expect(coutGli({ loyerCc: null, taux: 0.027, tmi: 0.3 })).toBeNull();
  });
});

describe("SP-02 — la tranche jeune de Visale va jusqu'à 30 ans inclus", () => {
  it("les deux tranches proposées : « 30 ans ou moins » et « Plus de 30 ans »", () => {
    expect(TRANCHES_AGE_VISALE).toEqual([
      { valeur: "30-ou-moins", libelle: "30 ans ou moins" },
      { valeur: "plus-de-30", libelle: "Plus de 30 ans" },
    ]);
  });

  it("témoins 29, 30 et 31 ans, même loyer (600 €, reste du territoire), même situation « Autre »", () => {
    expect([29, 30, 31].map(trancheAgeVisale)).toEqual(["30-ou-moins", "30-ou-moins", "plus-de-30"]);
    const verdict = (age: number) =>
      evaluerVisale({ zone: "reste", tranche: trancheAgeVisale(age), situation: "autre", etudiantSansRevenus: false, loyerCc: 600 });
    expect(verdict(29)).toMatchObject({ statut: "possible", eligible: true, motifs: [] });
    // Le cas limite : à 30 ans, aucune situation n'est demandée, la situation « Autre » ne l'exclut pas.
    expect(verdict(30)).toMatchObject({ statut: "possible", eligible: true, motifs: [] });
    expect(verdict(31)).toMatchObject({ statut: "a-verifier", eligible: false });
  });

  it("à 30 ans, la situation n'est pas demandée ; à 31 ans, elle l'est", () => {
    expect(evaluerVisale({ zone: "reste", tranche: trancheAgeVisale(30), situation: null, etudiantSansRevenus: false, loyerCc: 600 }).statut).toBe("possible");
    expect(evaluerVisale({ zone: "reste", tranche: trancheAgeVisale(31), situation: null, etudiantSansRevenus: false, loyerCc: 600 }).statut).toBe("non-evaluable");
  });

  it("le motif de revenu au plus égal à 1 710 € vise le salarié du privé (service-public.gouv.fr, A17759 et F33453)", () => {
    expect(SITUATIONS_TRENTE_PLUS.find((s) => s.valeur === "revenu-modeste")?.libelle).toBe(
      "Salarié du privé (y compris agricole), jusqu’à 1 710 € nets par mois",
    );
    expect(SITUATIONS_TRENTE_PLUS.find((s) => s.valeur === "salarie-recent")?.libelle).toContain("hors CDI confirmé");
  });
});

describe("éligibilité Visale", () => {
  it("plus de 30 ans, autre situation : la vérification officielle reste nécessaire", () => {
    const r = evaluerVisale({ zone: "reste", tranche: "plus-de-30", situation: "autre", etudiantSansRevenus: false, loyerCc: 600 });
    expect(r).toMatchObject({ statut: "a-verifier", eligible: false, manque: [] });
  });

  it.each(["autre", "intermediation"] as const)("écarte un loyer au-dessus du plafond même pour la situation %s", (situation) => {
    const entree = { zone: "reste", tranche: "plus-de-30", situation, etudiantSansRevenus: false } as const;
    expect(evaluerVisale({ ...entree, loyerCc: 1365 })).toMatchObject({ statut: "a-verifier", eligible: false });
    const horsPlafond = evaluerVisale({ ...entree, loyerCc: 2500 });
    expect(horsPlafond).toMatchObject({ statut: "exclue", eligible: false, plafond: 1365 });
    expect(horsPlafond.motifs[0]).toContain("dépasse le plafond");
  });

  it("nomme le bail mobilité et laisse vérifier les conditions propres à l'organisme d'intermédiation", () => {
    expect(SITUATIONS_TRENTE_PLUS).toContainEqual({ valeur: "bail-mobilite", libelle: "Bail mobilité prévu avec ce locataire" });
    expect(SITUATIONS_TRENTE_PLUS).toContainEqual({ valeur: "intermediation", libelle: "Logé par un organisme d’intermédiation locative" });
  });

  it.each(["bail-mobilite", "promesse-embauche", "saisonnier"] as const)("plus de 30 ans : la voie %s est proposée, avec le plafond inchangé", (situation) => {
    expect(SITUATIONS_TRENTE_PLUS.some(s => s.valeur === situation)).toBe(true);
    const entree = { zone: "reste", tranche: "plus-de-30", situation, etudiantSansRevenus: false } as const;
    expect(evaluerVisale({ ...entree, loyerCc: 600 })).toMatchObject({ statut: "possible", plafond: 1365 });
    expect(evaluerVisale({ ...entree, loyerCc: 1400 })).toMatchObject({ statut: "exclue", eligible: false });
  });

  it("30 ans ou moins, 2 500 € en Île-de-France : exclue par le plafond de 1 940 €", () => {
    const r = evaluerVisale({ zone: "ile-de-france", tranche: "30-ou-moins", situation: "autre", etudiantSansRevenus: false, loyerCc: 2500 });
    expect(r.eligible).toBe(false);
    expect(r.plafond).toBe(1940);
    expect(r.motifs.join(" ")).toMatch(/plafond/);
  });

  it("30 ans ou moins, sous le plafond : éligible", () => {
    expect(evaluerVisale({ zone: "reste", tranche: "30-ou-moins", situation: "autre", etudiantSansRevenus: false, loyerCc: 970 }).eligible).toBe(true);
  });

  it("plus de 30 ans, salarié embauché depuis moins de 6 mois : éligible", () => {
    expect(
      evaluerVisale({ zone: "grande-agglomeration", tranche: "plus-de-30", situation: "salarie-recent", etudiantSansRevenus: false, loyerCc: 1500 }).eligible
    ).toBe(true);
  });

  it("plus de 30 ans, situation non dite : ni possible ni exclue, « non évaluable », et la situation est demandée", () => {
    // Avant : aucun motif d'exclusion, donc « éligible », sans que la situation qui seule ouvre Visale ait été dite.
    for (const loyerCc of [600, 2000, null]) {
      const r = evaluerVisale({ zone: "reste", tranche: "plus-de-30", situation: null, etudiantSansRevenus: false, loyerCc });
      expect(r.statut, String(loyerCc)).toBe("non-evaluable");
      expect(r.eligible, String(loyerCc)).toBe(false);
      expect(r.motifs, String(loyerCc)).toEqual([]);
      expect(r.manque, String(loyerCc)).toEqual(["la situation du locataire"]);
      expect(r.plafond).toBe(1365);
    }
    // Les cas qui ont un verdict le gardent, avec leur statut.
    expect(evaluerVisale({ zone: "reste", tranche: "plus-de-30", situation: "salarie-recent", etudiantSansRevenus: false, loyerCc: 600 })).toMatchObject({
      statut: "possible",
      eligible: true,
      manque: [],
    });
    expect(evaluerVisale({ zone: "reste", tranche: "plus-de-30", situation: "autre", etudiantSansRevenus: false, loyerCc: 600 })).toMatchObject({
      statut: "a-verifier",
      eligible: false,
      manque: [],
    });
    // Jusqu'à 30 ans inclus, la situation n'est pas demandée : son absence ne gêne pas.
    expect(evaluerVisale({ zone: "reste", tranche: "30-ou-moins", situation: null, etudiantSansRevenus: false, loyerCc: 970 }).statut).toBe("possible");
  });

  it("étudiant sans revenus : plafond réduit", () => {
    const r = evaluerVisale({ zone: "reste", tranche: "30-ou-moins", situation: "autre", etudiantSansRevenus: true, loyerCc: 700 });
    expect(r.plafond).toBe(680);
    expect(r.eligible).toBe(false);
  });

  it("plafonds 2026 par zone, date de vérification", () => {
    expect(PLAFONDS_VISALE_2026).toEqual({
      "ile-de-france": { general: 1940, etudiantSansRevenus: 1000 },
      "grande-agglomeration": { general: 1575, etudiantSansRevenus: 840 },
      reste: { general: 1365, etudiantSansRevenus: 680 },
    });
    expect(DATE_VERIFICATION_VISALE).toBe("29/09/2026");
  });
});

// Audit visuel du 15/12/2026 (P9) : « Pas de cumul… » portait la coche des garanties, comme un avantage.
describe("ce que couvre Visale, et sa limite", () => {
  it("le non-cumul sort de la liste à coches et se lit comme une information, sous la liste", () => {
    expect(COUVERTURE_VISALE.some((c) => /cumul/i.test(c))).toBe(false);
    expect(LIMITE_VISALE).toBe("Pas de cumul avec une assurance loyers impayés (GLI) ni avec une caution personne physique.");
    const html = renderToStaticMarkup(createElement(ComparateurGliVisale)).replace(/&#x27;/g, "'");
    const liste = /<ul class="mt-4 grid[^"]*">[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
    expect(liste).toContain("Gratuite pour le bailleur comme pour le locataire.");
    expect(liste).not.toContain("Pas de cumul");
    expect(html).toMatch(/outil-alerte outil-alerte-info[\s\S]*?Pas de cumul avec une assurance loyers impayés \(GLI\)/);
  });
});
