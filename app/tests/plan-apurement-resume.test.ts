import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/plan-apurement", () => ({
  activerPlanApurement: vi.fn(),
  annulerPlanApurement: vi.fn(),
  demanderPlanApurement: vi.fn(),
  genererProtocolePlan: vi.fn(),
  proposerPlanApurement: vi.fn(),
}));
vi.mock("@/components/ouvrir-signature-document", () => ({ OuvrirSignatureDocument: () => null }));
vi.mock("@/components/voies-signature", () => ({ PhraseVoiesSignature: () => null }));

import { PlanApurementFormulaires, type PlanApurementLu } from "@/components/plan-apurement-formulaires";
import { PlanApurementLocataire } from "@/components/plan-apurement-locataire";

function plan(montants: (number | string)[], detteInitiale = 500): PlanApurementLu {
  return {
    plan_id: "plan-fictif",
    etat: "propose",
    date_arrete: "2026-12-01",
    dette_initiale: detteInitiale,
    acompte: 0,
    mensualite: "166.66",
    nombre_tranches: 3,
    premiere_echeance: "2027-01-05",
    tolerance_jours: 5,
    seuil_caducite: 2,
    conditions: null,
    document_id: null,
    document_signe_id: null,
    date_acceptation: null,
    clos_le: null,
    motif_cloture: null,
    dette_restante: null,
    tranches: montants.map((montant, index) => ({
      id: `tranche-${index + 1}`,
      rang: index + 1,
      echeance: `2027-0${index + 1}-05`,
      montant,
      statut: "a_venir",
      constatee_le: null,
      en_retard: false,
    })),
  };
}

describe.each([
  ["locataire", (p: PlanApurementLu) => createElement(PlanApurementLocataire, {
    orgId: "espace-fictif",
    plan: { ...p, bail_id: "bail-fictif", demande_en_cours: false },
    demandeEnCours: false,
    detteEchue: 500,
    interlocuteur: "bailleur",
  })],
  ["gestionnaire", (p: PlanApurementLu) => createElement(PlanApurementFormulaires, {
    orgId: "espace-fictif",
    bailId: "bail-fictif",
    base: "/espace/espace-fictif",
    plan: p,
    detteEchue: 500,
    aujourdhui: "2026-12-01",
  })],
] as const)("résumé du plan côté %s", (_role, rendre) => {
  it("renvoie aux trois montants exacts pour la dette de 500 €", () => {
    const html = renderToStaticMarkup(rendre(plan(["166.67", "166.67", "166.66"])));

    expect(html).toMatch(/500,00\s+€/);
    expect(html).not.toMatch(/3 tranches de 166,66\s+€/);
    expect(html).toContain("3 tranches, montants détaillés ci-dessous");
    const lignes = html.match(/<li\b[^>]*>.*?<\/li>/g) ?? [];
    expect(lignes).toHaveLength(3);
    expect(lignes[0]).toMatch(/166,67\s+€/);
    expect(lignes[1]).toMatch(/166,67\s+€/);
    expect(lignes[2]).toMatch(/166,66\s+€/);
  });

  it("donne le montant unitaire quand les trois tranches enregistrées sont identiques", () => {
    const html = renderToStaticMarkup(rendre(plan([166.67, "166.67", "166.670"], 500.01)));

    expect(html).toMatch(/3 tranches de 166,67\s+€/);
  });

  it("indique seulement le nombre prévu quand la liste est incomplète", () => {
    const html = renderToStaticMarkup(rendre(plan(["166.67", "166.67"])));

    expect(html).toContain("3 tranches prévues");
    expect(html).not.toMatch(/3 tranches de 166/);
  });
});
