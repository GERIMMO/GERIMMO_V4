/**
 * PA-MANDAT-07 (audit Codex du 02/12/2026) — LA FICHE D'UN MANDANT NE PROPOSE PAS À L'AGENT LES COMMANDES DU MANDAT.
 *
 * Constat : un agent voyait sur la fiche d'un mandant de son portefeuille le choix « Confié à » ; il pouvait choisir un
 * autre agent, et la base refusait (« Les mandats sont gérés par l'administrateur de l'agence ») : la ligne restait
 * inchangée. La garde `garde_portefeuille_agent` refuse à l'agent TOUTE écriture sur `mandats` et `mandat_lignes`
 * (migration 20260909230000) : création, lots, date, état et attribution lui sont tous systématiquement interdits.
 *
 * Attendu : l'agent lit le mandat (état, rapport, lots et taux, à qui il est confié) sans aucune de ces commandes ;
 * l'administrateur garde les siennes. La garde de la base reste la vraie porte (tests/mandat-commandes-agent-base.test.ts).
 *
 * La page est rendue avec une base simulée et des composants clients remplacés par des repères : ce qui est testé est
 * le choix, par la page, des commandes rendues.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "11111111-1111-4111-8111-111111111111", PERSONNE = "22222222-2222-4222-8222-222222222222";
const MANDAT = "33333333-3333-4333-8333-333333333333", AGENT = "44444444-4444-4444-8444-444444444444";

const banc = vi.hoisted(() => ({ role: "agent", etatMandat: "brouillon" }));

const repere = (nom: string) => function Repere() { return createElement("span", { "data-commande": nom }); };
vi.mock("@/app/agence/[orgId]/personnes/[personId]/formulaire-mandat", () => ({
  FormulaireMandat: repere("nouveau-mandat"),
  FormulaireDateMandat: repere("date-mandat"),
  FormulaireLigneMandat: repere("ajouter-lot"),
  BoutonsEtatMandat: repere("etat-mandat"),
  SelectTitulaireMandat: repere("confie-a"),
  BoutonRetirerLigne: repere("retirer-lot"),
}));
// Les autres composants clients de la fiche : sans objet ici.
vi.mock("@/app/agence/[orgId]/personnes/[personId]/presentation-personne", () => ({ PresentationPersonne: () => null }));
vi.mock("@/app/agence/[orgId]/personnes/[personId]/apercu-document-personne", () => ({ ApercuDocumentPersonne: () => null }));
vi.mock("@/app/agence/[orgId]/personnes/[personId]/formulaire-piece", () => ({ FormulairePiece: () => null, FormulaireNouvelleVersion: () => null, BoutonValiderAttestation: () => null }));
vi.mock("@/app/agence/[orgId]/personnes/[personId]/formulaire-identite", () => ({ FormulaireIdentite: () => null, BoutonArchiverPersonne: () => null }));
vi.mock("@/app/agence/[orgId]/personnes/[personId]/formulaire-invitation", () => ({ FormulaireInvitation: () => null }));
vi.mock("@/app/agence/[orgId]/personnes/[personId]/carte-messages", () => ({ CarteMessages: () => null }));
vi.mock("@/app/agence/[orgId]/personnes/[personId]/gestion-justificatifs", () => ({ GestionJustificatifsPersonne: () => null }));
vi.mock("@/app/agence/[orgId]/personnes/[personId]/carte-pieces-demandees", () => ({ CartePiecesDemandees: () => null }));
vi.mock("@/app/agence/[orgId]/messages/conversation-proprietaire", () => ({ ConversationProprietaire: () => null }));
// « Mandat PDF » (03/12) : le bouton porte le code du document ; les autres boutons de la fiche n'en sont pas.
vi.mock("@/components/bouton-generer-document", () => ({
  BoutonGenererDocument: function Bouton({ code }: { code: string }) {
    return code === "mandat_gestion" ? createElement("span", { "data-commande": "mandat-pdf" }) : null;
  },
}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); }, redirect: (c: string) => { throw new Error(`REDIRECTION ${c}`); } }));
vi.mock("@/lib/envois-suspendus", () => ({ lireEnvoisProposes: async () => ({}) }));
vi.mock("@/lib/pieces-regime", () => ({ lireRegimePieces: async () => ({ regime: "libre" }) }));

/** Base simulée : chaque table rend ses lignes, quels que soient les filtres ; une ligne seule pour maybeSingle(). */
const LIGNES: Record<string, unknown[]> = {
  persons: [{ id: PERSONNE, nom: "Mandant", prenom: "Fictif", email: null, telephone: null, account_id: null, qualite: null, siren: null }],
  mandats: [{ id: MANDAT, etat: "brouillon", date_rapport: 10, seuil_delegation: null, agent_account_id: AGENT, date_debut: "2026-12-01" }],
  mandat_lignes: [{ id: "ligne-1", mandat_id: MANDAT, lot_id: "lot-1", taux_honoraires: 7, date_fin: null }],
  detentions: [{ lot_id: "lot-1", quote_part: 100, date_debut: "2020-01-01" }],
  lots: [{ id: "lot-1", nom: "Lot fictif", bien_id: "bien-1", bien: { nom: "Bien fictif" } }],
};
const RPC: Record<string, unknown> = {
  org_membres_gerants: [{ account_id: AGENT, email: "agent.fictif@exemple.invalid", role: "agent" }],
  dossier_personne: [],
  messages_personne: [],
  impact_activation_mandat: null,
};
function client() {
  const requete = (table: string) => {
    const lignes = () => (table === "mandats" ? [{ ...(LIGNES.mandats[0] as object), etat: banc.etatMandat }] : LIGNES[table] ?? []);
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "is", "or", "order", "limit", "not", "neq", "gte", "lte", "lt", "gt", "range", "ilike"]) q[m] = () => q;
    q.maybeSingle = async () => ({ data: lignes()[0] ?? null, error: null });
    q.single = async () => ({ data: lignes()[0] ?? null, error: null });
    q.then = (suite: (r: unknown) => unknown) => Promise.resolve({ data: lignes(), error: null, count: lignes().length }).then(suite);
    return q;
  };
  return { from: requete, rpc: async (nom: string) => ({ data: RPC[nom] ?? null, error: null }) };
}
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase: client(), user: { id: "compte-courant" }, role: banc.role, estProprietaire: false, traverseeLectureSeule: false }),
}));

const COMMANDES_MANDAT = ["confie-a", "etat-mandat", "date-mandat", "ajouter-lot", "retirer-lot", "nouveau-mandat", "mandat-pdf"];
async function rendre() {
  const { default: PagePersonne } = await import("@/app/agence/[orgId]/personnes/[personId]/page");
  const html = renderToStaticMarkup(await PagePersonne({ params: Promise.resolve({ orgId: ORG, personId: PERSONNE }), searchParams: Promise.resolve({}) } as never));
  const commandes = [...html.matchAll(/data-commande="([^"]+)"/g)].map((m) => m[1]);
  const carte = html.slice(html.indexOf('id="mandats"'));
  return { html, carte, commandes };
}

describe("PA-MANDAT-07 : les commandes du mandat sur la fiche d'un mandant", () => {
  beforeEach(() => { banc.etatMandat = "brouillon"; });

  it("agent : le mandat se lit (attribution comprise) sans aucune commande que la base lui refuse", async () => {
    banc.role = "agent";
    const { carte, commandes } = await rendre();
    expect(commandes.filter((c) => COMMANDES_MANDAT.includes(c))).toEqual([]);
    expect(carte).toContain("Confié à");
    expect(carte).toContain("agent.fictif@exemple.invalid");
    expect(carte).toContain("Les mandats sont gérés par l’administrateur de l’agence");
    // Les informations du mandat restent lisibles.
    expect(carte).toContain("Lot fictif");
    expect(carte).toContain("Rapport de gestion le");
  });

  it("agent, mandat actif : ni changement d'état ni attribution", async () => {
    banc.role = "agent";
    banc.etatMandat = "actif";
    const { commandes } = await rendre();
    expect(commandes.filter((c) => COMMANDES_MANDAT.includes(c))).toEqual([]);
  });

  it("administrateur : les commandes restent proposées", async () => {
    banc.role = "admin_agence";
    const { commandes } = await rendre();
    for (const c of ["confie-a", "etat-mandat", "date-mandat", "ajouter-lot", "retirer-lot", "mandat-pdf"]) expect(commandes, c).toContain(c);
  });
});
