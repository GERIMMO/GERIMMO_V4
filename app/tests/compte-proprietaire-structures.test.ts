import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { lireStructures, SecuriteEtDonnees, VosStructures } from "@/app/agence/[orgId]/profil/reperes-compte";

const lecture = (tables: Record<string, unknown[] | null>) => ({ from: (table: string) => {
  const lignes = tables[table], reponse = lignes ? { data: lignes, error: null, count: lignes.length } : { data: null, error: { message: "indisponible" }, count: null };
  const q: unknown = new Proxy({}, { get: (_, cle) => cle === "then" ? (ok: (v: unknown) => void) => Promise.resolve(reponse).then(ok) : () => q });
  return q;
} }) as never;
const compte = (user: unknown) => ({ auth: { getUser: async () => ({ data: { user }, error: null }) } }) as never;

describe("« Mon compte » du propriétaire", () => {
  it("compte les biens et les lots de chaque structure, sans doubler un immeuble", async () => {
    const structures = await lireStructures(lecture({
      lots: [{ id: "l1", bien_id: "b1" }, { id: "l2", bien_id: "b1" }, { id: "l3", bien_id: "b2" }],
      detentions: [["d1", "l1", "p1"], ["d2", "l2", "p1"], ["d3", "l3", "p2"]].map(([id, lot_id, person_id]) => ({ id, lot_id, person_id, person: person_id === "p1" ? { nom: "Moreau", prenom: "Claire" } : { nom: "SCI Les Tilleuls", prenom: null } })),
    }), "org");
    expect(structures).toEqual([{ id: "p1", nom: "Claire Moreau", biens: 1, lots: 2 }, { id: "p2", nom: "SCI Les Tilleuls", biens: 1, lots: 1 }]);
  });
  it("dit qu'une lecture a échoué, au lieu d'annoncer « aucune structure »", async () => {
    const html = renderToStaticMarkup(await VosStructures({ supabase: lecture({ lots: null, detentions: [] }), orgId: "org", base: "/espace/org" }));
    expect(html).toContain("n’ont pas pu être lues");
    expect(html).not.toContain("Aucune structure");
  });
  it.each([[[], "Conseillée, pas encore activée"], [[{ status: "unverified" }], "Conseillée, pas encore activée"], [[{ status: "verified" }], "Activée"]])("ne dit la vérification en deux étapes activée que si elle est confirmée (%j)", async (factors, attendu) => {
    expect(renderToStaticMarkup(await SecuriteEtDonnees({ supabase: compte({ email: "a@example.com", factors }) }))).toContain(`<small>${attendu}</small>`);
  });
  it("ne prétend rien quand le compte ne se lit pas", async () => {
    expect(renderToStaticMarkup(await SecuriteEtDonnees({ supabase: compte(null) }))).toContain("État à lire sur la page de sécurité");
  });
});
