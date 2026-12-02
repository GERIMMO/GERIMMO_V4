import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const catalogue = vi.hoisted(() => ({ data: [] as { data_type: string; libelle: string }[] | null, error: null as null | { message: string } }));
const from = vi.hoisted(() => vi.fn(() => ({ select: () => ({ order: async () => catalogue }) })));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, from }) }));
import { simulerConservation } from "@/app/actions/retention";

beforeEach(() => {
  vi.resetAllMocks();
  from.mockImplementation(() => ({ select: () => ({ order: async () => catalogue }) }));
  catalogue.data = [{ data_type: "invitation:locataire", libelle: "Invitations" }];
  catalogue.error = null;
});
describe("bilan de conservation sans suppression", () => {
  it.each([false, null, "true"])("refuse les droits non confirmés (%s)", async data => {
    rpc.mockResolvedValue({ data, error: null });
    expect((await simulerConservation()).erreur).toBeTruthy();
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("ne retourne que le bilan et n'appelle aucune purge", async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: {
      categories: [{ categorie: "invitation:locataire", echus: 2, actif: false, duree_mois: 3, libelle: "Invitations" }],
      preuves_protegees: 8, suppressions: 0,
    }, error: null });
    expect(await simulerConservation()).toMatchObject({ preuves_protegees: 8, categories: [expect.objectContaining({ echus: 2 })] });
    expect(rpc.mock.calls.map(c => c[0])).toEqual(["is_permanent_super_admin", "simuler_conservation_contacts"]);
  });
  it.each([null, { suppressions: 1, categories: [] }, { suppressions: 0, categories: null }])("refuse un résultat inattendu", async data => {
    rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data, error: null });
    expect((await simulerConservation()).erreur).toContain("indisponible");
  });
  // Audit « concurrent hostile » du 02/12/2026 : 46 catégories listées pour 58 au catalogue, sans explication. Le bilan
  // dit désormais lesquelles il ne compte pas (les registres techniques, nettoyés chaque nuit).
  it("nomme les catégories du catalogue que le bilan ne compte pas", async () => {
    catalogue.data = [
      { data_type: "invitation:locataire", libelle: "Invitations" },
      { data_type: "journal:tech_log", libelle: "Journal technique" },
      { data_type: "journal:cron_job_run_details", libelle: "Exécutions du planificateur de la base" },
    ];
    rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: {
      categories: [{ categorie: "invitation:locataire", echus: 2, actif: false, duree_mois: 3, libelle: "Invitations" }],
      preuves_protegees: 0, suppressions: 0,
    }, error: null });
    const bilan = await simulerConservation();
    expect(bilan.hors_bilan?.map((h) => h.categorie)).toEqual(["journal:tech_log", "journal:cron_job_run_details"]);
  });
  it("dit qu'il n'a pas pu relire le catalogue plutôt que d'inventer un écart", async () => {
    catalogue.data = null;
    catalogue.error = { message: "panne" };
    rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: { categories: [], preuves_protegees: 0, suppressions: 0 }, error: null });
    expect((await simulerConservation()).hors_bilan).toBeNull();
  });
});
