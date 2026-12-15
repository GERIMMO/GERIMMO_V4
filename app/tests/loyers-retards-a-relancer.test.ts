/**
 * « Loyers & charges » (agence) — audit « concurrent hostile » du 01/12/2026, constat 1.
 *
 * Constat (banc, 1ᵉʳ décembre) : la tuile rouge du mois disait « Reste dû 700,00 € · 1 locataire à relancer » alors que
 * le tableau classait ces 700 € « À échoir » (échéance du 5 décembre, pas encore passée) et que la seule dette à relancer
 * — 400 € de novembre, échus le 5 novembre — n'apparaissait que plus bas, en « dette antérieure » d'un rang.
 *
 * Attendu : les sommes du mois (appelé, couvert, à échoir) d'un côté ; de l'autre, au-dessus du tableau, un bloc daté
 * « Retards à relancer » qui ne compte que les termes échus et non couverts (`termeEnRetard`), tous mois confondus. Le mot
 * « relancer » ne s'applique jamais à une somme non échue. Rendu serveur (sans navigateur), base simulée, jour figé.
 */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { baseSimulee, filtresDe, type BaseSimulee } from "./fixtures/base-simulee";
import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";

const banc = vi.hoisted(() => ({ db: null as unknown as { client: unknown } }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  unstable_rethrow: () => {},
}));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase: banc.db.client, user: { id: "gerant" }, role: "admin_agence", estProprietaire: false }),
}));
vi.mock("@/app/actions/quittancement", () => ({ encaisserReste: vi.fn(), emettreQuittanceBail: vi.fn(), envoyerQuittancesMois: vi.fn() }));
vi.mock("@/components/page-finances", () => ({ PageFinances: () => null }));

import PageLoyers from "@/app/agence/[orgId]/loyers/page";
import { bauxARelire, resteDuMois, termesEchusImpayes } from "@/lib/retards-a-relancer";

const ORG = "11111111-1111-4111-8111-111111111111";
const MARTIN = "22222222-2222-4222-8222-222222222222";
const PETIT = "33333333-3333-4333-8333-333333333333";
const ECHU = "44444444-4444-4444-8444-444444444444";
const PLAN = "55555555-5555-4555-8555-555555555555";
const CLOS = "66666666-6666-4666-8666-666666666666";

function ligne(bail: string, appel: string, locataire: string, du: number, couvert: number, statut: string, plus: Partial<LigneQuittancement> = {}): LigneQuittancement {
  return {
    bail_id: bail, appel_id: appel, lot_id: `lot-${bail}`, lot_nom: `Lot ${locataire}`, locataire, montant_du: du, montant_couvert: couvert, statut,
    quittance_id: null, est_quittance: null, email_envoye_at: null, dette_anterieure_periode: null, dette_anterieure_reste: null, ...plus,
  };
}
const terme = (appel_id: string, periode: string, date_echeance: string, montant_du: number, montant_couvert: number, statut: string) =>
  ({ appel_id, periode, date_echeance, montant_du, cumul_du: montant_du, montant_couvert, statut });

/** Le scénario du banc : 700 € de décembre à échoir (le 5), 400 € de novembre échus le 5 novembre. */
const LIGNES_BANC = [
  ligne(MARTIN, "dec-martin", "Martin Paul", 700, 0, "attendu", { dette_anterieure_periode: "2026-11-01", dette_anterieure_reste: 400 }),
  ligne(PETIT, "dec-petit", "Petit Anne", 500, 500, "paye"),
];
const ECHEANCIERS: Record<string, ReturnType<typeof terme>[]> = {
  [MARTIN]: [terme("nov-martin", "2026-11-01", "2026-11-05", 700, 300, "partiel"), terme("dec-martin", "2026-12-01", "2026-12-05", 700, 0, "attendu")],
  [PETIT]: [terme("dec-petit", "2026-12-01", "2026-12-05", 500, 500, "paye")],
  // Bail payable à terme échu : le loyer de novembre est dû le 5 décembre. Sa « dette antérieure » n'est PAS échue.
  [ECHU]: [terme("nov-echu", "2026-11-01", "2026-12-05", 650, 0, "attendu"), terme("dec-echu", "2026-12-01", "2027-01-05", 650, 0, "attendu")],
  [PLAN]: [terme("nov-plan", "2026-11-01", "2026-11-05", 820, 0, "impaye"), terme("dec-plan", "2026-12-01", "2026-12-05", 820, 0, "attendu")],
  [CLOS]: [terme("nov-clos", "2026-11-01", "2026-11-05", 640, 0, "impaye")],
};

let lecturesEcheancier: string[] = [];
function preparer(lignes: LigneQuittancement[], tables: Record<string, Record<string, unknown>[]> = {}, panne: string[] = []) {
  lecturesEcheancier = [];
  banc.db = baseSimulee({ plans_apurement: [], restitutions: [], appels_loyer: [], ...tables }, {
    rpc: {
      quittancement_mois: () => ({ data: lignes, error: null }),
      etat_loyers_bail: ({ p_bail }) => {
        lecturesEcheancier.push(String(p_bail));
        return panne.includes(String(p_bail)) ? { data: null, error: { message: "indisponible" } } : { data: ECHEANCIERS[String(p_bail)] ?? [], error: null };
      },
    },
  });
}

const propre = (html: string) => html.replace(/[  ]/g, " ").replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
const texteDe = (html: string) => propre(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

async function page() {
  const rendu = await PageLoyers({ params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve({}) } as never);
  const html = propre(renderToStaticMarkup(rendu as ReactElement));
  const tuiles = [...html.matchAll(/<div class="kpi[^"]*">(.*?)<\/div>/g)].map((m) => texteDe(m[1]));
  const bloc = html.match(/<section[^>]*data-retards-a-relancer[^>]*>(.*?)<\/section>/)?.[0] ?? "";
  const rangs = [...bloc.matchAll(/<li><a [^>]*?href="([^"]+)"[^>]*>(.*?)<\/a><\/li>/g)].map((m) => ({ href: m[1], texte: texteDe(m[2]) }));
  return { html, texte: texteDe(html), tuiles, bloc: texteDe(bloc), rangs };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("La règle : seuls les termes échus et non couverts sont à relancer", () => {
  it("termesEchusImpayes : le terme échu payé en partie et l'impayé ; jamais le terme à échoir, ni celui échu le jour même", () => {
    expect(termesEchusImpayes(ECHEANCIERS[MARTIN], "2026-12-01")).toEqual([{ appel_id: "nov-martin", periode: "2026-11-01", date_echeance: "2026-11-05", reste: 40000 }]);
    expect(termesEchusImpayes(ECHEANCIERS[ECHU], "2026-12-01")).toEqual([]);
    expect(termesEchusImpayes(ECHEANCIERS[ECHU], "2026-12-05")).toEqual([]);
    expect(termesEchusImpayes([terme("x", "2026-11-01", "2026-12-05", 650, 0, "impaye")], "2026-12-06").map((t) => t.reste)).toEqual([65000]);
  });
  it("bauxARelire : seuls les baux qui peuvent porter un retard ; jamais un bail repris au décompte", () => {
    expect(bauxARelire([...LIGNES_BANC, ligne(ECHU, "dec-echu", "Echu Léa", 650, 0, "attendu"), ligne(CLOS, "dec-clos", "Sortant Camille", 640, 0, "au_decompte", { dette_anterieure_reste: 100 })]))
      .toEqual([MARTIN]);
  });
  it("resteDuMois : à échoir, échu, repris, à vérifier", () => {
    expect(resteDuMois([
      ...LIGNES_BANC,
      ligne(ECHU, "a", "A", 650, 200, "partiel", { en_retard: true }),
      ligne(PLAN, "b", "B", 820, 20, "partiel", { en_retard: false }),
      ligne(CLOS, "c", "C", 640, 0, "au_decompte"),
      ligne("d", "d", "D", 300, 100, "partiel"),
      ligne("e", "e", "E", 0, 0, "non_du"),
    ])).toEqual({ aEchoir: 150000, termesAEchoir: 2, echu: 45000, repris: 64000, aVerifier: 20000 });
  });
});

describe("Le scénario du banc : 700 € à échoir, 400 € de novembre échus", () => {
  it("la tuile du mois dit « À échoir » pour les 700 € et ne parle jamais de relance", async () => {
    preparer(LIGNES_BANC);
    const { texte, tuiles } = await page();
    expect(texte).not.toContain("1 locataire à relancer · ");
    expect(texte).not.toContain("Reste dû 700,00 €");
    expect(tuiles).toEqual([
      "Appelé ce mois 1 200,00 € 2 termes de loyer — les loyers demandés pour ce mois",
      "Reçu sur décembre 2026 500,00 € 1 sur 2 réglé en entier",
      "À échoir 700,00 € 1 terme dont l’échéance n’est pas encore passée",
      // Audit du 10/12 (ECR-08) : la tuile nomme son mois et renvoie aux retards de tous les mois.
      "À encaisser sur décembre 2026 700,00 € Ce mois seulement · retards de tous les mois plus bas",
    ]);
    for (const tuile of tuiles) expect(tuile).not.toMatch(/relanc/i);
  });

  it("le bloc daté « Retards à relancer », au-dessus du tableau, compte les seuls 400 € échus", async () => {
    preparer(LIGNES_BANC);
    const { html, bloc, rangs } = await page();
    expect(bloc).toContain("Retards à relancer");
    expect(bloc).toContain("Au 1er décembre 2026 : les loyers dont l’échéance est passée et qui restent à régler, tous mois confondus, pour les baux du tableau ci-dessous.");
    expect(bloc).toContain("400,00 € échus et non réglés · 1 locataire à relancer");
    expect(rangs).toEqual([{
      href: `/agence/${ORG}/baux/${MARTIN}#loyers`,
      texte: "Martin Paul Lot Martin Paul · 400,00 € échus : novembre 2026 (échéance du 5 novembre 2026) Relancer sur le bail →",
    }]);
    expect(bloc).not.toContain("700,00");
    // Au-dessus du tableau du mois.
    expect(html.indexOf("data-retards-a-relancer")).toBeGreaterThan(-1);
    expect(html.indexOf("data-retards-a-relancer")).toBeLessThan(html.indexOf("Quittancement de décembre 2026"));
    // L'ancienne carte du bas, qui listait le terme à échoir « à relancer », n'existe plus.
    expect(html).not.toContain("Impayés à relancer");
    // Seul l'échéancier du bail qui porte une dette est relu ; jamais celui du bail soldé.
    expect(lecturesEcheancier).toEqual([MARTIN]);
  });

  it("dans le tableau, le terme à échoir garde « À échoir » et n'offre aucune relance", async () => {
    preparer(LIGNES_BANC);
    const { html } = await page();
    const rang = [...html.matchAll(/<tr class="relative[^"]*">(.*?)<\/tr>/g)].map((m) => m[1]).find((r) => r.includes("Martin Paul"))!;
    expect(texteDe(rang)).toContain("À échoir");
    expect(rang).not.toContain("Relancer");
  });
});

describe("Les autres cas du bloc", () => {
  it("terme échu non encore exigible (bail à terme échu) : rien à relancer ; plan en cours : relances suspendues", async () => {
    preparer([
      ligne(ECHU, "dec-echu", "Echu Léa", 650, 0, "attendu", { dette_anterieure_periode: "2026-11-01", dette_anterieure_reste: 650 }),
      ligne(PLAN, "dec-plan", "Plan Hugo", 820, 0, "attendu", { dette_anterieure_periode: "2026-11-01", dette_anterieure_reste: 820 }),
    ], { plans_apurement: [{ organization_id: ORG, bail_id: PLAN, etat: "actif" }] });
    const { bloc, rangs, tuiles } = await page();
    expect(bloc).toContain("Retards de paiement");
    expect(bloc).not.toContain("Retards à relancer");
    expect(bloc).toContain("820,00 € échus et non réglés · 1 sous plan d’apurement");
    expect(bloc).not.toContain("Echu Léa");
    expect(rangs).toEqual([{
      href: `/agence/${ORG}/baux/${PLAN}#plan-apurement`,
      texte: "Plan Hugo Lot Plan Hugo · 820,00 € échus : novembre 2026 (échéance du 5 novembre 2026) · plan d’apurement en cours : relances suspendues Suivre le plan d’apurement dans le bail →",
    }]);
    expect(tuiles[2]).toBe("À échoir 1 470,00 € 2 termes dont l’échéance n’est pas encore passée");
  });

  it("décompte de départ finalisé : le bail n'est pas relancé, même par sa dette antérieure", async () => {
    preparer(
      [ligne(CLOS, "dec-clos", "Sortant Camille", 0, 0, "non_du", { dette_anterieure_periode: "2026-11-01", dette_anterieure_reste: 640 })],
      { restitutions: [{ organization_id: ORG, bail_id: CLOS, statut: "finalise" }] },
    );
    const { bloc, rangs } = await page();
    expect(rangs).toEqual([]);
    expect(bloc).toContain("Aucun loyer échu ne reste à régler au 1er décembre 2026.");
    expect(lecturesEcheancier).toEqual([]);
    expect(filtresDe(banc.db as BaseSimulee, "restitutions")).toEqual([
      { op: "eq", col: "organization_id", val: ORG }, { op: "in", col: "bail_id", val: [CLOS] }, { op: "eq", col: "statut", val: "finalise" },
    ]);
  });

  it("échéancier illisible : le bloc le dit et ne propose aucune relance (jamais « aucun retard » à sa place)", async () => {
    preparer(LIGNES_BANC, {}, [MARTIN]);
    const { bloc, rangs } = await page();
    expect(bloc).toContain("Impossible de vérifier les retards de paiement pour le moment : aucune relance n’est proposée ici.");
    expect(bloc).not.toContain("Aucun loyer échu");
    expect(rangs).toEqual([]);
  });
});
