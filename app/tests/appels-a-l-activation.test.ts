/**
 * Audit du 10/12 (FIN-09) : un bail activé en cours de mois n'avait aucun appel de loyer avant le 1er du mois suivant.
 * Les deux activations (contrat papier déposé, signature électronique) appellent maintenant `generer_appels_loyer`, la
 * fonction du bouton « Générer l'échéancier », juste après l'activation réussie.
 *
 * Ce fichier tient, sans base :
 *  1. l'aide `appelerLoyersApresActivation` : succès → rien à dire ; échec (erreur rendue ou levée) → écrit au journal
 *     du serveur et rendu en phrase, jamais avalé ;
 *  2. « Activer la location » (`activerBailPapierExistant`) : l'appel suit l'activation, un échec n'annule pas le succès
 *     mais se dit, une activation refusée n'appelle rien ;
 *  3. le dépôt du contrat signé (`deposerPieceBail`) appelle les loyers juste après `activer_bail_papier`.
 * La signature électronique est couverte dans `signature-bail-actions.test.ts` ; l'idempotence du générateur face au
 * cycle du 1er, sur la base, dans `cycle-mensuel.test.ts`.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  revalidate: vi.fn(),
  documentSigne: "doc-signe" as string | null,
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidate }));
vi.mock("@/lib/ged-acces", () => ({
  verifierGerant: async () => ({
    user: { id: "gerant" },
    role: "proprietaire_direct",
    supabase: {
      rpc: m.rpc,
      from: () => {
        const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { document_signe: m.documentSigne }, error: null }) };
        return q;
      },
    },
  }),
}));

import { activerBailPapierExistant } from "@/app/actions/baux";
import { APPELS_DIFFERES_APRES_ACTIVATION, appelerLoyersApresActivation } from "@/lib/appels-a-l-activation";

const ORG = "org-fin09";
const BAIL = "bail-fin09";
let journal: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.resetAllMocks();
  m.documentSigne = "doc-signe";
  m.rpc.mockResolvedValue({ data: 1, error: null });
  journal = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => journal.mockRestore());

describe("appelerLoyersApresActivation", () => {
  it("appelle la fonction du bouton « Générer l'échéancier » pour ce bail, et ne dit rien quand c'est fait", async () => {
    expect(await appelerLoyersApresActivation({ rpc: m.rpc } as never, BAIL)).toBeNull();
    expect(m.rpc).toHaveBeenCalledWith("generer_appels_loyer", { p_bail: BAIL });
    expect(journal).not.toHaveBeenCalled();
  });

  it("une erreur rendue par la base est écrite au journal et rendue en phrase", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "Organisation suspendue" } });
    expect(await appelerLoyersApresActivation({ rpc: m.rpc } as never, BAIL)).toBe(APPELS_DIFFERES_APRES_ACTIVATION);
    expect(journal).toHaveBeenCalledWith("[activation du bail] appels de loyer non générés", "Organisation suspendue");
  });

  it("une panne qui lève ne remonte pas : elle est écrite au journal et rendue en phrase", async () => {
    m.rpc.mockRejectedValue(new Error("réseau"));
    expect(await appelerLoyersApresActivation({ rpc: m.rpc } as never, BAIL)).toBe(APPELS_DIFFERES_APRES_ACTIVATION);
    expect(journal).toHaveBeenCalledWith("[activation du bail] appels de loyer non générés", "réseau");
  });

  it("la phrase dit que le cycle du 1er rattrape, et comment le faire tout de suite", () => {
    expect(APPELS_DIFFERES_APRES_ACTIVATION).toContain("cycle du 1er du mois");
    expect(APPELS_DIFFERES_APRES_ACTIVATION).toContain("« Générer l'échéancier »");
  });
});

describe("« Activer la location » (activerBailPapierExistant)", () => {
  const noms = () => m.rpc.mock.calls.map((c) => c[0]);

  it("l'activation réussie est suivie de l'appel des loyers du bail, dans cet ordre ; le message reste celui d'avant", async () => {
    expect(await activerBailPapierExistant(ORG, BAIL)).toEqual({ succes: "Le bail est actif." });
    expect(noms()).toEqual(["activer_bail_papier", "generer_appels_loyer"]);
    expect(m.rpc).toHaveBeenLastCalledWith("generer_appels_loyer", { p_bail: BAIL });
  });

  it("un échec de l'appel des loyers ne défait pas l'activation : succès, avec la phrase qui le dit", async () => {
    m.rpc.mockImplementation(async (nom: string) =>
      nom === "generer_appels_loyer" ? { data: null, error: { message: "panne" } } : { data: null, error: null });
    expect(await activerBailPapierExistant(ORG, BAIL)).toEqual({ succes: `Le bail est actif. ${APPELS_DIFFERES_APRES_ACTIVATION}` });
    expect(journal).toHaveBeenCalled();
    // Les écrans du bail sont rafraîchis comme après toute activation.
    expect(m.revalidate).toHaveBeenCalledWith(`/agence/${ORG}/baux/${BAIL}`);
  });

  it("une activation refusée n'appelle aucun loyer", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "Mise en location bloquée : Surface manquante" } });
    expect((await activerBailPapierExistant(ORG, BAIL)).erreur).toContain("Surface manquante");
    expect(noms()).toEqual(["activer_bail_papier"]);
  });

  it("sans contrat signé à activer, rien n'est appelé", async () => {
    m.documentSigne = null;
    expect((await activerBailPapierExistant(ORG, BAIL)).erreur).toContain("Rechargez la fiche");
    expect(m.rpc).not.toHaveBeenCalled();
  });
});

describe("le dépôt du contrat signé (deposerPieceBail)", () => {
  const source = readFileSync("src/app/actions/baux.ts", "utf8");

  it("appelle les loyers juste après une activation réussie, et dit un échec dans le message de succès", () => {
    const activation = source.indexOf('supabase.rpc("activer_bail_papier", {\n      p_org: orgId, p_bail: bailId, p_document: res.documentId,');
    expect(activation).toBeGreaterThan(0);
    const suite = source.slice(activation, activation + 1000);
    expect(suite).toMatch(/if \(error\) return \{ erreur: sansJargon\(error\.message\) \};\s+\/\/ Audit du 10\/12 \(FIN-09\)[^\n]*\n\s+const appelsDifferes = await appelerLoyersApresActivation\(supabase, bailId\);/);
    expect(suite).toContain('(appelsDifferes ? ` ${appelsDifferes}` : "")');
  });

  it("les deux activations papier passent par la même aide", () => {
    expect(source.match(/await appelerLoyersApresActivation\(supabase, bailId\)/g)).toHaveLength(2);
  });
});
