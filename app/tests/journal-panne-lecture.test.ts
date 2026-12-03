/**
 * Audit des pages et rôles du 02/12/2026, SP-06 : une panne du Journal public était présentée comme une absence d'articles.
 *
 * La page ne lisait que `data` de la lecture des publications, changeait `null` en `[]` et affichait « Le premier article
 * arrive » : une base injoignable ressemblait trait pour trait à un journal qui n'a encore rien publié. Une seule série,
 * comme le demande le critère de clôture : succès avec articles, succès vide, lecture en erreur. Sans base : la lecture est
 * simulée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({
  reponse: { data: [] as unknown[] | null, error: null as { message: string } | null },
}));
vi.mock("@/components/chrome-public", () => ({ EnTetePublic: () => null, PiedPublic: () => null }));
vi.mock("@/components/image-journal", () => ({ ImageJournal: () => null }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => {
      const chaine: Record<string, unknown> = {};
      for (const methode of ["select", "eq", "order", "limit"]) chaine[methode] = () => chaine;
      chaine.then = (ok: (r: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(banc.reponse).then(ok, ko);
      return chaine;
    },
  }),
}));

import PageJournal from "@/app/journal/page";

const texte = async () =>
  renderToStaticMarkup(await PageJournal()).replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");

beforeEach(() => {
  banc.reponse = { data: [], error: null };
});

describe("SP-06 : le Journal distingue une panne de lecture d'un journal vide", () => {
  it("avec des articles : les cartes s'affichent", async () => {
    banc.reponse = {
      data: [{ id: "a1", titre: "Révision des loyers", slug: "revision", chapo: "Ce qui change.", publie_le: "2026-11-02", facebook_image_url: null }],
      error: null,
    };
    const html = await texte();
    expect(html).toContain("Révision des loyers");
    expect(html).not.toContain("Le premier article arrive");
    expect(html).not.toContain("indisponible");
  });

  it("journal réellement vide : l'état vide reste celui du premier article", async () => {
    const html = await texte();
    expect(html).toContain("Le premier article arrive");
    expect(html).not.toContain("indisponible");
  });

  it("lecture en erreur : la page annonce un journal indisponible, jamais « Le premier article arrive »", async () => {
    banc.reponse = { data: null, error: { message: "upstream request timeout" } };
    const rendu = renderToStaticMarkup(await PageJournal());
    const html = rendu.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(html).not.toContain("Le premier article arrive");
    expect(html).toContain("Le journal est momentanément indisponible");
    expect(rendu).toContain('role="alert"');
    expect(rendu).toContain('href="/journal"');
  });
});
