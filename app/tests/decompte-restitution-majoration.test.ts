/**
 * LE DÉCOMPTE DE RESTITUTION DIT AUSSI QUAND LA MAJORATION N'EST PAS DUE — audit « droit visible » du 01/12/2026, défaut 5.
 *
 * Le défaut : la rubrique « Mentions » du décompte de restitution rappelait la majoration de 10 % du loyer mensuel hors
 * charges par période mensuelle commencée en retard, sans l'exception que l'article 22 de la loi du 6 juillet 1989 prévoit
 * dans la phrase suivante (lu sur Légifrance le 01/12/2026) : « Cette majoration n'est pas due lorsque l'origine du défaut
 * de restitution dans les délais résulte de l'absence de transmission par le locataire de l'adresse de son nouveau
 * domicile. » Le résumé de la notice fourni par Gerimmo (lib/documents/modeles/notice.ts) la donnait déjà : le décompte
 * reprend sa formulation, mot pour mot.
 */
import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contexte, personne } from "./fixtures/contexte-document";

vi.mock("@/lib/documents/modeles/communs", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  chargerContexteBail: vi.fn(),
  signatureOrganisation: vi.fn(async () => null),
}));
import { chargerContexteBail, type ContexteBail } from "@/lib/documents/modeles/communs";
import { assemblerDecompteRestitution } from "@/lib/documents/modeles/decompte-restitution";
import type { Assemblage } from "@/lib/documents/modeles";

type Ligne = Record<string, unknown>;
/** Une base simulée minimale : chaque table rend toutes ses lignes ; `maybeSingle` la première. */
function base(tables: Record<string, Ligne[]>): SupabaseClient {
  const requete = (table: string) => {
    const lignes = tables[table] ?? [];
    const q: Record<string, unknown> = {
      then: (ok: (x: unknown) => unknown) => Promise.resolve({ data: lignes, error: null }).then(ok),
      maybeSingle: async () => ({ data: lignes[0] ?? null, error: null }),
    };
    for (const op of ["select", "eq", "is", "in", "not", "or", "order", "limit", "range", "gte", "lt", "lte"]) q[op] = () => q;
    return q;
  };
  return { from: requete, rpc: requete } as unknown as SupabaseClient;
}
function succes(r: Assemblage) {
  if ("erreur" in r) throw new Error(r.erreur);
  return r;
}
const texteDe = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/[  ]/g, " ").replace(/\s+/g, " ").replace(/ ([.,])/g, "$1");

let ctx: ContexteBail;
beforeEach(() => {
  ctx = contexte();
  ctx.bail.etat = "termine";
  ctx.bail.loyer_hc = 890;
  ctx.bailleurs = [{ ...personne({ id: "prop", nom: "Moreau", prenom: "Claire" }), quote_part: 100 }];
  vi.mocked(chargerContexteBail).mockImplementation(async () => ctx);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-24T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const organisation = { id: "org", type: "proprietaire_direct", name: "Parc de Claire Moreau", address_line1: "8 avenue des Tilleuls", postal_code: "69006", city: "Lyon", telephone: null, email_contact: null };
const tables = (delai: 1 | 2) => ({
  organizations: [organisation],
  restitutions: [{ id: "r1", date_remise_cles: "2026-10-08", delai_mois: delai, depot: 890, impayes: 0, trop_percu: 0, statut: "finalise", solde: 890, date_emission: "2026-10-20", sans_edl_entree: false }],
  retenues: [],
});
const EXCEPTION = "cette majoration n'est pas due si le retard vient de ce que le locataire n'a pas communiqué l'adresse de son nouveau domicile";

describe("défaut 5 — la majoration de retard et son exception", () => {
  it.each([1, 2] as const)("délai de %i mois : la majoration, puis l'exception du nouveau domicile, dans la même phrase", async (delai) => {
    const texte = texteDe(succes(await assemblerDecompteRestitution(base(tables(delai)), "org", "b1")).document.html);
    expect(texte).toContain(
      `Le dépôt de garantie est restitué dans un délai maximal de ${delai} mois à compter de la remise des clés (un mois lorsque l'état des lieux de sortie est conforme à celui d'entrée, deux mois sinon). ` +
      "À défaut de restitution dans le délai imparti, le solde dû au locataire est majoré d'une somme égale à 10 % du loyer mensuel hors charges (soit 89,00 €) " +
      `pour chaque période mensuelle commencée en retard ; ${EXCEPTION} (article 22 de la loi du 6 juillet 1989).`,
    );
  });

  it("même formulation que le résumé de la notice fourni par Gerimmo", () => {
    expect(readFileSync("src/lib/documents/modeles/notice.ts", "utf8")).toContain(`${EXCEPTION}.`);
  });
});
