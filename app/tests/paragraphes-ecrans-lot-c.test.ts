import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Les paragraphes rédigés dans le code des écrans allégés comptent ici.
// Les textes libres des utilisateurs et le contenu des sources officielles ne sont pas analysés.
const ecrans = [
  "src/app/agence/[orgId]/baux/[bailId]/assistant-bail.tsx",
  "src/app/agence/[orgId]/baux/[bailId]/annonce-dossier-bail.tsx",
  "src/app/agence/[orgId]/baux/[bailId]/formulaire-parcours-bail.tsx",
  "src/app/agence/[orgId]/baux/[bailId]/page.tsx",
  "src/app/agence/[orgId]/comptabilite/formulaire-compta.tsx",
  "src/app/agence/[orgId]/comptabilite/page.tsx",
  "src/app/agence/[orgId]/incidents/factures-incident.tsx",
  "src/app/agence/[orgId]/incidents/volet-artisan.tsx",
  "src/app/agence/[orgId]/messages/conversation-proprietaire.tsx",
  "src/app/artisan/note/page.tsx",
  "src/app/locataire/[orgId]/contact/fil-messages.tsx",
  "src/app/locataire/[orgId]/layout.tsx",
  "src/app/locataire/[orgId]/logement/carte-conge.tsx",
  "src/app/outils/rentabilite-locative/calculateur-rentabilite.tsx",
  "src/app/outils/rentabilite-locative/page.tsx",
  "src/app/tarifs/page.tsx",
  "src/components/carte-taches-proprietaire.tsx",
  "src/components/regles-a-connaitre.tsx",
];

function texteRedige(noeud: ts.Node): string {
  if (ts.isJsxText(noeud) || ts.isStringLiteralLike(noeud)) return noeud.text;
  if (ts.isJsxExpression(noeud) && noeud.expression) return texteRedige(noeud.expression);
  if (ts.isJsxElement(noeud) || ts.isJsxFragment(noeud)) return noeud.children.map(texteRedige).join("");
  return "";
}

function paragraphesTropLongs(fichier: string, source: string) {
  const arbre = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const erreurs: string[] = [];
  function lire(noeud: ts.Node, replie: boolean) {
    if (ts.isJsxElement(noeud)) {
      const nom = noeud.openingElement.tagName.getText(arbre);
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

describe("paragraphes des écrans allégés", () => {
  it.each(ecrans)("%s : les paragraphes affichés tiennent en 200 caractères", fichier => {
    expect(paragraphesTropLongs(fichier, readFileSync(fichier, "utf8"))).toEqual([]);
  });

  it("refuse 201 caractères, juge le texte en gras avec le paragraphe et accepte une aide repliée", () => {
    const texte = "x".repeat(200);
    expect(paragraphesTropLongs("exemple.tsx", `<p>${texte}</p>`)).toEqual([]);
    expect(paragraphesTropLongs("exemple.tsx", `<p>${texte}<b>x</b></p>`)).toHaveLength(1);
    expect(paragraphesTropLongs("exemple.tsx", `<details><summary>En savoir plus</summary><p>${texte}x</p></details>`)).toEqual([]);
    expect(paragraphesTropLongs("exemple.tsx", `<details open><summary>Aide</summary><p>${texte}x</p></details>`)).toHaveLength(1);
  });
});
