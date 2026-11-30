/**
 * FICHE 2044 PRÉREMPLIE (29/11/2026). Les lignes et l'arithmétique suivent le formulaire n° 2044, millésime 2026, lu le
 * 29/11/2026 (livrables/fiches-20261129/MEMO-2044-2072.md) ; les montants de base sont ceux de l'écran « Préparer ma
 * déclaration », refaits immeuble par immeuble. La route refuse tout ce que l'écran n'affiche pas comme complet.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { recapitulatifFiscal, type RecapitulatifFiscal } from "../src/lib/fiscal";
import { calculerFiche2044, raisonFicheIndisponible, versEuros, type BienFiche } from "../src/lib/fiscal-2044/fiche";
import { lignesImmeuble, millesime2044 } from "../src/lib/fiscal-2044/lignes";
import { baseSimulee, type BaseSimulee, type Ligne } from "./fixtures/base-simulee";
import { avecDetenteursAuReel } from "./fixtures/profil-fiscal";

// ---------------------------------------------------------------------------------------------------------------------------
// Calcul pur
// ---------------------------------------------------------------------------------------------------------------------------

/** Un récapitulatif dont les rubriques portent les montants donnés (en euros) ; les autres restent à 0, 222 et 250 « à compléter ». */
function recapAvec(montants: Record<string, number>, ventile = false): RecapitulatifFiscal {
  const base = recapitulatifFiscal([], 2025, {});
  return { ...base, ventile, rubriques: base.rubriques.map(r => r.code in montants ? { ...r, montant: montants[r.code], montantQuotePart: montants[r.code], aCompleter: false } : r) };
}
const bien = (nom: string, montants: Record<string, number>, nbLocaux = 1, ventile = false): BienFiche => ({ bienId: nom, nom, adresse: `${nom}, 69001 Lyon`, nbLocaux, recap: recapAvec(montants, ventile) });
const ligne = (f: ReturnType<typeof calculerFiche2044>, numero: number, code: string) => f.colonnes[numero - 1].lignes.find(l => l.code === code)!;

describe("fiche 2044 — calcul", () => {
  it("arrondit chaque ligne à l'euro le plus proche, 0,50 compté pour 1", () => {
    expect([versEuros(1234_49), versEuros(1234_50), versEuros(1234_51), versEuros(0), versEuros(-1234_50)]).toEqual([1234, 1235, 1235, 0, -1235]);
  });

  it("reprend les rubriques du livre, propose le forfait 222 et refait les totaux du formulaire à partir des lignes arrondies", () => {
    const f = calculerFiche2044(2025, [bien("A", { "211": 9600.4, "223": 180.5, "224": 1200, "227": 950.49, "229": 600, "230": 120, "250": 1500.5 }, 2)], false);
    expect(ligne(f, 1, "211")).toMatchObject({ exactCents: 960040, euros: 9600, origine: "livre" });
    expect(ligne(f, 1, "222")).toMatchObject({ exactCents: 4000, euros: 40, origine: "forfait" });
    expect(ligne(f, 1, "223").euros).toBe(181);
    expect(ligne(f, 1, "227").euros).toBe(950);
    // 215 = 9600 ; 240 = 40 + 181 + 1200 + 950 + 600 − 120 = 2851 ; 250 = 1501 ; 261 = 9600 − 2851 − 1501 = 5248.
    expect(ligne(f, 1, "215")).toMatchObject({ euros: 9600, origine: "calcul" });
    expect(ligne(f, 1, "240").euros).toBe(2851);
    expect(ligne(f, 1, "261").euros).toBe(5248);
    expect(ligne(f, 1, "263").euros).toBe(5248);
    expect(f.totaux).toEqual({ E: 9600, F: 2851, G: 1501, I: 5248 });
    expect(f.l420).toBe(5248);
    expect(f.cases2042).toEqual({ "4BA": 5248, "4BB": null, "4BC": null });
    expect(f.deficit).toBeNull();
  });

  it("garde l'ordre et les libellés du formulaire ; les lignes non suivies restent sans montant", () => {
    const f = calculerFiche2044(2025, [bien("A", { "211": 100 })], false);
    expect(f.colonnes[0].lignes.map(l => l.code)).toEqual(lignesImmeuble(2025).map(l => l.code));
    for (const code of ["214", "224bis", "226", "228", "262"]) expect(ligne(f, 1, code)).toMatchObject({ euros: null, origine: "non_suivi" });
    expect(ligne(f, 1, "227").libelle).toBe("Taxes foncières, taxes annexes de 2025 (Taxe d’enlèvement des ordures ménagères : voir notice)");
    expect(ligne(f, 1, "230").libelle).toBe("Régularisation des provisions pour charges déduites au titre de 2024");
  });

  it("ligne 250 sans intérêt enregistré : comptée 0 et signalée ; ligne 222 en indivision : à compléter, hors totaux", () => {
    const f = calculerFiche2044(2025, [bien("A", { "211": 1000 }, 1, true)], true);
    expect(ligne(f, 1, "250")).toMatchObject({ euros: 0, origine: "aucun" });
    expect(ligne(f, 1, "222")).toMatchObject({ euros: null, origine: "a_completer" });
    expect(f.colonnesSansInterets).toEqual([1]);
    expect(f.colonnesSans222).toEqual([1]);
    expect(f.totaux.F).toBe(0);
  });

  it("déficit dû aux charges (ligne 432 ≤ ligne 431) : 441 dans la limite de 10 700 € vers 4BC, le reste en 442 vers 4BB", () => {
    // E = 10 000 ; F = 25 020 (forfait 20 + 25 000) ; G = 2 000 → I = −17 020.
    const f = calculerFiche2044(2025, [bien("A", { "211": 10000, "224": 25000, "250": 2000 })], false);
    expect(f.l420).toBe(-17020);
    expect(f.deficit).toMatchObject({ cas: "charges", l431: 10000, l432: 2000, l433: 25020, l434: 0, limite: 10700, l441: 10700, l442: 6320 });
    expect(f.cases2042).toEqual({ "4BA": null, "4BC": 10700, "4BB": 6320 });
  });

  it("déficit dû aux intérêts (ligne 432 > ligne 431) : 433 vers 4BC dans la limite, 437 + 438 vers 4BB", () => {
    // E = 1 000 ; F = 3 020 ; G = 5 000 → I = −7 020 ; 436 = 3 020 ; 437 = 0 ; 438 = 4 000 ; 439 = 4 000.
    const f = calculerFiche2044(2025, [bien("A", { "211": 1000, "224": 3000, "250": 5000 })], false);
    expect(f.deficit).toMatchObject({ cas: "interets", l436: 3020, l437: 0, l438: 4000, l439: 4000 });
    expect(f.cases2042).toEqual({ "4BA": null, "4BC": 3020, "4BB": 4000 });
    expect((f.cases2042["4BC"] ?? 0) + (f.cases2042["4BB"] ?? 0)).toBe(-f.l420);
  });

  it("additionne les immeubles dans la colonne « Total »", () => {
    const f = calculerFiche2044(2025, [bien("A", { "211": 6000, "250": 1000 }), bien("B", { "211": 4000, "224": 500 })], false);
    expect(f.totaux).toEqual({ E: 10000, F: 540, G: 1000, I: 8460 });
    expect(f.colonnesSansInterets).toEqual([2]);
  });

  it("millésimes : 2024 et 2025 lus, 2026 provisoire, les autres refusés", () => {
    expect(millesime2044(2025)).toMatchObject({ millesime: 2026, verifie: true });
    expect(millesime2044(2024)).toMatchObject({ millesime: 2025, verifie: true });
    expect(millesime2044(2026)).toMatchObject({ millesime: 2027, verifie: false });
    expect(millesime2044(2023)).toBeNull();
    const recap = recapAvec({ "211": 1 });
    expect(raisonFicheIndisponible({ annee: 2023, anneeCouverte: false, nbDetenteurs: 1, recap })).toMatch(/2024 à 2026/);
    expect(raisonFicheIndisponible({ annee: 2025, anneeCouverte: true, bien: "b", nbDetenteurs: 1, recap })).toMatch(/Tous mes biens/);
    expect(raisonFicheIndisponible({ annee: 2025, anneeCouverte: true, nbDetenteurs: 2, recap })).toMatch(/choisissez le propriétaire/);
    expect(raisonFicheIndisponible({ annee: 2025, anneeCouverte: true, entite: "p", nbDetenteurs: 2, recap: { ...recap, nbEcritures: 3 } })).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------
// Route et écran, sur une base simulée qui applique vraiment les filtres
// ---------------------------------------------------------------------------------------------------------------------------

const banc = vi.hoisted(() => ({ base: null as unknown, traversee: false, documents: [] as { html: string }[], entites: [] as unknown[] }));
const supabase = { from: (table: string) => (banc.base as BaseSimulee).client.from(table), rpc: vi.fn() };
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase, estProprietaire: true, traverseeLectureSeule: banc.traversee, role: "proprietaire_direct", user: { id: "u" }, organisation: { id: "org", name: "Parc test", type: "proprietaire_direct" } }),
}));
vi.mock("@/lib/documents/rendu", () => ({ rendrePdf: async (doc: { html: string }) => { banc.documents.push(doc); return new Uint8Array([37, 80, 68, 70]); } }));
vi.mock("@/lib/ged", async (original) => ({ ...(await original<typeof import("../src/lib/ged")>()), aujourdhuiParis: () => "2026-11-29" }));
vi.mock("@/lib/entites-patrimoine", async (original) => ({ ...(await original<typeof import("../src/lib/entites-patrimoine")>()), lireEntitesPatrimoine: async () => ({ entites: banc.entites, periodes: [], erreur: false }) }));

import { GET } from "../src/app/agence/[orgId]/comptabilite/fiscal/fiche-2044/route";
import { RecapitulatifFiscal as PageRecap } from "../src/components/recapitulatif-fiscal";

const o = { organization_id: "org" };
const encaissement = (id: string, lot: string, mois: number, hc: number, ch: number): Ligne[] => [
  { ...o, id, lot_id: lot, bail_id: `bail-${lot}`, encaissement_id: `enc-${id}`, categorie: "loyer", sens: "recette", montant: hc + ch, date_piece: `2025-${String(mois).padStart(2, "0")}-05`, libelle: null, contre_ecriture_de: null },
];
const depense = (id: string, lot: string, montant: number, date = "2025-06-10"): Ligne => ({ ...o, id, lot_id: lot, bail_id: null, encaissement_id: null, categorie: "Divers", sens: "depense", montant, date_piece: date, libelle: id, contre_ecriture_de: null });
const qualif = (ecriture_id: string, lot: string, rubrique: string): Ligne => ({ ...o, ecriture_id, lot_id: lot, nature: "deductible", rubrique, justification: "Facture vérifiée", version: 1 });
const exercice = (lot: string): Ligne => ({ ...o, lot_id: lot, annee: 2025, version: 1, justification: "Acte vérifié", regularisation230: 0, quote_part230: 100, justification230: "Zéro confirmé", periodes: [{ debut: "2025-01-01", fin: "2025-12-31", quote_part: 100, regime: "nu" }] });

/** Deux immeubles : « Lilas » (deux logements) et « Rhône » (un logement). */
function dossier(): Record<string, Ligne[]> {
  const ecritures = [
    ...encaissement("l1", "lot-a1", 1, 700.25, 50), ...encaissement("l2", "lot-a2", 2, 650, 40), ...encaissement("l3", "lot-b", 3, 900, 0),
    depense("travaux-a1", "lot-a1", 1200.5), depense("taxe-b", "lot-b", 850), depense("interets-b", "lot-b", 1499.5),
  ];
  return {
    ecritures,
    fiscal_encaissements_composantes: [
      { ...o, ecriture_id: "l1", loyer_hc: 700.25, charges: 50, non_ventile: 0 },
      { ...o, ecriture_id: "l2", loyer_hc: 650, charges: 40, non_ventile: 0 },
      { ...o, ecriture_id: "l3", loyer_hc: 900, charges: 0, non_ventile: 0 },
    ],
    fiscal_qualifications_ecritures: [qualif("travaux-a1", "lot-a1", "224"), qualif("taxe-b", "lot-b", "227"), qualif("interets-b", "lot-b", "250")],
    fiscal_exercices_lots: [exercice("lot-a1"), exercice("lot-a2"), exercice("lot-b")],
    lots: [{ ...o, id: "lot-a1", nom: "Lilas 1", bien_id: "bien-a" }, { ...o, id: "lot-a2", nom: "Lilas 2", bien_id: "bien-a" }, { ...o, id: "lot-b", nom: "Rhône", bien_id: "bien-b" }],
    biens: [
      { ...o, id: "bien-a", nom: "Lilas", address_line1: "12 rue des Lilas", address_line2: null, postal_code: "69003", city: "Lyon" },
      { ...o, id: "bien-b", nom: "Rhône", address_line1: "4 quai du Rhône", address_line2: "Bât. B", postal_code: "69007", city: "Lyon" },
    ],
  };
}
const poser = (tables: Record<string, Ligne[]>) => { banc.base = baseSimulee(avecDetenteursAuReel(tables), { plafondLignes: 1000 }); };
const appeler = (requete = "annee=2025") => GET(new Request(`https://gerimmo.test/espace/org/comptabilite/fiscal/fiche-2044?${requete}`), { params: Promise.resolve({ orgId: "org" }) });
const texteDe = (html: string) => (html.split("<body>")[1] ?? html).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/[  ]/g, " ").replace(/\s+/g, " ");

beforeEach(() => { banc.traversee = false; banc.documents = []; banc.entites = []; poser(dossier()); });

describe("fiche 2044 — route PDF", () => {
  it("produit le PDF : une colonne par immeuble, les lignes officielles, les totaux et la case 4BA", async () => {
    const r = await appeler();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("Content-Disposition")).toContain("fiche-2044-revenus-2025.pdf");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    const t = texteDe(banc.documents[0].html);
    expect(t).toContain("Document non officiel établi par Gerimmo");
    // 30/11 : la mention ne suffit pas seule (juriste, point 7).
    expect(t).toContain("Aide préparatoire établie à partir des données et des choix que vous avez enregistrés ; les montants du livre et les calculs sont détaillés dans ce document. Vérifiez leur exactitude et leur adéquation à votre situation avant toute déclaration.");
    expect(t).toContain("Immeuble 1 — Lilas");
    expect(t).toContain("Immeuble 2 — Rhône");
    expect(t).toContain("12 rue des Lilas, 69003 Lyon");
    expect(t).toContain("4 quai du Rhône, Bât. B, 69007 Lyon");
    expect(t).toContain("Loyers (ou fermages) bruts encaissés");
    // Lilas : 211 = 700,25 + 650 = 1 350,25 → 1 350 ; 222 = 2 × 20 ; 224 = 1 200,50 → 1 201 ; 263 = 1 350 − 1 241 = 109.
    // Rhône : 211 = 900 ; 222 = 20 ; 227 = 850 ; 250 = 1 499,50 → 1 500 ; 263 = 900 − 870 − 1 500 = −1 470.
    expect(t).toMatch(/20 € × 2 locaux \(proposé\) 40 €/);
    expect(t).toMatch(/1 200,50 € 1 201 €/);
    expect(t).toMatch(/1 499,50 € 1 500 €/);
    // Total : E = 2 250 ; F = 2 111 ; G = 1 500 ; I = −1 361 → déficit, 432 ≤ 431 : 441 = 1 361 vers 4BC, 442 = 0.
    expect(t).toMatch(/E 215 2 250 €/);
    expect(t).toMatch(/I 263 −1 361 €/);
    expect(t).toMatch(/261 Ligne 215 – ligne 240 – ligne 250 −1 469,50 € −1 470 €/);
    expect(t).not.toContain("localaux");
    expect(t).toMatch(/441 .* 1 361 € → 4BC/);
    expect(t).toContain("Déficit imputable sur le revenu global");
    expect(t).toContain("formulaire n° 2044 et sa notice, millésime 2026 (revenus 2025)");
    expect(t).not.toMatch(/cerfa/i);
  });

  it("les colonnes redonnent exactement les rubriques de l'écran", async () => {
    await appeler();
    const t = texteDe(banc.documents[0].html);
    const ecran = texteDe(renderToStaticMarkup(await PageRecap({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({ annee: "2025" }) })));
    // 211 : 1 350,25 + 900 = 2 250,25 € à l'écran ; 224 : 1 200,50 € ; 250 : 1 499,50 €.
    for (const montant of ["2 250,25 €", "1 200,50 €", "1 499,50 €", "850,00 €"]) expect(ecran).toContain(montant);
    expect(t).toContain("1 350,25 €");
    expect(t).toContain("900,00 €");
  });

  it("l'écran propose la fiche quand le récapitulatif est complet, avec l'adresse de la route", async () => {
    const html = renderToStaticMarkup(await PageRecap({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({ annee: "2025" }) }));
    expect(html).toContain("Télécharger la fiche 2044");
    expect(html).toMatch(/href="[^"]*\/comptabilite\/fiscal\/fiche-2044\?annee=2025"/);
  });

  it("refuse un récapitulatif incomplet, et l'écran le dit au lieu d'offrir le bouton", async () => {
    const tables = dossier();
    tables.ecritures.push(depense("inconnue", "lot-a1", 99));
    poser(tables);
    const r = await appeler();
    expect(r.status).toBe(409);
    expect(await r.text()).toMatch(/Complétez d’abord ce récapitulatif/);
    expect(banc.documents).toHaveLength(0);
    const html = renderToStaticMarkup(await PageRecap({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({ annee: "2025" }) }));
    expect(html).not.toContain("Télécharger la fiche 2044");
  });

  it("refuse la supervision, une année non couverte et un profil hors 2044 (SCI)", async () => {
    banc.traversee = true;
    expect((await appeler()).status).toBe(403);
    banc.traversee = false;
    expect((await appeler("annee=abc")).status).toBe(400);
    const ancien = dossier();
    ancien.fiscal_exercices_lots = ancien.fiscal_exercices_lots.map(x => ({ ...x, annee: 2023 }));
    poser(ancien);
    const r2023 = await appeler("annee=2023");
    expect(r2023.status).toBe(409);
    const sci = avecDetenteursAuReel(dossier());
    sci.persons = sci.persons.map(p => ({ ...p, qualite: "SCI" }));
    sci.fiscal_profils_detenteurs = sci.fiscal_profils_detenteurs.map(p => ({ ...p, qualite: "SCI" }));
    banc.base = baseSimulee(sci, { plafondLignes: 1000 });
    const rSci = await appeler();
    expect(rSci.status).toBe(409);
    expect(banc.documents).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------
// Relecture indépendante du 29/11 : propriétaires, foyer, indivision, dépense d'immeuble
// ---------------------------------------------------------------------------------------------------------------------------

const ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", BOB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
/** Deux personnes au réel ; `parts` : leurs détentions de chaque lot (pourcentage). */
function deuxProprietaires(parts: Record<string, [number, number]>): Record<string, Ligne[]> {
  const t = dossier();
  const profil = (id: string) => ({ id: `profil-${id}`, person_id: id, organization_id: "org", annee: 2025, version: 1, qualite: "Personne physique", imposition: "ir", location_nue: "reel", location_meublee: "non_concerne", justification: "Confirmé", cree_le: "2026-11-29" });
  t.organizations = [{ id: "org", type: "proprietaire_direct" }];
  t.persons = [{ ...o, id: ALICE, nom: "Martin", prenom: "Alice", qualite: "Personne physique" }, { ...o, id: BOB, nom: "Martin", prenom: "Bob", qualite: "Personne physique" }];
  t.fiscal_profils_detenteurs = [profil(ALICE), profil(BOB)];
  t.journal_par_bien = t.ecritures.map(e => ({ ...e, bien_id: String(e.lot_id).startsWith("lot-a") ? "bien-a" : "bien-b" }));
  t.detentions = Object.entries(parts).flatMap(([lot, [a, b]]) => [
    ...(a ? [{ ...o, id: `d-a-${lot}`, lot_id: lot, person_id: ALICE, date_debut: "2020-01-01", date_fin: null, quote_part: a }] : []),
    ...(b ? [{ ...o, id: `d-b-${lot}`, lot_id: lot, person_id: BOB, date_debut: "2020-01-01", date_fin: null, quote_part: b }] : []),
  ]);
  return t;
}

describe("fiche 2044 — propriétaires et foyer (relecture du 29/11)", () => {
  it("refuse la fiche d'un propriétaire quand un autre détient aussi un de ses logements : le loyer serait déclaré deux fois", async () => {
    banc.base = baseSimulee(deuxProprietaires({ "lot-a1": [70, 30], "lot-a2": [100, 0], "lot-b": [100, 0] }), { plafondLignes: 1000 });
    banc.entites = [{ id: ALICE, nom: "Alice Martin", qualite: "Personne physique", lots: ["lot-a1", "lot-a2", "lot-b"] }, { id: BOB, nom: "Bob Martin", qualite: "Personne physique", lots: ["lot-a1"] }];
    const r = await appeler(`annee=2025&entite=${ALICE}`);
    expect(r.status).toBe(409);
    expect(await r.text()).toMatch(/Le logement « Lilas 1 » a un autre propriétaire enregistré en 2025/);
    banc.entites = [...banc.entites];
    expect((await appeler(`annee=2025&entite=${BOB}`)).status).toBe(409);
    expect(banc.documents).toHaveLength(0);
  });

  it("foyer : sans confirmation, refus ; avec « foyer=oui », une seule fiche pour les deux, à 100 % chacun des logements", async () => {
    banc.base = baseSimulee(deuxProprietaires({ "lot-a1": [50, 50], "lot-a2": [50, 50], "lot-b": [100, 0] }), { plafondLignes: 1000 });
    const sans = await appeler();
    expect(sans.status).toBe(409);
    expect(await sans.text()).toMatch(/seul foyer fiscal/);
    const r = await appeler("annee=2025&foyer=oui");
    expect(r.status).toBe(200);
    const t = texteDe(banc.documents[0].html);
    expect(t).toContain("foyer de Alice Martin et Bob Martin");
    expect(t).toMatch(/E 215 2 250 €/);
  });

  it("l'écran propose la fiche du foyer, avec une confirmation obligatoire", async () => {
    banc.base = baseSimulee(deuxProprietaires({ "lot-a1": [50, 50], "lot-a2": [50, 50], "lot-b": [100, 0] }), { plafondLignes: 1000 });
    const html = renderToStaticMarkup(await PageRecap({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({ annee: "2025" }) }));
    const balise = html.match(/<form[^>]*fiche-2044[^>]*>/)?.[0] ?? "";
    expect(balise).toContain('method="get"');
    expect(html).toContain('name="foyer" value="oui"');
    expect(html).toContain("Alice Martin et Bob Martin forment un seul foyer fiscal");
    expect(html).toContain("Télécharger la fiche 2044 du foyer");
  });

  it("refuse quand les droits de la période fiscale ne correspondent pas à la détention enregistrée", async () => {
    const t = dossier();
    t.fiscal_exercices_lots = t.fiscal_exercices_lots.map(x => x.lot_id === "lot-b" ? { ...x, periodes: [{ debut: "2025-01-01", fin: "2025-12-31", quote_part: 50, regime: "nu" }] } : x);
    poser(t);
    const r = await appeler();
    expect(r.status).toBe(409);
    expect(await r.text()).toMatch(/Logement « Rhône » : les droits de la période fiscale \(50 %\) ne correspondent pas aux détentions enregistrées \(100 %\)/);
  });

  it("indivision avec un tiers hors Gerimmo : forfait 222 à compléter, cases 2042 « à recalculer »", async () => {
    const t = avecDetenteursAuReel(dossier());
    t.detentions = t.detentions.map(d => d.lot_id === "lot-b" ? { ...d, quote_part: 50 } : d);
    t.fiscal_exercices_lots = t.fiscal_exercices_lots.map(x => x.lot_id === "lot-b" ? { ...x, periodes: [{ debut: "2025-01-01", fin: "2025-12-31", quote_part: 50, regime: "nu" }] } : x);
    banc.base = baseSimulee(t, { plafondLignes: 1000 });
    const r = await appeler();
    expect(r.status).toBe(200);
    const texte = texteDe(banc.documents[0].html);
    expect(texte).toMatch(/4BC Déficit imputable sur le revenu global à recalculer après la ligne 222|4BA Revenus fonciers imposables à recalculer après la ligne 222/);
    expect(texte).toContain("ajoutez-la au total de la ligne 240");
    expect(texte).toContain("Rhône");
  });

  it("refuse une dépense d'immeuble rattachée à un logement d'un autre immeuble", async () => {
    const t = dossier();
    t.ecritures.push({ ...o, id: "toiture", lot_id: null, bien_source_id: "bien-a", bail_id: null, encaissement_id: null, categorie: "Travaux", sens: "depense", montant: 500, date_piece: "2025-09-01", libelle: "Toiture", contre_ecriture_de: null });
    t.fiscal_qualifications_ecritures.push(qualif("toiture", "lot-b", "224"));
    poser(t);
    const r = await appeler();
    expect(r.status).toBe(409);
    expect(await r.text()).toMatch(/« Toiture » du 01\/09\/2025 concerne un immeuble mais est rattachée à un logement d’un autre immeuble/);
  });

  it("calcul : un immeuble en indivision garde la ligne 222 à compléter même sans pièce ventilée", () => {
    const f = calculerFiche2044(2025, [{ ...bien("A", { "211": 1000 }), indivision: true }], false);
    expect(ligne(f, 1, "222")).toMatchObject({ origine: "a_completer", euros: null });
  });
});

