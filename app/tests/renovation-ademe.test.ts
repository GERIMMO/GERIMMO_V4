/**
 * RÉNOVATION — lecture d'un DPE auprès de l'ADEME (29/11/2026, décision du dirigeant). Forme des réponses relevée sur le
 * service le 29/11/2026 (livrables/aides-20261129/MEMO-AIDES-RENOVATION.md, § 10) ; le numéro d'exemple est un DPE public
 * des données ouvertes. Aucun appel réseau : le transport est simulé.
 */
import { describe, expect, it } from "vitest";
import { lireDpeAdeme, normaliserNumeroDpe, type Transport } from "../src/lib/renovation/ademe";

const NUMERO = "2669E0081199X";
const LIGNE = { numero_dpe: NUMERO, date_etablissement_dpe: "2026-01-12", date_fin_validite_dpe: "2036-01-11", etiquette_dpe: "E", etiquette_ges: "E", type_batiment: "appartement", annee_construction: 1965, surface_habitable_logement: 73.9, adresse_ban: "13bis Rue Saint Isidore 69003 Lyon", code_postal_ban: "69003", _score: null };
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });

/** Un transport qui répond selon le jeu et le filtre, et consigne chaque appel. */
function transportDe(reponses: (jeu: string, filtre: string) => Response | Promise<Response>) {
  const appels: { url: string; init: RequestInit }[] = [];
  const transport: Transport = async (url, init) => {
    appels.push({ url, init });
    const m = /datasets\/([^/]+)\/lines\?.*&(numero_dpe(?:_remplace)?_eq)=/.exec(url)!;
    return reponses(m[1], m[2]);
  };
  return { transport, appels };
}
const vide = () => json({ total: 0, results: [] });

describe("numéro d'un DPE", () => {
  it("13 caractères : quatre chiffres, une lettre, sept chiffres, une lettre ; espaces, points et tirets tolérés", () => {
    expect(normaliserNumeroDpe("2669E0081199X")).toBe(NUMERO);
    expect(normaliserNumeroDpe(" 2669 e 0081199 x ")).toBe(NUMERO);
    expect(normaliserNumeroDpe("2669-E-0081199-X")).toBe(NUMERO);
    for (const faux of ["", "2669E008119X", "2669E00811999X", "E6690081199X2", "2669E0081199", "' or 1=1", null, 42]) expect(normaliserNumeroDpe(faux)).toBeNull();
  });
});

describe("lireDpeAdeme", () => {
  it("trouve le DPE dans les logements existants et rend ses champs ; n'envoie que le numéro, à data.ademe.fr", async () => {
    const { transport, appels } = transportDe((jeu, filtre) => jeu === "dpe03existant" && filtre === "numero_dpe_eq" ? json({ total: 1, results: [LIGNE] }) : vide());
    const r = await lireDpeAdeme(NUMERO, transport);
    expect(r).toEqual({ etat: "trouve", remplacePar: null, dpe: { numero: NUMERO, nature: "existant", classe: "E", classeGes: "E", etabliLe: "2026-01-12", finValidite: "2036-01-11", typeBatiment: "appartement", anneeConstruction: 1965, surface: 73.9, adresse: "13bis Rue Saint Isidore 69003 Lyon", codePostal: "69003", remplace: null } });
    expect(appels).toHaveLength(4);
    for (const a of appels) {
      const url = new URL(a.url);
      expect(url.origin).toBe("https://data.ademe.fr");
      expect(url.pathname).toMatch(/^\/data-fair\/api\/v1\/datasets\/(dpe03existant|dpe02neuf)\/lines$/);
      // Rien d'autre que le numéro, la sélection de colonnes et la taille.
      expect([...url.searchParams.keys()].sort()).toEqual(["select", "size", url.searchParams.has("numero_dpe_eq") ? "numero_dpe_eq" : "numero_dpe_remplace_eq"].sort());
      expect(url.searchParams.get("numero_dpe_eq") ?? url.searchParams.get("numero_dpe_remplace_eq")).toBe(NUMERO);
      expect(a.init).toMatchObject({ method: "GET", redirect: "error", cache: "no-store" });
      expect(a.init.headers).toEqual({ Accept: "application/json" });
      expect(a.init.body).toBeUndefined();
    }
  });

  it("trouve un logement neuf ; signale le DPE plus récent qui le remplace", async () => {
    const { transport } = transportDe((jeu, filtre) =>
      jeu === "dpe02neuf" && filtre === "numero_dpe_eq" ? json({ total: 1, results: [{ ...LIGNE, etiquette_dpe: "B", numero_dpe_remplace: "2569E0000001A" }] })
      : jeu === "dpe03existant" && filtre === "numero_dpe_remplace_eq" ? json({ total: 1, results: [{ numero_dpe: "2769E0000002B" }] }) : vide());
    const r = await lireDpeAdeme(NUMERO, transport);
    expect(r).toMatchObject({ etat: "trouve", remplacePar: "2769E0000002B", dpe: { nature: "neuf", classe: "B", remplace: "2569E0000001A" } });
  });

  it("numéro absent des deux jeux : introuvable ; un jeu en défaut sans résultat ailleurs : indisponible, jamais « introuvable »", async () => {
    expect(await lireDpeAdeme(NUMERO, transportDe(vide).transport)).toEqual({ etat: "introuvable" });
    expect(await lireDpeAdeme(NUMERO, transportDe(jeu => jeu === "dpe02neuf" ? json({ erreur: "trop de requêtes" }, 429) : vide()).transport)).toEqual({ etat: "indisponible" });
    expect(await lireDpeAdeme(NUMERO, transportDe(() => { throw new Error("réseau"); }).transport)).toEqual({ etat: "indisponible" });
    expect(await lireDpeAdeme(NUMERO, transportDe(() => new Response("<html>", { status: 200 })).transport)).toEqual({ etat: "indisponible" });
    expect(await lireDpeAdeme(NUMERO, transportDe(() => json({ total: 1 })).transport)).toEqual({ etat: "indisponible" });
  });

  it("un jeu en défaut n'empêche pas de rendre le DPE trouvé dans l'autre ; le remplacement est alors « non vérifié »", async () => {
    const { transport } = transportDe((jeu, filtre) => jeu === "dpe02neuf" ? json({}, 500) : filtre === "numero_dpe_eq" ? json({ total: 1, results: [LIGNE] }) : vide());
    expect(await lireDpeAdeme(NUMERO, transport)).toMatchObject({ etat: "trouve", remplacePar: undefined });
  });

  it("ne retient que la ligne qui porte exactement le numéro ; une classe ou une date inattendue devient « non indiquée »", async () => {
    const autre = transportDe((_, filtre) => filtre === "numero_dpe_eq" ? json({ total: 1, results: [{ ...LIGNE, numero_dpe: "2669E0081199Y" }] }) : vide());
    expect(await lireDpeAdeme(NUMERO, autre.transport)).toEqual({ etat: "introuvable" });
    const bizarre = transportDe((jeu, filtre) => jeu === "dpe03existant" && filtre === "numero_dpe_eq" ? json({ total: 1, results: [{ ...LIGNE, etiquette_dpe: "Z", date_fin_validite_dpe: "bientôt", annee_construction: "1965", adresse_ban: "  " }] }) : vide());
    expect(await lireDpeAdeme(NUMERO, bizarre.transport)).toMatchObject({ etat: "trouve", dpe: { classe: null, finValidite: null, anneeConstruction: null, adresse: null } });
  });

  it("un numéro non normalisé n'envoie aucun appel", async () => {
    const { transport, appels } = transportDe(vide);
    expect(await lireDpeAdeme("2669e0081199x", transport)).toEqual({ etat: "introuvable" });
    expect(appels).toHaveLength(0);
  });
});
