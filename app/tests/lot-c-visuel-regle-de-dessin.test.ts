/**
 * Lot C du visuel (17/12/2026) — une seule règle de dessin : une famille de boutons (un texte, une hauteur, un style
 * « retirer »), des titres de section identiques au téléphone et à l'ordinateur, sans saut de niveau dans les fenêtres,
 * un seul dessin d'état vide, des nombres qui portent leur nom. Lecture des sources seules, aucun accès réel.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const racine = join(__dirname, "..", "src");
const sources = (dossier: string, motif: RegExp): string[] =>
  readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return sources(chemin, motif);
    return motif.test(nom) ? [chemin] : [];
  });
const ecrans = sources(racine, /\.tsx$/).map((chemin) => ({ chemin: relative(racine, chemin), texte: readFileSync(chemin, "utf8") }));
const lire = (chemin: string) => readFileSync(join(racine, chemin), "utf8");
const trouver = (motif: RegExp) => ecrans.filter((f) => motif.test(f.texte)).map((f) => f.chemin);

describe("Boutons : une famille", () => {
  const systeme = lire("app/composants.css");

  it("un seul texte et une seule hauteur de bouton, posés par la feuille commune", () => {
    const jetons = lire("app/jetons.css");
    expect(jetons).toMatch(/--texte-bouton:\s*var\(--pas-appui\);/);
    expect(jetons).toMatch(/--hauteur-bouton:\s*var\(--cible-tactile, 44px\);/);
    expect(systeme).toMatch(
      /:is\(\.btn-or, \.btn-secondaire, \.bouton-thira, \[data-slot="button"\]\)[^{]*\{\s*font-size: var\(--texte-bouton\);\s*min-height: var\(--hauteur-bouton\);/,
    );
    // Plus de bouton forcé à 13 px au bureau dans l'espace artisan.
    expect(lire("app/artisan/portail-artisan.module.css")).not.toMatch(/min-h-12\)[^{]*\{[^}]*font-size: 13px/);
  });

  it("les classes de bouton qui n'existent pas ne sont plus employées", () => {
    expect(trouver(/className="[^"]*\bbtn-primaire\b/)).toEqual([]);
    expect(trouver(/className="[^"]*\bbtn-lien\b/)).toEqual([]);
  });

  it("une action qui retire a son dessin, partout", () => {
    expect(systeme).toMatch(/\.theme-thira \.btn-retirer \{/);
    const motif = /<(Button|BoutonEnvoi)\b([^>]*)>\s*(\{[^}]*\}\s*)?(Retirer|Supprimer)\b/g;
    const sansDessin = ecrans.flatMap((f) =>
      [...f.texte.matchAll(motif)]
        .filter((m) => !m[2].includes("btn-retirer") && !m[2].includes('variant="destructive"'))
        .map(() => f.chemin),
    );
    expect(sansDessin).toEqual([]);
  });

  it("le geste « Résoudre » d'une alerte a le même dessin sur chaque ligne", () => {
    const groupe = lire("app/agence/[orgId]/alertes/groupe-actions.tsx");
    expect(groupe).not.toMatch(/critique\s*\?/);
    expect(trouver(/<LienGeste[^>]*\bcritique\b/)).toEqual([]);
  });

  it("les actions finales sont des boutons principaux", () => {
    const incident = lire("app/agence/[orgId]/incidents/[incidentId]/actions-incident.tsx");
    const cloture = incident.slice(incident.indexOf("function FormulaireCloture"));
    expect(cloture.slice(0, cloture.indexOf("</BoutonEnvoi>"))).not.toMatch(/variant="outline"/);
  });

  it("à côté d'un bouton, un second geste est un bouton secondaire, pas un texte bleu", () => {
    expect(lire("app/agence/[orgId]/documents/page.tsx")).toMatch(/className="btn-secondaire"[^>]*>\s*\{estProprietaire \? "Créer un document"/);
    expect(lire("app/agence/[orgId]/parc/page.tsx")).toMatch(/href=\{`\$\{base\}\/parc\/import`\}\s*className="btn-secondaire"/);
    const compta = lire("app/agence/[orgId]/comptabilite/page.tsx");
    expect(compta).not.toMatch(/lien-discret[^>]*>\s*Rapprocher un relevé bancaire/);
    expect(compta).not.toMatch(/déclaration 2044\) →/);
    expect(lire("app/artisan/missions/[interventionId]/bouton-demarrer.tsx")).not.toMatch(/underline/);
  });
});

describe("Titres : une seule échelle", () => {
  it("le titre d'une fenêtre est un titre de deuxième niveau (plus de saut du titre de page au troisième niveau)", () => {
    const modale = lire("components/ui/modale.tsx");
    expect(modale).toMatch(/<h2 className="mt-0\.5 text-\[var\(--encre\)\]">/);
    expect(modale).not.toMatch(/<h3 className="mt-0\.5/);
  });

  it("au téléphone, les titres de section gardent la police de titre et les surtitres leurs capitales", () => {
    const prestige = lire("app/composants.css");
    const telephone = prestige.slice(prestige.indexOf("--titre-2: var(--pas-section)"));
    expect(prestige).toMatch(/:is\(\.coquille-corps, \.loc-corps, \.artisan-corps, \.admin-corps\) \{ --titre-2: var\(--pas-section\); \}/);
    expect(telephone.slice(0, 600)).not.toMatch(/text-transform:\s*none/);
  });

  it("le titre d'une carte, dans une rubrique de dossier, reste plus petit que la rubrique", () => {
    expect(lire("app/composants.css")).toMatch(/\.dossier-rubrique-contenu \[data-slot="card-title"\] \{[^}]*font-size: var\(--titre-3\);/);
  });
});

describe("États vides : un seul dessin", () => {
  it("l'agenda et la console prennent l'état vide commun", () => {
    expect(trouver(/className="agenda-vide"/)).toEqual([]);
    const console = ecrans.filter((f) => f.chemin.startsWith("app/admin/") && /className=\{(styles|base)\.empty(Inbox)?\}/.test(f.texte));
    expect(console.map((f) => f.chemin)).toEqual([]);
  });

  it("la phrase seule « Aucun… » prend le cadre commun", () => {
    expect(lire("app/composants.css")).toMatch(/\.theme-thira \.vide \{[^}]*border: 1px dashed var\(--filet\);/);
  });
});

describe("Chiffres : un nombre porte son nom", () => {
  it("les fiches de la console ne montrent plus de nombre seul", () => {
    expect(lire("app/admin/organisations/[orgId]/page.tsx")).not.toMatch(/"indisponibles" : adhesions\.length\}/);
    expect(lire("app/admin/clients/artisans/[artisanId]/page.tsx")).not.toMatch(/"—" : listeAgences\.length\}/);
    expect(lire("app/admin/comptes/[accountId]/page.tsx")).not.toMatch(/\$\{audit\.length\}\$\{audit\.length === 60 \? " derniers" : ""\}/);
  });
});
