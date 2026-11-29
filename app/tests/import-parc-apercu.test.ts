import { beforeEach, expect, it, vi } from "vitest";
import { lireCsv } from "@/lib/import-parc";
import { importerParc } from "@/app/actions/import-parc";

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/ged-acces", () => ({
  verifierGerant: async () => ({
    supabase: { rpc, from },
    user: { id: "fictif" },
    role: "proprietaire_direct",
  }),
}));

function simulerParc(parc: Record<string, unknown[]>) {
  from.mockImplementation((table) => {
    const data = parc[table] ?? [];
    const chaine = {
      select: () => chaine,
      eq: (champ: string, valeur: string) => {
        expect(champ).toBe("organization_id");
        expect(valeur).toBe("fictif");
        return chaine;
      },
      order: () => chaine,
      range: async (debut: number, fin: number) => ({ data: data.slice(debut, fin + 1), error: null, count: data.length }),
    };
    return chaine;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  simulerParc({});
});

it("repère deux doublons sur 100 biens et conserve la correction avant validation", async () => {
  rpc.mockImplementation(async (_nom, { p_lignes }) => ({
    data: p_lignes.map((_: unknown, i: number) => ({ ligne: i + 1, statut: "ok" })),
  }));
  const entete = "bien;type;adresse;code_postal;ville;lot;proprietaire_nom";
  const biens = Array.from({ length: 100 }, (_, i) =>
    `Bien ${i + 1};appartement;${i + 1} rue Fictive;75001;Paris;Logement;Martin`
  );
  const depot = new FormData();
  depot.set("contenu", [entete, ...biens, biens[9], biens[23]].join("\n"));
  const apercu = await importerParc("fictif", {}, depot);
  expect(rpc.mock.calls[0][1].p_controle_seulement).toBe(true);
  expect(apercu.resultats?.slice(-2)).toEqual([
    expect.objectContaining({ ligne: 101, statut: "doublon", message: expect.stringContaining("10") }),
    expect.objectContaining({ ligne: 102, statut: "doublon", message: expect.stringContaining("24") }),
  ]);

  const edition = new FormData();
  edition.set("corriger", "100");
  edition.set("correction-adresse", '100 rue "Épreuve"; bâtiment A');
  const correction = await importerParc("fictif", apercu, edition);
  expect(rpc.mock.calls[1][1].p_controle_seulement).toBe(true);
  expect(correction).toMatchObject({ succes: true });
  expect(correction).not.toHaveProperty("lignes");
  const csv = lireCsv(correction.contenu!);
  expect("lignes" in csv && csv.lignes[99].adresse).toBe('100 rue "Épreuve"; bâtiment A');

  const confirmation = new FormData();
  confirmation.set("bascule", "1");
  await importerParc("fictif", correction, confirmation);
  const { p_lignes, p_controle_seulement } = rpc.mock.calls[2][1];
  expect(p_controle_seulement).toBe(false);
  expect(p_lignes).toHaveLength(100);
  expect(p_lignes[99].adresse).toBe('100 rue "Épreuve"; bâtiment A');
});

it("repère les mêmes biens et lots malgré la casse ou les espaces, et distingue les titulaires", async () => {
  rpc.mockImplementation(async (_nom, { p_lignes }) => ({ data: p_lignes.map((_: unknown, i: number) => ({ ligne: i + 1, statut: "ok" })) }));
  const depot = new FormData();
  depot.set("contenu", [
    "bien;type;adresse;code_postal;ville;lot;proprietaire_nom",
    "Bien A;appartement;1 rue X;75001;Paris;Lot 1;Martin",
    "bien a;appartement;1  rue x;75001;PARIS;lot 1;Martin",
    "bien a;appartement;1  rue x;75001;PARIS;lot 1;Autre titulaire",
    "Bién A;appartement;1 rue X;75001;Paris;Lot 1;Martin",
  ].join("\n"));
  const apercu = await importerParc("fictif", {}, depot);
  expect(apercu.resultats?.map(r => [r.ligne, r.statut])).toEqual([[1, "ok"], [2, "doublon"], [3, "ok"], [4, "ok"]]);
});

it("signale un bien ou un lot existant, sans attribuer un résultat d’import à l’aperçu", async () => {
  const bien = { id: "b", nom: "Bien É", address_line1: "1  rue X", postal_code: "75001", city: "Paris", archived_at: null };
  simulerParc({
    biens: [bien, { ...bien, id: "a", nom: "Homonyme" }, { ...bien, id: "b2", nom: "Homonyme" }],
    lots: [{ id: "l", bien_id: "b", nom: "Lot 1" }],
  });
  rpc.mockImplementation(async (_nom, { p_lignes }) => ({
    data: p_lignes.map((_: unknown, i: number) => ({ ligne: i + 1, statut: "ok", bien_id: null, lot_id: null })),
  }));
  const depot = new FormData();
  depot.set("contenu", [
    "bien;type;adresse;code_postal;ville;lot;proprietaire_nom",
    "bien E\u0301;appartement;1 rue x;75001;PARIS;lot 1;Martin",
    "Bien É;appartement;1 rue X;75001;Paris;Lot 2;Martin",
    "Homonyme;appartement;1 rue X;75001;Paris;Lot 3;Martin",
  ].join("\n"));
  const apercu = await importerParc("fictif", {}, depot);
  expect(apercu.resultats?.map(r => [r.existant, r.bien_id, r.lot_id])).toEqual([
    ["lot", null, null], ["bien", null, null], [undefined, null, null],
  ]);
  expect(rpc).toHaveBeenCalledOnce();
  expect(rpc.mock.calls[0][1].p_controle_seulement).toBe(true);
});
