import { afterEach, describe, expect, it, vi } from "vitest";
import { estCleSiretValide, piecesAdministrativesManquantes } from "@/domaines/08-artisans/inscription";
import { verifierSiretDansLeRegistre } from "@/domaines/08-artisans/registre-siret";

const siret = "13002526500013";
const siren = siret.slice(0, 9);
const actif = { siret, etat_administratif: "A" };

afterEach(() => vi.unstubAllGlobals());

describe("contrôle du SIRET", () => {
  it("contrôle le SIREN, le SIRET et l’exception publiée par l’INSEE pour La Poste", () => {
    expect(estCleSiretValide(siret)).toBe(true);
    expect(estCleSiretValide("35600000041529")).toBe(true);
    expect(estCleSiretValide("13002526500014")).toBe(false);
    expect(estCleSiretValide("13002526600011")).toBe(false);
    expect(estCleSiretValide("00000000000000")).toBe(false);
  });

  it("confirme l’établissement actif exact même lorsque le siège est différent", async () => {
    const fetch = vi.fn(async () => Response.json({
      results: [{ siren, etat_administratif: "A", siege: { ...actif, siret: "13002526500047" }, matching_etablissements: [actif] }],
    }));
    vi.stubGlobal("fetch", fetch);
    expect(await verifierSiretDansLeRegistre(siret)).toBe("actif");
    const [url, options] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.href).toBe(`https://recherche-entreprises.api.gouv.fr/search?q=${siret}`);
    expect(options).toMatchObject({ cache: "no-store", redirect: "error" });
  });

  it("refuse un établissement fermé, le siège d’un autre SIRET et une réponse illisible", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ results: [{ siren, etat_administratif: "A", siege: { ...actif, etat_administratif: "F" } }] }))
      .mockResolvedValueOnce(Response.json({ results: [{ siren, etat_administratif: "A", siege: { ...actif, siret: "13002526500047" } }] }))
      .mockResolvedValueOnce(Response.json({ results: [{ siren }] }))
      .mockResolvedValueOnce(new Response("", { status: 429 }));
    vi.stubGlobal("fetch", fetch);
    expect(await verifierSiretDansLeRegistre(siret)).toBe("ferme");
    expect(await verifierSiretDansLeRegistre(siret)).toBe("introuvable");
    expect(await verifierSiretDansLeRegistre(siret)).toBe("introuvable");
    expect(await verifierSiretDansLeRegistre(siret)).toBe("indisponible");
    expect(await verifierSiretDansLeRegistre("13002526500014")).toBe("cle_invalide");
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it.each([
    { entreprise: "A", etablissement: null, attendu: "indisponible" },
    { entreprise: null, etablissement: "A", attendu: "indisponible" },
    { entreprise: "C", etablissement: "A", attendu: "ferme" },
  ])("exige deux états actifs (entreprise $entreprise, établissement $etablissement)", async ({ entreprise, etablissement, attendu }) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      results: [{ siren, etat_administratif: entreprise, matching_etablissements: [{ siret, etat_administratif: etablissement }] }],
    })));
    expect(await verifierSiretDansLeRegistre(siret)).toBe(attendu);
  });
});

it("demande les deux justificatifs en cours de validité", () => {
  expect(piecesAdministrativesManquantes([], "2026-12-29")).toEqual(["kbis", "urssaf"]);
  expect(piecesAdministrativesManquantes([
    { type: "kbis", expire_le: "2026-12-29" },
    { type: "urssaf", expire_le: "2026-12-28" },
  ], "2026-12-29")).toEqual(["urssaf"]);
  expect(piecesAdministrativesManquantes([{ type: "kbis", expire_le: null }], "2026-12-29")).toEqual(["kbis", "urssaf"]);
});
