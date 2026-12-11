/**
 * Audit des écrans du 05/12/2026, P-13 (point 7 du plan) : Finances répondait « combien en décembre », jamais « qui me
 * doit quoi, depuis quand ». 1 680 € de retard tenaient dans un « dette antérieure » replié ; les 560 € d'un locataire
 * parti n'apparaissaient nulle part. Un bloc « Impayés à ce jour » en tête de Finances, baux terminés compris.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RappelLoyer } from "@/lib/rappels-loyers";
import { impayesDeLaSelection, lireImpayesProprietaire, regrouperImpayes, type Impaye } from "@/lib/impayes-proprietaire";
import { ImpayesFinances } from "@/components/impayes-finances";

const org = "11111111-2222-4333-8444-555555555555";
const base = `/espace/${org}`;
const jour = "2026-12-05";
const terme = (patch: Partial<RappelLoyer>): RappelLoyer => ({
  appel_id: `appel-${patch.bail_id ?? "roux"}-${patch.date_echeance ?? "2026-11-05"}`, bail_id: "roux", lot_nom: "T3 1er étage",
  locataire: "Sarah Roux", periode: "2026-11-01", date_echeance: "2026-11-05", montant_du: 840, montant_couvert: 0, non_recu_signale_le: null, ...patch,
});

type Filtre = { op: string; col: string; val: unknown };
/** Une base minimale : chaque lecture rend les lignes de sa table que ses filtres retiennent ; les fonctions sont données. */
function base_simulee({ tables = {}, rpc = {}, pannes = [] as string[] }: {
  tables?: Record<string, Record<string, unknown>[]>;
  rpc?: Record<string, (args: Record<string, unknown>) => unknown[]>;
  pannes?: string[];
}) {
  const chaine = (resoudre: (filtres: Filtre[]) => { data: unknown; error: unknown }) => {
    const filtres: Filtre[] = [];
    const q: Record<string, unknown> = {
      then: (ok: (r: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve().then(() => resoudre(filtres)).then(ok, ko),
    };
    for (const op of ["eq", "in", "lt", "gte"]) q[op] = (col: string, val: unknown) => { filtres.push({ op, col, val }); return q; };
    for (const op of ["select", "order", "range", "limit"]) q[op] = () => q;
    return q;
  };
  const garde = (f: Filtre, l: Record<string, unknown>) => f.op === "eq" ? l[f.col] === f.val
    : f.op === "in" ? (f.val as unknown[]).includes(l[f.col])
    : f.op === "gte" ? Date.parse(String(l[f.col])) >= Date.parse(String(f.val)) : Number(l[f.col]) < Number(f.val);
  return {
    from: (table: string) => chaine(filtres => pannes.includes(table) ? { data: null, error: { message: "panne" } }
      : { data: (tables[table] ?? []).filter(l => filtres.every(f => garde(f, l))), error: null }),
    rpc: (nom: string, args: Record<string, unknown>) => chaine(() => pannes.includes(nom) ? { data: null, error: { message: "panne" } }
      : { data: rpc[nom]?.(args) ?? [], error: null }),
  } as unknown as SupabaseClient;
}

describe("les impayés à ce jour", () => {
  it("un terme échu et non couvert est un impayé ; un terme du jour ou couvert ne l’est pas", () => {
    const groupes = regrouperImpayes([
      terme({ date_echeance: "2026-10-05", periode: "2026-10-01" }), terme({}),
      terme({ date_echeance: "2026-12-05", periode: "2026-12-01" }),
      terme({ bail_id: "petit", locataire: "Jean Petit", date_echeance: "2026-11-05", montant_couvert: 840 }),
      terme({ bail_id: "haddad", locataire: "Nora Haddad", date_echeance: "2026-11-05", montant_du: 1800, montant_couvert: 1200.5 }),
    ], jour);
    expect(groupes).toEqual([
      { bail_id: "roux", locataire: "Sarah Roux", lot_nom: "T3 1er étage", reste: 1680, depuis: "2026-10-05", termes: 2, decompte: null },
      { bail_id: "haddad", locataire: "Nora Haddad", lot_nom: "T3 1er étage", reste: 599.5, depuis: "2026-11-05", termes: 1, decompte: null },
    ]);
  });

  it("le locataire parti figure avec le solde de son décompte de départ, nommé, depuis sa première échéance restée due", async () => {
    const db = base_simulee({
      tables: {
        restitutions: [
          { organization_id: org, bail_id: "lefebvre", statut: "finalise", solde: -560, date_emission: "2026-12-04" },
          { organization_id: org, bail_id: "rendu", statut: "finalise", solde: 120, date_emission: "2026-11-20" },
          { organization_id: "autre", bail_id: "ailleurs", statut: "finalise", solde: -900, date_emission: "2026-11-20" },
        ],
        baux: [
          { id: "roux", organization_id: org, lot_id: "lot-t3", etat: "actif", locataire_principal: "p-roux" },
          { id: "lefebvre", organization_id: org, lot_id: "lot-studio", etat: "termine", locataire_principal: "p-lefebvre" },
        ],
        lots: [{ id: "lot-studio", organization_id: org, nom: "Studio 3e étage" }],
        persons: [{ id: "p-lefebvre", organization_id: org, nom: "Lefebvre", prenom: "Marc" }],
        detentions: [
          { organization_id: org, lot_id: "lot-t3", person_id: "claire", quote_part: 100, date_debut: "2020-01-01", date_fin: null },
          { organization_id: org, lot_id: "lot-studio", person_id: "claire", quote_part: 100, date_debut: "2020-01-01", date_fin: null },
        ],
      },
      rpc: {
        rappels_loyers_proprietaire: () => [terme({})],
        etat_loyers_bail: ({ p_bail }) => p_bail === "lefebvre"
          ? [{ date_echeance: "2026-09-05", montant_du: 560, montant_couvert: 560 }, { date_echeance: "2026-10-05", montant_du: 560, montant_couvert: 0 }] : [],
      },
    });
    const { impayes, erreur } = await lireImpayesProprietaire(db, org, jour);
    expect(erreur).toBe(false);
    expect(impayes).toEqual([
      { bail_id: "lefebvre", lot_id: "lot-studio", locataire: "Marc Lefebvre", lot_nom: "Studio 3e étage", reste: 560, depuis: "2026-10-05", termes: 1, bailTermine: true, decompte: "2026-12-04",
        parts: [{ titulaire: "claire", reste: 560, depuis: "2026-10-05", termes: 1 }] },
      { bail_id: "roux", lot_id: "lot-t3", locataire: "Sarah Roux", lot_nom: "T3 1er étage", reste: 840, depuis: "2026-11-05", termes: 1, bailTermine: false, decompte: null,
        parts: [{ titulaire: "claire", reste: 840, depuis: "2026-11-05", termes: 1 }] },
    ]);
  });

  // Contre-vérification de Codex (05/12) : après une cession, le même impayé s'affichait en nom propre ET dans la SCI.
  // Le lot A passe de Claire à la SCI le 16/10 : l'échéance de septembre revient à Claire, celle de novembre à la SCI,
  // celle d'octobre (cession dans le mois) n'est attribuée à personne, comme dans le tableau des loyers.
  const cession = () => base_simulee({
    tables: {
      baux: [{ id: "roux", organization_id: org, lot_id: "A", etat: "actif", locataire_principal: "p-roux" }],
      detentions: [
        { organization_id: org, lot_id: "A", person_id: "claire", quote_part: 100, date_debut: "2018-01-01", date_fin: "2026-10-15" },
        { organization_id: org, lot_id: "A", person_id: "sci", quote_part: 100, date_debut: "2026-10-16", date_fin: null },
      ],
    },
    rpc: { rappels_loyers_proprietaire: () => ["2026-09-05", "2026-10-05", "2026-11-05"].map(date_echeance =>
      terme({ lot_nom: "Lot A", date_echeance, periode: date_echeance.slice(0, 8) + "01", montant_du: 640 })) },
  });

  it("après une cession, chaque échéance impayée revient au détenteur du lot à sa date, jamais aux deux", async () => {
    const { impayes, erreur } = await lireImpayesProprietaire(cession(), org, jour);
    expect(erreur).toBe(false);
    expect(impayes).toHaveLength(1);
    expect(impayes[0]).toMatchObject({ reste: 1920, termes: 3, parts: [
      { titulaire: "claire", reste: 640, depuis: "2026-09-05", termes: 1 },
      { titulaire: null, reste: 640, depuis: "2026-10-05", termes: 1 },
      { titulaire: "sci", reste: 640, depuis: "2026-11-05", termes: 1 },
    ] });
    const lots = ["A"];
    const claire = impayesDeLaSelection(impayes, { lots: null, entite: { id: "claire", lots } });
    const sci = impayesDeLaSelection(impayes, { lots: null, entite: { id: "sci", lots } });
    expect(claire.impayes.map(i => [i.reste, i.depuis])).toEqual([[640, "2026-09-05"]]);
    expect(sci.impayes.map(i => [i.reste, i.depuis])).toEqual([[640, "2026-11-05"]]);
    expect(claire.aRattacher.map(i => i.reste)).toEqual([640]);
    // Ni compté deux fois, ni perdu : 640 + 640 + 640 à rattacher = 1 920.
    expect(claire.impayes[0].reste + sci.impayes[0].reste + sci.aRattacher[0].reste).toBe(impayes[0].reste);
    // Un patrimoine qui n'a jamais détenu le lot ne voit rien, pas même à rattacher.
    expect(impayesDeLaSelection(impayes, { lots: null, entite: { id: "autre", lots: [] } })).toEqual({ impayes: [], aRattacher: [] });
  });

  // Contre-vérification de Codex (06/12, sur 25fde2f2) : loyer payable à terme échu. Le loyer d'octobre (640 €), exigible
  // le 05/11, après la cession du 01/11 à la SCI : le tableau des loyers le classe « à rattacher » (sa période et son
  // échéance ne tombent pas dans le même mois), le bloc Impayés le donnait à la SCI. Même règle des deux côtés : la
  // période du loyer et sa date d'échéance.
  it("un loyer à terme échu suit la règle du tableau des loyers : sa période et son échéance, pas le mois de l'échéance seul", async () => {
    const detentions = [
      { organization_id: org, lot_id: "A", person_id: "claire", quote_part: 100, date_debut: "2018-01-01", date_fin: "2026-10-31" },
      { organization_id: org, lot_id: "A", person_id: "sci", quote_part: 100, date_debut: "2026-11-01", date_fin: null },
    ];
    const enCours = base_simulee({
      tables: { baux: [{ id: "roux", organization_id: org, lot_id: "A", etat: "actif", locataire_principal: "p-roux" }], detentions },
      rpc: { rappels_loyers_proprietaire: () => [terme({ lot_nom: "Lot A", periode: "2026-10-01", date_echeance: "2026-11-05", montant_du: 640 })] },
    });
    const { impayes } = await lireImpayesProprietaire(enCours, org, jour);
    expect(impayes.map(i => i.parts)).toEqual([[{ titulaire: null, reste: 640, depuis: "2026-11-05", termes: 1 }]]);
    const sci = impayesDeLaSelection(impayes, { lots: null, entite: { id: "sci", lots: ["A"] } });
    expect(sci.impayes).toEqual([]);
    expect(sci.aRattacher.map(i => i.reste)).toEqual([640]);

    // Même règle pour la créance d'un décompte de départ qui reprend ce loyer.
    const decompte = base_simulee({
      tables: {
        restitutions: [{ organization_id: org, bail_id: "parti", statut: "finalise", solde: -640, date_emission: "2026-12-01" }],
        baux: [{ id: "parti", organization_id: org, lot_id: "A", etat: "termine", locataire_principal: null, date_fin: "2026-10-31" }],
        detentions,
      },
      rpc: { etat_loyers_bail: () => [{ periode: "2026-10-01", date_echeance: "2026-11-05", montant_du: 640, montant_couvert: 0 }] },
    });
    const parti = await lireImpayesProprietaire(decompte, org, jour);
    expect(parti.impayes.map(i => i.parts)).toEqual([[{ titulaire: null, reste: 640, depuis: "2026-11-05", termes: 1 }]]);
  });

  it("la créance d'un décompte de départ revient au détenteur de ses échéances dues, ou reste à rattacher", async () => {
    const db = base_simulee({
      tables: {
        restitutions: [{ organization_id: org, bail_id: "parti", statut: "finalise", solde: -500, date_emission: "2026-12-01" }],
        baux: [{ id: "parti", organization_id: org, lot_id: "A", etat: "termine", locataire_principal: null, date_fin: "2026-11-30" }],
        detentions: [
          { organization_id: org, lot_id: "A", person_id: "claire", quote_part: 100, date_debut: "2018-01-01", date_fin: "2026-10-15" },
          { organization_id: org, lot_id: "A", person_id: "sci", quote_part: 100, date_debut: "2026-10-16", date_fin: null },
        ],
      },
      rpc: { etat_loyers_bail: () => [{ periode: "2026-11-01", date_echeance: "2026-11-05", montant_du: 640, montant_couvert: 140 }] },
    });
    const { impayes } = await lireImpayesProprietaire(db, org, jour);
    expect(impayes.map(i => i.parts)).toEqual([[{ titulaire: "sci", reste: 500, depuis: "2026-11-05", termes: 1 }]]);
  });

  it.each(["rappels_loyers_proprietaire", "restitutions", "baux", "detentions", "etat_loyers_bail"])("une lecture en échec (%s) se dit, sans rien inventer", async panne => {
    const db = base_simulee({ pannes: [panne],
      tables: { restitutions: [{ organization_id: org, bail_id: "lefebvre", statut: "finalise", solde: -560, date_emission: "2026-12-04" }],
        baux: [{ id: "lefebvre", organization_id: org, lot_id: "lot", etat: "termine", locataire_principal: null }] },
      rpc: { rappels_loyers_proprietaire: () => [terme({})] } });
    expect(await lireImpayesProprietaire(db, org, jour)).toEqual({ impayes: [], erreur: true });
  });

  // Audit du 10/12 (FIN-03) : la créance d'un décompte se dit à ce qu'il en reste, pas à son montant figé.
  it("la créance d'un décompte se lit à ce qu'il en reste après les règlements enregistrés depuis l'arrêté ; réglée, elle disparaît", async () => {
    const arrete = "2026-12-01T09:00:00+00:00";
    const tables = {
      restitutions: [
        { organization_id: org, bail_id: "lefebvre", statut: "finalise", solde: -560, date_emission: "2026-12-01", montants_arretes_le: arrete },
        { organization_id: org, bail_id: "solde", statut: "finalise", solde: -300, date_emission: "2026-12-01", montants_arretes_le: arrete },
      ],
      encaissements: [
        // Déjà retranché des impayés arrêtés : il ne compte pas deux fois.
        { organization_id: org, bail_id: "lefebvre", montant: 840, created_at: "2026-11-30T16:00:00+00:00" },
        { organization_id: org, bail_id: "lefebvre", montant: 200.5, created_at: "2026-12-03T10:00:00+00:00" },
        { organization_id: org, bail_id: "solde", montant: 300, created_at: "2026-12-02T10:00:00+00:00" },
      ],
      baux: [
        { id: "lefebvre", organization_id: org, lot_id: "lot", etat: "termine", locataire_principal: null, date_fin: "2026-11-30" },
        { id: "solde", organization_id: org, lot_id: "lot", etat: "termine", locataire_principal: null, date_fin: "2026-11-30" },
      ],
    };
    const { impayes, erreur } = await lireImpayesProprietaire(base_simulee({ tables }), org, jour);
    expect(erreur).toBe(false);
    expect(impayes.map(i => [i.bail_id, i.reste])).toEqual([["lefebvre", 359.5]]);
    expect(await lireImpayesProprietaire(base_simulee({ tables, pannes: ["encaissements"] }), org, jour)).toEqual({ impayes: [], erreur: true });
  });

  it("une base qui lève ne fait pas tomber Finances", async () => {
    const db = { rpc: () => { throw new Error("réseau"); }, from: () => { throw new Error("réseau"); } } as unknown as SupabaseClient;
    expect(await lireImpayesProprietaire(db, org, jour)).toEqual({ impayes: [], erreur: true });
  });
});

describe("le bloc « Impayés à ce jour » de Finances", () => {
  const impayes: Impaye[] = [
    { bail_id: "lefebvre", lot_id: "lot-studio", locataire: "Marc Lefebvre", lot_nom: "Studio 3e étage", reste: 560, depuis: "2026-10-05", termes: 1, bailTermine: true, decompte: "2026-12-04",
      parts: [{ titulaire: "claire", reste: 560, depuis: "2026-10-05", termes: 1 }] },
    { bail_id: "roux", lot_id: "lot-t3", locataire: "Sarah Roux", lot_nom: "T3 1er étage", reste: 1680, depuis: "2026-10-05", termes: 2, bailTermine: false, decompte: null,
      parts: [{ titulaire: "claire", reste: 840, depuis: "2026-10-05", termes: 1 }, { titulaire: null, reste: 840, depuis: "2026-11-05", termes: 1 }] },
  ];
  const rendre = (lecture: { impayes: Impaye[]; erreur: boolean }, lots: Set<string> | null = null, entite: { id: string; nom: string; lots: string[] } | null = null) =>
    renderToStaticMarkup(createElement(ImpayesFinances, { lecture, base, aujourdHui: jour, lots, entite }));

  it("dit qui doit quoi, pour quel logement, depuis quand, et mène au bail", () => {
    const html = rendre({ impayes, erreur: false });
    expect(html).toContain("Impayés à ce jour");
    expect(html).toMatch(/2\s240,00\s€ en retard/);
    expect(html).toContain("Marc Lefebvre");
    expect(html).toContain("Studio 3e étage · bail terminé");
    expect(html).toContain("Repris au décompte de départ du 04/12/2026");
    expect(html).toContain("Sarah Roux");
    expect(html).toContain("En retard de 61 jours");
    expect(html).toContain(" · depuis le 05/10/2026 · 2 échéances");
    expect(html).toContain(`href="${base}/baux/roux#loyers"`);
    expect(html.indexOf("Marc Lefebvre")).toBeLessThan(html.indexOf("Sarah Roux"));
  });

  it("suit le bien ou le patrimoine choisi", () => {
    const html = rendre({ impayes, erreur: false }, new Set(["lot-t3"]));
    expect(html).toContain("Sarah Roux");
    expect(html).not.toContain("Marc Lefebvre");
    expect(html).toMatch(/1\s680,00\s€ en retard/);
    expect(rendre({ impayes, erreur: false }, new Set(["lot-vide"]))).toContain("Aucun loyer en retard pour cette sélection");
  });

  it("un patrimoine choisi : sa part seulement, et ce qui reste à rattacher, exclu de son total", () => {
    const html = rendre({ impayes, erreur: false }, null, { id: "claire", nom: "Claire Martin", lots: ["lot-t3", "lot-studio"] });
    expect(html).toMatch(/1\s400,00\s€ en retard/);
    expect(html).toContain("Impayés à rattacher");
    expect(html).toContain("Ces sommes sont exclues du total de Claire Martin.");
    expect(html).toMatch(/Sarah Roux · T3 1er étage · <span class="montant">840,00\s€/);
    const sci = rendre({ impayes, erreur: false }, null, { id: "sci", nom: "SCI des Amandiers", lots: [] });
    expect(sci).toContain("Aucun loyer en retard pour cette sélection");
    expect(sci).not.toContain("Impayés à rattacher");
  });

  it("sans retard, le dit ; en panne, ne le dit pas", () => {
    expect(rendre({ impayes: [], erreur: false })).toContain("Aucun loyer en retard. Les échéances du jour ne sont pas encore en retard.");
    const panne = rendre({ impayes: [], erreur: true });
    expect(panne).toContain("Impossible de vérifier les impayés");
    expect(panne).not.toContain("Aucun loyer en retard");
  });
});
