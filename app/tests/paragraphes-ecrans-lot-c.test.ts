import { auditerParagraphes, paragraphesTropLongs } from "../scripts/auditer-paragraphes.mjs";
import { describe, expect, it } from "vitest";

describe("paragraphes des interfaces", () => {
  it("limite les paragraphes affichés à 200 caractères", () => {
    expect(auditerParagraphes()).toEqual([]);
  });

  it("refuse 201 caractères, juge le texte en gras avec le paragraphe et accepte une aide repliée", () => {
    const texte = "x".repeat(200);
    expect(paragraphesTropLongs("exemple.tsx", `<p>${texte}</p>`)).toEqual([]);
    expect(paragraphesTropLongs("exemple.tsx", `<p>${texte}<b>x</b></p>`)).toHaveLength(1);
    expect(paragraphesTropLongs("exemple.tsx", `<details><summary>En savoir plus</summary><p>${texte}x</p></details>`)).toEqual([]);
    expect(paragraphesTropLongs("exemple.tsx", `<details open><summary>Aide</summary><p>${texte}x</p></details>`)).toHaveLength(1);
  });

  it("contrôle la légende de l’aperçu sans compter le corps du document à imprimer", () => {
    const texte = "x".repeat(201);
    expect(paragraphesTropLongs("lettre.tsx", `<FeuillePapier legende={<p>Aperçu de la lettre</p>}><p>${texte}</p></FeuillePapier>`)).toEqual([]);
    expect(paragraphesTropLongs("lettre.tsx", `<FeuillePapier legende={<p>${texte}</p>}><p>${texte}</p></FeuillePapier>`)).toHaveLength(1);
  });
});
