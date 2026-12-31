/**
 * Audit des écrans du 05/12/2026, P-20 (point 5 du plan) : sur le même compte, l'accueil du propriétaire annonçait
 * « 23 tâches dans vos logements » et « À faire » « 26 à traiter ». L'accueil comptait la ligne des loyers pour 1
 * quelle que soit le nombre d'échéances, et quatre tâches que « À faire » ne listait pas (location à préparer, avis de
 * taxe foncière) ; « À faire » comptait chaque échéance et chaque demande. Les deux écrans partagent le calcul
 * de lib/compte-taches-proprietaire.ts. Le total est affiché sur « À faire », qui liste tout ce qu'il compte.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionDuJour } from "@/lib/actions-du-jour";
import type { RappelLoyer } from "@/lib/rappels-loyers";
import { preparerVerificationsProprietaire } from "@/lib/verifications-proprietaire";
import { construireTachesAccueil, poidsDesActions, type TacheAccueil } from "@/lib/taches-accueil-proprietaire";
import { compterTachesProprietaire, detaillerCompteTaches, lireTotalAFaire } from "@/lib/compte-taches-proprietaire";
import { CarteTachesProprietaire } from "@/components/carte-taches-proprietaire";

const m = vi.hoisted(() => ({ pilotage: vi.fn(), verifications: vi.fn(), consommations: vi.fn(), acces: vi.fn() }));
vi.mock("@/lib/taches-consommations", () => ({ chargerTachesConsommations: m.consommations }));
vi.mock("@/lib/pilotage-proprietaire", () => ({ chargerPilotageProprietaire: m.pilotage }));
vi.mock("@/lib/lecture-verifications-proprietaire", () => ({ chargerVerificationsProprietaire: m.verifications }));
vi.mock("@/lib/incidents-verifications", () => ({ chargerIncidentsVerifications: async () => ({ incidents: new Map(), indisponible: false }) }));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: m.acces }));
vi.mock("@/lib/portefeuille", async importer => ({ ...await importer<typeof import("@/lib/portefeuille")>(), lotsDuPortefeuille: async () => null }));
vi.mock("@/components/suivi-echeanciers-charges", () => ({ SuiviEcheanciersCharges: () => null }));
vi.mock("@/components/accueil-bienvenue", () => ({ AccueilBienvenue: () => null }));
vi.mock("@/components/parcours-demarrage", () => ({ ParcoursDemarrage: () => null }));
vi.mock("@/components/actions-rapides-incident", () => ({ ActionsRapidesIncident: () => null }));
vi.mock("@/components/rappels-loyers", () => ({ RappelsLoyers: () => null }));
vi.mock("@/app/agence/[orgId]/alertes/formulaire-alerte", () => ({ FormulaireAlerte: () => null }));
vi.mock("@/app/agence/[orgId]/alertes/liste-alertes", () => ({ ListeAlertes: () => createElement("div", { "data-alertes": true }) }));
import { AccueilProprietaire } from "@/app/agence/[orgId]/accueil-proprietaire";
import { CompteAFaire } from "@/components/compte-a-faire";
import type { PerimetreChoisi } from "@/lib/perimetre-detenteur";
import PageAlertes from "@/app/agence/[orgId]/alertes/page";

const org = "11111111-2222-4333-8444-555555555555";
const base = `/espace/${org}`;
const bail = (cle: string, critique = false): ActionDuJour => ({
  source: "bail", cle, nature: "Sur un bail", titre: `${cle} TEST`, criticite: critique ? "critique" : "normale",
  href: `${base}/baux/${cle}#edl`, detail: null, echeance: null,
});
const alerte = (id: string, incident: string | null, critique = false): ActionDuJour => ({
  source: "alerte", type: "incident_signale", cle: `a-${id}`, nature: "Alerte", titre: `Alerte ${id} TEST`,
  criticite: critique ? "critique" : "normale", detail: null, echeance: null, href: `${base}/incidents?sel=${incident ?? id}`,
  alerte: { id, details: incident ? { incident_id: incident } : {} } as never,
});
const loyer = (patch: Partial<RappelLoyer>): RappelLoyer => ({
  appel_id: "octobre", bail_id: "bail-1", lot_nom: "Studio", locataire: "Camille", periode: "2026-10-01",
  date_echeance: "2026-10-05", montant_du: 800, montant_couvert: 0, non_recu_signale_le: null, ...patch,
});
const lotLibre = { id: "lot-libre", bien_id: "bien", nom: "Studio 3e étage", etat: "disponible" };
const taxe: TacheAccueil = {
  cle: "taxe-fonciere:bien:2026", type: "taxe_fonciere_a_saisir", titre: "Saisir l’avis de taxe foncière 2026", detail: null,
  contexte: "Immeuble TEST", lieu: "Immeuble TEST", echeance: "2026-10-15", href: `${base}/parc/bien#consommations`, geste: "Saisir l’avis", nature: "document",
};

function lecture(actions: ActionDuJour[], lignesLoyers: RappelLoyer[]) {
  return { erreurs: { baux: false, alertes: false, rapports: false }, lectureLoyers: { error: null }, attendues: [],
    plan: { surLesBaux: [], enRetard: [], aVenir: [], total: 0, retards: 0, critiques: 0 },
    verifications: preparerVerificationsProprietaire({ actions, lignesLoyers, aujourdHui: "2026-10-27", loyersIndisponibles: false }) };
}
function client(historique: unknown[] = []) {
  const requete = () => {
    let fermees = false;
    const q: unknown = new Proxy({}, {
      get(_cible, methode) {
        if (methode === "then") return (resolve: (valeur: unknown) => unknown) => Promise.resolve({ data: fermees ? historique : [], error: null }).then(resolve);
        return (champ: string, valeur: string) => {
          if (methode === "eq" && champ === "statut" && valeur === "fermee") fermees = true;
          return q;
        };
      },
    });
    return q;
  };
  return { from: requete, rpc: requete };
}
async function accueil() {
  return renderToStaticMarkup(await AccueilProprietaire({ supabase: client() as never, orgId: org, userId: "compte",
    organisation: { name: "SCI", status: "active", essai_fin: null } }));
}
async function aFaire(historique: unknown[] = []) {
  m.acces.mockResolvedValue({ supabase: client(historique), user: { id: "compte" }, role: "proprietaire_direct",
    organisation: { type: "proprietaire_direct" }, estProprietaire: true, traverseeLectureSeule: false });
  return renderToStaticMarkup(await PageAlertes({ params: Promise.resolve({ orgId: org }), searchParams: Promise.resolve({}) } as never));
}

beforeEach(() => {
  vi.clearAllMocks();
  m.pilotage.mockResolvedValue({
    patrimoine: { biens: 1, lots: [lotLibre], contrats: 1, lotsOccupes: 0, lotsSansBail: [lotLibre], lotsEnPreparation: [], chambresSansBail: 0 },
    encaisse: 0, diagnostics: [], coordonneesACompleter: false,
    reglages: { appels_envoi_auto: false, quittances_envoi_auto: false, relances_envoi_auto: false },
  });
  m.consommations.mockResolvedValue({ taches: [taxe], indisponible: false });
});

it("la page des alertes conserve le numéro lisible dans son historique", async () => {
  m.verifications.mockResolvedValue(lecture([], []));
  const html = await aFaire([{ id: "clos", criticite: "normale", titre: "Suivi — INC-2026-0018",
    closed_at: "2026-10-12T10:00:00Z", closed_action: "Traitée" }]);
  expect(html).toContain("Suivi — Dossier n° 0018 de 2026");
  expect(html).not.toContain("INC-2026-0018");
});

describe("le poids des lignes de l’accueil", () => {
  it("une ligne d’incident porte les demandes du même incident qu’elle cache ; la somme reste le nombre d’actions", () => {
    const actions = [alerte("1", "i1", true), alerte("2", "i1"), alerte("3", "i2"), alerte("4", "i2"), alerte("5", null), bail("edl")];
    const poids = poidsDesActions(actions);
    expect(Object.fromEntries(poids)).toEqual({ "a-1": 2, "a-3": 2, "a-5": 1, edl: 1 });
    const taches = construireTachesAccueil({ base, actions, lots: [], lotsSansBail: [], preparation: [], diagnostics: [] });
    // La priorité est montrée à part ; les autres lignes portent leur poids, et rien ne se perd.
    expect(taches.map(t => [t.cle, t.poids])).toEqual([["a-3", 2], ["a-5", 1], ["edl", 1]]);
    expect(poids.get("a-1")! + taches.reduce((n, t) => n + (t.poids ?? 1), 0)).toBe(actions.length);
  });

  it("« Voir les N autres tâches » compte ce que les lignes cachées représentent", () => {
    const ligne = (cle: string, poids?: number): TacheAccueil => ({ cle, type: cle, titre: `${cle} TEST`, detail: null, contexte: null,
      lieu: null, echeance: null, href: `${base}/${cle}`, geste: "Voir", nature: "demande", poids });
    const html = renderToStaticMarkup(createElement(CarteTachesProprietaire, { base, indisponible: false, prioritesPresentes: false, limite: 3,
      total: 12, taches: [ligne("a"), ligne("b"), ligne("c"), ligne("loyers", 8), ligne("d")] }));
    expect(html).toContain("12 tâches dans vos logements");
    expect(html).toContain("Voir les 9 autres tâches");
  });
});

describe("un calcul partagé par l’accueil et « À faire »", () => {
  it("dit chaque partie dans l’ordre de la page et tait les zéros", () => {
    expect(detaillerCompteTaches({ total: 30, loyers: 8, locations: 12, rapports: 0, alertes: 6, autres: 4 }))
      .toBe("8 échéances de loyer · 12 sur les locations · 4 autres tâches · 6 alertes");
    expect(detaillerCompteTaches({ total: 3, loyers: 1, locations: 0, rapports: 1, alertes: 0, autres: 1 }))
      .toBe("1 échéance de loyer · 1 rapport à valider · 1 autre tâche");
    const compte = compterTachesProprietaire({ actions: [bail("edl"), alerte("1", null)], rappels: { totalEcheancesDues: 3 } }, [taxe]);
    expect(compte).toEqual({ total: 6, loyers: 3, locations: 1, rapports: 0, alertes: 1, autres: 1 });
  });

  it("le tableau présente les demandes et « À faire » affiche le total détaillé", async () => {
    const actions = [bail("dpe-1"), bail("dpe-2"), bail("edl-3", true), alerte("1", "i1", true), alerte("2", "i1"), alerte("3", null)];
    const loyers = [loyer({ appel_id: "septembre", periode: "2026-09-01", date_echeance: "2026-09-05" }), loyer({}),
      loyer({ appel_id: "autre", bail_id: "bail-2" })];
    m.verifications.mockResolvedValue(lecture(actions, loyers));
    // 3 échéances + 6 actions + 2 autres tâches (le studio sans bail, l'avis de taxe foncière).
    const tableau = await accueil();
    expect(tableau).not.toContain("tâches dans vos logements");
    expect(tableau).toContain("Confirmer les loyers reçus");
    const page = await aFaire();
    expect(page).toContain("11 à traiter");
    expect(page).toContain("3 échéances de loyer · 3 sur les locations · 2 autres tâches · 3 alertes.");
    expect(page).toContain("Saisir l’avis de taxe foncière 2026");
    expect(page).toContain("Studio 3e étage");
  });

  it("des loyers dus déjà suivis restent comptés, et la ligne le dit au lieu de disparaître", async () => {
    // Sous plan d'apurement, aucune confirmation n'est demandée ; l'échéance reste due et comptée par « À faire ».
    m.verifications.mockResolvedValue(lecture([], [loyer({ plan_apurement_en_cours: true } as Partial<RappelLoyer>)]));
    m.consommations.mockResolvedValue({ taches: [], indisponible: false });
    m.pilotage.mockResolvedValue({ ...(await m.pilotage()), patrimoine: { biens: 1, lots: [lotLibre], contrats: 1, lotsOccupes: 1, lotsSansBail: [], lotsEnPreparation: [], chambresSansBail: 0 } });
    const tableau = await accueil();
    expect(tableau).toContain("Suivre les loyers impayés");
    expect(tableau).toContain("1 échéance due, suivi en cours");
    expect(await aFaire()).toContain("1 à traiter");
  });

  it("une partie à vérifier, une partie déjà suivie : la ligne donne les deux nombres", async () => {
    m.verifications.mockResolvedValue(lecture([], [loyer({ plan_apurement_en_cours: true } as Partial<RappelLoyer>), loyer({ appel_id: "autre", bail_id: "bail-2" })]));
    m.consommations.mockResolvedValue({ taches: [], indisponible: false });
    const tableau = await accueil();
    expect(tableau).toContain("Confirmer les loyers reçus");
    expect(tableau).toContain("2 échéances dues, dont 1 à vérifier avant toute relance");
  });
});

describe("lot A de l’audit visuel (15/12/2026) : « À faire » dit le chiffre une fois", () => {
  it("une seule partie redirait le total : le détail se tait", () => {
    expect(detaillerCompteTaches({ total: 2, loyers: 0, locations: 0, rapports: 0, alertes: 0, autres: 2 })).toBe("");
    expect(detaillerCompteTaches({ total: 3, loyers: 3, locations: 0, rapports: 0, alertes: 0, autres: 0 })).toBe("");
  });

  it("les tâches se rangent par urgence, sans recompter le total (maquette du 30/12/2026)", async () => {
    // Cas du banc : la location du studio à préparer et l’avis de taxe foncière, rien d’autre.
    m.verifications.mockResolvedValue(lecture([], []));
    const page = await aFaire();
    expect(page).toContain("2 à traiter");
    expect(page).toContain("À préparer");
    expect(page).not.toContain("Autres tâches");
    expect(page).not.toContain("2 autres tâches.");
    expect(page).not.toContain("tâches dans vos logements");
    expect(page).toContain("Saisir l’avis de taxe foncière 2026");
    expect(await accueil()).not.toContain("tâches dans vos logements");
  });
});

describe("le nombre à côté de « À faire » dans le menu (maquette du 30/12/2026)", () => {
  const lire = () => lireTotalAFaire(client() as never, org, { userId: "compte", base, aujourdHui: "2026-10-27" });
  const pastille = async () => renderToStaticMarkup(createElement("span", null, await CompteAFaire({ supabase: client() as never, orgId: org, userId: "compte", base, aujourdHui: "2026-10-27" })));

  it("est le total affiché en haut de la page", async () => {
    m.verifications.mockResolvedValue(lecture([bail("dpe-1"), alerte("1", "i1", true), alerte("2", "i1")], [loyer({}), loyer({ appel_id: "autre", bail_id: "bail-2" })]));
    const total = await lire();
    expect(total).toBe(7);
    expect(await aFaire()).toContain(`${total} à traiter`);
    expect(await pastille()).toContain("7 à traiter");
  });

  it("se tait quand il n’y a rien, ou qu’une lecture manque : jamais un chiffre partiel", async () => {
    m.verifications.mockResolvedValue({ ...lecture([bail("dpe-1")], []), erreurs: { baux: true, alertes: false, rapports: false } });
    expect(await lire()).toBeNull();
    expect(await pastille()).toBe("<span></span>");
    m.verifications.mockRejectedValue(new Error("panne"));
    expect(await pastille()).toBe("<span></span>");
  });
});

describe("le tableau de bord d’un seul détenteur", () => {
  it("lit chaque source avec son périmètre, et ses liens gardent le choix", async () => {
    const id = "aaaaaaaa-0000-4000-8000-000000000001";
    const choisi: PerimetreChoisi = { id, nom: "SCI TEST", lots: new Set(["lot-libre"]), biens: new Set(["bien"]), baux: new Set(), personnes: new Set([id]), incidents: new Set() };
    m.verifications.mockResolvedValue(lecture([], [loyer({})]));
    const html = renderToStaticMarkup(await AccueilProprietaire({ supabase: client() as never, orgId: org, userId: "compte",
      organisation: { name: "SCI", status: "active", essai_fin: null }, perimetre: { detenteurs: [{ id, nom: "SCI TEST" }, { id: "autre", nom: "Claire" }], choisi, illisible: false } }));
    expect(m.pilotage).toHaveBeenCalledWith(expect.anything(), org, expect.any(String), choisi);
    expect(m.verifications).toHaveBeenCalledWith(expect.anything(), org, expect.objectContaining({ perimetre: choisi }));
    expect(html).toContain("pour SCI TEST");
    expect(html).toContain(`${base}/parc?detenteur=${id}`);
    expect(html).toContain(`${base}/loyers?entite=${id}`);
    // Un patrimoine inconnu de l'année en cours : des montants indisponibles, jamais ceux de tout le parc.
    expect(html).toContain("Montants indisponibles");
  });
});
