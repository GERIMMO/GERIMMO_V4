/**
 * Loyers du mois et baux clôturés (20261130130000) : ce que les écrans font des lignes d'un bail clôturé.
 *
 * Audit de cohérence du 30/11/2026. `quittancement_mois` rend désormais les termes des baux clôturés, et le statut
 * « au_decompte » pour un terme resté dû après un décompte de départ finalisé. Chaque écran qui lit cette fonction est
 * essayé avec les trois cas qui n'existaient pas : un logement devenu vacant, deux baux du même logement le même mois,
 * un terme repris au décompte.
 *
 *  1. le tableau du mois : « Repris au décompte », et AUCUN geste sur la ligne (ni encaisser, ni relancer, ni émettre ou
 *     envoyer une quittance) ; un terme impayé d'un bail clôturé garde, lui, ses gestes ;
 *  2. « Loyers & charges » (agence) : le terme repris reste dans l'appelé et le reste dû, mais il n'est ni compté ni listé
 *     « à relancer », et « tout est encaissé » ne se dit plus à sa place ;
 *  3. les Finances du propriétaire et leur export : mêmes totaux avant et après la clôture, et la part reprise au décompte
 *     est nommée ;
 *  4. le repli sur le mois précédent ne joue que pour un bail encore en cours ;
 *  5. l'agenda, l'accueil du propriétaire, le support : pas de geste « à faire » sur un terme repris au décompte.
 * Rendu serveur (sans navigateur), base simulée ; le jour est figé au 30/11/2026.
 */
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { baseSimulee, filtresDe, type BaseSimulee } from "./fixtures/base-simulee";
import { rendreServeur } from "./fixtures/rendu-serveur";
import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";

const banc = vi.hoisted(() => ({
  db: null as unknown as { client: unknown },
  acces: {} as Record<string, unknown>,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  unstable_rethrow: () => {},
  redirect: (cible: string) => { throw new Error(`redirection vers ${cible}`); },
  notFound: () => { throw new Error("introuvable"); },
}));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: async () => ({ supabase: banc.db.client, ...banc.acces }) }));
vi.mock("@/lib/identite-compte", () => ({ identiteDuCompte: async () => ({ prenom: "Camille" }) }));
vi.mock("@/lib/actions-du-jour", () => ({ chargerActionsDuJour: async () => ({ plan: { surLesBaux: [], enRetard: [], aVenir: [], total: 0 }, erreurs: {} }) }));
vi.mock("@/lib/messagerie", () => ({ totalMessagesNonLus: async () => 0 }));
vi.mock("@/app/agence/[orgId]/fil-activite", () => ({ FilActivite: () => null }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => banc.db.client }));
vi.mock("@/app/actions/quittancement", () => ({ encaisserReste: vi.fn(), emettreQuittanceBail: vi.fn(), envoyerQuittancesMois: vi.fn() }));
vi.mock("@/app/actions/support-encaissement", () => ({ preparerEncaissementSupport: vi.fn(), executerEncaissementSupport: vi.fn() }));
// P-13 (audit des écrans du 05/12) : le bloc « Impayés à ce jour » a ses tests (impayes-finances.test.ts) ; rien d'impayé ici.
vi.mock("@/lib/impayes-proprietaire", async importer => ({
  ...await importer<typeof import("@/lib/impayes-proprietaire")>(), lireImpayesProprietaire: async () => ({ impayes: [], erreur: false }),
}));
vi.mock("@/components/recapitulatif-fiscal", () => ({ RecapitulatifFiscal: () => null }));
vi.mock("@/lib/entites-patrimoine", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/entites-patrimoine")>(),
  lireEntitesPatrimoine: async () => ({ entites: [], periodes: [], erreur: false }),
}));

import { QuittancementMois } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";
import PageLoyers from "@/app/agence/[orgId]/loyers/page";
import PageTableauDeBord from "@/app/agence/[orgId]/page";
import { GET as exporterLoyers } from "@/app/agence/[orgId]/loyers/export/route";
import PageSupport from "@/app/admin/organisations/[orgId]/support/page";
import { PageFinances } from "@/components/page-finances";
import { construireEcheances } from "@/lib/echeances-agenda";
import { chargerEcheancesAgenda } from "@/lib/echeances-agenda-lecture";
import { csvSuiviLoyers, documentSuiviLoyers } from "@/lib/export-suivi-loyers";
import { estReprisAuDecompte, resteReprisAuDecompte, resumerLoyersParcMois, ventilerLoyers, ventilerLoyersMensuels } from "@/lib/loyers-parc-mois";
import { chargerQuittancementDuMois, marquerPlansApurement } from "@/lib/quittancement-du-mois";
import { VueParcProprietaire } from "@/app/agence/[orgId]/parc/vue-parc-proprietaire";

const ORG = "11111111-1111-4111-8111-111111111111";
const LOT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CLOS = "22222222-2222-4222-8222-222222222222";
const SUIVANT = "33333333-3333-4333-8333-333333333333";
const AUTRE = "44444444-4444-4444-8444-444444444444";

function ligne(bail: string, appel: string, locataire: string, du: number, couvert: number, statut: string, plus: Partial<LigneQuittancement> = {}): LigneQuittancement {
  return {
    bail_id: bail, appel_id: appel, lot_id: LOT, lot_nom: "Les Ormes", locataire, montant_du: du, montant_couvert: couvert, statut,
    quittance_id: null, est_quittance: null, email_envoye_at: null, dette_anterieure_periode: null, dette_anterieure_reste: null, ...plus,
  };
}
/** Le terme de novembre du bail clôturé du scénario : 640 € au prorata, rien de reçu. */
const repris = (plus: Partial<LigneQuittancement> = {}) => ligne(CLOS, "appel-clos", "Sortant Camille", 640, 0, "au_decompte", plus);
const impayeClos = () => ligne(CLOS, "appel-clos", "Sortant Camille", 640, 0, "impaye");

const propre = (html: string) => html.replace(/[  ]/g, " ").replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
const texteDe = (html: string) => propre(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** Les deux rendus d'une ligne du tableau du mois : la carte du téléphone (`li`) et le rang du tableau (`tr`). */
function rangs(html: string, locataire: string) {
  const carte = [...html.matchAll(/<li class="relative[^"]*">(.*?)<\/li>/g)].map((m) => m[1]).filter((r) => r.includes(locataire));
  const rang = [...html.matchAll(/<tr class="relative[^"]*">(.*?)<\/tr>/g)].map((m) => m[1]).filter((r) => r.includes(locataire));
  expect([carte.length, rang.length], locataire).toEqual([1, 1]);
  return [propre(carte[0]), propre(rang[0])];
}
const GESTE = /<form|<button|Encaisser|Relancer|Émettre|Envoyer|plan d’apurement|Ce bouton enregistre/;

function tableau(lignes: LigneQuittancement[], options: { proprietaire?: boolean; envoiGroupe?: boolean } = {}) {
  return renderToStaticMarkup(createElement(QuittancementMois, { orgId: ORG, mois: "2026-11", moisLabel: "novembre 2026", lignes, ...options }));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T10:00:00Z"));
  banc.db = baseSimulee({}, { rpc: { quittancement_mois: () => ({ data: [], error: null }) } });
  banc.acces = {};
});
afterEach(() => vi.useRealTimers());

describe("Les totaux : un terme de bail clôturé reste compté dans son mois", () => {
  it("l’accueil agence sépare les montants et relie sa tuile au détail des décomptes du mois", async () => {
    banc.acces = { user: { id: "gerant" }, role: "admin_agence", estProprietaire: false, organisation: { name: "Agence fictive" } };
    const vide = () => ({ data: [], error: null });
    banc.db = baseSimulee({}, { rpc: { lots_blocages_location: vide, org_membres_gerants: vide, parcours_demarrage: vide,
      quittancement_mois: () => ({ data: [repris(), ligne(AUTRE, "appel-libre", "Martin Paul", 500, 200, "partiel")], error: null }),
    } });
    const html = await rendreServeur(await PageTableauDeBord({ params: Promise.resolve({ orgId: ORG }) } as never));
    expect(texteDe(html)).toContain("À encaisser 300,00 € Repris au décompte de départ 640,00 €");
    expect(html).toContain(`href="/agence/${ORG}/loyers#decomptes-du-mois"`);
  });
  it("le parc sépare la part à encaisser des décomptes et permet d’ouvrir le détail du mois", () => {
    const loyers = ventilerLoyersMensuels([repris(), ligne(AUTRE, "appel-libre", "Martin Paul", 500, 200, "partiel")])!;
    const loyersMois = { ...loyers, encaisse: loyers.recu };
    const html = renderToStaticMarkup(createElement(VueParcProprietaire, { biens: [], retires: [], mois: "2026-11", base: `/espace/${ORG}`, loyersMois }));
    expect(texteDe(html)).toContain("À encaisser 300,00 € Repris au décompte de départ 640,00 €");
    expect(html).toContain(`href="/espace/${ORG}/loyers?annee=2026&amp;mois=11&amp;detail=1#detail-total-loyers"`);
  });
  it("deux baux du même logement le même mois s'additionnent ; le terme repris au décompte reste dans l'attendu et le reste dû", () => {
    const novembre = [repris(), ligne(SUIVANT, "appel-suivant", "Entrant Dominique", 192, 192, "paye")];
    expect(ventilerLoyers(novembre)).toEqual({ attendu: 832, recu: 192, compense: 0, resteDu: 640 });
    expect(resumerLoyersParcMois(novembre)).toEqual({ attendu: 832, encaisse: 192 });
    // Un terme « non dû » (mois qui suit la fin du bail) ne pèse rien.
    expect(ventilerLoyers([...novembre, ligne(CLOS, "appel-decembre", "Sortant Camille", 0, 0, "non_du")])).toEqual({ attendu: 832, recu: 192, compense: 0, resteDu: 640 });
  });

  it("la part reprise au décompte se lit à part : le reste dû des seuls termes « au_decompte »", () => {
    expect(estReprisAuDecompte(repris())).toBe(true);
    for (const statut of ["impaye", "partiel", "attendu", "paye", "non_du", "", null, undefined]) expect(estReprisAuDecompte({ statut }), String(statut)).toBe(false);
    expect(resteReprisAuDecompte([repris(), impayeClos(), ligne(AUTRE, "a", "Petit Anne", 500, 500, "paye")])).toBe(640);
    expect(resteReprisAuDecompte([repris({ montant_couvert: 100 }), ligne(AUTRE, "b", "Durand Lucie", 300.1, 0.05, "au_decompte")])).toBe(840.05);
    expect(resteReprisAuDecompte([impayeClos()])).toBe(0);
    expect(resteReprisAuDecompte([])).toBe(0);
    // Un montant illisible n'est jamais converti en zéro.
    expect(resteReprisAuDecompte([{ montant_du: "invalide", montant_couvert: 0, statut: "au_decompte" }])).toBeNull();
  });
});

describe("Le tableau du mois : une ligne « au_decompte » dit « Repris au décompte » et ne propose aucun geste", () => {
  it("ni encaisser, ni relancer, ni émettre, ni envoyer — sur le téléphone comme dans le tableau", () => {
    const html = tableau([repris({ plan_apurement: "aucun", en_retard: true }), ligne(AUTRE, "appel-libre", "Martin Paul", 650, 0, "impaye")]);
    for (const rang of rangs(html, "Sortant Camille")) {
      expect(rang).toContain("Repris au décompte de départ");
      expect(rang).not.toMatch(GESTE);
      // Le seul lien du rang mène au bail : le terme reste consultable.
      expect([...rang.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual([`/agence/${ORG}/baux/${CLOS}#loyers`]);
      expect(rang).not.toContain("Impayé");
    }
    // Témoin : un terme impayé garde ses gestes, sur le même écran.
    for (const rang of rangs(html, "Martin Paul")) {
      expect(rang).toContain("Impayé");
      expect(rang).toContain("Encaisser 650,00 €");
      expect(rang).toContain("Relancer sur le bail →");
    }
    expect(texteDe(html)).toContain("0 / 2 réglé en entier");
  });

  it("le même lien PDF est proposé sur mobile et ordinateur si le décompte est disponible", () => {
    const doc = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const html = tableau([{ ...repris(), decompte_document_id: doc }]);
    for (const rang of rangs(html, "Sortant Camille")) {
      expect(rang).toContain("Repris au décompte de départ");
      expect(rang).toContain(`href="/agence/${ORG}/documents/${doc}/fichier"`);
      expect(rang).not.toMatch(GESTE);
    }
  });

  it("le terme impayé d'un bail clôturé, sans décompte finalisé, garde l'encaissement et la relance", () => {
    for (const rang of rangs(tableau([impayeClos()]), "Sortant Camille")) {
      expect(rang).toContain("Impayé");
      expect(rang).toContain("Encaisser 640,00 €");
      expect(rang).toContain(`href="/agence/${ORG}/baux/${CLOS}#loyers"`);
      expect(rang).toContain("Relancer sur le bail →");
    }
  });

  it("même sous plan d'apurement ou plan illisible, la ligne reprise au décompte ne mène nulle part ailleurs", () => {
    for (const plan of ["en_cours", "illisible"] as const) {
      for (const rang of rangs(tableau([repris({ plan_apurement: plan, en_retard: true })]), "Sortant Camille")) {
        expect(rang, plan).not.toMatch(GESTE);
        expect(rang, plan).not.toContain("#plan-apurement");
      }
    }
  });

  it("payée en partie : la part réglée reste dite, le reçu partiel n'appelle ni lien d'envoi ni envoi groupé", () => {
    const recu = { quittance_id: "q-recu", est_quittance: false, email_envoye_at: null, montant_couvert: 100 };
    const seule = tableau([repris(recu)]);
    for (const rang of rangs(seule, "Sortant Camille")) {
      expect(rang).toContain("Repris au décompte");
      expect(rang).toContain("réglé 100,00 €");
      expect(rang).not.toMatch(GESTE);
    }
    // Aucun bouton d'envoi groupé pour ce seul reçu.
    expect(seule).not.toMatch(/<form|<button/);
    expect(texteDe(seule)).not.toContain("Préparer l’envoi");
    // Avec une quittance à envoyer sur une autre ligne, le bouton ne compte que celle-là.
    const avec = texteDe(tableau([repris(recu), ligne(AUTRE, "appel-paye", "Petit Anne", 500, 500, "paye", { quittance_id: "q-1", est_quittance: true })]));
    expect(avec).toContain("Préparer l’envoi · 1 quittance");
    expect(avec).not.toMatch(/Préparer l’envoi · \d+ (?:quittances? et \d+ )?reçu/);
    // Témoin : le même reçu, sur un terme encore « partiel », appelle bien l'envoi groupé.
    expect(texteDe(tableau([{ ...repris(recu), statut: "partiel" }]))).toContain("Préparer l’envoi · 1 reçu");
  });

  it("chez le propriétaire : le terme repris indique zéro à encaisser et son montant au décompte", () => {
    const html = tableau([repris(), ligne(AUTRE, "appel-libre", "Martin Paul", 650, 0, "impaye")], { proprietaire: true });
    for (const rang of rangs(html, "Sortant Camille")) {
      const texte = texteDe(rang);
      expect(texte).toContain("Attendu 640,00 € Reçu 0,00 € À encaisser 0,00 € Repris au décompte de départ 640,00 €");
      // Deuxième relecture de la M5 : la part reprise est dite une seule fois (pas de pastille du même nom en plus).
      expect(texte.match(/Repris au décompte de départ/g)).toHaveLength(1);
      expect(texte).not.toMatch(/Reste dû|Écart avant décompte/);
      expect(rang).not.toMatch(GESTE);
    }
    for (const rang of rangs(html, "Martin Paul")) expect(texteDe(rang)).toContain("Reste dû 650,00 €");
  });

  it("un terme « non dû » (mois qui suit la fin du bail) ne propose pas d'encaisser 0,00 €", () => {
    for (const rang of rangs(tableau([ligne(CLOS, "appel-decembre", "Sortant Camille", 0, 0, "non_du")]), "Sortant Camille")) {
      expect(rang).toContain("Non dû");
      expect(rang).not.toMatch(GESTE);
    }
  });

  it("deux baux du même logement le même mois : deux rangs, chacun vers son bail", () => {
    const html = tableau([ligne(SUIVANT, "appel-suivant", "Entrant Dominique", 192, 192, "paye", { quittance_id: "q-2", est_quittance: true, email_envoye_at: "2026-11-26T08:00:00Z" }), impayeClos()]);
    expect(rangs(html, "Entrant Dominique")[1]).toContain(`/baux/${SUIVANT}#loyers`);
    expect(rangs(html, "Sortant Camille")[1]).toContain(`/baux/${CLOS}#loyers`);
    expect(texteDe(html)).toContain("1 / 2 réglé en entier");
  });
});

describe("« Loyers & charges » (agence) : le terme repris au décompte reste compté, il n'est plus à relancer", () => {
  const plans = () => filtresDe(banc.db as BaseSimulee, "plans_apurement");
  async function page(lignes: LigneQuittancement[], documentId?: string) {
    // Audit du 01/12/2026 : le bloc daté « Retards à relancer » relit l'échéancier des baux qui portent un impayé (ici,
    // le terme du mois, échu le 5 novembre, est l'unique terme de son bail) et les décomptes finalisés.
    banc.db = baseSimulee({ plans_apurement: [], restitutions: [] }, { rpc: {
      quittancement_mois: () => ({ data: lignes, error: null }),
      pdf_decomptes_depart_finalises: () => ({ data: documentId ? [{ bail_id: CLOS, document_id: documentId }] : [], error: null }),
      etat_loyers_bail: ({ p_bail }) => ({
        data: lignes.filter((l) => l.bail_id === p_bail).map((l) => ({ ...l, periode: "2026-11-01", date_echeance: "2026-11-05" })), error: null,
      }),
    } });
    banc.acces = { user: { id: "gerant" }, role: "admin_agence", estProprietaire: false };
    const rendu = await PageLoyers({ params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve({}) } as never);
    const html = propre(renderToStaticMarkup(rendu as ReactElement));
    // La carte « Impayés » du bas de page est devenue le bloc des retards, au-dessus du tableau (audit du 01/12/2026).
    const carte = html.match(/<section[^>]*data-retards-a-relancer[^>]*>.*?<\/section>/)?.[0] ?? "";
    return { html, texte: texteDe(html), carte, rangsImpayes: [...carte.matchAll(/<li><a [^>]*?href="([^"]+)"[^>]*>(.*?)<\/a><\/li>/g)].map((m) => ({ href: m[1], texte: texteDe(m[2]) })) };
  }

  it("le détail des décomptes de l’agence mène en priorité au PDF disponible", async () => {
    const documentId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const { html } = await page([repris()], documentId);
    const detail = html.match(/<section id="decomptes-du-mois"[^>]*>.*?<\/section>/)?.[0] ?? "";
    expect([...detail.matchAll(/href="([^"]+)"/g)].map((lien) => lien[1])).toEqual([
      `/agence/${ORG}/documents/${documentId}/fichier`,
    ]);
  });

  it("la tuile de l’agence annonce uniquement ce qui est reçu, sans ajouter un crédit", async () => {
    const avecCredit = { ...ligne(SUIVANT, "appel-paye", "Petit Anne", 600, 400, "partiel"), montant_compense: 100 };
    const { texte } = await page([avecCredit]);
    expect(texte).toContain("Reçu sur novembre 2026 400,00 €");
    expect(texte).not.toContain("Couvert sur la période 500,00 €");
  });

  it("il pèse dans l'appelé et le reste dû, mais seul l'autre impayé est compté et listé « à relancer »", async () => {
    const { texte, carte, rangsImpayes, html } = await page([repris(), ligne(AUTRE, "appel-libre", "Martin Paul", 500, 0, "impaye"), ligne(SUIVANT, "appel-paye", "Petit Anne", 400, 400, "paye")]);
    expect(texte).toContain("Appelé ce mois 1 540,00 €");
    expect(texte).toContain("Reçu sur novembre 2026 400,00 € 1 sur 3 réglé en entier");
    // Audit du 01/12/2026 : la tuile du mois dit ce qui reste à échoir, sans relance ; le reste dû se ventile (échu de ce
    // mois, repris au décompte) et le compte des relances est dans le bloc des retards.
    expect(texte).toContain("À échoir 0,00 € aucun terme de ce mois en attente de son échéance · 500,00 € de ce mois déjà échus : voir les retards À encaisser sur novembre 2026 500,00 € Ce mois seulement · retards de tous les mois plus bas Repris au décompte de départ · 640,00 €");
    expect(texteDe(carte)).toContain("500,00 € échus et non réglés · 1 locataire à relancer");
    expect(rangsImpayes).toEqual([{ href: `/agence/${ORG}/baux/${AUTRE}#loyers`, texte: "Martin Paul Les Ormes · 500,00 € échus : novembre 2026 (échéance du 5 novembre 2026) Relancer sur le bail →" }]);
    expect(texteDe(carte)).not.toContain("640,00 €");
    expect(texte).toContain("640,00 € repris au décompte de départ (1 terme). Ces montants se suivent dans les décomptes de départ.");
    expect(html).toContain(`href="/agence/${ORG}/baux/${CLOS}#restitution"`);
    // Aucun plan d'apurement n'est lu pour le bail dont le terme est repris au décompte.
    expect(plans().filter((f) => f.col === "bail_id").map((f) => f.val)).toEqual([[AUTRE]]);
  });

  it("seul impayé du mois : rien à relancer, et l'écran ne dit plus « tout est encaissé »", async () => {
    const { texte, rangsImpayes, html } = await page([repris(), ligne(SUIVANT, "appel-paye", "Petit Anne", 400, 400, "paye")]);
    // Audit du 01/12/2026 : tuile « À échoir » (sans relance), et le bloc daté des retards à la place de la carte du bas.
    expect(texte).toContain("À échoir 0,00 € aucun terme de ce mois en attente de son échéance À encaisser sur novembre 2026 0,00 € Repris au décompte de départ · 640,00 €");
    expect(texte).toContain("1 sur 2 réglé en entier");
    expect(rangsImpayes).toEqual([]);
    expect(texte).toContain("Aucun loyer échu ne reste à régler au 30 novembre 2026.");
    expect(texte).not.toContain("tout est encaissé");
    expect(texte).not.toContain("locataire à relancer");
    expect(html).toContain("data-repris-au-decompte");
    expect(plans()).toEqual([]);
    // Le tableau du mois, sur la même page : aucun geste sur la ligne.
    for (const rang of rangs(html, "Sortant Camille")) expect(rang).not.toMatch(GESTE);
  });

  it("témoin : le même terme, tant que le décompte n'est pas finalisé, est un impayé à relancer", async () => {
    const { texte, rangsImpayes, html } = await page([impayeClos(), ligne(SUIVANT, "appel-paye", "Petit Anne", 400, 400, "paye")]);
    // Audit du 01/12/2026 : le compte des relances est dans le bloc daté des retards, plus dans la tuile du mois.
    expect(texte).toContain("640,00 € échus et non réglés · 1 locataire à relancer");
    expect(texte).toContain("À échoir 0,00 € aucun terme de ce mois en attente de son échéance · 640,00 € de ce mois déjà échus : voir les retards");
    expect(texte).not.toContain("repris au décompte");
    expect(html).not.toContain("data-repris-au-decompte");
    expect(rangsImpayes).toEqual([{ href: `/agence/${ORG}/baux/${CLOS}#loyers`, texte: "Sortant Camille Les Ormes · 640,00 € échus : novembre 2026 (échéance du 5 novembre 2026) Relancer sur le bail →" }]);
  });

  it("sans terme repris, un mois soldé : aucun retard, rien à échoir", async () => {
    const { texte } = await page([ligne(SUIVANT, "appel-paye", "Petit Anne", 400, 400, "paye")]);
    // Audit du 01/12/2026 : « tout est encaissé » (carte du bas, supprimée) — la tuile « Couvert » dit « 1 sur 1 réglé en
    // entier » et le bloc daté dit qu'aucun loyer échu ne reste à régler.
    expect(texte).toContain("Aucun loyer échu ne reste à régler au 30 novembre 2026.");
    expect(texte).toContain("1 sur 1 réglé en entier");
    expect(texte).toContain("À échoir 0,00 € aucun terme de ce mois en attente de son échéance");
  });
});

describe("Finances du propriétaire : l'historique d'un mois ne change pas à la clôture, la part reprise au décompte est nommée", () => {
  /** Ce que rend la fonction pour le bail du scénario, selon le mois demandé et l'état du décompte. */
  function scenario(novembre: "impaye" | "au_decompte", autres: LigneQuittancement[] = [], recuClos = 0, documentId?: string) {
    const parMois: Record<string, LigneQuittancement[]> = {
      "2026-09-01": [ligne(CLOS, "appel-sept", "Sortant Camille", 512, 512, "paye", { quittance_id: "q-sept", est_quittance: true })],
      "2026-10-01": [ligne(CLOS, "appel-oct", "Sortant Camille", 960, 960, "paye", { quittance_id: "q-oct", est_quittance: true })],
      "2026-11-01": [ligne(CLOS, "appel-clos", "Sortant Camille", 640, recuClos, novembre), ...autres],
    };
    const org = { organization_id: ORG };
    // Le logement est devenu vacant : aucun bail actif dans l'espace.
    banc.db = baseSimulee({
      biens: [{ ...org, id: "immeuble", nom: "Immeuble des Ormes", archived_at: null }],
      lots: [{ ...org, id: LOT, bien_id: "immeuble", etat: "disponible" }],
      baux: [{ ...org, id: CLOS, etat: "termine" }], journal_par_bien: [], plans_apurement: [], appels_loyer: [],
    }, { rpc: {
      quittancement_mois: (args) => ({ data: parMois[String(args.p_mois)] ?? [], error: null }),
      pdf_decomptes_depart_finalises: () => ({ data: documentId ? [{ bail_id: CLOS, document_id: documentId }] : [], error: null }),
    } });
    banc.acces = { estProprietaire: true, traverseeLectureSeule: false, organisation: { name: "SCI des Ormes" } };
  }
  async function loyers(recherche: Record<string, string>) {
    const html = propre(renderToStaticMarkup(await PageFinances({ orgId: ORG, recherche })));
    const section = html.split('id="loyers"')[1].split('id="depenses"')[0];
    return { section, texte: texteDe(section) };
  }
  async function exportCsv(mois: string) {
    const reponse = await exporterLoyers(new Request(`http://local/espace/${ORG}/loyers/export?annee=2026&mois=${mois}&format=csv`), { params: Promise.resolve({ orgId: ORG }) });
    expect(reponse.status).toBe(200);
    return propre(await reponse.text());
  }

  it.each([undefined, "dddddddd-dddd-4ddd-8ddd-dddddddddddd"])("affiche un seul accès au décompte dans le détail avec document %s", async (documentId) => {
    scenario("au_decompte", [], 0, documentId);
    const { section } = await loyers({ annee: "2026", mois: "11", detail: "1" });
    const detail = section.match(/<details id="detail-total-loyers"[^>]*>.*?<\/details>/)?.[0] ?? "";
    const liens = [...detail.matchAll(/href="([^"]+(?:#restitution|\/fichier))"/g)].map((lien) => lien[1]);
    const base = `/espace/${ORG}`;
    expect(liens).toEqual([documentId ? `${base}/documents/${documentId}/fichier` : `${base}/baux/${CLOS}#restitution`]);
  });

  it("bail clôturé, logement vacant : octobre et novembre gardent leurs montants, à l'écran et dans l'export", async () => {
    scenario("impaye");
    const octobre = await loyers({ annee: "2026", mois: "10" });
    expect(octobre.texte).toContain("Attendu 960,00 € Reçu 960,00 € À encaisser 0,00 €");
    expect(octobre.texte).toContain("Voir le loyer d’octobre 2026");
    expect(octobre.texte).not.toContain("Aucun loyer demandé sur cette période");
    const novembre = await loyers({});
    expect(novembre.texte).toContain("Attendu 640,00 € Reçu 0,00 € À encaisser 640,00 €");
    expect(novembre.texte).not.toContain("Aucun loyer demandé sur cette période");
    expect(novembre.texte).not.toContain("repris au décompte");
    // Le tableau du mois en cours : « Impayé », avec ses gestes.
    for (const rang of rangs(novembre.section, "Sortant Camille")) {
      expect(rang).toContain("Impayé");
      expect(rang).toContain("Encaisser 640,00 €");
    }
    expect(await exportCsv("10")).toContain('"Les Ormes";"Sortant Camille";960,00;960,00;;0,00;\r\nTotal;;960,00;960,00;;0,00;\r\n');
    const csv = await exportCsv("11");
    expect(csv).toContain('"Les Ormes";"Sortant Camille";640,00;0,00;;640,00;\r\nTotal;;640,00;0,00;;640,00;\r\n');
    expect(csv.split("\r\n")[2].split(";").at(-1)).toBe("");
    expect(await exportCsv("12")).toContain("Total;;0,00;0,00;;0,00;");
  });

  it("décompte finalisé : mêmes totaux, « Repris au décompte » à la place de « Impayé », aucun geste, la part reprise nommée", async () => {
    scenario("au_decompte");
    const novembre = await loyers({ detail: "1" });
    expect(novembre.texte).toContain("Attendu 640,00 € Reçu 0,00 € À encaisser 0,00 € Repris au décompte de départ 640,00 €");
    // « D'où vient ce total ? » : la ligne dit son état et ne s'appelle plus « Reste dû ».
    const detail = texteDe(novembre.section.split('id="detail-total-loyers"')[1].split("</details>")[0]);
    expect(detail).toContain("Les Ormes · Sortant Camille Attendu 640,00 € Reçu 0,00 € À encaisser 0,00 € Repris au décompte de départ 640,00 €");
    for (const rang of rangs(novembre.section, "Sortant Camille")) {
      expect(rang).toContain("Repris au décompte");
      expect(rang).not.toContain("Impayé");
      expect(rang).not.toMatch(GESTE);
    }
    // Octobre ne bouge pas.
    expect((await loyers({ annee: "2026", mois: "10" })).texte).toContain("Attendu 960,00 € Reçu 960,00 € À encaisser 0,00 €");
    expect((await loyers({ annee: "2026", mois: "10" })).texte).not.toContain("repris au décompte");
    const csv = await exportCsv("11");
    expect(csv).toContain('"Les Ormes";"Sortant Camille";640,00;0,00;;0,00;640,00\r\nTotal;;640,00;0,00;;0,00;640,00\r\n');
    expect((await exportCsv("10")).split("\r\n")[2].split(";").at(-1)).toBe("");
  });

  it("sépare le montant repris au décompte de la somme à encaisser, sur la page, le CSV et le document PDF", async () => {
    const courant = ligne(SUIVANT, "appel-suivant", "Entrant Dominique", 580, 280, "partiel");
    const lignes = [repris({ montant_couvert: 100 }), courant];
    scenario("au_decompte", [courant], 100);
    const novembre = await loyers({ detail: "1" });
    expect(novembre.texte).toContain("À encaisser 300,00 € Repris au décompte de départ 540,00 €");
    expect(novembre.section).toContain(`href="/espace/${ORG}/baux/${CLOS}#restitution"`);
    const csv = await exportCsv("11");
    expect(csv).toContain("Logement;Locataire;Attendu;Reçu;Compensé;À encaisser;Repris au décompte de départ");
    expect(csv).toContain("Total;;1220,00;380,00;;300,00;540,00");
    const pdf = documentSuiviLoyers(lignes, ventilerLoyersMensuels(lignes)!, { mois: "2026-11", espace: "SCI des Ormes", selection: "Tout le patrimoine" });
    expect(texteDe(pdf.html)).toContain("Total 1 220,00 € 380,00 € 300,00 € 540,00 €");
  });

  it("deux baux du même logement en novembre : les deux lignes comptent, seule celle du bail clôturé est reprise au décompte", async () => {
    scenario("au_decompte", [ligne(SUIVANT, "appel-suivant", "Entrant Dominique", 192, 192, "paye", { quittance_id: "q-2", est_quittance: true })]);
    const novembre = await loyers({});
    expect(novembre.texte).toContain("Attendu 832,00 € Reçu 192,00 € À encaisser 0,00 € Repris au décompte de départ 640,00 €");
    expect(novembre.texte).toContain("Voir les 2 loyers de novembre 2026");
    expect(rangs(novembre.section, "Entrant Dominique")[1]).toContain("Payé");
    const csv = await exportCsv("11");
    expect(csv).toContain("Total;;832,00;192,00;;0,00;640,00");
    expect(csv).toContain('"Les Ormes";"Sortant Camille";640,00;0,00;;0,00;640,00');
    expect(csv).toContain('"Les Ormes";"Entrant Dominique";192,00;192,00;;0,00;\r\n');
  });

  it("l'export en PDF nomme aussi la part reprise au décompte, sans toucher au total", () => {
    const lignes = [repris(), ligne(SUIVANT, "appel-suivant", "Entrant Dominique", 192, 192, "paye")];
    const totaux = ventilerLoyersMensuels(lignes)!;
    const contexte = { mois: "2026-11", espace: "SCI des Ormes", selection: "Tout le patrimoine" };
    const html = propre(documentSuiviLoyers(lignes, totaux, contexte).html);
    expect(html).toContain("Les montants repris au décompte de départ sont exclus du montant à encaisser.");
    expect(html).toContain("Repris au décompte de départ</th>");
    expect(texteDe(html.split("<table>")[1].split("</table>")[0])).toContain("Total 832,00 € 192,00 € 0,00 € 640,00 €");
    // Témoins : sans terme repris, ni titre ni note ; un terme repris entièrement couvert n'existe pas, et ne note rien.
    expect(documentSuiviLoyers([impayeClos()], ventilerLoyersMensuels([impayeClos()])!, contexte).html).not.toContain("Repris au décompte");
    expect(csvSuiviLoyers([repris({ montant_couvert: 640 })], ventilerLoyersMensuels([repris({ montant_couvert: 640 })])!).split("\r\n")[2].split(";").at(-1)).toBe("");
  });
});

describe("Le repli sur le mois précédent ne joue que pour un bail encore en cours", () => {
  const novembre = [ligne(CLOS, "appel-clos", "Sortant Camille", 640, 0, "impaye"), ligne(AUTRE, "appel-libre", "Martin Paul", 500, 500, "paye")];
  function base(etats: Record<string, string>, decembre: LigneQuittancement[] = [], options: { panne?: boolean } = {}) {
    banc.db = baseSimulee({
      baux: [...Object.entries(etats).map(([id, etat]) => ({ organization_id: ORG, id, etat })), { organization_id: "tiers", id: CLOS, etat: "actif" }],
    }, {
      rpc: {
        quittancement_mois: (args) => ({ data: args.p_mois === "2026-12-01" ? decembre : args.p_mois === "2026-11-01" ? novembre : [], error: null }),
        pdf_decomptes_depart_finalises: () => ({ data: [], error: null }),
      },
      ...(options.panne ? { lecturesEnErreur: { baux: "indisponible" } } : {}),
    });
    return banc.db as BaseSimulee;
  }
  beforeEach(() => vi.setSystemTime(new Date("2026-12-03T10:00:00Z")));

  it("tous les baux du mois précédent sont clôturés : décembre est vide, novembre ne passe pas pour l'actualité", async () => {
    const db = base({ [CLOS]: "termine", [AUTRE]: "termine" });
    expect(await chargerQuittancementDuMois(db.client, ORG, () => true)).toEqual({ mois: "2026-12", lignes: [], error: null });
    // La vérification est bornée à l'espace et aux baux du mois précédent.
    expect(filtresDe(db, "baux")).toEqual([
      { op: "eq", col: "organization_id", val: ORG }, { op: "in", col: "id", val: [CLOS, AUTRE] }, { op: "in", col: "etat", val: ["actif", "preavis"] },
    ]);
  });

  it.each(["actif", "preavis"])("un bail du mois précédent est encore %s : le repli joue, avec les lignes des baux clôturés", async (etat) => {
    const db = base({ [CLOS]: "termine", [AUTRE]: etat });
    expect(await chargerQuittancementDuMois(db.client, ORG, () => true)).toEqual({ mois: "2026-11", lignes: novembre, error: null });
  });

  it("le portefeuille s'applique avant la vérification : seul le bail hors portefeuille est en cours, pas de repli", async () => {
    const lignes = [novembre[0], { ...novembre[1], lot_id: "lot-hors-portefeuille" }];
    const db = baseSimulee({ baux: [{ organization_id: ORG, id: CLOS, etat: "termine" }, { organization_id: ORG, id: AUTRE, etat: "actif" }] }, {
      rpc: {
        quittancement_mois: (args) => ({ data: args.p_mois === "2026-11-01" ? lignes : [], error: null }),
        pdf_decomptes_depart_finalises: () => ({ data: [], error: null }),
      },
    });
    expect(await chargerQuittancementDuMois(db.client, ORG, (lot) => lot === LOT)).toEqual({ mois: "2026-12", lignes: [], error: null });
    expect(filtresDe(db, "baux")).toContainEqual({ op: "in", col: "id", val: [CLOS] });
  });

  it("les états des baux sont illisibles : l'échec se dit, le mois précédent n'est pas affiché", async () => {
    const db = base({ [CLOS]: "termine", [AUTRE]: "actif" }, [], { panne: true });
    const lu = await chargerQuittancementDuMois(db.client, ORG, () => true);
    expect(lu.mois).toBe("2026-12");
    expect(lu.lignes).toEqual([]);
    expect(lu.error).toBeTruthy();
  });

  it("le mois courant a des lignes, même d'un seul bail clôturé : il est affiché, sans lecture des baux", async () => {
    const decembre = [ligne(CLOS, "appel-decembre", "Sortant Camille", 0, 0, "non_du")];
    const db = base({ [CLOS]: "termine" }, decembre);
    expect(await chargerQuittancementDuMois(db.client, ORG, () => true)).toEqual({ mois: "2026-12", lignes: decembre, error: null });
    expect(db.lectures).toEqual([]);
  });

  it("aucune ligne le mois précédent : ni repli ni lecture des baux", async () => {
    const db = baseSimulee({ baux: [] }, { rpc: { quittancement_mois: () => ({ data: [], error: null }) } });
    expect(await chargerQuittancementDuMois(db.client, ORG, () => true)).toEqual({ mois: "2026-12", lignes: [], error: null });
    expect(db.lectures).toEqual([]);
  });
});

describe("Plans d'apurement, agenda, support : rien « à faire » sur un terme repris au décompte", () => {
  it("marquerPlansApurement ne lit ni ne pose d'état de plan pour lui", async () => {
    const db = baseSimulee({ plans_apurement: [{ organization_id: ORG, bail_id: CLOS, etat: "actif" }, { organization_id: ORG, bail_id: AUTRE, etat: "actif" }] });
    const marquees = await marquerPlansApurement(db.client, ORG, [repris(), ligne(AUTRE, "appel-libre", "Martin Paul", 500, 0, "impaye")]);
    expect(marquees.map((l) => [l.locataire, l.plan_apurement])).toEqual([["Sortant Camille", undefined], ["Martin Paul", "en_cours"]]);
    expect(filtresDe(db, "plans_apurement").filter((f) => f.col === "bail_id").map((f) => f.val)).toEqual([[AUTRE]]);
    const seul = [repris()];
    expect(await marquerPlansApurement(db.client, ORG, seul)).toBe(seul);
  });

  it("l'agenda dit « Repris au décompte de départ » et ne le présente pas comme un geste à faire", () => {
    const loyer = { appelId: "a", bailId: CLOS, jour: "2026-11-05", lotNom: "Les Ormes", locataire: "Camille Sortant", duCentimes: 64000 };
    const liste = construireEcheances("/espace/org", "2026-11-30", {
      loyers: [
        { ...loyer, appelId: "repris", couvertCentimes: 0, reprisAuDecompte: true },
        { ...loyer, appelId: "repris-partiel", couvertCentimes: 10000, reprisAuDecompte: true },
        { ...loyer, appelId: "impaye", couvertCentimes: 0 },
        { ...loyer, appelId: "solde", couvertCentimes: 64000, reprisAuDecompte: true },
      ], edls: [], finsDeBail: [], conges: [],
    });
    expect(Object.fromEntries(liste.map((e) => [e.cle, [propre(e.etat ?? ""), e.aFaire]]))).toEqual({
      "loyer-repris": ["Repris au décompte de départ — reste 640,00 €", false],
      "loyer-repris-partiel": ["Repris au décompte de départ — reste 540,00 €", false],
      "loyer-impaye": ["Pas encore reçu — échéance passée", true],
      "loyer-solde": ["Reçu", false],
    });
  });

  it("la lecture de l'agenda : l'état du terme d'un bail clôturé est lu, et « au_decompte » y devient « repris au décompte »", async () => {
    const doc = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const bail = (id: string, etat: string) => ({ id, etat, locataire: { nom: "Sortant", prenom: "Camille" }, lot: { id: LOT, nom: "Les Ormes" } });
    const appels = [
      { id: "a-repris", bail_id: CLOS, periode: "2026-11-01", date_echeance: "2026-11-05", montant_du: 640, bail: bail(CLOS, "termine") },
      { id: "a-impaye", bail_id: AUTRE, periode: "2026-11-01", date_echeance: "2026-11-06", montant_du: 500, bail: bail(AUTRE, "termine") },
    ];
    const client = {
      from(table: string) {
        const q: Record<string, unknown> = {};
        for (const m of ["select", "eq", "in", "is", "not", "gte", "lt", "order", "limit", "range"]) q[m] = () => q;
        const data = table === "appels_loyer" ? appels : [];
        q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data, count: data.length, error: null }).then(ok);
        return q;
      },
      rpc: async (nom: string, args: Record<string, unknown>) => {
        if (nom === "pdf_decomptes_depart_finalises") {
          expect(args).toEqual({ p_org: ORG, p_baux: [CLOS], p_locataire: false });
          return { data: [{ bail_id: CLOS, document_id: doc }], error: null };
        }
        return { data: [
          { appel_id: "a-repris", montant_du: 640, montant_couvert: 0, statut: "au_decompte" },
          { appel_id: "a-impaye", montant_du: 500, montant_couvert: 0, statut: "impaye" },
        ], error: null };
      },
    };
    const lu = await chargerEcheancesAgenda(client as never, ORG, { premier: "2026-11-01", suivant: "2026-12-01" }, "/espace/org", "2026-11-30");
    expect(lu.erreur).toBe(false);
    expect(lu.liste.map((e) => [e.cle, propre(e.etat ?? ""), e.aFaire])).toEqual([
      ["loyer-a-repris", "Repris au décompte de départ — reste 640,00 €", false],
      ["loyer-a-impaye", "Pas encore reçu — échéance passée", true],
    ]);
    expect(lu.liste.map(e => e.decompteDocumentId)).toEqual([doc, undefined]);
  });

  it("le support ne propose pas d'enregistrer un virement sur un terme repris au décompte", async () => {
    banc.db = baseSimulee({ organizations: [{ id: ORG, name: "Agence des Ormes" }] }, {
      rpc: {
        is_permanent_super_admin: () => ({ data: true, error: null }),
        quittancement_mois: () => ({ data: [repris(), ligne(AUTRE, "appel-libre", "Martin Paul", 500, 0, "impaye")], error: null }),
      },
    });
    const html = propre(renderToStaticMarkup(await PageSupport({ params: Promise.resolve({ orgId: ORG }) }) as ReactElement));
    const resumes = [...html.matchAll(/<summary[^>]*>(.*?)<\/summary>/g)].map((m) => texteDe(m[1]));
    expect(resumes).toEqual(["Les Ormes — Martin Paul — reste 500,00 €"]);
    expect(html).not.toContain("Sortant Camille");
    expect(html).not.toContain('value="appel-clos"');
    // Seul terme non couvert de l'espace : l'écran dit qu'il n'y a rien à encaisser.
    banc.db = baseSimulee({ organizations: [{ id: ORG, name: "Agence des Ormes" }] }, {
      rpc: { is_permanent_super_admin: () => ({ data: true, error: null }), quittancement_mois: () => ({ data: [repris()], error: null }) },
    });
    const vide = texteDe(renderToStaticMarkup(await PageSupport({ params: Promise.resolve({ orgId: ORG }) }) as ReactElement));
    expect(vide).toContain("Aucun reste à encaisser sur cette période.");
  });
});
