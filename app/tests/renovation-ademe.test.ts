/**
 * RÉNOVATION — lecture d'un DPE auprès de l'ADEME (29/11/2026, décision du dirigeant). Forme des réponses relevée sur le
 * service le 29/11/2026 (livrables/aides-20261129/MEMO-AIDES-RENOVATION.md, § 10) ; le numéro d'exemple est un DPE public
 * des données ouvertes. Aucun appel réseau : le transport est simulé.
 */
import { describe, expect, it } from "vitest";
import { lireDpeAdeme, normaliserNumeroDpe, type Transport } from "../src/lib/renovation/ademe";

const NUMERO = "2669E0081199X";
const LIGNE = { numero_dpe: NUMERO, date_etablissement_dpe: "2026-01-12", date_fin_validite_dpe: "2036-01-11", etiquette_dpe: "E", etiquette_ges: "E", type_batiment: "appartement", annee_construction: 1965, surface_habitable_logement: 73.9, adresse_ban: "13bis Rue Saint Isidore 69003 Lyon", code_postal_ban: "69003", _score: null };
// Last-Modified : relevé sur le service le 29/11/2026 (20 h 23 GMT le 25/11, soit le 25/11 à Paris).
const MAJ = "Wed, 25 Nov 2026 20:23:52 GMT";
const json = (corps: unknown, status = 200, maj: string | null = MAJ) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json", ...(maj ? { "Last-Modified": maj } : {}) } });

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
    expect(r).toEqual({ etat: "trouve", remplacePar: null, donneesAu: "2026-11-25", dpe: { numero: NUMERO, nature: "existant", classe: "E", classeGes: "E", etabliLe: "2026-01-12", finValidite: "2036-01-11", typeBatiment: "appartement", anneeConstruction: 1965, surface: 73.9, adresse: "13bis Rue Saint Isidore 69003 Lyon", codePostal: "69003", remplace: null } });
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
      : jeu === "dpe03existant" && filtre === "numero_dpe_remplace_eq" ? json({ total: 1, results: [{ numero_dpe: "2769E0000002B", numero_dpe_remplace: NUMERO }] }) : vide());
    const r = await lireDpeAdeme(NUMERO, transport);
    expect(r).toMatchObject({ etat: "trouve", remplacePar: "2769E0000002B", dpe: { nature: "neuf", classe: "B", remplace: "2569E0000001A" } });
  });

  it("numéro absent des deux jeux : introuvable ; un jeu en défaut sans résultat ailleurs : indisponible, jamais « introuvable »", async () => {
    expect(await lireDpeAdeme(NUMERO, transportDe(vide).transport)).toEqual({ etat: "introuvable", donneesAu: "2026-11-25" });
    // Le jour rendu est celui du jeu le MOINS à jour ; sans en-tête lisible, aucun jour n'est avancé.
    expect(await lireDpeAdeme(NUMERO, transportDe(jeu => json({ total: 0, results: [] }, 200, jeu === "dpe02neuf" ? "Sun, 22 Nov 2026 23:30:00 GMT" : MAJ)).transport)).toEqual({ etat: "introuvable", donneesAu: "2026-11-23" });
    expect(await lireDpeAdeme(NUMERO, transportDe(() => json({ total: 0, results: [] }, 200, null)).transport)).toEqual({ etat: "introuvable", donneesAu: null });
    expect(await lireDpeAdeme(NUMERO, transportDe(() => json({ total: 0, results: [] }, 200, "avant-hier")).transport)).toEqual({ etat: "introuvable", donneesAu: null });
    expect(await lireDpeAdeme(NUMERO, transportDe(jeu => jeu === "dpe02neuf" ? json({ erreur: "trop de requêtes" }, 429) : vide()).transport)).toEqual({ etat: "indisponible" });
    expect(await lireDpeAdeme(NUMERO, transportDe(() => { throw new Error("réseau"); }).transport)).toEqual({ etat: "indisponible" });
    expect(await lireDpeAdeme(NUMERO, transportDe(() => new Response("<html>", { status: 200 })).transport)).toEqual({ etat: "indisponible" });
    expect(await lireDpeAdeme(NUMERO, transportDe(() => json({ total: 1 })).transport)).toEqual({ etat: "indisponible" });
  });

  // Relecture du 29/11, cas relevé sur le service : 2575E2183562F est absent des deux jeux (l'ADEME ne publie que les DPE
  // actifs) et 2675E0004081B le cite dans « numero_dpe_remplace ». Il était dit « introuvable ».
  it("DPE remplacé : absent des deux jeux, il est rendu par celui qui le remplace, jamais « introuvable »", async () => {
    const ANCIEN = "2575E2183562F", NOUVEAU = "2675E0004081B";
    const remplacant = { ...LIGNE, numero_dpe: NOUVEAU, numero_dpe_remplace: ANCIEN, date_etablissement_dpe: "2026-01-02", date_fin_validite_dpe: "2036-01-01" };
    const { transport, appels } = transportDe((jeu, filtre) => jeu === "dpe03existant" && filtre === "numero_dpe_remplace_eq" ? json({ total: 1, results: [remplacant] }) : vide());
    const r = await lireDpeAdeme(ANCIEN, transport);
    expect(r).toMatchObject({ etat: "remplace", donneesAu: "2026-11-25", par: { numero: NOUVEAU, nature: "existant", classe: "E", etabliLe: "2026-01-02", finValidite: "2036-01-01", remplace: ANCIEN } });
    expect(appels).toHaveLength(4);

    // Plusieurs DPE citent le même numéro : le plus récent est retenu.
    const deux = transportDe((_, filtre) => filtre === "numero_dpe_remplace_eq" ? json({ total: 2, results: [remplacant, { ...remplacant, numero_dpe: "2675E0009999Z", date_etablissement_dpe: "2026-03-01" }] }) : vide());
    expect(await lireDpeAdeme(ANCIEN, deux.transport)).toMatchObject({ etat: "remplace", par: { numero: "2675E0009999Z" } });

    // Une ligne qui ne cite pas exactement ce numéro, ou qui porte le numéro demandé ou un numéro mal formé, ne compte pas.
    for (const faux of [{ ...remplacant, numero_dpe_remplace: "2575E2183562G" }, { ...remplacant, numero_dpe_remplace: undefined }, { ...remplacant, numero_dpe: ANCIEN }, { ...remplacant, numero_dpe: "inconnu" }]) {
      const t = transportDe((_, filtre) => filtre === "numero_dpe_remplace_eq" ? json({ total: 1, results: [faux] }) : vide());
      expect(await lireDpeAdeme(ANCIEN, t.transport)).toEqual({ etat: "introuvable", donneesAu: "2026-11-25" });
    }
  });

  it("numéro absent et recherche du remplaçant en défaut : indisponible (ni « introuvable », ni « remplacé » sans preuve)", async () => {
    const t = transportDe((jeu, filtre) => filtre === "numero_dpe_remplace_eq" && jeu === "dpe02neuf" ? json({}, 503) : vide());
    expect(await lireDpeAdeme(NUMERO, t.transport)).toEqual({ etat: "indisponible" });
    // Une recherche directe en défaut l'emporte, même si un remplaçant répond : le numéro est peut-être encore publié.
    const u = transportDe((jeu, filtre) => filtre === "numero_dpe_eq" && jeu === "dpe02neuf" ? json({}, 503) : filtre === "numero_dpe_remplace_eq" ? json({ total: 1, results: [{ ...LIGNE, numero_dpe: "2675E0004081B", numero_dpe_remplace: NUMERO }] }) : vide());
    expect(await lireDpeAdeme(NUMERO, u.transport)).toEqual({ etat: "indisponible" });
  });

  it("un jeu en défaut n'empêche pas de rendre le DPE trouvé dans l'autre ; le remplacement est alors « non vérifié »", async () => {
    const { transport } = transportDe((jeu, filtre) => jeu === "dpe02neuf" ? json({}, 500) : filtre === "numero_dpe_eq" ? json({ total: 1, results: [LIGNE] }) : vide());
    expect(await lireDpeAdeme(NUMERO, transport)).toMatchObject({ etat: "trouve", remplacePar: undefined });
  });

  it("ne retient que la ligne qui porte exactement le numéro ; une classe ou une date inattendue devient « non indiquée »", async () => {
    const autre = transportDe((_, filtre) => filtre === "numero_dpe_eq" ? json({ total: 1, results: [{ ...LIGNE, numero_dpe: "2669E0081199Y" }] }) : vide());
    expect(await lireDpeAdeme(NUMERO, autre.transport)).toEqual({ etat: "introuvable", donneesAu: "2026-11-25" });
    const bizarre = transportDe((jeu, filtre) => jeu === "dpe03existant" && filtre === "numero_dpe_eq" ? json({ total: 1, results: [{ ...LIGNE, etiquette_dpe: "Z", date_fin_validite_dpe: "bientôt", annee_construction: "1965", adresse_ban: "  " }] }) : vide());
    expect(await lireDpeAdeme(NUMERO, bizarre.transport)).toMatchObject({ etat: "trouve", dpe: { classe: null, finValidite: null, anneeConstruction: null, adresse: null } });
  });

  it("un numéro non normalisé n'envoie aucun appel", async () => {
    const { transport, appels } = transportDe(vide);
    expect(await lireDpeAdeme("2669e0081199x", transport)).toEqual({ etat: "introuvable", donneesAu: null });
    expect(appels).toHaveLength(0);
  });
});
