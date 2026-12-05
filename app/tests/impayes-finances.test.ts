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
import { lireImpayesProprietaire, regrouperImpayes, type Impaye } from "@/lib/impayes-proprietaire";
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
    for (const op of ["eq", "in", "lt"]) q[op] = (col: string, val: unknown) => { filtres.push({ op, col, val }); return q; };
    for (const op of ["select", "order", "range", "limit"]) q[op] = () => q;
    return q;
  };
  const garde = (f: Filtre, l: Record<string, unknown>) => f.op === "eq" ? l[f.col] === f.val
    : f.op === "in" ? (f.val as unknown[]).includes(l[f.col]) : Number(l[f.col]) < Number(f.val);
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
      { bail_id: "lefebvre", lot_id: "lot-studio", locataire: "Marc Lefebvre", lot_nom: "Studio 3e étage", reste: 560, depuis: "2026-10-05", termes: 1, bailTermine: true, decompte: "2026-12-04" },
      { bail_id: "roux", lot_id: "lot-t3", locataire: "Sarah Roux", lot_nom: "T3 1er étage", reste: 840, depuis: "2026-11-05", termes: 1, bailTermine: false, decompte: null },
    ]);
  });

  it.each(["rappels_loyers_proprietaire", "restitutions", "baux", "etat_loyers_bail"])("une lecture en échec (%s) se dit, sans rien inventer", async panne => {
    const db = base_simulee({ pannes: [panne],
      tables: { restitutions: [{ organization_id: org, bail_id: "lefebvre", statut: "finalise", solde: -560, date_emission: "2026-12-04" }],
        baux: [{ id: "lefebvre", organization_id: org, lot_id: "lot", etat: "termine", locataire_principal: null }] },
      rpc: { rappels_loyers_proprietaire: () => [terme({})] } });
    expect(await lireImpayesProprietaire(db, org, jour)).toEqual({ impayes: [], erreur: true });
  });

  it("une base qui lève ne fait pas tomber Finances", async () => {
    const db = { rpc: () => { throw new Error("réseau"); }, from: () => { throw new Error("réseau"); } } as unknown as SupabaseClient;
    expect(await lireImpayesProprietaire(db, org, jour)).toEqual({ impayes: [], erreur: true });
  });
});

describe("le bloc « Impayés à ce jour » de Finances", () => {
  const impayes: Impaye[] = [
    { bail_id: "lefebvre", lot_id: "lot-studio", locataire: "Marc Lefebvre", lot_nom: "Studio 3e étage", reste: 560, depuis: "2026-10-05", termes: 1, bailTermine: true, decompte: "2026-12-04" },
    { bail_id: "roux", lot_id: "lot-t3", locataire: "Sarah Roux", lot_nom: "T3 1er étage", reste: 1680, depuis: "2026-10-05", termes: 2, bailTermine: false, decompte: null },
  ];
  const rendre = (lecture: { impayes: Impaye[]; erreur: boolean }, lots: Set<string> | null = null) =>
    renderToStaticMarkup(createElement(ImpayesFinances, { lecture, base, aujourdHui: jour, lots }));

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

  it("sans retard, le dit ; en panne, ne le dit pas", () => {
    expect(rendre({ impayes: [], erreur: false })).toContain("Aucun loyer en retard. Les échéances du jour ne sont pas encore en retard.");
    const panne = rendre({ impayes: [], erreur: true });
    expect(panne).toContain("Impossible de vérifier les impayés");
    expect(panne).not.toContain("Aucun loyer en retard");
  });
});
