/**
 * Lot D du visuel (17/12/2026) — formulaires : une seule marque « obligatoire » (l'astérisque du libellé, expliqué par
 * la légende commune), une seule écriture de « facultatif », un seul premier choix de liste, le champ de fichier en
 * français partout, un seul compteur d'étapes. Lecture des sources et rendus statiques, aucun accès réel.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LegendeChamps } from "@/components/titre-ecran";

const racine = join(__dirname, "..", "src");
const sources = (dossier: string): string[] =>
  readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return sources(chemin);
    return /\.tsx$/.test(nom) ? [chemin] : [];
  });
// Les comparaisons de chemins doivent cibler le même composant sous Windows et Linux.
const fichiers = sources(racine).map((chemin) => ({
  chemin: relative(racine, chemin).split(sep).join("/"),
  texte: readFileSync(chemin, "utf8"),
}));
const lire = (chemin: string) => readFileSync(join(racine, chemin), "utf8");
const trouver = (motif: RegExp, exclus: string[] = []) =>
  fichiers.filter((f) => !exclus.includes(f.chemin) && motif.test(f.texte)).map((f) => f.chemin);

describe("Une seule marque « obligatoire »", () => {
  it("la légende commune explique l'astérisque", () => {
    expect(renderToStaticMarkup(createElement(LegendeChamps))).toBe(
      '<p class="legende-champs">Les champs marqués * sont obligatoires.</p>',
    );
  });

  it("la pastille rouge des champs obligatoires a disparu des feuilles de style", () => {
    expect(lire("app/composants.css")).not.toMatch(/:required:invalid\)::after/);
    expect(lire("components/presentation-parcours.module.css")).not.toMatch(/:required:invalid\)::after/);
    expect(lire("components/presentation-parcours.module.css")).not.toMatch(/legendePastille/);
  });

  it("plus de « (obligatoire) » écrit en dur dans un libellé : l'astérisque le dit", () => {
    expect(trouver(/>[^<{]*\(obligatoire\)\s*</)).toEqual([]);
    expect(trouver(/\? " \(obligatoire\)" : ""/)).toEqual([]);
  });
});

describe("« Facultatif » s'écrit d'une seule façon", () => {
  it("entre parenthèses, en minuscules, jamais après un tiret", () => {
    expect(trouver(/— [Ff]acultati(f|ve)/)).toEqual([]);
    expect(trouver(/"Facultatif\. /)).toEqual([]);
  });
});

describe("Un seul premier choix de liste", () => {
  it("ni tirets, ni points de suspension, ni « Choisissez » ou « Sélectionner » dans l'option vide", () => {
    const optionVide = /<option value=""(?: disabled)?>\s*([^<{]*?)\s*<\/option>/g;
    const fautifs: string[] = [];
    for (const f of fichiers) {
      for (const m of f.texte.matchAll(optionVide)) {
        const texte = m[1];
        if (/^—|—$|…$|^Choisissez|^Sélection/.test(texte)) fautifs.push(`${f.chemin} : ${texte}`);
      }
    }
    expect(fautifs).toEqual([]);
  });
});

describe("Le champ de fichier en français partout", () => {
  it("aucun champ de fichier natif visible : ChampFichier, ou un champ masqué derrière un bouton", () => {
    const visibles: string[] = [];
    for (const f of fichiers) {
      if (f.chemin === "components/champ-fichier.tsx") continue;
      for (const m of f.texte.matchAll(/<input\b(?:[^>]|=>)*?type="file"(?:[^>]|=>)*?\/?>/g)) {
        if (!/\bhidden\b|sr-only/.test(m[0])) visibles.push(f.chemin);
      }
    }
    expect(visibles).toEqual([]);
  });

  it("le champ commun transmet l'aide et l'état grisé au champ natif", () => {
    const champ = lire("components/champ-fichier.tsx");
    expect(champ).toMatch(/type="file"[^>]*className="sr-only"/);
    expect(champ).toMatch(/"aria-describedby"\?: string/);
    expect(champ).toMatch(/disabled=\{disabled\}/);
  });
});

describe("Un seul compteur d'étapes", () => {
  it("« Étape N sur M » vient de la navigation ; plus de « Étape 1 / 4 » ni de « Étape 01 / 05 »", () => {
    expect(trouver(/Étape \{[^}]+\} ?\/ ?\{/)).toEqual([]);
    expect(trouver(/Étape \{String\(etape ?\+ ?1\)\.padStart/)).toEqual([]);
    expect(lire("components/etapes-saisie.tsx")).not.toMatch(/afficherNumeroEtape/);
  });
});
