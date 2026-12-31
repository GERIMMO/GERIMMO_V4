/**
 * L'INDICE PROPOSÉ SUIT LA ZONE DU LOGEMENT — audit « droit visible » du 01/12/2026, défaut 1.
 *
 * Le défaut : « Chercher l'indice publié par l'Insee » (action `chercherIndiceRevision`) lisait la série nationale
 * 001515333 pour TOUT bail, et proposait donc l'indice de la France métropolitaine pour un logement en Corse ou outre-mer,
 * qui ont chacun leur propre IRL (service-public.fr, fiche F13723, lue le 01/12/2026 : tableaux « Valeurs de l'IRL en
 * Corse » et « Valeurs de l'IRL dans les Dom »). L'outil public, lui, détermine la zone par le code postal
 * (`zoneIrlDuCodePostal`) et n'applique jamais l'indice métropolitain hors métropole.
 *
 * Tient :
 *  1. métropole : la proposition est faite comme avant, depuis la série nationale ;
 *  2. Corse (20xxx) et outre-mer (97xxx) : aucune proposition, l'Insee n'est pas interrogé, le message est celui de
 *     l'outil public, avec le code postal qui a décidé ;
 *  3. code postal absent ou illisible : la zone n'est pas sûre, AUCUN indice n'est proposé (conduite la plus sûre :
 *     l'indice national n'est jamais appliqué à un logement qui pourrait être hors métropole) ;
 *  4. le code postal est celui du bien du bail (bail → lot → bien), lu dans la même requête que le bail.
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxClient, table, type Ligne } from "./faux-postgrest";

const banc = vi.hoisted(() => ({ acces: vi.fn(), serie: vi.fn() }));
vi.mock("@/lib/ged-acces", () => ({ verifierGerant: banc.acces }));
vi.mock("@/lib/outils/irl-insee", async () => ({
  ...await vi.importActual<typeof import("@/lib/outils/irl-insee")>("@/lib/outils/irl-insee"),
  chargerSerieIrl: banc.serie,
}));
vi.mock("@/lib/ged", async () => ({ ...await vi.importActual<typeof import("@/lib/ged")>("@/lib/ged"), aujourdhuiParis: () => "2026-11-22" }));

import { chercherIndiceRevision } from "@/app/actions/indice-revision";
import { MessageIndicePropose } from "@/app/agence/[orgId]/baux/[bailId]/indice-propose";
import { codePostalDuLogement, zoneSansSerieNationale } from "@/lib/indice-revision";
import { MESSAGE_ZONE_SPECIFIQUE } from "@/lib/outils/irl-logement";
import type { ObservationIrl } from "@/lib/outils/irl-insee";

const ORG = "11111111-1111-4111-8111-111111111111";
const BAIL = "22222222-2222-4222-8222-222222222222";
// Série FICTIVE (valeurs rondes) : on teste le choix de la série, pas les chiffres.
const SERIE: ObservationIrl[] = [
  { trimestre: "T2", annee: 2024, valeur: 200.2 }, { trimestre: "T2", annee: 2025, valeur: 210.2 }, { trimestre: "T2", annee: 2026, valeur: 220.25 },
];
const DECODAGE: [RegExp, string][] = [[/&#x27;/g, "'"], [/&quot;/g, '"'], [/&amp;/g, "&"]];
const texte = (html: string) =>
  DECODAGE.reduce((t, [motif, remplacement]) => t.replace(motif, remplacement), html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** Le bail tel que le rend la requête : la relation intégrée « lot → bien » porte le code postal du logement. */
const bail = (codePostal: string | null | undefined, plus: Ligne = {}): Ligne => ({
  id: BAIL, organization_id: ORG, revision_irl: true, irl_trimestre: "T2 2024", irl_valeur: 200.2, date_debut: "2024-07-20",
  lot: codePostal === undefined ? null : { bien: codePostal === null ? null : { postal_code: codePostal } },
  ...plus,
});
const avecBail = (ligne: Ligne) => banc.acces.mockResolvedValue({
  user: { id: "gerant" },
  supabase: fauxClient({ baux: table("baux", [ligne]), revisions_loyer: table("revisions_loyer", []) }),
});

beforeEach(() => {
  vi.clearAllMocks();
  banc.serie.mockResolvedValue(SERIE);
});

describe("la zone de l'IRL se lit sur le code postal du logement du bail", () => {
  it("le code postal se lit dans la relation lot → bien, objet ou tableau d'un élément ; absent : null", () => {
    expect(codePostalDuLogement({ bien: { postal_code: " 20090 " } })).toBe("20090");
    expect(codePostalDuLogement([{ bien: [{ postal_code: "97400" }] }])).toBe("97400");
    for (const absent of [null, undefined, {}, { bien: null }, { bien: { postal_code: "" } }, { bien: { postal_code: "  " } }, []]) {
      expect(codePostalDuLogement(absent)).toBeNull();
    }
  });

  it("métropole : rien n'empêche la série nationale ; Corse et outre-mer : zone spécifique ; illisible ou absent : zone inconnue", () => {
    expect(zoneSansSerieNationale("69003")).toBeNull();
    expect(zoneSansSerieNationale("75001")).toBeNull();
    expect(zoneSansSerieNationale("20090")).toEqual({ etat: "zone_specifique", zone: "corse", codePostal: "20090" });
    expect(zoneSansSerieNationale("97400")).toEqual({ etat: "zone_specifique", zone: "outre-mer", codePostal: "97400" });
    expect(zoneSansSerieNationale("7500")).toEqual({ etat: "zone_inconnue", codePostal: "7500" });
    expect(zoneSansSerieNationale(null)).toEqual({ etat: "zone_inconnue", codePostal: null });
  });
});

describe("action chercherIndiceRevision : jamais l'indice national hors métropole", () => {
  it("métropole (69003) : l'indice de la série nationale est proposé, comme avant", async () => {
    avecBail(bail("69003"));
    expect(await chercherIndiceRevision(ORG, BAIL)).toMatchObject({ proposition: { etat: "propose", trimestre: 2, annee: 2026, valeur: 220.25 }, luLe: "2026-11-22" });
    expect(banc.serie).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["20090", "corse"],
    ["20000", "corse"],
    ["97400", "outre-mer"],
    ["97100", "outre-mer"],
  ] as const)("logement au code postal %s : aucune proposition, l'Insee n'est pas interrogé", async (cp, zone) => {
    avecBail(bail(cp));
    expect(await chercherIndiceRevision(ORG, BAIL)).toEqual({ proposition: { etat: "zone_specifique", zone, codePostal: cp }, luLe: "2026-11-22" });
    expect(banc.serie).not.toHaveBeenCalled();
  });

  it("la zone passe avant tout le reste : un bail corse sans trimestre lisible renvoie aussi à l'indice de la Corse", async () => {
    avecBail(bail("20090", { irl_trimestre: null }));
    expect(await chercherIndiceRevision(ORG, BAIL)).toMatchObject({ proposition: { etat: "zone_specifique", zone: "corse" } });
  });

  it.each([
    ["sans lot lisible", bail(undefined)],
    ["sans bien lisible", bail(null)],
    ["code postal vide", bail("")],
    ["code postal illisible", bail("7500")],
  ])("%s : la zone n'est pas sûre, aucun indice n'est proposé et l'Insee n'est pas interrogé", async (_cas, ligne) => {
    avecBail(ligne);
    const r = await chercherIndiceRevision(ORG, BAIL);
    expect(r).toMatchObject({ proposition: { etat: "zone_inconnue" }, luLe: "2026-11-22" });
    expect(banc.serie).not.toHaveBeenCalled();
  });

  it("le code postal vient du bien du bail, dans la même requête que le bail (bail → lot → bien)", () => {
    const action = readFileSync("src/app/actions/indice-revision.ts", "utf8");
    expect(action).toContain("lot:lots!baux_lot_meme_org_fk(bien:biens!lots_bien_id_fkey(postal_code))");
    // La zone est jugée AVANT toute lecture de la série de l'Insee.
    expect(action.indexOf("zoneSansSerieNationale(")).toBeGreaterThan(-1);
    expect(action.indexOf("zoneSansSerieNationale(")).toBeLessThan(action.indexOf("chargerSerieIrl()"));
  });
});

describe("message de la recherche hors métropole", () => {
  const rendre = (retour: Parameters<typeof MessageIndicePropose>[0]["retour"]) => texte(renderToStaticMarkup(createElement(MessageIndicePropose, { retour })));

  it("Corse : le texte de l'outil public, et le code postal qui a décidé ; aucune source nationale citée", () => {
    const t = rendre({ proposition: { etat: "zone_specifique", zone: "corse", codePostal: "20090" }, luLe: "2026-11-22" });
    expect(t).toBe(`${MESSAGE_ZONE_SPECIFIQUE.corse} Aucun indice n’est proposé pour ce bail : le code postal du logement (20090) le situe en Corse.`);
    expect(t).not.toContain("001515333");
  });

  it("outre-mer : idem, avec l'indice de l'outre-mer", () => {
    const t = rendre({ proposition: { etat: "zone_specifique", zone: "outre-mer", codePostal: "97400" }, luLe: "2026-11-22" });
    expect(t).toBe(`${MESSAGE_ZONE_SPECIFIQUE["outre-mer"]} Aucun indice n’est proposé pour ce bail : le code postal du logement (97400) le situe outre-mer.`);
  });

  it.each(["7500", null])("code postal %s : le conseil reste visible et les précisions sont repliées", (codePostal) => {
    const html = renderToStaticMarkup(createElement(MessageIndicePropose, {
      retour: { proposition: { etat: "zone_inconnue", codePostal }, luLe: "2026-11-22" },
    }));
    const aide = /<details\b(?![^>]*\bopen\b)[^>]*>([\s\S]*?)<\/details>/.exec(html);
    expect(aide).not.toBeNull();
    expect(texte(html.slice(0, aide!.index))).toBe("Vérifiez la commune du logement pour choisir la bonne série d’indices.");
    expect(aide?.[1]).toContain('data-indice-etat="zone_inconnue"');
    expect(texte(aide?.[1] ?? "")).toContain(`Le code postal du logement (${codePostal ?? "non renseigné"}) ne permet pas de savoir si l’indice de la France métropolitaine s’applique`);
    expect(texte(aide?.[1] ?? "")).toContain("Aucun indice n’est proposé : corrigez l’adresse du logement, ou saisissez vous-même l’indice de sa zone.");
    expect(html).not.toContain("001515333");
  });
});
