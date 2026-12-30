/**
 * Audit des pages et rôles du 02/12/2026, PA-VOLUME-06 : plusieurs listes et compteurs lisaient sans pagination explicite.
 *
 * Le plafond : l'API de lecture de Supabase (PostgREST) rend au plus « Max rows » lignes par requête — 1 000, réglage par
 * défaut, celui que le dépôt retient (`LIMITE_LIGNES_API`, lib/lectures-fiscales.ts ; aucun `supabase/config.toml` ne le
 * change) — et coupe SANS erreur ni avertissement. Un compteur fondé sur `.length`, une agrégation ou une jointure en
 * mémoire faite sur une lecture coupée omet donc des lignes en silence, dès qu'une agence dépasse 1 000 incidents (toutes
 * années), 1 000 personnes, 1 000 baux ou 1 000 lots sous mandat.
 *
 * Chaque cas simule ce plafond (lignes coupées à 1 000, compte exact honnête) avec un jeu fictif qui le dépasse, et compare
 * l'écran à la référence indépendante qu'est le jeu lui-même. Chaque cas échouait avant la correction.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseSimulee } from "./fixtures/base-simulee";
import { fauxClient, table, type Ligne } from "./faux-postgrest";

const PLAFOND = 1000;
const ORG = "org-volume";

const banc = vi.hoisted(() => ({ supabase: null as unknown, role: "admin_agence" }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase: banc.supabase, user: { id: "admin-1" }, role: banc.role, estProprietaire: false, traverseeLectureSeule: false }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/agence/org-volume",
  useSearchParams: () => new URLSearchParams(),
  notFound: () => { throw new Error("introuvable"); },
  redirect: vi.fn(),
}));
// Les listes et formulaires clients ne sont pas l'objet de ce test : la liste des personnes rend ce qu'elle reçoit.
vi.mock("@/app/agence/[orgId]/personnes/liste-personnes", () => ({
  ListePersonnes: ({ personnes }: { personnes: { bailEnPreparation?: boolean; roles: { libelle: string }[] }[] }) =>
    createElement("output", {
      "data-fiches": personnes.length,
      "data-locataires": personnes.filter((p) => p.roles.some((r) => r.libelle === "Locataire")).length,
      "data-proprietaires": personnes.filter((p) => p.roles.some((r) => r.libelle.startsWith("Propriétaire"))).length,
      "data-preparation": personnes.filter((p) => p.bailEnPreparation).length,
    }),
}));
vi.mock("@/app/agence/[orgId]/personnes/formulaire-personne", () => ({ FormulairePersonne: () => null }));
vi.mock("@/app/agence/[orgId]/administration/gestion-collaborateur", () => ({ GestionCollaborateur: () => null }));
vi.mock("@/app/agence/[orgId]/administration/formulaire-invitation-agent", () => ({ FormulaireInvitationAgent: () => null }));
vi.mock("@/app/agence/[orgId]/incidents/pane-incident", () => ({ PaneIncident: () => null }));
// Comptabilité (suite du 03/12) : les formulaires rendent le nombre d'éléments qu'ils reçoivent.
vi.mock("@/app/agence/[orgId]/comptabilite/formulaire-compta", () => ({
  FormulaireEcriture: ({ lots }: { lots: unknown[] }) => createElement("output", { "data-lots-saisie": lots.length }),
  FormulaireVentilation: ({ biens }: { biens: unknown[] }) => createElement("output", { "data-biens-ventilation": biens.length }),
  FormulaireCloture: () => null,
  RapportsGestion: ({ mandats, rapports }: { mandats: unknown[]; rapports: unknown[] }) =>
    createElement("output", { "data-mandats": mandats.length, "data-rapports": rapports.length }),
  BoutonContre: () => null,
}));

import PageStatistiques from "@/app/agence/[orgId]/statistiques/page";
import PagePersonnes from "@/app/agence/[orgId]/personnes/page";
import PageMandats from "@/app/agence/[orgId]/mandats/page";
import PageAdministration from "@/app/agence/[orgId]/administration/page";
import PageIncidents from "@/app/agence/[orgId]/incidents/page";
import PageComptabilite from "@/app/agence/[orgId]/comptabilite/page";
import PageParc from "@/app/agence/[orgId]/parc/page";

const params = (searchParams: Record<string, string> = {}) =>
  ({ params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve(searchParams) }) as never;
const texte = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/[  ]/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");
const id = (prefixe: string, i: number) => `${prefixe}-${String(i).padStart(5, "0")}`;

/** Client « PostgREST » sans filtre (le jeu ne contient que l'agence testée), avec le plafond de lignes et le compte exact. */
function clientPlafonne(tables: Record<string, Ligne[]>, rpcs: Record<string, unknown> = {}, comptesRpc: Record<string, number> = {}) {
  const chaine = (lignes: Ligne[], compteExact = false, compteAnnonce = lignes.length) => {
    let compter = compteExact;
    let plage: [number, number] | null = null;
    const requete: Record<string, unknown> = {};
    for (const m of ["eq", "neq", "is", "in", "gte", "order", "limit"]) requete[m] = () => requete;
    requete.select = (_c?: string, o?: { count?: string }) => { compter = o?.count === "exact"; return requete; };
    requete.range = (a: number, b: number) => { plage = [a, b]; return requete; };
    requete.then = (ok: (r: unknown) => unknown, ko?: (e: unknown) => unknown) => {
      const fenetre = plage ? lignes.slice(plage[0], plage[1] + 1) : lignes;
      return Promise.resolve({ data: fenetre.slice(0, PLAFOND), error: null, count: compter ? compteAnnonce : null }).then(ok, ko);
    };
    return requete;
  };
  return {
    from: (nom: string) => chaine(tables[nom] ?? []),
    rpc: (nom: string, _args?: unknown, options?: { count?: string }) => {
      const donnees = rpcs[nom] ?? [];
      return Array.isArray(donnees) ? chaine(donnees, options?.count === "exact", comptesRpc[nom]) : Promise.resolve({ data: donnees, error: null });
    },
  };
}

beforeEach(() => {
  banc.role = "admin_agence";
});

describe("PA-VOLUME-06 : au-delà du plafond de 1 000 lignes, aucune omission silencieuse", () => {
  it("Statistiques : 1 200 incidents sur 4 lots sont tous comptés", async () => {
    const LOTS = ["lot-a", "lot-b", "lot-c", "lot-d"];
    banc.supabase = baseSimulee({
      incidents: Array.from({ length: 1200 }, (_, i) => ({
        id: id("inc", i), organization_id: ORG, lot_id: LOTS[i % 4], etat: "clos", imputation: "proprietaire",
        created_at: "2026-01-01T00:00:00Z", clos_le: "2026-01-03T00:00:00Z",
      })),
      lots: LOTS.map((l) => ({ id: l, organization_id: ORG, nom: `Lot ${l}`, bien_id: "bien-1" })),
      incident_devis: [], incident_interventions: [], intervention_comptes_rendus: [],
    }, { plafondLignes: PLAFOND }).client;
    const t = texte(renderToStaticMarkup(await PageStatistiques(params())));
    expect(t).toContain("1200 incidents au total");
    expect(t).toContain("L’imputation indique qui paie la réparation.");
    // Chaque lot porte 300 incidents : la référence est le jeu lui-même, pas la fenêtre lue.
    expect(t.match(/300 incidents/g)?.length).toBe(4);
  });

  it("Personnes : 1 200 fiches et 1 200 locataires en titre, comme dans le jeu", async () => {
    banc.supabase = baseSimulee({
      persons: Array.from({ length: 1200 }, (_, i) => ({ id: id("p", i), organization_id: ORG, nom: `Nom ${id("", i)}`, prenom: null, email: null, telephone: null, archived_at: null })),
      baux: Array.from({ length: 1200 }, (_, i) => ({ id: id("bail", i), organization_id: ORG, locataire_principal: id("p", i), etat: "actif", lot_id: id("lot", i) })),
      detentions: [], mandats: [], bail_personnes: [], lots: [], biens: [],
    }, { plafondLignes: PLAFOND, rpc: { messages_non_lus_gerant: () => ({ data: [], error: null }) } }).client;
    const html = renderToStaticMarkup(await PagePersonnes(params()));
    expect(texte(html)).toContain("1200 fiches");
    expect(html).toContain('data-fiches="1200"');
    expect(html).toContain('data-locataires="1200"');
    expect(html).not.toContain('role="alert"');
  });

  it("Personnes : compte les détentions actuelles et écarte les liens échus, à venir ou retirés", async () => {
    const fiches = ["bailleur", "futur", "lot-retire", "bien-retire", "ancien", "locataire", "sorti"];
    banc.supabase = baseSimulee({
      persons: fiches.map((id) => ({ id, organization_id: ORG, nom: id, archived_at: null })),
      biens: [
        { id: "bien", organization_id: ORG, archived_at: null },
        { id: "retire", organization_id: ORG, archived_at: "2025-01-01" },
      ],
      lots: [
        { id: "lot", organization_id: ORG, bien_id: "bien", etat: "loue" },
        { id: "lot-retire", organization_id: ORG, bien_id: "bien", etat: "archive" },
        { id: "bien-retire", organization_id: ORG, bien_id: "retire", etat: "disponible" },
      ],
      detentions: [
        { id: "a1", organization_id: ORG, person_id: "bailleur", lot_id: "lot", date_debut: "2020-01-01", date_fin: null },
        { id: "a2", organization_id: ORG, person_id: "futur", lot_id: "lot", date_debut: "2099-01-01", date_fin: null },
        { id: "a3", organization_id: ORG, person_id: "lot-retire", lot_id: "lot-retire", date_debut: "2020-01-01", date_fin: null },
        { id: "a4", organization_id: ORG, person_id: "bien-retire", lot_id: "bien-retire", date_debut: "2020-01-01", date_fin: null },
        { id: "a5", organization_id: ORG, person_id: "ancien", lot_id: "lot", date_debut: "2020-01-01", date_fin: "2025-01-01" },
        { id: "a6", organization_id: "voisin", person_id: "futur", lot_id: "lot", date_debut: "2020-01-01", date_fin: null },
      ],
      baux: [
        { id: "en-cours", organization_id: ORG, locataire_principal: "locataire", etat: "actif" },
        { id: "brouillon", organization_id: ORG, locataire_principal: "locataire", etat: "brouillon" },
      ],
      bail_personnes: [
        { id: "sorti", organization_id: ORG, bail_id: "en-cours", person_id: "sorti", role: "colocataire", date_depart: "2025-01-01" },
      ],
      mandats: [],
    }, { plafondLignes: PLAFOND, rpc: { messages_non_lus_gerant: () => ({ data: [], error: null }) } }).client;

    const html = renderToStaticMarkup(await PagePersonnes(params()));
    expect(html).toContain('data-fiches="7"');
    expect(html).toContain('data-proprietaires="1"');
    expect(html).toContain('data-locataires="1"');
    expect(html).toContain('data-preparation="1"');
  });

  it("Mandats : le nombre de lots, le nom du mandant et le dernier rapport de chaque mandat", async () => {
    const MANDATS = ["m-a", "m-b", "m-c"];
    banc.supabase = baseSimulee({
      mandats: MANDATS.map((m, i) => ({ id: m, organization_id: ORG, person_id: `mandant-${m}`, etat: "actif", date_debut: "2024-01-01", created_at: `2024-01-0${i + 1}T00:00:00Z` })),
      // 400 lots sous mandat chacun : 1 200 lignes.
      mandat_lignes: Array.from({ length: 1200 }, (_, i) => ({ id: id("ml", i), organization_id: ORG, mandat_id: MANDATS[Math.floor(i / 400)], date_fin: null })),
      // 1 200 rapports récents pour m-a et m-b ; le dernier rapport de m-c est plus ancien que tous.
      rapports_gestion: [
        ...Array.from({ length: 1200 }, (_, i) => ({ id: id("r", i), organization_id: ORG, mandat_id: MANDATS[i % 2], mois: `2026-${String((i % 11) + 1).padStart(2, "0")}-01`, net: 100, envoye_le: null, versement_montant: null, versement_date: null })),
        { id: "r-c", organization_id: ORG, mandat_id: "m-c", mois: "2025-06-01", net: 100, envoye_le: null, versement_montant: null, versement_date: null },
      ],
      // 1 500 personnes (locataires, garants…) avant les trois mandants.
      persons: [
        ...Array.from({ length: 1500 }, (_, i) => ({ id: id("p", i), organization_id: ORG, nom: `Locataire ${i}`, prenom: null })),
        ...MANDATS.map((m) => ({ id: `mandant-${m}`, organization_id: ORG, nom: `Bailleur ${m.toUpperCase()}`, prenom: "Fictif" })),
      ],
    }, { plafondLignes: PLAFOND }).client;
    const t = texte(renderToStaticMarkup(await PageMandats(params())));
    expect(t.match(/400 lots/g)?.length).toBe(3);
    for (const m of MANDATS) expect(t).toContain(`Bailleur ${m.toUpperCase()}`);
    expect(t).toContain("Rapport de juin 2025");
    expect(t).toContain("Ouvrez la fiche du propriétaire pour générer un rapport de gestion, l’envoyer ou enregistrer un versement.");
    expect(t).toContain("Le mandant reçoit son rapport par e-mail, sans compte Thira.");
    expect(t).not.toContain("Aucun rapport de gestion encore généré");
  });

  it("Administration : chaque agent garde ses 400 lots en portefeuille", async () => {
    const MANDATS = ["m-a", "m-b", "m-c"];
    banc.supabase = clientPlafonne({
      mandats: MANDATS.map((m, i) => ({ id: m, agent_account_id: `agent-${i}`, etat: "actif", person_id: `mandant-${m}`, mandant: { nom: `Bailleur ${m}`, prenom: null } })),
      mandat_lignes: Array.from({ length: 1200 }, (_, i) => ({ id: id("ml", i), mandat_id: MANDATS[Math.floor(i / 400)], lot_id: id("lot", i) })),
    }, {
      org_membres_gerants: [0, 1, 2].map((i) => ({ account_id: `agent-${i}`, email: `agent${i}@exemple.test`, role: "agent" })),
      etat_abonnement: [{ statut: "actif", ecriture_ouverte: true, unites_total: 1200, unites_facturees: 1200, grille: "agence", unites_souscrites: null }],
    });
    const t = texte(renderToStaticMarkup(await PageAdministration(params())));
    expect(t.match(/400 lots en portefeuille/g)?.length).toBe(3);
    expect(t).not.toMatch(/ne figurent? dans le/);
  });

  it("Incidents : 1 100 dossiers en cours sont tous comptés et listés", async () => {
    const vivants = Array.from({ length: 1100 }, (_, i) => ({
      id: id("i", i), organization_id: ORG, lot_id: "lot-1", numero: id("INC", i), categorie: "plomberie_canalisation",
      urgence: "normale", etat: "qualifie", created_at: `2026-10-01T08:${String(Math.floor(i / 60) % 60).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}Z`,
      responsable_account_id: null, lot: { nom: "Lot 1" }, declarant: null,
    }));
    banc.supabase = fauxClient({
      incidents: table("incidents", vivants),
      incident_devis: table("incident_devis", []),
    }, {
      org_membres_gerants: () => ({ data: [] }),
      interventions_a_evaluer: () => ({ data: [] }),
      echanges_intervention_non_lus: () => ({ data: [] }),
    }, { plafondLignes: PLAFOND });
    const html = renderToStaticMarkup(await PageIncidents(params({ vue: "en-cours" })) as never);
    const compte = html.match(/data-vue="en-cours"(?:(?!<\/a>)[\s\S])*?<strong>([^<]*)<\/strong>/)?.[1];
    expect(compte).toBe("1100");
    expect(new Set(html.match(/Dossier n° \d{5}/g)).size).toBe(1100);
  });

  it("Incidents : les 1 200 interventions à noter et le lien de la dernière sont présents", async () => {
    const evaluations = Array.from({ length: 1200 }, (_, i) => ({
      intervention_id: id("intervention", i), incident_id: id("incident", i), incident_numero: id("INC", i),
      raison_sociale: `Artisan fictif ${i + 1}`, lot_nom: "Logement fictif", terminee_le: "2026-10-01T10:00:00Z",
    }));
    banc.supabase = clientPlafonne({}, { interventions_a_evaluer: evaluations });
    const html = renderToStaticMarkup(await PageIncidents(params()) as never);
    expect(texte(html)).toContain("1200 interventions à noter");
    expect(html).toMatch(/href="[^"]*sel=incident-01199"[^>]*>Logement fictif — Artisan fictif 1200 \(Dossier n° 01199\)/);
  });

  it("Incidents : un compte de notation incohérent affiche le bandeau et écarte les liens partiels", async () => {
    banc.supabase = clientPlafonne({}, {
      interventions_a_evaluer: [{ intervention_id: "intervention-1", incident_id: "incident-partiel", raison_sociale: "Entreprise fictive", lot_nom: "Lot fictif" }],
    }, { interventions_a_evaluer: 2 });
    const html = renderToStaticMarkup(await PageIncidents(params()) as never);
    expect(html).toMatch(/role="alert"[^>]*>[\s\S]*les interventions à noter/);
    expect(html).not.toContain("sel=incident-partiel");
  });
  it("Comptabilité : la saisie propose les 1 200 lots, la ventilation les 1 200 biens", async () => {
    banc.supabase = clientPlafonne({
      lots: Array.from({ length: 1200 }, (_, i) => ({ id: id("lot", i), nom: `Lot ${i}`, bien: { nom: `Bien ${i}` } })),
      biens: Array.from({ length: 1200 }, (_, i) => ({ id: id("bien", i), nom: `Bien ${i}` })),
    }, { totaux_ecritures: { recettes: 0, depenses: 0 } });
    const html = renderToStaticMarkup(await PageComptabilite({ params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve({ vue: "saisie" }) }));
    expect(html).toContain('data-lots-saisie="1200"');
    expect(html).toContain('data-biens-ventilation="1200"');
  });

  it("Comptabilité : les rapports reçoivent les 1 100 mandats et les 1 300 rapports", async () => {
    banc.supabase = clientPlafonne({
      mandats: Array.from({ length: 1100 }, (_, i) => ({ id: id("m", i), etat: "actif", agent_account_id: null, mandant: { nom: `Bailleur ${i}`, prenom: null } })),
      rapports_gestion: Array.from({ length: 1300 }, (_, i) => ({ id: id("r", i), mandat_id: id("m", i % 1100), mois: "2026-10-01", statut: "a_valider", net: 10, versement_montant: null })),
    }, { totaux_ecritures: { recettes: 0, depenses: 0 } });
    const html = renderToStaticMarkup(await PageComptabilite({ params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve({ vue: "rapports" }) }));
    expect(html).toContain('data-mandats="1100"');
    expect(html).toContain('data-rapports="1300"');
  });

  it("Parc (agence) : 1 200 biens, leurs 1 200 lots et leurs blocages sont tous comptés", async () => {
    // Le jeu porte les lots imbriqués dans leur bien ET dans leur table : la lecture d'avant (biens et lots imbriqués,
    // d'une seule requête) comme celle d'après (biens, puis lots, page par page) trouvent les mêmes données.
    const lot = (i: number) => ({ id: id("lot", i), bien_id: id("bien", i), nom: `Lot ${i}`, etat: "brouillon", surface_m2: 30, pieces: 1, identifiant_fiscal: null, chauffage: null, eau_chaude: null, locaux_privatifs: null, description: null, meuble: false });
    banc.supabase = clientPlafonne({
      biens: Array.from({ length: 1200 }, (_, i) => ({ id: id("bien", i), nom: `Bien ${id("", i)}`, type: "appartement", address_line1: "1 rue Fictive", postal_code: "45000", city: "Orléans", archived_at: null, lots: [lot(i)] })),
      lots: Array.from({ length: 1200 }, (_, i) => lot(i)),
      detentions: Array.from({ length: 1200 }, (_, i) => ({ id: id("d", i), lot_id: id("lot", i), quote_part: 100 })),
      lot_pieces: Array.from({ length: 2400 }, (_, i) => ({ id: id("piece", i), lot_id: id("lot", i % 1200) })),
    }, { lots_blocages_location: Array.from({ length: 1200 }, (_, i) => ({ lot_id: id("lot", i), blocages: ["DPE manquant"] })) });
    const t = texte(renderToStaticMarkup(await PageParc(params())));
    expect(t).toContain("1200 biens · 1200 lots");
    expect(t).toContain("1200 éléments à régler");
    expect(t).not.toContain("n’ont pas pu être lues");
    expect(t).not.toContain("n’a pas pu être lue");
  });

  it("Parc : un compte de blocages incohérent affiche « blocages non lus » et le bandeau", async () => {
    banc.supabase = clientPlafonne({
      biens: [{ id: "bien", nom: "Bien fictif", type: "appartement", archived_at: null }],
      lots: [{ id: "lot", bien_id: "bien", nom: "Lot fictif", etat: "brouillon" }],
    }, { lots_blocages_location: [{ lot_id: "lot", blocages: ["DPE manquant"] }] }, { lots_blocages_location: 2 });
    const html = renderToStaticMarkup(await PageParc(params()));
    expect(texte(html)).toContain("blocages non lus");
    expect(html).toMatch(/role="alert"[^>]*>[\s\S]*les éléments qui bloquent la mise en location/);
  });
});
