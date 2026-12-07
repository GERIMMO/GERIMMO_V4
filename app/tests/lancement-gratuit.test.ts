/**
 * Thira, phase 5 (07/12/2026) — la période de lancement gratuite, côté application (lib/lancement.ts).
 *
 * Le dirigeant a demandé, mot pour mot : afficher, bien visible, sur la page d'inscription, « Thira est gratuit pendant
 * toute sa période de lancement, sans limite de logements. Les premiers inscrits garderont un avantage à vie quand
 * l'offre évoluera. Vous serez toujours prévenu à l'avance, et rien ne sera jamais prélevé sans votre accord. » ;
 * « N'affiche aucun prix et aucune date de fin. » ; « Pendant le lancement, aucun paiement ne doit pouvoir être
 * déclenché (Stripe ou autre). »
 *
 * Ce que prouve ce fichier :
 *  1. le texte est celui du dirigeant, à la lettre, sans prix ni date, et il est sur la page d'inscription ;
 *  2. chacun des quatre gestes qui feraient payer est refusé AVANT toute lecture et tout appel au prestataire ;
 *     résilier reste possible (il ne fait pas payer) ;
 *  3. « Mon abonnement » montre le texte du lancement, sans prix ni bouton de paiement, à un espace sans abonnement en
 *     cours ; un espace abonné garde l'écran complet ; un agent n'y entre pas ;
 *  4. la barre de l'espace ne compte plus de jours d'essai.
 * La base (l'essai ne se ferme plus pendant le lancement) : tests/lancement-gratuit-base.test.ts.
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  createClient: vi.fn(),
  stripe: vi.fn(),
  acces: vi.fn(),
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "www.thira.test" }), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  notFound: m.notFound,
  usePathname: () => "/espace/org-test",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: m.createClient }));
vi.mock("@/lib/stripe", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/lib/stripe")>();
  const espion = Object.fromEntries(Object.keys(reel).map((k) => [k, typeof reel[k as keyof typeof reel] === "function" ? m.stripe : reel[k as keyof typeof reel]]));
  return espion;
});
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: m.acces }));
vi.mock("@/app/agence/[orgId]/abonnement/abonnement-2026", () => ({ PageAbonnement2026: () => createElement("main", { "data-ecran-complet": "2026" }) }));
vi.mock("@/app/agence/[orgId]/abonnement/abonnement-historique", () => ({ PageAbonnementHistorique: () => createElement("main", { "data-ecran-complet": "historique" }) }));

import { LANCEMENT_GRATUIT, MENTION_LANCEMENT, MOTIF_LANCEMENT_GRATUIT, PHRASES_LANCEMENT, TEXTE_LANCEMENT, refusPaiementLancement } from "@/lib/lancement";
import { EncadreLancement } from "@/components/encadre-lancement";
import { BarreLaterale } from "@/components/barre-laterale";
import { navigationEspace } from "@/lib/navigation-espace";
import { confirmerHausse, demanderPeriodicite, demarrerAbonnement, ouvrirPortailAbonnement } from "@/app/actions/abonnement";
import PageAbonnement from "@/app/agence/[orgId]/abonnement/page";

/** Le texte de la mission, recopié ici et non lu dans le code : le test fige la phrase du dirigeant. */
const TEXTE_DU_DIRIGEANT =
  "Thira est gratuit pendant toute sa période de lancement, sans limite de logements. Les premiers inscrits garderont un avantage à vie quand l'offre évoluera. Vous serez toujours prévenu à l'avance, et rien ne sera jamais prélevé sans votre accord.";
/** React écrit l'apostrophe droite « &#x27; » dans le HTML statique. */
const enHtml = (texte: string) => texte.replace(/'/g, "&#x27;");
const sansBalises = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
/** Ni prix ni date de fin : pas de montant, pas de « €», pas de date, pas de durée chiffrée. */
const PRIX_OU_DATE = /€|\b\d+[,.]\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d+\s*(jours?|mois|ans?)\b|jusqu.au/i;

beforeEach(() => {
  m.createClient.mockReset();
  m.stripe.mockReset();
  m.acces.mockReset();
  m.notFound.mockClear();
  m.createClient.mockImplementation(async () => { throw new Error("la base ne doit pas être lue pendant le lancement"); });
  m.stripe.mockImplementation(() => { throw new Error("le prestataire de paiement ne doit pas être appelé pendant le lancement"); });
});

describe("le texte du lancement", () => {
  it("est celui du dirigeant, à la lettre, et la période de lancement est en cours", () => {
    expect(LANCEMENT_GRATUIT).toBe(true);
    expect(TEXTE_LANCEMENT).toBe(TEXTE_DU_DIRIGEANT);
    expect(PHRASES_LANCEMENT).toHaveLength(3);
    expect(MENTION_LANCEMENT).toBe("Gratuit pendant le lancement");
  });

  it("n'affiche aucun prix ni aucune date de fin, refus de paiement compris", () => {
    for (const texte of [TEXTE_LANCEMENT, MOTIF_LANCEMENT_GRATUIT, MENTION_LANCEMENT]) expect(texte, texte).not.toMatch(PRIX_OU_DATE);
    // L'avantage fondateur n'est pas décidé : le texte n'en dit pas le contenu.
    expect(TEXTE_LANCEMENT).not.toMatch(/%|remise|réduction|offert|gratuit à vie/i);
  });

  it("l'encadré le montre en entier, première phrase en avant, sur la porte d'inscription comme dans l'espace", () => {
    for (const variante of ["porte", "espace"] as const) {
      const html = renderToStaticMarkup(createElement(EncadreLancement, { variante }));
      expect(html, variante).toContain("data-lancement-gratuit");
      expect(sansBalises(html), variante).toBe(TEXTE_DU_DIRIGEANT);
      expect(html, variante).toContain(`<b class="font-semibold">${enHtml(PHRASES_LANCEMENT[0])}</b>`);
    }
  });

  it("est sur la page d'inscription, à la place de la durée d'essai", () => {
    const page = readFileSync("src/app/inscription/page.tsx", "utf8");
    expect(page).toContain("<EncadreLancement />");
    expect(page).toContain("mention={MENTION_LANCEMENT}");
    expect(page).not.toMatch(/dureeEssai|badgeEssai|€/);
    // L'encadré vient avant le formulaire : on le lit avant de s'inscrire.
    expect(page.indexOf("<EncadreLancement />")).toBeLessThan(page.indexOf("<FormulaireInscription"));
  });
});

describe("aucun paiement ne peut être déclenché pendant le lancement", () => {
  const formulaire = () => {
    const f = new FormData();
    f.set("formule", "bailleur");
    f.set("periodicite", "mensuel");
    f.set("unites", "3");
    f.set("conditions", "on");
    return f;
  };

  it.each([
    ["souscrire", demarrerAbonnement],
    ["augmenter sa formule", confirmerHausse],
    ["changer de périodicité", demanderPeriodicite],
    ["ouvrir le portail de paiement", ouvrirPortailAbonnement],
  ] as const)("%s : refusé avant toute lecture et tout appel au prestataire de paiement", async (_geste, action) => {
    const resultat = await (action as (org: string, etat: unknown, f: FormData) => Promise<unknown>)("org-test", {}, formulaire());
    expect(resultat).toEqual({ erreur: MOTIF_LANCEMENT_GRATUIT });
    expect(m.createClient).not.toHaveBeenCalled();
    expect(m.stripe).not.toHaveBeenCalled();
  });

  it("un seul point de décision : hors lancement, plus de refus (le reste des règles reprend la main)", () => {
    expect(refusPaiementLancement(true)).toBe(MOTIF_LANCEMENT_GRATUIT);
    expect(refusPaiementLancement(false)).toBeNull();
  });

  it("résilier, se rétracter, fermer son compte ne font pas payer : ils ne passent pas par ce refus", () => {
    const actions = readFileSync("src/app/actions/abonnement.ts", "utf8");
    const corps = (nom: string) => {
      const debut = actions.indexOf(`export async function ${nom}(`);
      expect(debut, nom).toBeGreaterThan(-1);
      const suite = actions.indexOf("\nexport ", debut + 1);
      return actions.slice(debut, suite === -1 ? undefined : suite);
    };
    for (const nom of ["demarrerAbonnement", "confirmerHausse", "demanderPeriodicite", "ouvrirPortailAbonnement"]) {
      expect(corps(nom), nom).toContain("const lancement = refusPaiementLancement();");
    }
    expect(corps("resilierAbonnement")).not.toContain("refusPaiementLancement");
  });
});

describe("« Mon abonnement » pendant le lancement", () => {
  const espace = (role: string, souscrit: boolean | null, erreur: unknown = null) => {
    const rpc = vi.fn(async () => ({ data: souscrit === null ? [] : [{ souscrit }], error: erreur }));
    const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { grille_tarifaire: "2026-09-28" } }) }) }) }));
    m.acces.mockResolvedValue({ supabase: { rpc, from }, role, estProprietaire: role === "proprietaire_direct" });
    return { rpc };
  };
  const rendre = async () =>
    renderToStaticMarkup(await PageAbonnement({ params: Promise.resolve({ orgId: "org-test" }), searchParams: Promise.resolve({}) } as never));

  it("sans abonnement en cours : le texte du lancement, ni prix, ni date, ni bouton de paiement", async () => {
    for (const role of ["proprietaire_direct", "admin_agence"]) {
      const { rpc } = espace(role, false);
      const html = await rendre();
      expect(rpc).toHaveBeenCalledWith("mon_abonnement", { p_org: "org-test" });
      expect(html, role).toContain("data-abonnement-lancement");
      expect(sansBalises(html), role).toContain(TEXTE_DU_DIRIGEANT);
      expect(sansBalises(html), role).not.toMatch(PRIX_OU_DATE);
      expect(html, role).not.toMatch(/<button|<form|type="submit"/);
      expect(html, role).toContain('href="/conditions"');
      expect(html, role).toContain("Contacter Thira");
      expect(html, role).not.toContain("data-ecran-complet");
    }
  });

  it("un espace abonné garde l'écran complet (résilier, se rétracter) ; un abonnement illisible aussi, sans rien affirmer", async () => {
    espace("proprietaire_direct", true);
    expect(await rendre()).toContain('data-ecran-complet="2026"');
    espace("proprietaire_direct", null);
    expect(await rendre()).toContain('data-ecran-complet="2026"');
    espace("proprietaire_direct", false, { message: "lecture impossible" });
    expect(await rendre()).toContain('data-ecran-complet="2026"');
  });

  it("un agent n'y entre pas", async () => {
    espace("agent", false);
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("la barre de l'espace pendant le lancement", () => {
  const rendreBarre = (essai: Parameters<typeof BarreLaterale>[0]["essai"]) =>
    renderToStaticMarkup(createElement(BarreLaterale, {
      orgId: "org-test",
      racine: "/espace",
      espace: "Mon espace",
      navigation: navigationEspace({ orgId: "org-test", role: "proprietaire_direct" }),
      essai,
    }));

  it("ne compte plus de jours : elle dit seulement que c'est gratuit pendant le lancement", () => {
    const html = rendreBarre({ jours: 13, href: "/espace/org-test/abonnement", ecritureFermee: false, rienARegler: null, lancement: MENTION_LANCEMENT });
    expect(html).toContain("data-lancement");
    expect(html).toContain(MENTION_LANCEMENT);
    expect(html).not.toMatch(/restant|Essai gratuit|Essai terminé/);
  });

  it("si l'écriture est fermée malgré tout, la barre le dit au lieu de promettre la gratuité", () => {
    const html = rendreBarre({ jours: -2, href: "/espace/org-test/abonnement", ecritureFermee: true, rienARegler: null, lancement: MENTION_LANCEMENT });
    expect(html).not.toContain(MENTION_LANCEMENT);
    expect(html).toContain("saisie suspendue");
  });

  it("le layout de l'espace passe la mention tant que le lancement dure", () => {
    const layout = readFileSync("src/app/agence/[orgId]/layout.tsx", "utf8");
    expect(layout).toContain("lancement: LANCEMENT_GRATUIT ? MENTION_LANCEMENT : null");
  });
});
