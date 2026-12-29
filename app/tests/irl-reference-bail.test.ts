import { beforeEach, describe, expect, it, vi } from "vitest";
import { indicePubliePourLeBail, lireParutionsIrl, serieIrlDuBail } from "@/lib/irl-reference-bail";
import { chercherReferenceIrlBail } from "@/app/actions/irl-reference-bail";
import { lireEtapeBail } from "@/lib/champs-etape-bail";

const banc = vi.hoisted(() => ({ acces: vi.fn(), serie: vi.fn(), lireBail: vi.fn(), zone: vi.fn() }));
vi.mock("@/lib/ged-acces", () => ({ verifierGerant: banc.acces }));
vi.mock("@/lib/ged", async (originale) => ({ ...(await originale<typeof import("@/lib/ged")>()), aujourdhuiParis: () => "2026-07-14" }));
vi.mock("@/lib/outils/irl-insee", () => ({ chargerSerieIrl: banc.serie }));

const orgId = "1b1658f2-4c1d-43e3-bf31-bac1d008cd4a";
const bailId = "df92abcd-5e69-4f5c-bb6f-4f58ceee55a1";
const ligne = (trimestre: number, date: string) => `<tr><td>2026</td><td>${trimestre}<sup>e</sup> trimestre</td><td>146,60</td><td>0 %</td><td>12/07/2026</td><td><p>${date}</p></td></tr>`;
const calendrier = `<table><caption>Valeurs de l'IRL en métropole sur le continent</caption><thead><tr><th>Publication par l'Insee</th></tr></thead><tbody>${ligne(2, "10/07/2026")}${ligne(1, "15/04/2026")}</tbody></table>`;
const serie = [{ annee: 2026, trimestre: "T1", valeur: 146.60 }, { annee: 2026, trimestre: "T2", valeur: 148.37 }] as const;

describe("Parution de l’IRL de référence du bail", () => {
  it("sélectionne l’indice déjà publié le 10 juillet, y compris avant le 15", () => {
    const parutions = lireParutionsIrl(calendrier);
    expect(indicePubliePourLeBail([...serie], parutions, "2026-07-09")).toMatchObject({ trimestre: "T1" });
    expect(indicePubliePourLeBail([...serie], parutions, "2026-07-10")).toMatchObject({ trimestre: "T2", publication: "2026-07-10" });
    expect(indicePubliePourLeBail([...serie], parutions, "2026-02-01")).toBeNull();
  });

  it("attend le calendrier officiel si la série a une parution plus récente", () => {
    const incomplet = lireParutionsIrl(calendrier.replace(ligne(2, "10/07/2026"), ""));
    expect(indicePubliePourLeBail([...serie], incomplet, "2026-07-11")).toBeNull();
    expect(lireParutionsIrl(calendrier.replace("10/07/2026", "31/07/2025"))).toEqual([]);
  });

  it.each([["75004", "metropole"], ["20000", "corse"], ["97200", "outre-mer"], ["97600", "outre-mer"], ["97500", null], [null, null]])("reconnaît la série du CP %s", (cp, zone) => {
    expect(serieIrlDuBail(cp)).toBe(zone);
  });

  it("enregistre le trimestre et son année, conserve un ancien trimestre et refuse un code forgé", () => {
    const actuel = { type: "nu", irl_trimestre: "2e trimestre 2025" };
    const form = new FormData();
    for (const [nom, valeur] of Object.entries({ loyer_hc: "700", charges: "50", depot_garantie: "500", jour_echeance: "5", revision_irl: "true", irl_valeur: "148,37" })) form.set(nom, valeur);
    const lire = (trimestre: string) => {
      form.set("irl_trimestre", trimestre);
      return lireEtapeBail("loyer", form, actuel, { meuble: false, surface: 40 });
    };
    expect(lire("T2 2026").patch).toMatchObject({ irl_trimestre: "T2 2026", irl_valeur: 148.37 });
    expect(lire("2e trimestre 2025").patch).toMatchObject({ irl_trimestre: "2e trimestre 2025" });
    expect(lire("T8 2026")).toMatchObject({ champErreur: "irl_trimestre", patch: null });
  });
});

describe("Proposition dans un brouillon autorisé", () => {
  const reseau = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", reseau.mockImplementation(async () => new Response(calendrier)));
    banc.serie.mockResolvedValue(serie);
    const requete = { select: () => requete, eq: banc.zone.mockImplementation(() => requete), maybeSingle: banc.lireBail };
    banc.acces.mockResolvedValue({ user: { id: "compte" }, supabase: { from: () => requete } });
    banc.lireBail.mockResolvedValue({ data: { id: bailId, etat: "brouillon", lot: { bien: { postal_code: "20000" } } }, error: null });
    return () => vi.unstubAllGlobals();
  });

  it("interroge la série de la Corse pour un brouillon de l’espace demandé", async () => {
    expect(await chercherReferenceIrlBail(orgId, bailId, "2026-07-12")).toMatchObject({ indice: { trimestre: "T2" }, provisoire: false, zone: "corse" });
    expect(banc.zone).toHaveBeenCalledWith("organization_id", orgId);
    expect(banc.serie).toHaveBeenCalledWith("corse");
  });

  it("propose seulement à titre provisoire quand la date du contrat est à venir", async () => {
    expect(await chercherReferenceIrlBail(orgId, bailId, "2027-01-20")).toMatchObject({ indice: { trimestre: "T2" }, provisoire: true });
  });

  it("n’interroge aucune source si le bail est absent de l’espace ou engagé", async () => {
    banc.lireBail.mockResolvedValueOnce({ data: null, error: null });
    expect(await chercherReferenceIrlBail(orgId, bailId, "2026-07-12")).toHaveProperty("erreur");
    banc.lireBail.mockResolvedValueOnce({ data: { etat: "actif" }, error: null });
    expect(await chercherReferenceIrlBail(orgId, bailId, "2026-07-12")).toHaveProperty("erreur");
    expect(reseau).not.toHaveBeenCalled();
    expect(banc.serie).not.toHaveBeenCalled();
  });
});
