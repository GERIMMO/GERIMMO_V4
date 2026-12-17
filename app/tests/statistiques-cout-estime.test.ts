/**
 * Audit visuel du 15/12/2026 : la tuile des Statistiques disait « Coût constaté » alors qu'aucun artisan n'avait encore donné
 * de montant final — le total n'était fait que de devis retenus. Sans montant final, la tuile dit « Coût estimé ».
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseSimulee, type Ligne } from "./fixtures/base-simulee";

const ORG = "org-stats";

const banc = vi.hoisted(() => ({ supabase: null as unknown }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({ supabase: banc.supabase, user: { id: "admin-1" }, role: "admin_agence", estProprietaire: false, traverseeLectureSeule: false }),
}));

import PageStatistiques from "@/app/agence/[orgId]/statistiques/page";

const params = () => ({ params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve({}) }) as never;
const texte = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/[  ]/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");

function base(comptesRendus: Ligne[]) {
  return baseSimulee({
    incidents: [{ id: "inc-1", organization_id: ORG, lot_id: "lot-1", etat: "en_cours", imputation: "proprietaire", created_at: "2026-12-01T00:00:00Z", clos_le: null }],
    lots: [{ id: "lot-1", organization_id: ORG, nom: "Lot 1", bien_id: "bien-1" }],
    incident_devis: [{ id: "devis-1", organization_id: ORG, incident_id: "inc-1", statut: "retenu", montant_ttc_cents: 18_000 }],
    incident_interventions: [{ id: "mission-1", organization_id: ORG, incident_id: "inc-1" }],
    intervention_comptes_rendus: comptesRendus,
  }).client;
}

beforeEach(() => {
  banc.supabase = null;
});

describe("Statistiques : « Coût constaté » seulement quand un artisan a donné son montant final", () => {
  it("avec le seul devis retenu, la tuile dit « Coût estimé »", async () => {
    banc.supabase = base([]);
    const t = texte(renderToStaticMarkup(await PageStatistiques(params())));
    expect(t).toContain("Coût estimé");
    expect(t).toContain("d’après le devis retenu, en attendant le montant final de l’artisan");
    expect(t).not.toContain("Coût constaté");
  });

  it("un compte rendu sans montant final ne change rien : le coût reste estimé", async () => {
    banc.supabase = base([{ id: "cr-1", organization_id: ORG, intervention_id: "mission-1", montant_final_cents: null }]);
    const t = texte(renderToStaticMarkup(await PageStatistiques(params())));
    expect(t).toContain("Coût estimé");
    expect(t).not.toContain("Coût constaté");
  });

  it("avec un montant final de l'artisan, la tuile dit « Coût constaté »", async () => {
    banc.supabase = base([{ id: "cr-1", organization_id: ORG, intervention_id: "mission-1", montant_final_cents: 20_000 }]);
    const t = texte(renderToStaticMarkup(await PageStatistiques(params())));
    expect(t).toContain("Coût constaté");
    expect(t).toContain("montant final de l’artisan, à défaut le devis retenu");
    expect(t).not.toContain("Coût estimé");
  });
});

// Audit visuel de Codex du 15/12/2026 : sur le banc, l'émulateur rend les centimes (bigint) en texte ; `+` les mettait
// bout à bout et le montant géant sortait des tuiles. Le calcul convertit chaque montant avant de le cumuler.
describe("Statistiques : des centimes reçus en texte s'additionnent", () => {
  it("deux devis en texte sur un incident donnent leur somme, pas leur juxtaposition", async () => {
    banc.supabase = baseSimulee({
      incidents: [{ id: "inc-1", organization_id: ORG, lot_id: "lot-1", etat: "en_cours", imputation: "proprietaire", created_at: "2026-12-01T00:00:00Z", clos_le: null }],
      lots: [{ id: "lot-1", organization_id: ORG, nom: "Lot 1", bien_id: "bien-1" }],
      incident_devis: [
        { id: "devis-1", organization_id: ORG, incident_id: "inc-1", statut: "retenu", montant_ttc_cents: "34000" },
        { id: "devis-2", organization_id: ORG, incident_id: "inc-1", statut: "retenu", montant_ttc_cents: "5000" },
      ],
      incident_interventions: [{ id: "mission-1", organization_id: ORG, incident_id: "inc-1" }],
      intervention_comptes_rendus: [],
    }).client;
    const t = texte(renderToStaticMarkup(await PageStatistiques(params())));
    expect(t).toContain("390,00 €");
    expect(t).not.toMatch(/340 ?050|3 ?400 ?050/);
  });

  it("un montant final en texte s'ajoute de même", async () => {
    banc.supabase = base([
      { id: "cr-1", organization_id: ORG, intervention_id: "mission-1", montant_final_cents: "12000" },
      { id: "cr-2", organization_id: ORG, intervention_id: "mission-1", montant_final_cents: "8000" },
    ]);
    const t = texte(renderToStaticMarkup(await PageStatistiques(params())));
    expect(t).toContain("Coût constaté");
    expect(t).toContain("200,00 €");
  });
});
