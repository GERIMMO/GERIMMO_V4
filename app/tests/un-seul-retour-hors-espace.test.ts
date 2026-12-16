import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Audit visuel du 15/12/2026, lot B : hors de l'espace (compte, aide, règles, relais), le bandeau « Revenir à … »
// s'empilait au-dessus du retour propre à la page : deux ou trois retours de suite en haut d'un téléphone. Une page qui
// porte déjà son retour vers l'espace le marque `data-retour-espace`, et le bandeau s'efface devant lui.
const lire = (chemin: string) => readFileSync(new URL(`../src/${chemin}`, import.meta.url), "utf8");

describe("Un seul retour vers l'espace hors de sa coquille", () => {
  it("le bandeau s'efface devant une page qui a déjà son retour", () => {
    expect(lire("components/continuite-espace.tsx")).toContain(
      'document.querySelector("[data-espace-menu], .coquille-late, .loc-late, .admin-late, [data-retour-espace]")',
    );
  });

  it("le compte, l'aide, les règles et le relais marquent leur retour vers l'espace", () => {
    const compte = lire("app/compte/bandeau-compte.tsx");
    expect(compte.match(/className="lien-bandeau whitespace-nowrap" data-retour-espace>/g)).toHaveLength(3);
    expect(lire("app/assistance/contenu-assistance.tsx").match(/className="lien-bandeau" data-retour-espace>/g)).toHaveLength(2);
    expect(lire("app/veille/page.tsx")).toContain("href={retour} data-retour-espace>← Revenir à mon espace</Link>");
    expect(lire("app/relais/page.tsx").match(/data-retour-espace>← Mes espaces/g)).toHaveLength(2);
  });

  it("les listes vides n'ajoutent plus un retour de plus", () => {
    expect(lire("app/veille/page.tsx")).not.toContain("Revenir à mon espace →");
    expect(lire("app/artisan/regles/page.tsx")).not.toContain("Revenir à ma fiche entreprise");
  });
});
