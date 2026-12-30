/**
 * FICHE SCI (2072-S) PRÉREMPLIE (29/11/2026). Lignes et libellés : déclaration n° 2072-S et annexes A1 et A2, millésime 2026, lus le
 * 29/11/2026 (livrables/fiches-20261129/MEMO-2044-2072.md, § B). Les colonnes reprennent celles de la fiche 2044 ; les quotes-parts
 * des associés appliquent leur part du capital, saisie et jamais enregistrée.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { recapitulatifFiscal, type RecapitulatifFiscal } from "../src/lib/fiscal";
import type { BienFiche } from "../src/lib/fiscal-2044/fiche";
import { calculerFicheSci, lireAssocies } from "../src/lib/fiscal-2072/fiche";
import { associesPourRevenusCourants, droitsCloture, lireDroitsSci } from "../src/lib/fiscal-2072/droits";
import { LIGNES_A1, millesime2072 } from "../src/lib/fiscal-2072/lignes";
import { sciAuRevenuFoncier, type ProfilFiscalDetenteur } from "../src/lib/profil-fiscal";
import { baseSimulee, type BaseSimulee, type Ligne } from "./fixtures/base-simulee";
import { avecDetenteursAuReel } from "./fixtures/profil-fiscal";

function recapAvec(montants: Record<string, number>): RecapitulatifFiscal {
  const base = recapitulatifFiscal([], 2025, {});
  return { ...base, rubriques: base.rubriques.map(r => r.code in montants ? { ...r, montant: montants[r.code], montantQuotePart: montants[r.code], aCompleter: false } : r) };
}
const bien = (nom: string, montants: Record<string, number>, nbLocaux = 1): BienFiche => ({ bienId: nom, nom, adresse: nom, nbLocaux, recap: recapAvec(montants) });

describe("fiche SCI — calcul", () => {
  it("reprend les lignes de la 2044 dans l'annexe 1 et calcule R1 à R5", () => {
    const f = calculerFicheSci(2025, [bien("A", { "211": 12000, "223": 300, "224": 2000.5, "227": 1100, "250": 1800 }, 2), bien("B", { "211": 6000, "221": 600 })], false, [{ nom: "Alice", parts: 50 }, { nom: "Bruno", parts: 30 }, { nom: "Chloé", parts: 20 }]);
    const a = (n: number, code: string) => f.colonnes[n - 1].lignes.find(l => l.code === code)!;
    expect(f.colonnes[0].lignes.map(l => l.code)).toEqual(LIGNES_A1.map(l => l.code));
    expect(a(1, "1").euros).toBe(12000);
    expect(a(1, "7")).toMatchObject({ euros: 40, origine: "forfait" });
    expect(a(1, "9").euros).toBe(2001);
    expect(a(1, "12").euros).toBe(1100);
    expect(a(1, "16").euros).toBe(40 + 300 + 2001 + 1100);
    expect(a(1, "17").euros).toBe(1800);
    expect(a(1, "18").euros).toBe(12000 - 3441 - 1800);
    expect(a(1, "21").euros).toBe(6759);
    for (const code of ["4", "9 bis", "11", "15", "19", "20", "22"]) expect(a(1, code).origine).toBe("non_suivi");
    // B : 6 000 − (600 + 20) = 5 380.
    expect(f.R).toEqual({ R1: 18000, R2: 2001, R3: 3441 + 620, R4: 1800, R5: 6759 + 5380 });
    expect(f.l23).toBe(12139);
  });

  it("répartit selon les parts : A, B, D arrondis à l'euro, E = A − B − D", () => {
    const f = calculerFicheSci(2025, [bien("A", { "211": 10001, "224": 1000, "250": 333 })], false, [{ nom: "Alice", parts: 2 }, { nom: "Bruno", parts: 1 }]);
    expect(f.totalParts).toBe(3);
    // R1 = 10 001 ; R3 = 1 020 ; R4 = 333.
    expect(f.quotesParts).toEqual([
      { associe: { nom: "Alice", parts: 2 }, A: 6667, B: 680, D: 222, E: 6667 - 680 - 222 },
      { associe: { nom: "Bruno", parts: 1 }, A: 3334, B: 340, D: 111, E: 3334 - 340 - 111 },
    ]);
  });

  it("lit les associés saisis, exige le total des parts de la société et refuse une saisie incomplète", () => {
    expect(lireAssocies(["  Alice  Martin ", "Bruno", ""], ["60", "1 940", ""], "2 000")).toEqual({ associes: [{ nom: "Alice Martin", parts: 60 }, { nom: "Bruno", parts: 1940 }] });
    expect(lireAssocies(["Alice"], ["2,5"], "10")).toEqual({ erreur: expect.stringMatching(/Associé n° 1 : indiquez son nombre de parts/) });
    expect(lireAssocies(["", ""], ["", ""], "10")).toEqual({ erreur: expect.stringMatching(/au moins un associé/) });
    expect(lireAssocies(["A"], ["10"], "10")).toEqual({ erreur: expect.stringMatching(/indiquez son nom/) });
    // Un associé oublié (50 + 30 saisis pour 100 parts) gonflerait les quotes-parts : refus.
    expect(lireAssocies(["Alice", "Bruno"], ["50", "30"], "100")).toEqual({ erreur: expect.stringMatching(/Les parts saisies font 80 au total, pour 100 parts dans la société/) });
    expect(lireAssocies(["Alice"], ["50"], "")).toEqual({ erreur: expect.stringMatching(/nombre total de parts de la société/) });
  });

  it("millésimes : 2025 lu, 2026 provisoire, les autres refusés", () => {
    expect(millesime2072(2025)).toMatchObject({ verifie: true });
    expect(millesime2072(2026)).toMatchObject({ verifie: false });
    expect(millesime2072(2024)).toBeNull();
  });

  it("reconnaît une SCI seule confirmée à l'IR ; pas une SCI à l'IS, ni une personne physique, ni deux détenteurs", () => {
    const sci = { id: "s", nom: "SCI Tilleuls", prenom: null, qualite: "SCI" };
    const profil = { id: "p", person_id: "s", organization_id: "org", annee: 2025, version: 1, qualite: "SCI", imposition: "ir", location_nue: "reel", location_meublee: "non_concerne", justification: "Statuts", cree_le: "2026-11-29" } as ProfilFiscalDetenteur;
    expect(sciAuRevenuFoncier([sci], [profil], 2025)).toEqual(sci);
    expect(sciAuRevenuFoncier([sci], [{ ...profil, imposition: "is" }], 2025)).toBeNull();
    expect(sciAuRevenuFoncier([{ ...sci, qualite: "Personne physique" }], [{ ...profil, qualite: "Personne physique" }], 2025)).toBeNull();
    expect(sciAuRevenuFoncier([sci, { ...sci, id: "t" }], [profil], 2025)).toBeNull();
    expect(sciAuRevenuFoncier([sci], [profil], 2026)).toBeNull();
    expect(sciAuRevenuFoncier([sci], [{ ...profil, location_meublee: "reel" }], 2025)).toBeNull();
    expect(sciAuRevenuFoncier([sci], [{ ...profil, location_meublee: "a_confirmer" }], 2025)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------
// Route et écran
// ---------------------------------------------------------------------------------------------------------------------------

const banc = vi.hoisted(() => ({ base: null as unknown, documents: [] as { html: string }[], entites: [] as unknown[] }));
const supabase = { from: (table: string) => (banc.base as BaseSimulee).client.from(table), rpc: vi.fn() };
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase, estProprietaire: true, traverseeLectureSeule: false, role: "proprietaire_direct", user: { id: "u" }, organisation: { id: "org", name: "Parc test", type: "proprietaire_direct" } }),
}));
vi.mock("@/lib/documents/rendu", () => ({ rendrePdf: async (doc: { html: string }) => { banc.documents.push(doc); return new Uint8Array([37, 80, 68, 70]); } }));
vi.mock("@/lib/ged", async (original) => ({ ...(await original<typeof import("../src/lib/ged")>()), aujourdhuiParis: () => "2026-11-29" }));
// La base simulée ne connaît pas `or()` : la liste des propriétaires de l'année est donnée telle que la lirait la base.
vi.mock("@/lib/entites-patrimoine", async (original) => ({ ...(await original<typeof import("../src/lib/entites-patrimoine")>()), lireEntitesPatrimoine: async () => ({ entites: banc.entites, periodes: [], erreur: false }) }));

import { POST } from "../src/app/agence/[orgId]/comptabilite/fiscal/fiche-sci/route";
import { RecapitulatifFiscal as PageRecap } from "../src/components/recapitulatif-fiscal";

const SCI = "11111111-1111-4111-8111-111111111111";
const o = { organization_id: "org" };
const piece = (id: string, lot: string, extra: Ligne): Ligne => ({ ...o, id, lot_id: lot, bien_id: lot === "lot-a" ? "bien-a" : "bien-b", bail_id: null, encaissement_id: null, categorie: "Divers", sens: "depense", montant: 0, date_piece: "2025-05-05", libelle: id, contre_ecriture_de: null, ...extra });
const exercice = (lot: string, regime = "nu"): Ligne => ({ ...o, lot_id: lot, annee: 2025, version: 1, justification: "Acte", regularisation230: 0, quote_part230: 100, justification230: "Zéro confirmé", periodes: [{ debut: "2025-01-01", fin: "2025-12-31", quote_part: 100, regime }] });

function dossier(imposition = "ir"): Record<string, Ligne[]> {
  const ecritures = [
    piece("loyer-a", "lot-a", { bail_id: "bail-a", encaissement_id: "enc-a", categorie: "loyer", sens: "recette", montant: 1000 }),
    piece("loyer-b", "lot-b", { bail_id: "bail-b", encaissement_id: "enc-b", categorie: "loyer", sens: "recette", montant: 800 }),
    piece("travaux-a", "lot-a", { montant: 300.5 }),
  ];
  const tables = avecDetenteursAuReel({
    ecritures, journal_par_bien: ecritures,
    fiscal_encaissements_composantes: [{ ...o, ecriture_id: "loyer-a", loyer_hc: 1000, charges: 0, non_ventile: 0 }, { ...o, ecriture_id: "loyer-b", loyer_hc: 800, charges: 0, non_ventile: 0 }],
    fiscal_qualifications_ecritures: [{ ...o, ecriture_id: "travaux-a", lot_id: "lot-a", nature: "deductible", rubrique: "224", justification: "Facture", version: 1 }],
    fiscal_exercices_lots: [exercice("lot-a"), exercice("lot-b")],
    lots: [{ ...o, id: "lot-a", nom: "Tilleuls", bien_id: "bien-a" }, { ...o, id: "lot-b", nom: "Gare", bien_id: "bien-b" }],
    biens: [{ ...o, id: "bien-a", nom: "Tilleuls", address_line1: "3 allée des Tilleuls", address_line2: null, postal_code: "33000", city: "Bordeaux" }, { ...o, id: "bien-b", nom: "Gare", address_line1: "8 rue de la Gare", address_line2: null, postal_code: "33000", city: "Bordeaux" }],
  });
  const ancien = "proprietaire-fiscal-org";
  tables.persons = tables.persons.map(p => ({ ...p, id: SCI, nom: "SCI Les Tilleuls", prenom: null, qualite: "SCI" }));
  tables.detentions = tables.detentions.map(d => ({ ...d, person_id: d.person_id === ancien ? SCI : d.person_id }));
  tables.fiscal_profils_detenteurs = tables.fiscal_profils_detenteurs.map(p => ({ ...p, person_id: SCI, qualite: "SCI", imposition }));
  return tables;
}
const poser = (tables: Record<string, Ligne[]>) => { banc.base = baseSimulee(tables, { plafondLignes: 1000 }); };
function formulaire(extra: Record<string, string | string[]> = {}) {
  const f = new FormData();
  const valeurs: Record<string, string | string[]> = { annee: "2025", entite: SCI, pleine_propriete: "oui", sans_changement: "oui", associe_nom: ["Alice Martin", "Bruno Martin", ""], associe_parts: ["60", "40", ""], total_parts: "100", ...extra };
  for (const [k, v] of Object.entries(valeurs)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
}
const envoyer = (f = formulaire()) => POST(new Request("https://gerimmo.test/espace/org/comptabilite/fiscal/fiche-sci", { method: "POST", body: f }), { params: Promise.resolve({ orgId: "org" }) });
const texteDe = (html: string) => (html.split("<body>")[1] ?? html).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/[  ]/g, " ").replace(/\s+/g, " ");

beforeEach(() => {
  banc.documents = [];
  banc.entites = [{ id: SCI, nom: "SCI Les Tilleuls", qualite: "SCI", lots: ["lot-a", "lot-b"] }];
  poser(dossier());
});

describe("fiche SCI — route PDF et écran", () => {
  const avecDroits = {
    mode_droits: "oui", total_parts: "100", confirme_droits: "oui", justification: "Acte et statuts fictifs",
    nom_droits: ["Jo Exemple", "Kim Exemple", "Lee Exemple", "Pat Exemple"], pleine: ["60", "20", "", ""],
    nu: "1", usufruitier: "3", parts_demembrees: "20", jour_cession: "2025-08-03", cedant: "4", acheteur: "2",
    droit: "pleine", parts_cedees: "10", acte: "ACTE-TEST-1",
  };
  it("retrouve les droits de l’année, calcule le revenu des titulaires et fait figurer les cessions au PDF", async () => {
    const f = formulaire(avecDroits);
    const lu = lireDroitsSci(f, 2025);
    expect("dossier" in lu && associesPourRevenusCourants(lu.dossier)).toEqual([
      { nom: "Jo Exemple", parts: 60 }, { nom: "Kim Exemple", parts: 20 },
      { nom: "Lee Exemple", parts: 20 }, { nom: "Pat Exemple", parts: 0 },
    ]);
    expect("dossier" in lu && droitsCloture(lu.dossier).get(1)).toEqual({ pleine: 60, nue: 20, usufruit: 0 });
    expect((await envoyer(f)).status).toBe(200);
    expect(texteDe(banc.documents[0].html)).toContain("ACTE-TEST-1");
    expect(texteDe(banc.documents[0].html)).toContain("Lee Exemple — 20 parts ouvrant droit au revenu courant (20 %)");
    expect(lireDroitsSci(formulaire({ ...avecDroits, parts_cedees: "21" }), 2025)).toHaveProperty("erreur");
    expect(lireDroitsSci(formulaire({ ...avecDroits, parts_demembrees: "40" }), 2025)).toHaveProperty("erreur");
  });
  it("produit le PDF : annexe 1 par immeuble, R1 à R5, quote-part de chaque associé et report sur sa 2044", async () => {
    const r = await envoyer();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("Content-Disposition")).toContain("fiche-sci-2072-revenus-2025.pdf");
    const t = texteDe(banc.documents[0].html);
    expect(t).toContain("Document non officiel");
    // 30/11 : la mention ne suffit pas seule (juriste, point 7) ; la fiche dit d'où viennent ses chiffres et ce qu'il reste à vérifier.
    expect(t).toContain("Aide préparatoire : les montants viennent du livre de la société, des choix enregistrés pour elle et des parts saisies à la création de cette fiche ; chaque ligne montre le montant du livre et le montant à saisir.");
    expect(t).toContain("Vérifiez-les, et vérifiez qu’ils correspondent à la situation de la société et de chaque associé, avant de déclarer.");
    // 30/11 : associé qui n'a que des parts — faculté de report direct (notice 2044, § 110 ; BOFiP, § 70) ; 4BA ne reçoit qu'un bénéfice.
    expect(t).toContain("est dispensé de déclaration n° 2044 : il peut porter ses revenus directement case 4BA de sa déclaration n° 2042, en joignant une note annexe");
    expect(t).toContain("La case 4BA ne reçoit qu’un bénéfice : si sa quote-part est un déficit, sa répartition entre les cases 4BB et 4BC se calcule aux lignes 430 à 442 de la déclaration n° 2044");
    expect(t).toContain("se dépose obligatoirement en ligne");
    expect(t).toContain("Immeuble 1 — Gare");
    expect(t).toContain("Immeuble 2 — Tilleuls");
    // Gare : 800 − 20 = 780 ; Tilleuls : 1 000 − (20 + 301) = 679. R1 = 1 800 ; R3 = 341 ; R4 = 0 ; R5 = 1 459.
    expect(t).toMatch(/R1 .* 1 800 €/);
    expect(t).toMatch(/R5 .* 1 459 €/);
    // Alice (60 %) : A = 1 080, B = 205, D = 0, E = 875 ; Bruno (40 %) : A = 720, B = 136, E = 584.
    expect(t).toMatch(/Alice Martin — 60 parts \(60 %\)/);
    expect(t).toMatch(/A Quote-part des revenus bruts 1 080 € ligne 111/);
    expect(t).toMatch(/E Quote-part du revenu net ou déficit \(A – B – D\) 875 € ligne 114/);
    expect(t).toMatch(/Bruno Martin — 40 parts \(40 %\)/);
    expect(t).toMatch(/E Quote-part du revenu net ou déficit \(A – B – D\) 584 € ligne 114/);
    expect(t).not.toMatch(/cerfa/i);
  });

  it("refuse sans les deux confirmations, avec des parts illisibles, pour une SCI à l'IS ou une personne physique", async () => {
    expect((await envoyer(formulaire({ sans_changement: "" }))).status).toBe(409);
    expect((await envoyer(formulaire({ associe_parts: ["soixante", "40", ""] }))).status).toBe(400);
    poser(dossier("is"));
    expect((await envoyer()).status).toBe(409);
    const personne = dossier();
    personne.persons = personne.persons.map(p => ({ ...p, qualite: "Personne physique" }));
    personne.fiscal_profils_detenteurs = personne.fiscal_profils_detenteurs.map(p => ({ ...p, qualite: "Personne physique" }));
    poser(personne);
    expect((await envoyer()).status).toBe(409);
    expect(banc.documents).toHaveLength(0);
  });

  it("refuse une SCI qui loue en meublé : le maintien à l'IR est à faire vérifier", async () => {
    const t = dossier();
    t.fiscal_exercices_lots = [exercice("lot-a"), exercice("lot-b", "meuble")];
    poser(t);
    const r = await envoyer();
    expect(r.status).toBe(409);
    expect(await r.text()).toMatch(/Location meublée détectée/);
  });

  it("refuse des parts qui ne font pas le total de la société, et une société qui ne détient pas un logement en entier", async () => {
    const r = await envoyer(formulaire({ total_parts: "200" }));
    expect(r.status).toBe(400);
    expect(await r.text()).toMatch(/Les parts saisies font 100 au total, pour 200 parts dans la société/);
    const t = dossier();
    t.detentions = t.detentions.map(d => d.lot_id === "lot-b" ? { ...d, quote_part: 50 } : d);
    t.fiscal_exercices_lots = [exercice("lot-a"), { ...exercice("lot-b"), periodes: [{ debut: "2025-01-01", fin: "2025-12-31", quote_part: 50, regime: "nu" }] }];
    poser(t);
    const indivision = await envoyer();
    expect(indivision.status).toBe(409);
    expect(await indivision.text()).toMatch(/ne détient pas tous ses logements en entier/);
    expect(banc.documents).toHaveLength(0);
  });

  it("sans la société choisie, l'écran renvoie d'abord vers ses seuls montants au lieu d'offrir le formulaire", async () => {
    const html = renderToStaticMarkup(await PageRecap({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({ annee: "2025" }) }));
    expect(html).toContain("Afficher les montants de SCI Les Tilleuls");
    expect(html).toMatch(new RegExp(`href="/espace/org/comptabilite/fiscal\\?annee=2025&amp;entite=${SCI}"`));
    expect(html).not.toContain('name="associe_nom"');
  });

  it("l'écran reste ouvert à la SCI à l'IR et propose le formulaire des associés ; une SCI à l'IS reste bloquée", async () => {
    const page = async () => renderToStaticMarkup(await PageRecap({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({ annee: "2025", entite: SCI }) }));
    const html = await page();
    expect(html).toContain("SCI Les Tilleuls relève de l’impôt sur le revenu.");
    expect(html).toContain("La société dépose la déclaration n° 2072 et chaque associé déclare sa part.");
    const balise = html.match(/<form[^>]*fiche-sci[^>]*>/)?.[0] ?? "";
    expect(balise).toContain('action="/espace/org/comptabilite/fiscal/fiche-sci"');
    expect(balise).toContain('method="post"');
    expect(balise).toContain("data-saisie-libre");
    expect(html).toContain('name="associe_nom"');
    expect(html).not.toContain("Télécharger la fiche 2044");
    poser(dossier("is"));
    const bloque = await page();
    expect(bloque).not.toContain("Télécharger la fiche SCI");
    expect(bloque).toContain("ne relève pas de l’aide 2044");
  });

  it("propose une répartition précédente et refuse un enregistrement venant d’un autre site", async () => {
    const donnees = dossier();
    donnees.sci_associes_exercices = [{ ...o, person_id: SCI, annee: 2024, version: 2,
      associes: [{ nom: "Alice Exemple", parts: 100 }], total_parts: 100 }];
    poser(donnees);
    const html = renderToStaticMarkup(await PageRecap({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({ annee: "2025", entite: SCI }) }));
    expect(html).toContain("Répartition de 2024 proposée en reprise");
    expect(html).toContain('value="Alice Exemple"');
    const r = await envoyer(formulaire({ enregistrer_repartition: "oui", version_repartition: "0" }));
    expect(r.status).toBe(403);
    expect(banc.documents).toHaveLength(0);
  });
});
