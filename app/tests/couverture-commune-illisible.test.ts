/**
 * Audit des pages et rôles du 02/12/2026, SP-07 : sur la couverture du réseau (supervision), une commune choisie dont la
 * lecture échoue était présentée comme non sélectionnée.
 *
 * `erreurCommune` était bien calculé, mais le rendu testait d'abord `!courante` : la lecture en erreur rendait `null`, et
 * la supervision lisait « Cliquez sur le nom d'une commune… » au lieu de l'alerte. Les trois cas se distinguent désormais :
 * aucun choix, code inconnu du référentiel, lecture impossible (le choix est conservé et nommé). Sans base : les lectures
 * sont simulées.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Reponse = { data: unknown; error: { message: string } | null; count?: number };
const banc = vi.hoisted(() => ({
  commune: { data: null, error: null } as { data: unknown; error: { message: string } | null },
  lecturesCommune: 0,
}));
vi.mock("@/app/admin/couverture/tableau-couverture", () => ({ TableauCouverture: () => null }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (nom: string): Promise<Reponse> =>
      nom === "is_super_admin" ? { data: true, error: null } : { data: [], error: null },
    from: (table: string) => {
      const chaine: Record<string, unknown> = {};
      for (const methode of ["select", "eq", "in", "ilike", "order", "range", "limit"]) chaine[methode] = () => chaine;
      chaine.maybeSingle = async () => {
        if (table === "reseau_communes") banc.lecturesCommune += 1;
        return table === "reseau_communes" ? banc.commune : { data: null, error: null };
      };
      chaine.then = (ok: (r: Reponse) => unknown, ko?: (e: unknown) => unknown) =>
        Promise.resolve({ data: [], error: null, count: 0 }).then(ok, ko);
      return chaine;
    },
  }),
}));

import Couverture from "@/app/admin/couverture/page";

const rendre = async (params: Record<string, string>) =>
  renderToStaticMarkup(await Couverture({ searchParams: Promise.resolve(params) }));
const texte = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");
const section = (html: string) => html.slice(html.indexOf('id="artisans-commune"'), html.indexOf('id="recherche-artisan"'));

beforeEach(() => {
  banc.commune = { data: null, error: null };
  banc.lecturesCommune = 0;
});

describe("SP-07 : une commune illisible n'est pas une commune non sélectionnée", () => {
  it("aucun choix : l'invitation à cliquer sur une commune", async () => {
    const html = section(await rendre({ departement: "91", metier: "plomberie" }));
    expect(texte(html)).toContain("Cliquez sur le nom d’une commune");
    expect(html).not.toContain('role="alert"');
    expect(banc.lecturesCommune).toBe(0);
  });

  it("commune lue : son nom et sa liste (vide ici), sans alerte", async () => {
    banc.commune = { data: { code: "91228", nom: "Évry-Courcouronnes", codes_postaux: ["91000"] }, error: null };
    const html = section(await rendre({ departement: "91", metier: "plomberie", commune: "91228" }));
    expect(texte(html)).toContain("Artisans qui interviennent à Évry-Courcouronnes");
    expect(texte(html)).toContain("Aucun artisan n’a une zone qui couvre cette commune");
    expect(html).not.toContain('role="alert"');
  });

  it("code inconnu du référentiel : dit tel quel, sans inviter à choisir ni conclure « aucun artisan »", async () => {
    const html = section(await rendre({ departement: "91", metier: "plomberie", commune: "91999" }));
    const t = texte(html);
    expect(t).toContain("Aucune commune ne porte le code 91999");
    expect(t).not.toContain("Cliquez sur le nom d’une commune");
    expect(t).not.toContain("Aucun artisan n’a une zone");
  });

  it("lecture de la commune en erreur : alerte nommant le choix conservé, ni invitation à choisir ni « aucun artisan »", async () => {
    banc.commune = { data: null, error: { message: "upstream request timeout" } };
    const html = section(await rendre({ departement: "91", metier: "plomberie", commune: "91228" }));
    const t = texte(html);
    expect(html).toContain('role="alert"');
    expect(t).toContain("La commune 91228 n’a pas pu être lue");
    expect(t).toContain("dans la commune 91228");
    expect(t).not.toContain("Cliquez sur le nom d’une commune");
    expect(t).not.toContain("Aucun artisan n’a une zone");
    // La reprise garde le choix : le lien « Réessayer » rouvre la même commune.
    expect(html).toMatch(/href="\/admin\/couverture\?[^"]*commune=91228[^"]*#artisans-commune"[^>]*>Réessayer/);
  });
});
