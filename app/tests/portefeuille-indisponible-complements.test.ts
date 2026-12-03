/**
 * Suite de PA-ERREUR-04 (audit des pages et rôles du 02/12/2026), demandée le 03/12 : les autres lecteurs de
 * `lotsDuPortefeuille` — Alertes, Documents, le volet d'un incident et la coquille de l'espace (layout) — ne traitaient pas
 * `PortefeuilleIndisponible`. Sous une panne isolée de `lots_de_mon_portefeuille`, l'agent voyait :
 *  · Alertes : un plan du jour calculé sur un portefeuille vide (les actions sur ses baux disparaissaient du compte) ;
 *  · Documents : les seules pièces d'organisation, et des comptes par type amputés ;
 *  · le volet d'un incident : « Dossier introuvable » pour un dossier de son portefeuille ;
 *  · la coquille : une pastille Incidents à zéro (masquée) et une pastille Alertes chiffrée sur un périmètre inconnu.
 * Attendu : refus fermé (aucune donnée hors portefeuille), panne dite, aucun état vide ni compteur présenté comme sûr. La
 * coquille ne bloque pas la navigation : elle garde le menu, retire les deux pastilles qui dépendent du portefeuille et le
 * dit par un bandeau. Sans panne, l'affichage normal revient.
 *
 * Sans base : un faux client rend les lectures ; le vrai `lotsDuPortefeuille` est utilisé, seule sa fonction SQL est simulée.
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Reponse = { data: unknown; error: { message: string } | null; count: number | null };
const banc = vi.hoisted(() => ({
  panne: false,
  lues: [] as string[],
  tables: {} as Record<string, unknown[]>,
  navigation: null as null | { principales: { libelle: string; badge?: number }[]; secondaires: { libelle: string; badge?: number }[] },
}));

function fauxClient() {
  const chaine = (nom: string, lignes: () => unknown[]) => {
    let compter = false;
    const requete: Record<string, unknown> = {};
    const reponse = (): Reponse => { const data = lignes(); return { data, error: null, count: compter ? data.length : null }; };
    for (const m of ["eq", "neq", "is", "in", "not", "gte", "lte", "lt", "gt", "order", "limit", "range", "or", "ilike"]) requete[m] = () => requete;
    requete.select = (_c?: string, o?: { count?: string }) => { if (o?.count) compter = true; return requete; };
    requete.maybeSingle = async () => { banc.lues.push(nom); return { data: lignes()[0] ?? null, error: null }; };
    requete.single = async () => { banc.lues.push(nom); return { data: lignes()[0] ?? null, error: null }; };
    requete.then = (ok: (r: Reponse) => unknown, ko?: (e: unknown) => unknown) => { banc.lues.push(nom); return Promise.resolve(reponse()).then(ok, ko); };
    return requete;
  };
  return {
    from: (table: string) => chaine(table, () => banc.tables[table] ?? []),
    rpc: (nom: string, _args?: unknown, options?: { count?: string }) => {
      if (nom === "lots_de_mon_portefeuille") {
        return Promise.resolve(banc.panne ? { data: null, error: { message: "503 Service Unavailable" } } : { data: ["l1"], error: null });
      }
      const requete = chaine(`rpc:${nom}`, () => banc.tables[`rpc:${nom}`] ?? []);
      return options?.count ? (requete.select as (c: string, o: { count: string }) => unknown)("*", { count: "exact" }) : requete;
    },
    auth: { getUser: async () => ({ data: { user: { id: "agent-1" } }, error: null }) },
  };
}

const ORG = "11111111-2222-4333-8444-555555555555";
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({
    supabase: fauxClient(), user: { id: "agent-1" }, role: "agent", estProprietaire: false, traverseeLectureSeule: false,
    organisation: { id: ORG, name: "Agence TEST", type: "agence", status: "active", essai_fin: null, nom_portail: null, logo_url: null },
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/", useSearchParams: () => new URLSearchParams(), useSelectedLayoutSegment: () => "parc",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  notFound: () => { throw new Error("introuvable"); }, redirect: vi.fn(),
}));
vi.mock("@/lib/actions-du-jour", () => ({
  compterActionsDuJour: async () => ({ total: 5, critiques: 1 }),
  chargerActionsDuJour: async () => ({
    plan: { surLesBaux: [], enRetard: [], aVenir: [], total: 0, retards: 0, critiques: 0 }, attendues: [],
    erreurs: { baux: false, alertes: false, rapports: false },
  }),
}));
vi.mock("@/lib/alertes", async (importer) => ({ ...(await importer<typeof import("@/lib/alertes")>()), chargerSyntheseAlertes: async () => [] }));
vi.mock("@/lib/messagerie", () => ({ totalMessagesNonLus: async () => 0 }));
vi.mock("@/app/agence/[orgId]/alertes/formulaire-alerte", () => ({ FormulaireAlerte: () => null }));
vi.mock("@/app/agence/[orgId]/alertes/liste-alertes", () => ({ ListeAlertes: () => createElement("div", { "data-liste-alertes": true }) }));
vi.mock("@/components/barre-laterale", () => ({
  BarreLaterale: (p: { navigation: typeof banc.navigation }) => { banc.navigation = p.navigation; return createElement("nav", { "data-barre": true }); },
  BarreBasse: () => createElement("footer", { "data-barre-basse": true }),
}));
vi.mock("@/components/recherche-espace", () => ({ RechercheEspace: () => null }));
vi.mock("@/components/synthese-alertes", () => ({ SyntheseAlertes: () => null }));
vi.mock("@/components/menu-compte", () => ({ MenuCompte: () => null }));
vi.mock("@/components/bouton-assistance", () => ({ LienAssistance: () => null }));
vi.mock("@/components/ui/toast", () => ({ Toasteur: () => null }));
vi.mock("@/components/marque-organisation", () => ({ MarqueOrganisation: () => null }));
vi.mock("@/components/nouvelle-version-conditions", () => ({ NouvelleVersionConditions: () => null }));

import PageAlertes from "@/app/agence/[orgId]/alertes/page";
import PageDocuments from "@/app/agence/[orgId]/documents/page";
import LayoutAgence from "@/app/agence/[orgId]/layout";
import { PaneIncident } from "@/app/agence/[orgId]/incidents/pane-incident";

const params = { params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve({}) } as never;
const texte = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/[  ]/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const metier = () => banc.lues.filter((t) => !["memberships", "rpc:etat_ia", "rpc:envois_proposes"].includes(t));

beforeEach(() => {
  banc.panne = false;
  banc.lues = [];
  banc.navigation = null;
  banc.tables = {
    incidents: [
      { id: "inc-1", lot_id: "l1", numero: "INC-0001", etat: "declare", categorie: "plomberie_canalisation", urgence: "normale", created_at: "2026-11-01T08:00:00Z", description: "Fuite fictive", lot: { id: "l1", nom: "Lot fictif", bien_id: "b1" } },
      { id: "inc-2", lot_id: "l1", numero: "INC-0002", etat: "qualifie", categorie: "plomberie_canalisation", urgence: "normale", created_at: "2026-11-02T08:00:00Z", description: "Joint fictif", lot: { id: "l1", nom: "Lot fictif", bien_id: "b1" } },
    ],
  };
});

describe("Alertes : un portefeuille illisible n'est pas une journée sans action", () => {
  it("panne : écran du portefeuille indisponible, aucun compte, aucune lecture", async () => {
    banc.panne = true;
    const html = renderToStaticMarkup(await PageAlertes(params));
    const t = texte(html);
    expect(html).toContain('role="alert"');
    expect(t).toContain("Les lots qui vous sont confiés n’ont pas pu être chargés");
    expect(t).not.toContain("rien à traiter");
    expect(t).not.toContain("Rien de critique");
    expect(html).toMatch(new RegExp(`href="/agence/${ORG}/alertes"[^>]*>Réessayer`));
    expect(metier()).toEqual([]);
  });
  it("sans panne : la page des alertes", async () => {
    const t = texte(renderToStaticMarkup(await PageAlertes(params)));
    expect(t).toContain("rien à traiter");
    expect(t).not.toContain("votre portefeuille");
  });
});

describe("Documents : un portefeuille illisible ne réduit pas la liste aux pièces d'organisation", () => {
  it("panne : écran du portefeuille indisponible, aucune liste ni compte, aucune lecture", async () => {
    banc.panne = true;
    const html = renderToStaticMarkup(await PageDocuments(params));
    const t = texte(html);
    expect(html).toContain('role="alert"');
    expect(t).toContain("Documents");
    expect(t).toContain("Les lots qui vous sont confiés n’ont pas pu être chargés");
    expect(html).toMatch(new RegExp(`href="/agence/${ORG}/documents"[^>]*>Réessayer`));
    expect(metier()).toEqual([]);
  });
  it("sans panne : la liste des documents du portefeuille est lue", async () => {
    const t = texte(renderToStaticMarkup(await PageDocuments(params)));
    expect(t).toContain("Mon portefeuille");
    expect(t).not.toContain("Les lots qui vous sont confiés n’ont pas pu être chargés");
    expect(banc.lues).toContain("rpc:documents_courants");
  });
});

describe("Volet d'un incident : un portefeuille illisible n'est pas un dossier introuvable", () => {
  const volet = async () => renderToStaticMarkup(await PaneIncident({ orgId: ORG, incidentId: "inc-1", monCompte: "agent-1", estResponsable: false, membres: [] }));
  it("panne : la panne est dite, ni « Dossier introuvable » ni contenu du dossier, aucune lecture", async () => {
    banc.panne = true;
    const html = await volet();
    const t = texte(html);
    expect(html).toContain('role="alert"');
    expect(t).toContain("votre portefeuille");
    expect(t).not.toContain("Dossier introuvable");
    expect(t).not.toContain("Fuite fictive");
    expect(metier()).toEqual([]);
  });
  it("sans panne : le dossier du portefeuille est lu et s'ouvre", async () => {
    // Le volet complet contient des composants serveur asynchrones, que le rendu synchrone ne sait pas dérouler : on
    // vérifie l'élément rendu (ni l'échec, ni « introuvable ») et la lecture du dossier.
    const element = (await PaneIncident({ orgId: ORG, incidentId: "inc-1", monCompte: "agent-1", estResponsable: false, membres: [] })) as { type: unknown; props: { className?: string; quoi?: string[] } };
    expect(banc.lues).toContain("incidents");
    expect(element.props.className).not.toBe("vide-guide");
    expect(element.props.quoi).toBeUndefined();
  });
  it("sans panne, dossier hors portefeuille : le refus reste fermé (« Dossier introuvable »)", async () => {
    banc.tables.incidents = [{ ...banc.tables.incidents[0] as object, lot_id: "lot-du-collegue" }];
    const t = texte(await volet());
    expect(t).toContain("Dossier introuvable");
    expect(t).not.toContain("Fuite fictive");
  });
});

describe("Coquille de l'espace : bandeau d'alerte, navigation conservée, pastilles retirées", () => {
  const coquille = async () =>
    renderToStaticMarkup((await LayoutAgence({ children: createElement("i", { "data-enfant": true }) as ReactNode, params: Promise.resolve({ orgId: ORG }) } as never)) as never);
  const badge = (libelle: string) =>
    [...(banc.navigation?.principales ?? []), ...(banc.navigation?.secondaires ?? [])].find((e) => e.libelle === libelle)?.badge;

  it("panne : la page et le menu restent, le bandeau le dit, ni pastille Incidents ni pastille Alertes", async () => {
    banc.panne = true;
    const html = await coquille();
    const t = texte(html);
    expect(html).toContain("data-enfant");
    expect(html).toContain("data-barre");
    expect(html).toContain('role="alert"');
    expect(t).toContain("Votre portefeuille n’a pas pu être chargé");
    expect(t).toContain("les pastilles Incidents et Alertes ne sont pas affichées");
    expect(badge("Incidents") ?? 0).toBe(0);
    expect(badge("Alertes") ?? 0).toBe(0);
    // Le refus reste fermé : les incidents de l'agence ne sont pas lus pour une pastille qu'on ne peut pas borner.
    expect(banc.lues).not.toContain("incidents");
  });
  it("sans panne : pas de bandeau, les pastilles comptent le portefeuille", async () => {
    const html = await coquille();
    expect(texte(html)).not.toContain("Votre portefeuille n’a pas pu être chargé");
    expect(badge("Incidents")).toBe(2);
    expect(badge("Alertes")).toBe(5);
  });
});
