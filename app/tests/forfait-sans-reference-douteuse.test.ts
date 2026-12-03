/**
 * CHARGES AU FORFAIT : PLUS DE NUMÉRO D'ARTICLE DOUTEUX À L'ÉCRAN — audit palier 1 du 22/11/2026, P1-10 (relevé C14).
 *
 * L'écran des loyers écrivait « le forfait est définitif (loi 89-462, art. 23-1) ». L'audit a relevé cette référence
 * comme fausse, sur un extrait ; le texte officiel n'a pas pu être ouvert. Tant qu'il ne l'est pas, l'écran n'affiche
 * AUCUN numéro d'article à cet endroit : ni l'ancien, ni un autre que je n'aurais pas vérifié. La règle (forfait
 * définitif, jamais régularisé) vient du cahier (RM-3.9.8) et reste dite.
 *
 * Audit Codex du 02/12/2026 (LA-02) : « le forfait est définitif » effaçait la révision annuelle. Les textes sont lus
 * (loi du 6 juillet 1989, art. 25-10 pour le meublé et 8-1 V pour la colocation, Légifrance, 03/12/2026) : le forfait
 * « ne peut donner lieu à complément ou à régularisation ultérieure » et « peut être révisé chaque année aux mêmes
 * conditions que le loyer principal » ; le contrat type (recueil v6, note 10) subordonne cette révision à l'accord des
 * parties. La phrase de l'écran et le libellé du choix du mode de charges distinguent donc l'absence de régularisation
 * de la révision annuelle. La garde sur l'ancien numéro d'article reste.
 *
 * Garde-fou sur la source, comme les autres textes d'écran tenus mot pour mot.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sansCommentaires = (chemin: string) =>
  readFileSync(chemin, "utf8").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "").replace(/&apos;/g, "'").replace(/\s+/g, " ");
const affiche = sansCommentaires("src/app/agence/[orgId]/baux/[bailId]/formulaire-loyers.tsx");

describe("charges au forfait : la règle est dite, sans référence non vérifiée", () => {
  it("LA-02 — la phrase distingue l'absence de régularisation de la révision annuelle", () => {
    expect(affiche).toContain("data-charges-forfait");
    expect(affiche).toContain(
      "Charges au forfait : aucune régularisation sur les dépenses réelles (ni complément ni remboursement). Le montant peut être révisé chaque année, aux mêmes conditions que le loyer, si le bail le prévoit.",
    );
    expect(affiche).not.toContain("le forfait est définitif");
  });

  it("LA-02 — le choix du mode de charges ne dit plus « définitif »", () => {
    const champs = sansCommentaires("src/components/champs-bail.tsx");
    expect(champs).toContain('<option value="forfait">Forfait (jamais régularisé, révisable chaque année si le bail le prévoit)</option>');
    expect(champs).not.toContain("Forfait (définitif");
  });

  it("aucun numéro d'article n'accompagne cette phrase", () => {
    const debut = affiche.indexOf("data-charges-forfait");
    const phrase = affiche.slice(debut, debut + 260);
    expect(phrase).not.toMatch(/art\.?\s*\d|article\s+\d|loi\s+(?:n°\s*)?89-462/i);
  });

  it("la référence relevée comme fausse n'est plus affichée nulle part dans l'application", () => {
    for (const fichier of ["src/app/agence/[orgId]/baux/[bailId]/formulaire-loyers.tsx", "src/components/champs-bail.tsx", "src/app/locataire/[orgId]/faq/page.tsx"]) {
      const texte = readFileSync(fichier, "utf8").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(texte, fichier).not.toMatch(/art\.?\s*23-1/);
    }
  });
});
