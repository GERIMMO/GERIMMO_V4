/**
 * Audit de cohérence du 30/11/2026 — un terme payé en partie dont l'échéance est passée est EN RETARD.
 *
 * Constat : le statut de la base vaut « partiel » dès qu'une part est couverte, quelle que soit l'échéance. Avec une aide
 * au logement versée au bailleur (250 € reçus de la CAF, 400 € du locataire impayés après le 5), la fiche du bail
 * n'affichait pas « impayé en cours » et les Finances ne proposaient pas « Relancer sur le bail », alors que l'alerte et
 * « À faire maintenant » disaient au même moment « Loyer impayé — 400,00 € ». La règle retenue est celle de la dette échue
 * en base : il reste dû ET l'échéance est passée.
 */
import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";
import { marquerRetards } from "@/lib/quittancement-du-mois";
import { termeEnRetard } from "@/lib/terme-en-retard";

vi.mock("@/lib/ged", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/ged")>()), aujourdhuiParis: () => "2026-11-30" }));

const terme = (extra: Partial<{ statut: string; montant_du: number | string; montant_couvert: number | string; date_echeance: string | null }>) =>
  ({ statut: "partiel", montant_du: 650, montant_couvert: 250, date_echeance: "2026-11-05", ...extra });

describe("termeEnRetard — il reste dû et l'échéance est passée", () => {
  it("un terme impayé est en retard ; un terme payé, attendu ou non dû ne l'est pas", () => {
    expect(termeEnRetard(terme({ statut: "impaye", montant_couvert: 0 }), "2026-11-30")).toBe(true);
    for (const statut of ["paye", "attendu", "non_du", "au_decompte"]) expect(termeEnRetard(terme({ statut }), "2026-11-30"), statut).toBe(false);
  });
  it("partiel : en retard le lendemain de l'échéance, pas le jour même ni avant (acompte versé d'avance)", () => {
    expect(termeEnRetard(terme({}), "2026-11-06")).toBe(true);
    expect(termeEnRetard(terme({}), "2026-11-05")).toBe(false);
    expect(termeEnRetard(terme({}), "2026-11-03")).toBe(false);
  });
  it("partiel sans échéance connue : rien n'est affirmé ; partiel déjà couvert au centime : pas de retard", () => {
    expect(termeEnRetard(terme({ date_echeance: null }), "2026-11-30")).toBe(false);
    expect(termeEnRetard(terme({ date_echeance: undefined }), "2026-11-30")).toBe(false);
    expect(termeEnRetard(terme({ montant_du: "650.00", montant_couvert: "650.004" }), "2026-11-30")).toBe(false);
    expect(termeEnRetard(terme({ date_echeance: "2026-11-05T00:00:00+01:00" }), "2026-11-06")).toBe(true);
  });
});

describe("marquerRetards — les termes « partiels » du mois reçoivent leur échéance", () => {
  const ligne = (appel_id: string, statut: string, montant_couvert: number): LigneQuittancement => ({
    bail_id: `bail-${appel_id}`, appel_id, lot_id: "lot", lot_nom: "Studio", locataire: "Martin Zoé", montant_du: 650, montant_couvert, statut,
    quittance_id: null, est_quittance: null, email_envoye_at: null, dette_anterieure_periode: null, dette_anterieure_reste: null,
  });
  const client = (reponse: { data: unknown[] | null; error: { message: string } | null }) => {
    const appels: unknown[][] = [];
    const q = { select: (...a: unknown[]) => { appels.push(["select", ...a]); return q; }, in: (...a: unknown[]) => { appels.push(["in", ...a]); return Promise.resolve(reponse); } };
    return { db: { from: (table: string) => { appels.push(["from", table]); return q; } } as unknown as SupabaseClient, appels };
  };

  it("aide reçue, part du locataire impayée après l'échéance : en retard ; acompte avant l'échéance : pas en retard", async () => {
    const { db, appels } = client({ data: [{ id: "a1", date_echeance: "2026-11-05" }, { id: "a2", date_echeance: "2026-12-05" }], error: null });
    const lignes = await marquerRetards(db, [ligne("a1", "partiel", 250), ligne("a2", "partiel", 300), ligne("a3", "impaye", 0), ligne("a4", "paye", 650)]);
    expect(lignes.map((l) => l.en_retard)).toEqual([true, false, undefined, undefined]);
    // Une seule lecture, pour les seuls termes partiels.
    expect(appels).toEqual([["from", "appels_loyer"], ["select", "id, date_echeance"], ["in", "id", ["a1", "a2"]]]);
  });
  it("aucun terme partiel : aucune lecture ; lecture en échec : rien n'est affirmé", async () => {
    const sans = client({ data: [], error: null });
    const lignes = [ligne("a3", "impaye", 0)];
    expect(await marquerRetards(sans.db, lignes)).toBe(lignes);
    expect(sans.appels).toEqual([]);
    const panne = client({ data: null, error: { message: "indisponible" } });
    expect((await marquerRetards(panne.db, [ligne("a1", "partiel", 250)]))[0].en_retard).toBeUndefined();
  });
});

describe("les écrans du propriétaire appliquent la règle", () => {
  const source = (chemin: string) => readFileSync(chemin, "utf8");
  it("fiche du bail : « impayé en cours » vaut aussi pour un terme partiel en retard", () => {
    expect(source("src/app/agence/[orgId]/baux/[bailId]/formulaire-loyers.tsx")).toContain("const impaye = recouvrementOuvert && echeancier.some((l) => termeEnRetard(l, aujourdhui));");
  });
  it("tableau du mois : la relance est proposée pour un impayé ou un partiel en retard, là où les gestes du mois le sont", () => {
    expect(source("src/app/agence/[orgId]/comptabilite/quittancement-mois.tsx")).toContain('{(l.statut === "impaye" || l.en_retard) && (() => {');
    expect(source("src/components/page-finances.tsx")).toContain("await marquerRetards(supabase, await marquerPlansApurement(supabase, orgId, lignes))");
    expect(source("src/app/agence/[orgId]/loyers/page.tsx")).toContain("await marquerRetards(supabase, await marquerPlansApurement(supabase, orgId, quittancement.lignes))");
  });
});
