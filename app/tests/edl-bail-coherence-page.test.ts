/**
 * PA-EDL-02 (audit Codex du 02/12/2026) — LA PAGE D'UN ÉTAT DES LIEUX N'EXISTE QUE SOUS SON PROPRE BAIL.
 *
 * Constat : `/baux/BAIL_B/edl/EDL_A` répondait 200 et présentait EDL_A avec le locataire et le logement du bail B ; les
 * formulaires de la page portaient BAIL_B. Conduite retenue : « introuvable » (404), comme pour un état des lieux d'un
 * autre espace. Aucune adresse émise par l'application ne forme ce couple (toutes partent de `etats_des_lieux.bail_id`) :
 * une redirection n'aurait servi qu'une adresse modifiée à la main, et aurait changé de dossier sous les yeux de qui la
 * suivait. Les actions refusent le même couple (tests/edl-bail-coherence-base.test.ts).
 *
 * La base est simulée par un petit jeu de lignes filtré par les `.eq()` de la page : ce que la page DEMANDE décide de ce
 * qu'elle reçoit, comme sous PostgREST.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "11111111-1111-4111-8111-111111111111";
const BAIL_A = "22222222-2222-4222-8222-222222222222", BAIL_B = "33333333-3333-4333-8333-333333333333";
const EDL_A = "44444444-4444-4444-8444-444444444444";

const banc = vi.hoisted(() => ({ lectures: [] as { table: string; filtres: Record<string, unknown> }[] }));

const LIGNES: Record<string, Record<string, unknown>[]> = {
  etats_des_lieux: [{ id: EDL_A, bail_id: BAIL_A, organization_id: ORG, type: "entree", etat: "brouillon", date_edl: "2026-11-02" }],
  baux: [
    { id: BAIL_A, organization_id: ORG, lot: { id: "lot-a", nom: "Logement A", bien_id: "bien-a" }, locataire: { nom: "Locataire", prenom: "A" } },
    { id: BAIL_B, organization_id: ORG, lot: { id: "lot-b", nom: "Logement B", bien_id: "bien-b" }, locataire: { nom: "Locataire", prenom: "B" } },
  ],
};

function client() {
  return {
    from(table: string) {
      const filtres: Record<string, unknown> = {};
      banc.lectures.push({ table, filtres });
      const resultat = () => (LIGNES[table] ?? []).filter((l) => Object.entries(filtres).every(([c, v]) => !(c in l) || l[c] === v));
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => { filtres[c] = v; return q; },
        order: () => q,
        limit: () => q,
        maybeSingle: async () => ({ data: resultat()[0] ?? null, error: null }),
        then: (suite: (r: unknown) => unknown) => Promise.resolve({ data: resultat(), error: null, count: 0 }).then(suite),
      };
      return q;
    },
  };
}

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); }, redirect: (c: string) => { throw new Error(`REDIRECTION ${c}`); } }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase: client(), estProprietaire: true, user: { id: "gerant" }, role: "proprietaire_direct", traverseeLectureSeule: false }),
}));
vi.mock("@/app/actions/edl", () => ({ enregistrerAnnexesEdl: vi.fn() }));

import PageEdl from "@/app/agence/[orgId]/baux/[bailId]/edl/[edlId]/page";

const ouvrir = (bailId: string) => PageEdl({ params: Promise.resolve({ orgId: ORG, bailId, edlId: EDL_A }) } as never);

describe("PA-EDL-02 : la page d'un état des lieux sous un bail qui n'est pas le sien", () => {
  beforeEach(() => { banc.lectures = []; });

  it("EDL A sous le bail B : introuvable (404), sans lire ni présenter le contexte du bail B", async () => {
    await expect(ouvrir(BAIL_B)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(banc.lectures.map((l) => l.table)).toEqual(["etats_des_lieux"]);
  });

  it("EDL A sous son bail A : la page se construit, et lit l'état des lieux par son bail ET son espace", async () => {
    await expect(ouvrir(BAIL_A)).resolves.toBeTruthy();
    expect(banc.lectures[0]).toEqual({ table: "etats_des_lieux", filtres: { id: EDL_A, bail_id: BAIL_A, organization_id: ORG } });
  });
});
