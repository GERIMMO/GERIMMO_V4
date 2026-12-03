/**
 * SP-10 (audit Codex du 02/12/2026) — ENREGISTRER UN ARTICLE NE LE DÉPUBLIE JAMAIS SUR UNE LECTURE MANQUÉE.
 *
 * Constat : `enregistrerPublication` lisait le statut de l'article sans regarder l'erreur de la lecture. Lecture en
 * échec : `data` nul, donc « pas paru », donc statut « brouillon » écrit par la mise à jour suivante. Un article publié
 * quittait le Journal sous le message « Brouillon enregistré. », sans que personne ait demandé son retrait.
 *
 * Attendu : une lecture en échec, ou un article disparu, refuse la sauvegarde sans rien écrire et rend la saisie ; seule
 * la demande explicite « passer en brouillon » dépublie. La mise à jour ne vaut que pour le statut lu : si l'article a
 * changé de statut entre-temps (paru ou retiré depuis un autre onglet), rien n'est écrit et l'écran le dit.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({
  lecture: { data: null as Record<string, unknown> | null, error: null as { message: string } | null },
  /** Lignes que la mise à jour touche (vide : le statut a changé depuis la lecture). */
  touchees: null as { id: string }[] | null,
  mises: [] as { valeurs: Record<string, unknown>; filtres: Record<string, unknown> }[],
  journal: [] as unknown[],
  revalider: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: banc.revalider }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (fn: string, args: unknown) => {
      if (fn === "journaliser_supervision") banc.journal.push(args);
      return { data: true, error: null };
    },
    from: () => {
      const filtres: Record<string, unknown> = {};
      let valeurs: Record<string, unknown> | null = null;
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => { filtres[c] = v; return q; },
        update: (v: Record<string, unknown>) => { valeurs = v; return q; },
        maybeSingle: async () => banc.lecture,
        then: (suite: (r: unknown) => unknown) => {
          if (valeurs) banc.mises.push({ valeurs, filtres });
          const touchees = banc.touchees ?? [{ id: String(filtres.id) }];
          if (valeurs && touchees.length) banc.lecture = { data: { ...banc.lecture.data, statut: valeurs.statut }, error: null };
          return Promise.resolve({ data: touchees, error: null }).then(suite);
        },
      };
      return q;
    },
  }),
}));

import { enregistrerPublication } from "@/app/actions/publications";

const ID = "55555555-5555-4555-8555-555555555555";
const saisie = (champs: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ titre: "Réviser un loyer en 2026", corps: "Texte fictif", ...champs })) f.set(k, v);
  return f;
};

beforeEach(() => {
  banc.lecture = { data: { statut: "publiee", slug: "reviser-un-loyer-en-2026" }, error: null };
  banc.touchees = null;
  banc.mises = [];
  banc.journal = [];
  banc.revalider.mockReset();
});

describe("SP-10 : sauvegarde d'un article dont le statut ne se lit pas", () => {
  it("article publié, lecture du statut en échec : refus, rien n'est écrit, la saisie revient, l'article reste en ligne", async () => {
    banc.lecture = { data: null, error: { message: "connexion interrompue" } };
    const r = await enregistrerPublication(ID, {}, saisie());
    expect(r.erreur).toBe("Le statut de l’article n’a pas pu être lu : rien n’a été enregistré et l’article garde son statut. Réessayez dans un instant.");
    expect(r.succes).toBeUndefined();
    expect(r.valeurs).toMatchObject({ titre: "Réviser un loyer en 2026", corps: "Texte fictif" });
    expect(banc.mises).toEqual([]);
    expect(banc.journal).toEqual([]);
    expect(banc.revalider).not.toHaveBeenCalled();
  });

  it("article disparu (lecture vide) : refus, rien n'est écrit", async () => {
    banc.lecture = { data: null, error: null };
    const r = await enregistrerPublication(ID, {}, saisie());
    expect(r.erreur).toBe("Cet article est introuvable : il a peut-être été supprimé. Rien n’a été enregistré.");
    expect(r.valeurs).toBeDefined();
    expect(banc.mises).toEqual([]);
  });

  it("témoin : article publié, lecture réussie, sauvegarde ordinaire — il reste publié", async () => {
    const r = await enregistrerPublication(ID, {}, saisie());
    expect(r.succes).toBe("Modifications enregistrées. L’article reste en ligne.");
    expect(banc.mises).toHaveLength(1);
    expect(banc.mises[0].valeurs.statut).toBe("publiee");
    // La mise à jour ne vaut que pour le statut lu (vérifié dans la même requête que l'écriture).
    expect(banc.mises[0].filtres).toEqual({ id: ID, statut: "publiee" });
  });

  it("seule la demande explicite « passer en brouillon » dépublie", async () => {
    const r = await enregistrerPublication(ID, {}, saisie({ passer_en_brouillon: "oui" }));
    expect(r.succes).toBe("Article passé en brouillon : il n’est plus dans le journal.");
    expect(banc.mises[0].valeurs.statut).toBe("brouillon");
  });

  it("une proposition ou un brouillon s'enregistre en brouillon, comme avant", async () => {
    banc.lecture = { data: { statut: "proposee", slug: null }, error: null };
    expect((await enregistrerPublication(ID, {}, saisie())).succes).toBe("Brouillon enregistré.");
    expect(banc.mises[0]).toMatchObject({ valeurs: { statut: "brouillon" }, filtres: { id: ID, statut: "proposee" } });
  });

  it("statut changé entre la lecture et l'écriture (parution ou retrait ailleurs) : rien n'est écrit, l'écran le dit", async () => {
    banc.touchees = [];
    const r = await enregistrerPublication(ID, {}, saisie());
    expect(r.erreur).toBe("Le statut de cet article vient de changer (parution ou retrait depuis un autre écran) : rien n’a été enregistré. Rechargez la page, puis enregistrez de nouveau.");
    expect(r.succes).toBeUndefined();
    expect(r.valeurs).toBeDefined();
    expect(banc.journal).toEqual([]);
  });
});
