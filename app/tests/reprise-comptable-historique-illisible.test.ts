/**
 * Audit des pages et rôles du 02/12/2026, PA-ERREUR-05 : « Reprendre mes comptes » affichait « aucune reprise » et le
 * formulaire quand l'historique des reprises était illisible.
 *
 * La page ne lisait que `data` de `reprises_portefeuille` et changeait `null` en `[]` : une panne se présentait comme une
 * première utilisation, formulaire de contrôle et de bascule ouvert. Or une bascule est définitive : sur la foi d'un
 * historique illisible, le responsable pouvait engager une seconde reprise. Attendu : l'historique est dit indisponible,
 * le formulaire n'est pas proposé, une reprise permet de relire ; la lecture revenue, la reprise existante réapparaît.
 * Sans base : la lecture est simulée et le formulaire remplacé par une pastille.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({
  reponse: { data: [] as unknown[] | null, error: null as { message: string } | null },
}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("introuvable"); } }));
vi.mock("@/app/agence/[orgId]/comptabilite/reprise/formulaire-reprise", () => ({
  FormulaireReprise: () => createElement("form", { "data-test": "formulaire-reprise" }),
}));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({
    role: "admin_agence",
    estProprietaire: false,
    organisation: { type: "agence", name: "Agence fictive" },
    supabase: {
      from: () => {
        const chaine: Record<string, unknown> = {};
        for (const methode of ["select", "eq", "order", "limit"]) chaine[methode] = () => chaine;
        chaine.then = (ok: (r: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(banc.reponse).then(ok, ko);
        return chaine;
      },
    },
  }),
}));

import PageRepriseComptable from "@/app/agence/[orgId]/comptabilite/reprise/page";

const rendre = async () =>
  renderToStaticMarkup(await PageRepriseComptable({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({}) } as never));
const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");

beforeEach(() => {
  banc.reponse = { data: [], error: null };
});

describe("PA-ERREUR-05 : un historique de reprise illisible n'est pas une première reprise", () => {
  it("première utilisation (lecture réussie, rien) : « aucune reprise » et le formulaire", async () => {
    const html = await rendre();
    expect(texte(html)).toContain("aucune reprise");
    expect(html).toContain('data-test="formulaire-reprise"');
    expect(html).not.toContain('role="alert"');
  });

  it("historique illisible : ni « aucune reprise » ni formulaire ; une alerte et une reprise", async () => {
    banc.reponse = { data: null, error: { message: "upstream request timeout" } };
    const html = await rendre();
    const t = texte(html);
    expect(t).not.toContain("aucune reprise");
    expect(t).toContain("historique indisponible");
    expect(html).toContain('role="alert"');
    expect(t).toContain("L’historique de vos reprises n’a pas pu être lu");
    // Une bascule est définitive : aucun geste n'est proposé sur la foi d'une lecture qui n'a pas abouti.
    expect(html).not.toContain('data-test="formulaire-reprise"');
    expect(html).toMatch(/href="\/agence\/org\/comptabilite\/reprise"[^>]*>Réessayer/);
  });

  it("lecture revenue : la reprise existante réapparaît, sans alerte", async () => {
    banc.reponse = {
      data: [{ id: "r1", statut: "basculee", date_bascule: "2026-11-01", tresorerie_annoncee: "42000.50", basculee_le: "2026-11-02", totaux: null }],
      error: null,
    };
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain("reprise le 02/11/2026");
    expect(t).toContain("Une balance a déjà été reprise");
    expect(t).not.toContain("historique indisponible");
    expect(html).not.toContain('role="alert"');
  });
});
