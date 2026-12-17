/**
 * Audit des pages et rôles du 02/12/2026, PA-ERREUR-04 : côté agent, une panne de lecture du portefeuille devenait un état
 * vide sur quatre pages.
 *
 * Sous une panne isolée de `lots_de_mon_portefeuille`, `lotsDuPortefeuille` rend un `PortefeuilleIndisponible` (un ensemble
 * VIDE, pour que le refus reste fermé). Parc, Loyers, Statistiques et Comptabilité s'en servaient comme d'un portefeuille
 * réellement vide : « aucun lot confié » au lieu de 4 lots, 0 € appelé au lieu de 1 380 €, 0 incident au lieu de 17,
 * montants à zéro. Attendu : chaque page détecte la panne AVANT tout agrégat, dit que le portefeuille est indisponible,
 * propose de relire, n'affiche ni « aucun », ni 0 €, ni portefeuille vide — et ne lit aucune donnée hors portefeuille.
 * La panne retirée, les valeurs reviennent.
 *
 * Sans base : un faux client rend les lectures (filtres ignorés, compte exact et plages honorés) ; le vrai
 * `lotsDuPortefeuille` est utilisé, seule sa fonction SQL est simulée.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Reponse = { data: unknown; error: { message: string } | null; count?: number | null };
const banc = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  rpcs: {} as Record<string, unknown>,
  panne: false,
  tablesLues: [] as string[],
}));

function fauxClient() {
  const chaine = (table: string, compteExact = false, lignesRpc?: unknown) => {
    let compter = compteExact;
    let plage: [number, number] | null = null;
    const requete: Record<string, unknown> = {};
    for (const methode of ["eq", "neq", "is", "in", "not", "gte", "lte", "lt", "gt", "order", "limit", "or", "ilike"]) requete[methode] = () => requete;
    requete.select = (_colonnes?: string, options?: { count?: string }) => { compter = options?.count === "exact"; return requete; };
    requete.range = (debut: number, fin: number) => { plage = [debut, fin]; return requete; };
    const reponse = (): Reponse => {
      const data = lignesRpc ?? banc.tables[table] ?? [];
      const lignes = Array.isArray(data) && plage ? data.slice(plage[0], plage[1] + 1) : data;
      return { data: lignes, error: null, count: compter ? (Array.isArray(data) ? data.length : 1) : null };
    };
    requete.maybeSingle = async () => ({ data: Array.isArray(banc.tables[table]) ? (banc.tables[table] as unknown[])[0] ?? null : banc.tables[table] ?? null, error: null });
    requete.then = (ok: (r: Reponse) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(reponse()).then(ok, ko);
    return requete;
  };
  return {
    from: (table: string) => { banc.tablesLues.push(table); return chaine(table); },
    rpc: (nom: string, _args?: unknown, options?: { count?: string }) => {
      if (nom === "lots_de_mon_portefeuille") {
        return Promise.resolve(banc.panne ? { data: null, error: { message: "503 Service Unavailable" } } : { data: ["l1", "l2", "l3", "l4"], error: null });
      }
      banc.tablesLues.push(`rpc:${nom}`);
      return chaine(nom, options?.count === "exact", banc.rpcs[nom] ?? []);
    },
  };
}

vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase: fauxClient(), user: { id: "agent-1" }, role: "agent", estProprietaire: false }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/agence/org/parc",
  useSearchParams: () => new URLSearchParams(),
  notFound: () => { throw new Error("introuvable"); },
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));
vi.mock("@/app/actions/quittancement", () => ({ encaisserReste: vi.fn(), emettreQuittanceBail: vi.fn(), envoyerQuittancesMois: vi.fn() }));
vi.mock("@/components/page-finances", () => ({ PageFinances: () => null }));
vi.mock("@/app/agence/[orgId]/comptabilite/formulaire-compta", () => ({
  FormulaireEcriture: () => createElement("form", { "aria-label": "Saisie test" }),
  FormulaireVentilation: () => createElement("form", { "aria-label": "Ventilation test" }),
  FormulaireCloture: () => createElement("form", { "aria-label": "Clôture test" }),
  RapportsGestion: () => createElement("div", null, "Rapports test"),
  BoutonContre: () => createElement("button", null, "Annuler"),
}));

import PageParc from "@/app/agence/[orgId]/parc/page";
import PageLoyers from "@/app/agence/[orgId]/loyers/page";
import PageStatistiques from "@/app/agence/[orgId]/statistiques/page";
import PageComptabilite from "@/app/agence/[orgId]/comptabilite/page";

const LOTS = ["l1", "l2", "l3", "l4"];
const mois = new Date().toISOString().slice(0, 7);
const ligneQuittancement = (bail: string, lot: string, du: number) => ({
  bail_id: bail, appel_id: `appel-${bail}`, lot_id: lot, lot_nom: `Lot ${lot}`, locataire: `Locataire ${lot}`,
  montant_du: du, montant_couvert: du, statut: "paye", quittance_id: null, est_quittance: null, email_envoye_at: null,
  dette_anterieure_periode: null, dette_anterieure_reste: null,
});

function donneesDuBanc() {
  banc.tables = {
    biens: [{
      id: "b1", nom: "Résidence fictive", type: "immeuble", address_line1: "1 rue Fictive", postal_code: "45000", city: "Orléans", archived_at: null,
      lots: LOTS.map((id) => ({ id, nom: `Lot ${id}`, etat: "loue", surface_m2: 40, pieces: 2, identifiant_fiscal: null, chauffage: null, eau_chaude: null, locaux_privatifs: null, description: null, meuble: false })),
    }],
    incidents: Array.from({ length: 17 }, (_, i) => ({
      id: `inc-${i}`, lot_id: LOTS[i % 4], etat: i < 5 ? "clos" : "declare", imputation: null,
      created_at: "2026-10-01T10:00:00Z", clos_le: i < 5 ? "2026-10-04T10:00:00Z" : null,
    })),
    lots: LOTS.map((id) => ({ id, nom: `Lot ${id}`, bien_id: "b1", bien: { nom: "Résidence fictive" } })),
    ecritures: [
      { id: "e1", categorie: "loyer", sens: "recette", montant: 300, date_piece: `${mois}-02`, date_imputation: `${mois}-02`, libelle: "Loyer fictif", systeme: false, contre_ecriture_de: null, encaissement_id: null, depot_encaissement_id: null, lot_id: "l1" },
      { id: "e2", categorie: "travaux", sens: "depense", montant: 18, date_piece: `${mois}-03`, date_imputation: `${mois}-03`, libelle: "Ampoule fictive", systeme: false, contre_ecriture_de: null, encaissement_id: null, depot_encaissement_id: null, lot_id: "l2" },
    ],
  };
  banc.rpcs = {
    quittancement_mois: [ligneQuittancement("bail-1", "l1", 700), ligneQuittancement("bail-2", "l2", 680)],
    totaux_ecritures: { recettes: 300, depenses: 18 },
  };
}

const params = { params: Promise.resolve({ orgId: "org" }), searchParams: Promise.resolve({}) } as never;
const PAGES = {
  parc: () => PageParc(params),
  loyers: () => PageLoyers(params),
  statistiques: () => PageStatistiques(params),
  comptabilite: () => PageComptabilite(params),
} as const;
const rendre = async (page: keyof typeof PAGES) => renderToStaticMarkup(await PAGES[page]());
const texte = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/[  ]/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

beforeEach(() => {
  banc.panne = false;
  banc.tablesLues = [];
  donneesDuBanc();
});

describe("PA-ERREUR-04 : sans panne, les quatre pages de l'agent montrent son portefeuille", () => {
  it("Parc : 4 lots", async () => {
    const t = texte(await rendre("parc"));
    expect(t).toContain("1 bien · 4 lots");
    expect(t).not.toContain("Aucun lot ne vous est confié");
  });
  it("Loyers : 1 380 € appelés", async () => {
    const t = texte(await rendre("loyers"));
    expect(t).toContain("1 380,00 €");
    expect(t).toContain("2 termes de loyer");
  });
  it("Statistiques : 17 incidents", async () => {
    expect(texte(await rendre("statistiques"))).toContain("17 incidents au total");
  });
  it("Comptabilité : 300 € de recettes, 18 € de dépenses, 282 € net", async () => {
    const t = texte(await rendre("comptabilite"));
    expect(t).toContain("300,00 €");
    expect(t).toContain("18,00 €");
    expect(t).toContain("282,00 €");
  });
});

describe("PA-ERREUR-04 : sous une panne isolée du portefeuille, aucune page ne présente un état vide", () => {
  const TITRES = { parc: "Mon portefeuille", loyers: "Loyers et charges", statistiques: "Statistiques", comptabilite: "Écritures et rapports de gestion" } as const;
  const RETOURS = { parc: "/agence/org/parc", loyers: "/agence/org/loyers", statistiques: "/agence/org/statistiques", comptabilite: "/agence/org/comptabilite" } as const;

  it.each(Object.keys(PAGES) as (keyof typeof PAGES)[])("%s : portefeuille indisponible, aucun chiffre, une reprise, aucune lecture métier", async (page) => {
    banc.panne = true;
    const html = await rendre(page);
    const t = texte(html);
    expect(html).toContain('role="alert"');
    expect(t).toContain(TITRES[page]);
    expect(t).toContain("votre portefeuille");
    expect(t).toContain("Les lots qui vous sont confiés n’ont pas pu être chargés");
    // Ni état vide, ni zéro présenté comme une donnée.
    for (const faux of ["Aucun lot ne vous est confié", "0 lot", "0,00 €", "aucun terme", "Aucun incident", "0 incident", "Aucune écriture", "rien n’était dû"]) {
      expect(t, faux).not.toContain(faux);
    }
    expect(html).toMatch(new RegExp(`href="${RETOURS[page]}"[^>]*>Réessayer`));
    // Le refus reste fermé et aucun agrégat n'est calculé : aucune lecture de données n'a lieu sous la panne.
    expect(banc.tablesLues).toEqual([]);
  });

  it("la panne retirée, les valeurs reviennent", async () => {
    banc.panne = true;
    await rendre("statistiques");
    banc.panne = false;
    banc.tablesLues = [];
    expect(texte(await rendre("statistiques"))).toContain("17 incidents au total");
    expect(texte(await rendre("loyers"))).toContain("1 380,00 €");
  });
});
