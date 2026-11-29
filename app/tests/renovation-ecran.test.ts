/**
 * RÉNOVATION ÉNERGÉTIQUE ET AIDES — écran et simulateur (29/11/2026). Attendus : textes officiels lus le 29/11/2026
 * (livrables/aides-20261129/MEMO-AIDES-RENOVATION.md). Base simulée qui applique vraiment les filtres ; jour figé au 29/11/2026.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { baseSimulee, type BaseSimulee, type Ligne } from "./fixtures/base-simulee";
import { simuler } from "../src/lib/renovation/simulation";

const banc = vi.hoisted(() => ({ base: null as unknown, proprietaire: true, introuvable: 0 }));
vi.mock("next/navigation", () => ({ notFound: () => { banc.introuvable++; throw new Error("NEXT_NOT_FOUND"); }, redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: async () => ({ supabase: (banc.base as BaseSimulee).client, estProprietaire: banc.proprietaire, traverseeLectureSeule: false, role: banc.proprietaire ? "proprietaire_direct" : "admin_agence", user: { id: "u" } }) }));
vi.mock("@/lib/ged", async (original) => ({ ...(await original<typeof import("../src/lib/ged")>()), aujourdhuiParis: () => "2026-11-29" }));

import PageRenovation from "../src/app/agence/[orgId]/renovation/page";

const o = { organization_id: "org" };
const lot = (id: string, bien: string, extra: Ligne = {}): Ligne => ({ ...o, id, nom: "Lot unique", bien_id: bien, etat: "loue", meuble: false, ...extra });
const bien = (id: string, nom: string, cp: string, annee: number | null = 1970): Ligne => ({ ...o, id, nom, postal_code: cp, annee_construction: annee, archived_at: null });
const dpe = (id: string, lotId: string, classe: string | null, realise: string, expire: string | null, extra: Ligne = {}): Ligne => ({ ...o, id, lot_id: lotId, type: "dpe", classe_dpe: classe, date_realisation: realise, date_expiration: expire, archived_at: null, created_at: `${realise}T10:00:00Z`, ...extra });

function dossier(): Record<string, Ligne[]> {
  return {
    lots: [lot("lg", "bg"), lot("lf", "bf"), lot("ld", "bd"), lot("lv", "bv"), lot("la", "ba"), lot("lr", "br"), lot("archive", "bg", { etat: "archive" }), lot("autre", "bx", { organization_id: "autre" })],
    biens: [bien("bg", "Studio Gambetta", "69003"), bien("bf", "T2 Foch", "33000"), bien("bd", "Maison Dumas", "44000", 2020), bien("bv", "Sans DPE", "75011"), bien("ba", "Ancien DPE", "13001"), bien("br", "Case Réunion", "97400"), { ...bien("bx", "Autre espace", "69001"), organization_id: "autre" }],
    diagnostics: [
      dpe("d-g", "lg", "G", "2023-04-10", "2033-04-09"),
      dpe("d-f", "lf", "F", "2022-09-01", "2032-08-31"),
      dpe("d-d", "ld", "D", "2024-01-15", "2034-01-14"),
      dpe("d-a", "la", "E", "2019-05-20", "2029-05-19"),
      dpe("d-r", "lr", "G", "2024-06-01", "2034-05-31"),
      // Un DPE archivé (remplacé) et un état des risques ne comptent pas.
      dpe("d-g-vieux", "lg", "E", "2024-01-01", "2034-01-01", { archived_at: "2024-02-01T00:00:00Z" }),
      { ...dpe("erp", "lg", null, "2026-10-01", "2027-04-01"), type: "erp" },
      { ...dpe("d-autre", "autre", "G", "2024-01-01", "2034-01-01"), organization_id: "autre" },
    ],
    detentions: [{ ...o, id: "det", lot_id: "lg", person_id: "p1", date_fin: null }],
    persons: [{ ...o, id: "p1", nom: "Moreau", qualite: "Personne physique" }],
  };
}
const poser = (tables: Record<string, Ligne[]>, options = {}) => { banc.base = baseSimulee(tables, { plafondLignes: 1000, ...options }); };
const texteDe = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;|&apos;|’/g, "'").replace(/&amp;/g, "&").replace(/[  ]/g, " ").replace(/\s+/g, " ")
  // Une balise retirée (montant en gras) laisse une espace avant la ponctuation qui la suit.
  .replace(/ ([,.])/g, "$1");
const afficher = async (recherche: Record<string, string> = {}) => renderToStaticMarkup(await PageRenovation({ params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve(recherche) }));
/** Le texte de la carte d'un logement (du nom jusqu'au logement suivant ou au simulateur). */
function carte(texte: string, nom: string): string {
  const debut = texte.indexOf(nom);
  const fin = texte.indexOf("Ouvrir le logement et son DPE", debut);
  return texte.slice(debut, fin);
}

beforeEach(() => { banc.proprietaire = true; banc.introuvable = 0; poser(dossier()); });

describe("écran « Rénovation et aides » — logements", () => {
  it("réservé au propriétaire direct", async () => {
    banc.proprietaire = false;
    await expect(afficher()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(banc.introuvable).toBe(1);
  });

  it("n'affiche que les logements non archivés de l'espace, chacun avec son DPE retenu", async () => {
    const t = texteDe(await afficher());
    for (const nom of ["Studio Gambetta", "T2 Foch", "Maison Dumas", "Sans DPE", "Ancien DPE", "Case Réunion"]) expect(t).toContain(nom);
    expect(t).not.toContain("Autre espace");
    expect(carte(t, "Studio Gambetta")).toContain("Classe G");
    expect(carte(t, "Studio Gambetta")).toContain("DPE établi le 10/04/2023, valable jusqu'au 09/04/2033.");
  });

  it("classe G en métropole : plus de bail signé, renouvelé ou reconduit depuis le 01/01/2025 ; loyer gelé depuis le 24/08/2022", async () => {
    const c = carte(texteDe(await afficher()), "Studio Gambetta");
    expect(c).toContain("depuis le 01/01/2025, un logement classé G ne peut plus faire l'objet d'un bail signé, renouvelé ou reconduit tacitement");
    expect(c).toContain("Loyer gelé : ni révision annuelle, ni hausse à la relocation ou au renouvellement, pour un bail signé, renouvelé ou reconduit depuis le 24/08/2022.");
    expect(c).toContain("Aides à étudier : MaPrimeRénov' rénovation d'ampleur (sous conditions) ; éco-prêt à taux zéro ; déficit foncier relevé à 21 400 € (location nue au réel).");
  });

  it("classe F : échéance du 01/01/2028 avec le nombre de jours ; classe D : aucune échéance, pas de rénovation d'ampleur", async () => {
    const t = texteDe(await afficher());
    expect(carte(t, "T2 Foch")).toContain("à partir du 01/01/2028 (dans 398 jours), un logement classé F ne pourra plus faire l'objet d'un bail");
    expect(carte(t, "T2 Foch")).toContain("Loyer gelé");
    const d = carte(t, "Maison Dumas");
    expect(d).toContain("aucune échéance prévue par la loi pour la classe D.");
    expect(d).not.toContain("Loyer gelé");
    expect(d).toContain("Aides à étudier : éco-prêt à taux zéro.");
    expect(d).toContain("Classe E, F ou G avant les travaux : non");
    expect(d).toContain("Logement d'au moins 15 ans : non — Construit en 2020.");
  });

  it("outre-mer : calendrier de la loi (G au 01/01/2028), gel depuis le 01/07/2024, rénovation d'ampleur exclue", async () => {
    const c = carte(texteDe(await afficher()), "Case Réunion");
    expect(c).toContain("à partir du 01/01/2028");
    expect(c).toContain("reconduit depuis le 01/07/2024");
    expect(c).toContain("Logement en métropole : non — La rénovation d'ampleur ne s'applique pas en outre-mer.");
    expect(c).not.toContain("MaPrimeRénov' rénovation d'ampleur (sous conditions)");
  });

  it("ancien DPE (2019) : plus valable depuis le 31/12/2024, même si le rapport annonce 2029 ; logement sans DPE : invitation à l'enregistrer", async () => {
    const t = texteDe(await afficher());
    expect(carte(t, "Ancien DPE")).toContain("DPE plus valable depuis le 31/12/2024");
    expect(carte(t, "Ancien DPE")).not.toContain("valable jusqu'au 19/05/2029");
    expect(carte(t, "Sans DPE")).toContain("DPE non enregistré");
    expect(carte(t, "Sans DPE")).toContain("Enregistrez le DPE de ce logement");
  });

  it("une société propriétaire : la condition « personne physique » reste à vérifier, jamais « non »", async () => {
    const tables = dossier();
    tables.persons = [{ ...o, id: "p1", nom: "SCI Tilleuls", qualite: "SCI" }];
    poser(tables);
    const c = carte(texteDe(await afficher()), "Studio Gambetta");
    expect(c).toContain("Bailleur personne physique : à vérifier — Le décret vise les personnes physiques");
    expect(c).toContain("MaPrimeRénov' rénovation d'ampleur (sous conditions)");
  });

  it("une lecture en échec n'affiche aucune liste partielle", async () => {
    poser(dossier(), { lecturesEnErreur: { diagnostics: "indisponible" } });
    const t = texteDe(await afficher());
    expect(t).toContain("n'ont pas pu être lus en entier. Aucune liste partielle n'est affichée");
    expect(t).not.toContain("Studio Gambetta");
  });

  it("les liens passent par /espace (décision D27) et proposent la simulation avec la classe du logement", async () => {
    const html = await afficher();
    expect(html).toContain('href="/espace/org/parc/bg/lots/lg"');
    expect(html).toContain('href="/espace/org/renovation?avant=G#simulateur"');
    expect(html).not.toContain('href="/agence/');
  });
});

describe("écran « Rénovation et aides » — simulateur", () => {
  const saisie = { calcul: "1", avant: "F", apres: "C", ht: "40000", ttc: "42 200,00", revenus: "modeste", pret: "renovation_globale" };

  it("sans saisie : le formulaire seul, aucun résultat", async () => {
    const t = texteDe(await afficher());
    expect(t).toContain("Simuler des travaux");
    expect(t).not.toContain("Résultat pour un passage");
  });

  it("F vers C, 40 000 € HT, revenus modestes : prime indicative, reste à payer, éco-PTZ et déficit foncier", async () => {
    const t = texteDe(await afficher(saisie));
    expect(t).toContain("Résultat pour un passage de F à C (3 classes gagnées)");
    // 60 % × 40 000 € = 24 000 € ; plafond des aides 90 % × 42 200 € = 37 980 € (sans effet).
    expect(t).toContain("Prime indicative : 24 000,00 €, soit 60 % de 40 000,00 € hors taxes.");
    expect(t).toContain("Reste à payer après la prime indicative : 18 200,00 €.");
    // 18 200 € sur 20 ans : 75,84 € par mois (arrondi au centime supérieur).
    expect(t).toContain("Prêt sans intérêt possible jusqu'à 18 200,00 € (plafond de 50 000,00 €");
    expect(t).toContain("soit environ 75,84 € par mois sur 20 ans au plus.");
    expect(t).toContain("peut atteindre 21 400,00 € au lieu de 10 700,00 €");
    expect(t).toContain("Barème du 01/09/2026.");
  });

  it("travaux au-delà du plafond : la base hors taxes est limitée (30 000 € pour 2 classes)", async () => {
    const t = texteDe(await afficher({ ...saisie, avant: "E", apres: "C", ht: "45000", ttc: "47475", revenus: "tres_modeste" }));
    expect(t).toContain("Prime indicative : 24 000,00 €, soit 80 % de 30 000,00 € hors taxes (travaux retenus dans la limite de 30 000,00 €).");
  });

  it("logement classé D, ou gain d'une seule classe : pas de rénovation d'ampleur, et le dit", async () => {
    const d = texteDe(await afficher({ ...saisie, avant: "D", apres: "B" }));
    expect(d).toContain("La rénovation d'ampleur concerne les logements classés E, F ou G avant travaux ; le vôtre est classé D.");
    expect(d).toContain("La limite ordinaire de 10 700,00 € s'applique");
    expect(d).toContain("Reste à payer après la prime indicative : 42 200,00 €.");
    const un = texteDe(await afficher({ ...saisie, avant: "F", apres: "E" }));
    expect(un).toContain("demande un gain d'au moins 2 classes ; de F à E, le gain est de 1.");
  });

  it("saisie incomplète ou incohérente : un message, aucun montant", async () => {
    expect(texteDe(await afficher({ ...saisie, ht: "abc" }))).toContain("Montant hors taxes des travaux :");
    expect(texteDe(await afficher({ ...saisie, ttc: "100" }))).toContain("Le montant toutes taxes comprises ne peut pas être inférieur au montant hors taxes.");
    expect(texteDe(await afficher({ ...saisie, revenus: "riche" }))).toContain("Choisissez la catégorie de revenus de votre foyer.");
    expect(texteDe(await afficher({ calcul: "1", avant: "G" }))).toContain("Choisissez la classe du DPE avant les travaux et la classe visée après.");
    for (const r of [{ ...saisie, ht: "abc" }, { ...saisie, ttc: "100" }]) expect(texteDe(await afficher(r))).not.toContain("Prime indicative");
  });

  it("le lien « Simuler des travaux pour ce logement » préremplit la classe sans afficher d'erreur ni de résultat", async () => {
    const html = await afficher({ avant: "G" });
    expect(html).toMatch(/<option value="G" selected="">G<\/option>/);
    expect(html).not.toContain('role="alert"');
    expect(texteDe(html)).not.toContain("Résultat pour un passage");
  });

  it("simuler() : pur, sans arrondi caché ; les montants saisis à la française sont lus", () => {
    const r = simuler({ calcul: "1", avant: "G", apres: "D", ht: "12 500,50", ttc: "13188,03", revenus: "intermediaire", pret: "deux_travaux" });
    expect(r.etat).toBe("ok");
    if (r.etat !== "ok") return;
    expect(r.simulation).toMatchObject({ gain: 3, htCents: 1_250_050, ttcCents: 1_318_803, resteAPayerCents: 1_318_803 - 562_523 });
    expect(r.simulation.prime).toMatchObject({ baseCents: 1_250_050, taux: 0.45, primeCents: 562_523 });
    expect(r.simulation.ecoPtz).toMatchObject({ plafondCents: 2_500_000, montantCents: 756_280, dureeMaxAnnees: 15 });
    expect(r.simulation.deficit).toEqual({ eligible: true, limiteCents: 2_140_000 });
    expect(simuler({})).toEqual({ etat: "vide" });
    expect(simuler({ avant: "G", apres: "D", ht: "100", ttc: "100", revenus: "modeste", pret: "une_action" })).toEqual({ etat: "vide" });
  });
});
