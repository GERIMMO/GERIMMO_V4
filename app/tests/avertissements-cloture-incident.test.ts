/**
 * Audit du 10/12 (INC-08) : clôturer un incident ne prévenait ni d'une facture de l'artisan encore en attente de
 * décision (ni validée ni refusée), ni de travaux déclarés avant le rendez-vous confirmé (décision D20, ART-21).
 *
 * Ce fichier tient :
 *  1. la règle (`avertissementsCloture`) : une facture, plusieurs, aucune, lecture en échec ; les trois gestes datés avant
 *     le rendez-vous, et rien pour un geste à l'heure ;
 *  2. la lecture (`lireFacturesEnAttente`) : seules les factures ni validées ni refusées des missions DE CET incident et
 *     de CETTE organisation ; une lecture en échec rend null, jamais « aucune facture » ;
 *  3. le formulaire de clôture : l'avertissement s'affiche au-dessus du bouton, qui reste là (rien n'est bloqué) ;
 *  4. le dossier (PaneIncident) calcule ces avertissements et les passe au formulaire de clôture.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxClient, table, type BancFaux, type Ligne } from "./faux-postgrest";

const etat = vi.hoisted(() => ({ supabase: null as unknown, propsCloture: [] as Record<string, unknown>[] }));

vi.mock("@/app/actions/incidents", () => ({
  attribuerIncident: vi.fn(),
  cloturerIncident: vi.fn(),
  corrigerUrgenceIncident: vi.fn(),
  joindrePhotoIncident: vi.fn(),
  qualifierIncident: vi.fn(),
  rouvrirIncident: vi.fn(),
}));

import { FormulaireCloture } from "@/app/agence/[orgId]/incidents/[incidentId]/actions-incident";
import {
  AVERTISSEMENT_FACTURES_ILLISIBLES,
  avertissementsCloture,
  lireFacturesEnAttente,
} from "@/lib/avertissements-cloture-incident";
import { formaterDateHeure } from "@/lib/ged";

const ORG = "org-a";
const INCIDENT = "inc-1";
const RENDEZ_VOUS = "2026-10-19T07:00:00.000Z"; // 09:00 à Paris
const ecart = (minutes: number) => ({ avant_rendez_vous: true, debut_prevu: RENDEZ_VOUS, ecart_minutes: minutes });

const DECODAGE: [RegExp, string][] = [[/&#x27;/g, "'"], [/&quot;/g, '"'], [/&amp;/g, "&"]];
const texte = (html: string) =>
  DECODAGE.reduce((t, [motif, remplacement]) => t.replace(motif, remplacement), html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

describe("avertissementsCloture — la règle", () => {
  const avec = (facturesEnAttente: { numero: string | null }[] | null, evenements: { type: string; details: Record<string, unknown> | null }[] | null = []) =>
    avertissementsCloture({ facturesEnAttente, evenements, formaterDateHeure });

  it("aucune facture en attente, aucun écart : rien à dire", () => {
    expect(avec([])).toEqual([]);
    expect(avec([], null)).toEqual([]);
  });

  it("une facture en attente : son numéro, et qu'elle n'est ni validée ni refusée", () => {
    expect(avec([{ numero: "F-2026-1" }])).toEqual([
      "La facture n° F-2026-1 de l’artisan attend votre décision : elle n’est ni validée ni refusée.",
    ]);
    expect(avec([{ numero: null }])).toEqual([
      "La facture de l’artisan attend votre décision : elle n’est ni validée ni refusée.",
    ]);
  });

  it("plusieurs factures : leur nombre et leurs numéros", () => {
    expect(avec([{ numero: "F-1" }, { numero: "F-2" }])).toEqual([
      "2 factures de l’artisan attendent votre décision (n° F-1, n° F-2) : elles ne sont ni validées ni refusées.",
    ]);
  });

  it("factures illisibles : on le dit, sans affirmer qu'il n'y en a pas", () => {
    expect(avec(null)).toEqual([AVERTISSEMENT_FACTURES_ILLISIBLES]);
  });

  it("travaux déclarés avant le rendez-vous : chaque geste daté, en une seule phrase, après les factures", () => {
    const avertissements = avec([{ numero: "F-9" }], [
      { type: "intervention_demarree", details: ecart(150) },
      { type: "compte_rendu", details: { cause_reelle: "Joint usé", ...ecart(3000) } },
      { type: "facture_deposee", details: { numero: "F-9", ...ecart(7199) } },
      { type: "sollicitation", details: ecart(9000) },
    ]);
    expect(avertissements).toHaveLength(2);
    expect(avertissements[0]).toContain("n° F-9");
    expect(avertissements[1]).toBe(
      "L’artisan a déclaré des travaux avant le rendez-vous confirmé avec le locataire (intervention démarrée 2 h avant le rendez-vous prévu le 19/10/2026 09:00 ; compte rendu de l'artisan 2 jours avant le rendez-vous prévu le 19/10/2026 09:00 ; facture de l'artisan déposée 4 jours avant le rendez-vous prévu le 19/10/2026 09:00) : vérifiez que le travail a bien été fait."
    );
  });

  it("un geste à l'heure, ou un écart sans date de rendez-vous, n'avertit de rien", () => {
    expect(avec([], [
      { type: "compte_rendu", details: { avant_rendez_vous: false, debut_prevu: RENDEZ_VOUS } },
      { type: "intervention_demarree", details: { avant_rendez_vous: true } },
      { type: "facture_deposee", details: null },
    ])).toEqual([]);
  });
});

describe("lireFacturesEnAttente — la lecture", () => {
  const banc = (factures: Ligne[], erreur?: string): BancFaux => ({
    incident_interventions: table("incident_interventions", [
      { id: "m1", organization_id: ORG, incident_id: INCIDENT },
      { id: "m2", organization_id: ORG, incident_id: INCIDENT },
      { id: "m-autre", organization_id: ORG, incident_id: "inc-2" },
    ]),
    intervention_factures: table("intervention_factures", factures, erreur),
  });
  const facture = (id: string, intervention_id: string, patch: Ligne = {}): Ligne => ({
    id, organization_id: ORG, intervention_id, numero: id.toUpperCase(), validee_le: null, refusee_le: null, ...patch,
  });

  it("ne rend que les factures ni validées ni refusées des missions de cet incident, dans cette organisation", async () => {
    const db = fauxClient(banc([
      facture("f-attente", "m1"),
      facture("f-validee", "m1", { validee_le: "2026-10-20T08:00:00Z" }),
      facture("f-refusee", "m2", { refusee_le: "2026-10-20T08:00:00Z" }),
      facture("f-autre-incident", "m-autre"),
      facture("f-autre-org", "m2", { organization_id: "org-b" }),
    ]));
    expect(await lireFacturesEnAttente(db as never, ORG, INCIDENT)).toEqual([{ numero: "F-ATTENTE" }]);
  });

  it("aucune mission : aucune facture, sans seconde lecture", async () => {
    const db = fauxClient(banc([facture("f-attente", "m1")]));
    expect(await lireFacturesEnAttente(db as never, ORG, "inc-sans-mission")).toEqual([]);
  });

  it("une lecture en échec, ou qui lève, rend null", async () => {
    expect(await lireFacturesEnAttente(fauxClient(banc([], "panne")) as never, ORG, INCIDENT)).toBeNull();
    const leve = { from: () => { throw new Error("réseau"); } };
    expect(await lireFacturesEnAttente(leve as never, ORG, INCIDENT)).toBeNull();
  });
});

describe("le formulaire de clôture", () => {
  const rendre = (avertissements?: string[]) =>
    renderToStaticMarkup(createElement(FormulaireCloture, { orgId: ORG, incidentId: INCIDENT, motifs: ["resolu"], avertissements }));

  it("affiche les avertissements au-dessus du bouton, qui reste là : la clôture n'est pas bloquée", () => {
    const html = rendre(["La facture n° F-1 de l’artisan attend votre décision : elle n’est ni validée ni refusée."]);
    const note = html.indexOf("data-avertissements-cloture");
    const bouton = html.indexOf("Clôturer l&#x27;incident");
    expect(note).toBeGreaterThan(0);
    expect(bouton).toBeGreaterThan(note);
    expect(html).toMatch(/<div role="note" data-avertissements-cloture/);
    const t = texte(html);
    expect(t).toContain("Avant de clôturer : La facture n° F-1 de l’artisan attend votre décision");
    expect(t).toContain("Vous pouvez tout de même clôturer l'incident.");
    // Le bouton est exactement celui d'un formulaire sans avertissement : rien ne le désactive en plus.
    const boutonDe = (h: string) => h.match(/<button[^>]*>Clôturer l&#x27;incident<\/button>/)?.[0];
    expect(boutonDe(html)).toBeDefined();
    expect(boutonDe(html)).toBe(boutonDe(rendre()));
  });

  it("sans avertissement (accueil, ou rien à signaler) : aucun encadré", () => {
    expect(rendre()).not.toContain("data-avertissements-cloture");
    expect(rendre([])).not.toContain("data-avertissements-cloture");
  });
});

describe("le dossier d'incident passe les avertissements au formulaire de clôture", () => {
  beforeEach(() => {
    vi.resetModules();
    etat.propsCloture = [];
  });

  async function dossier(etatIncident: string, factures: Ligne[], evenements: Ligne[] = []) {
    vi.doMock("@/lib/espace", () => ({
      verifierAccesEspace: async () => ({ supabase: etat.supabase, user: { id: "gerant-1" }, role: "admin_agence", estProprietaire: false }),
    }));
    vi.doMock("../src/app/agence/[orgId]/incidents/factures-incident", () => ({ FacturesIncident: () => null }));
    vi.doMock("../src/app/agence/[orgId]/incidents/volet-artisan", () => ({ VoletArtisan: () => null }));
    vi.doMock("@/components/bilan-contact-incident", () => ({ BilanContactIncident: () => null }));
    vi.doMock("../src/app/agence/[orgId]/incidents/[incidentId]/actions-incident", () => ({
      FormulaireAttribution: () => null,
      FormulaireCloture: (props: Record<string, unknown>) => { etat.propsCloture.push(props); return null; },
      FormulairePhotoIncident: () => null,
      FormulaireQualification: () => null,
      FormulaireReouverture: () => null,
      FormulaireUrgence: () => null,
    }));
    vi.doMock("@/app/actions/reseau", () => ({ confirmerCommuneBien: vi.fn(), confirmerCommunesEvidentes: vi.fn(), signalerInteretReseau: vi.fn() }));
    etat.supabase = fauxClient({
      incidents: table("incidents", [{
        id: INCIDENT, organization_id: ORG, lot_id: "lot-1", numero: "INC-0001", categorie: "plomberie_canalisation",
        urgence: "normale", etat: etatIncident, created_at: "2026-10-01T08:00:00Z", responsable_account_id: null,
        declarant_person_id: null, canal: "espace_locataire", piece: null, description: "Fuite sous l'évier", anciennete: null,
        imputation: "proprietaire", imputation_justification: "Usure normale", imputation_contestation: null,
        imputation_contestee_le: null, cloture_motif: null, cloture_commentaire: null, clos_le: null,
        lot: { id: "lot-1", nom: "Lot 1", bien_id: "bien-1" }, declarant: null,
      }]),
      incident_evenements: table("incident_evenements", evenements.map((details, n) => ({
        id: `e${n}`, organization_id: ORG, incident_id: INCIDENT, type: "compte_rendu", acteur_account_id: null, details,
        created_at: `2026-10-14T0${n}:00:00Z`,
      }))),
      document_liens: table("document_liens", []),
      incident_interventions: table("incident_interventions", [{ id: "m1", organization_id: ORG, incident_id: INCIDENT }]),
      intervention_factures: table("intervention_factures", factures),
    });
    const { PaneIncident } = await import("../src/app/agence/[orgId]/incidents/pane-incident");
    renderToStaticMarkup((await PaneIncident({ orgId: ORG, incidentId: INCIDENT, monCompte: "gerant-1", estResponsable: true, membres: [] })) as never);
    return etat.propsCloture;
  }

  it("dossier terminé, facture déposée et compte rendu daté avant le rendez-vous : deux avertissements", async () => {
    const props = await dossier("termine",
      [{ id: "f1", organization_id: ORG, intervention_id: "m1", numero: "F-1", validee_le: null, refusee_le: null }],
      [{ cause_reelle: "Joint usé", ...ecart(3000) }]);
    expect(props).toHaveLength(1);
    const avertissements = props[0].avertissements as string[];
    expect(avertissements).toHaveLength(2);
    expect(avertissements[0]).toContain("La facture n° F-1 de l’artisan attend votre décision");
    expect(avertissements[1]).toContain("compte rendu de l'artisan 2 jours avant le rendez-vous prévu le 19/10/2026 09:00");
  });

  it("facture déjà validée et geste à l'heure : aucun avertissement, le formulaire est le même", async () => {
    const props = await dossier("termine",
      [{ id: "f1", organization_id: ORG, intervention_id: "m1", numero: "F-1", validee_le: "2026-10-20T08:00:00Z", refusee_le: null }]);
    expect(props).toHaveLength(1);
    expect(props[0].avertissements).toEqual([]);
  });
});
