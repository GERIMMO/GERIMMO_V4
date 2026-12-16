/**
 * Audit visuel du 15/12/2026, lot B, console de supervision :
 * - la rangée d'onglets d'une rubrique était posée au-dessus du titre, sur deux ou trois lignes au téléphone (160 à
 *   220 px avant le titre). Chaque page qui est un onglet de sa rubrique la pose désormais sous son en-tête ; une fiche
 *   (organisation, compte, article) n'en affiche pas ;
 * - l'icône d'une entrée du menu n'était pas celle du titre de la page où elle mène. Le menu lit désormais la table
 *   des titres (`ecran` de chaque rubrique).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { iconeRubrique } from "@/components/titre-ecran";
import { RUBRIQUES, ongletsDeLaPage, rubriqueActive } from "@/lib/rubriques-supervision";

const ADMIN = join(process.cwd(), "src/app/admin");
const lire = (chemin: string) => readFileSync(chemin, "utf8");
const pageDe = (chemin: string) => join(ADMIN, chemin.replace(/^\/admin/, ""), "page.tsx");

/** Les pages qui sont un onglet d'une rubrique à plusieurs onglets. */
const pagesOnglets = RUBRIQUES.filter((r) => r.onglets.length > 1)
  .flatMap((r) => r.onglets.map((o) => new URL(o.href, "https://thira.test").pathname));

describe("les onglets de la console sous le titre", () => {
  it("la mise en page ne pose plus la rangée au-dessus du contenu", () => {
    const miseEnPage = lire(join(ADMIN, "layout.tsx"));
    expect(miseEnPage).not.toMatch(/<OngletsSupervision\b/);
    expect(miseEnPage).toContain("<CompteursSupervisionProvider");
  });

  it("chaque page d'onglet pose la rangée juste après son en-tête, avant le reste de la page", () => {
    expect(pagesOnglets.length).toBe(15);
    // La vue par défaut de « Utilisateurs » (l'annuaire des personnes) est dessinée par un autre fichier.
    const fichiers = [...pagesOnglets.map(pageDe), join(ADMIN, "clients/personnes.tsx")];
    for (const fichier of fichiers) {
      const chemin = fichier.slice(ADMIN.length);
      expect(existsSync(fichier), chemin).toBe(true);
      const source = lire(fichier);
      const titre = source.lastIndexOf("<TitreEcran", source.indexOf("<OngletsRubrique />"));
      expect(source, chemin).toContain("<OngletsRubrique />");
      // La rangée vient après le titre de la page, jamais avant.
      expect(titre, chemin).toBeGreaterThanOrEqual(0);
    }
  });

  it("une fiche n'affiche pas la rangée de sa rubrique ; une page d'onglet, si", () => {
    for (const chemin of pagesOnglets) expect(ongletsDeLaPage(chemin)?.cle, chemin).toBe(rubriqueActive(chemin)?.cle);
    expect(ongletsDeLaPage("/admin/clients", "vue=espaces")?.cle).toBe("utilisateurs");
    for (const fiche of ["/admin/organisations/exemple", "/admin/organisations/exemple/support", "/admin/comptes/exemple", "/admin/clients/personnes/exemple", "/admin/clients/artisans/exemple", "/admin/publications/exemple", "/admin/publications/nouvelle", "/admin/territoire/prospects/exemple", "/admin/marketing/promotions"]) {
      expect(rubriqueActive(fiche), fiche).not.toBeNull();
      expect(ongletsDeLaPage(fiche), fiche).toBeNull();
    }
    // Une rubrique d'une seule page n'a pas de rangée.
    expect(ongletsDeLaPage("/admin/sante")).toBeNull();
  });

  it("la rangée prend les marges de la page : ni fond de barre ni retrait propre", () => {
    const css = lire(join(process.cwd(), "src/app/globals.css"));
    expect(css).not.toMatch(/\.admin-onglets \{[^}]*background/);
    expect(css).not.toMatch(/\.admin-onglets-interieur \{[^}]*padding-inline/);
  });
});

describe("une icône par rubrique de la console", () => {
  it("chaque entrée du menu a sa propre icône", () => {
    const icones = RUBRIQUES.map((r) => iconeRubrique(r.ecran));
    expect(new Set(icones).size).toBe(RUBRIQUES.length);
  });

  it("le menu lit la table des titres, sans table d'icônes à lui", () => {
    const menu = lire(join(ADMIN, "nav-admin.tsx"));
    expect(menu).toContain("iconeRubrique(r.ecran)");
    expect(menu).not.toMatch(/const ICONES\b/);
  });

  it("le titre de chaque page où mène le menu porte l'icône de son entrée", () => {
    for (const rubrique of RUBRIQUES) {
      for (const onglet of rubrique.onglets) {
        const url = new URL(onglet.href, "https://thira.test");
        const source = lire(pageDe(url.pathname));
        const vue = url.searchParams.get("vue");
        if (url.pathname === "/admin/brief") {
          expect(source, onglet.href).toContain('rubrique={vue === "decisions" ? "decisions" : vue === "equipes" ? "comptes-rendus" : "bureau"}');
          expect(rubrique.ecran).toBe(vue === "decisions" ? "decisions" : vue === "equipes" ? "comptes-rendus" : "bureau");
        } else if (url.pathname === "/admin/autonomie") {
          expect(source, onglet.href).toContain("rubrique={vue==='ameliorations'?'produit':'dossiers'}");
          expect(rubrique.ecran).toBe(vue === "ameliorations" ? "produit" : "dossiers");
        } else {
          const titres = [...source.matchAll(/<TitreEcran rubrique="([^"]+)"/g)].map((m) => m[1]);
          expect(titres.length, onglet.href).toBeGreaterThan(0);
          expect(new Set(titres), onglet.href).toEqual(new Set([rubrique.ecran]));
        }
      }
    }
  });
});
