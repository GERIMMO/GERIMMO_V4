import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

// Les espaces /espace réutilisent les écrans /agence. Les formulaires TSX
// partagés se trouvent aussi dans src/components. Le texte littéral des
// contrats et documents légaux sur leurs pages de consultation est à part.
const dossiers = ["src/app/agence", "src/app/artisan", "src/app/locataire", "src/app/outils", "src/app/tarifs", "src/app/veille", "src/components"];
const textesLegaux = new Set(["src/components/coquille-legale.tsx"]);

/** @param {ts.Node} noeud @returns {string} */
function texteRedige(noeud) {
  if (ts.isJsxText(noeud) || ts.isStringLiteralLike(noeud)) return noeud.text;
  if (ts.isJsxExpression(noeud) && noeud.expression) return texteRedige(noeud.expression);
  if (ts.isJsxElement(noeud) || ts.isJsxFragment(noeud)) return noeud.children.map(texteRedige).join("");
  return "";
}

/** @param {string} fichier @param {string} source */
export function paragraphesTropLongs(fichier, source) {
  const arbre = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  /** @type {string[]} */
  const erreurs = [];
  /** @param {ts.Node} noeud @param {boolean} replie */
  function lire(noeud, replie) {
    if (ts.isJsxElement(noeud)) {
      const nom = noeud.openingElement.tagName.getText(arbre);
      if (nom === "FeuillePapier") {
        // Le corps correspond à la lettre imprimée. La légende de l’aperçu reste une aide de l’interface.
        lire(noeud.openingElement, replie);
        return;
      }
      if (nom === "details") {
        replie ||= !noeud.openingElement.attributes.properties.some(a =>
          ts.isJsxAttribute(a) && a.name.getText(arbre) === "open",
        );
      }
      if (!replie && nom === "p") {
        const texte = texteRedige(noeud).replace(/&(?:nbsp|apos|quot|amp);/g, " ").replace(/\s+/gu, " ").trim();
        if (texte.length > 200) {
          const ligne = arbre.getLineAndCharacterOfPosition(noeud.getStart(arbre)).line + 1;
          erreurs.push(`${fichier}:${ligne} (${texte.length} caractères) ${texte.slice(0, 100)}…`);
        }
      }
    }
    noeud.forEachChild(enfant => lire(enfant, replie));
  }
  lire(arbre, false);
  return erreurs;
}

function* ecrans(dossier) {
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) yield* ecrans(chemin);
    else if (chemin.endsWith(".tsx") && !textesLegaux.has(chemin)) yield chemin;
  }
}

export function auditerParagraphes() {
  return dossiers.flatMap(dossier => Array.from(ecrans(dossier)).flatMap(fichier =>
    paragraphesTropLongs(fichier, readFileSync(fichier, "utf8")),
  ));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const erreurs = auditerParagraphes();
  if (erreurs.length > 0) {
    for (const erreur of erreurs) console.error(erreur);
    console.error(`${erreurs.length} paragraphes rédigés de plus de 200 caractères.`);
    process.exitCode = 1;
  } else console.log("Aucun paragraphe rédigé de plus de 200 caractères sur les écrans analysés.");
}
