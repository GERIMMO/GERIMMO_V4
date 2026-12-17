/**
 * Audit de la PR #264, FL-12 — l'aide du propriétaire n'avait que sept réponses : rien sur les incidents, la colocation
 * par chambre, la reprise d'un bail ni l'invitation du locataire. Chaque rubrique principale du menu (biens, incidents,
 * locataires) a désormais au moins une réponse qui y mène ; chaque lien ouvre un écran qui existe, sous son nom.
 * Sans base.
 */
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/racine-espace-contexte", () => ({ useBaseEspace: (orgId: string) => `/espace/${orgId}` }));
vi.mock("../src/app/agence/[orgId]/profil/famille-reglages", () => ({ EnteteReglages: () => null }));

import { LIBELLES_LIEN_AIDE, QUESTIONS, THEMES_AIDE } from "@/app/agence/[orgId]/faq/questions";
import { AideProprietaire } from "@/app/agence/[orgId]/faq/aide-proprietaire";

describe("aide du propriétaire : les réponses couvrent le menu et mènent à un écran réel (FL-12)", () => {
  it("chaque rubrique principale du menu (biens, incidents, locataires) a au moins une réponse qui y mène", () => {
    for (const rubrique of ["parc", "incidents", "personnes"]) {
      expect(QUESTIONS.filter((q) => q.lien === rubrique).length, rubrique).toBeGreaterThan(0);
    }
  });

  it("chaque thème a ses réponses, et chaque réponse a un thème du filtre", () => {
    const themes = THEMES_AIDE.filter((t) => t !== "Tout");
    for (const q of QUESTIONS) expect(themes, q.question).toContain(q.theme);
    for (const t of themes) expect(QUESTIONS.some((q) => q.theme === t), t).toBe(true);
  });

  it("chaque lien ouvre un écran de l'espace qui existe, nommé par son libellé (plus de « mes finances » par défaut)", () => {
    for (const q of QUESTIONS.filter((q) => q.lien)) {
      expect(existsSync(`src/app/agence/[orgId]/${q.lien}/page.tsx`), q.lien!).toBe(true);
      expect(LIBELLES_LIEN_AIDE[q.lien!], q.lien!).toBeTruthy();
    }
    const html = renderToStaticMarkup(createElement(AideProprietaire, { orgId: "org-1", assistance: "/espace/org-1/faq#nouvelle" }));
    expect(html).toContain('href="/espace/org-1/incidents"');
    expect(html).toMatch(/href="\/espace\/org-1\/incidents">Ouvrir mes incidents/);
    expect(html).toMatch(/href="\/espace\/org-1\/parc">Ouvrir mes biens/);
    expect(html).toMatch(/href="\/espace\/org-1\/personnes">Ouvrir mes locataires/);
  });

  // Audit Codex du 02/12/2026 (SP-09) : « Jamais : chaque espace (votre SCI, votre nom propre) a ses lots, son livre et sa
  // fiscalité » décrivait l'ancien modèle d'espaces séparés. Un espace réunit plusieurs titulaires (accueil public, page
  // Tarifs : « Ajouter la SCI dans cet espace ne crée pas de deuxième abonnement ») ; la détention du lot dit le
  // propriétaire, Finances filtre par patrimoine et ventile par propriétaire, la déclaration se prépare par propriétaire.
  it("SCI et nom propre : un même espace, la détention de chaque lot, Finances et la déclaration par propriétaire (SP-09)", () => {
    const sci = QUESTIONS.find((q) => q.question === "Ma SCI et mon nom propre sont-ils mélangés ?");
    expect(sci?.reponse).toBe(
      "Non, si chaque lot dit qui le détient. Vos biens en nom propre et ceux de votre SCI peuvent être gérés dans ce même espace, sans deuxième abonnement : sur la fiche de chaque lot, « Détention et quotes-parts » indique son propriétaire. Dans Finances, le choix « Patrimoine » isole vos biens ou ceux de la SCI, et le détail par propriétaire et SCI range chaque opération selon la détention du lot à sa date ; une opération partagée ou sans rattachement certain reste à vérifier. La déclaration se prépare par propriétaire : fiche 2044 pour vous, 2072 pour une SCI à l’impôt sur le revenu. Si vous avez ouvert plusieurs espaces, vous passez de l’un à l’autre par le sélecteur d’espace (en haut de la barre de gauche sur ordinateur, dans « Menu » sur téléphone).",
    );
    expect(sci?.reponse).not.toMatch(/Jamais : chaque espace/);
    expect(sci?.lien).toBe("parc");
    const accueil = readFileSync("src/app/page.tsx", "utf8");
    expect(accueil).toContain(
      "Oui, pour vos propres biens : en nom propre, en SCI ou en indivision, dans un même espace où chaque bien dit qui le détient. Si vous avez plusieurs espaces, vous passez de l’un à l’autre avec le même compte.",
    );
  });

  it("la réponse sur les messages dit qu'il faut d'abord inviter le locataire (FL-08)", () => {
    expect(QUESTIONS.find((q) => q.question === "Comment mes locataires me joignent-ils ?")?.reponse).toContain("accepté votre invitation");
  });
});
