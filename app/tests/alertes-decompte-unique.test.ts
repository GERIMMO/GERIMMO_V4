/**
 * Lot A de l'audit visuel (15/12/2026) : l'écran Alertes de l'agence disait « 1 critique — à faire en premier » et la
 * pastille du menu « Alertes 4 », au-dessus de filtres « Toutes les alertes 1 » et « Critiques 0 ». L'en-tête et la
 * pastille comptent le plan du jour (baux à débloquer, rapports à valider, mes alertes) ; les filtres ne comptaient que
 * la table des alertes, toutes affectations confondues. Les rangs du plan passent sous les filtres, qui les comptent :
 * « Tous les niveaux » donne le chiffre de la pastille, « Critiques » celui de la phrase.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { RangDuJour } from "@/app/agence/[orgId]/alertes/groupe-actions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));

import { ListeAlertes } from "@/app/agence/[orgId]/alertes/liste-alertes";
import { regrouperActionsDuJour } from "@/lib/actions-du-jour";

const ORG = "11111111-2222-4333-8444-555555555555";

const bail = (cle: string, critique = false): RangDuJour => ({
  source: "bail", cle, nature: critique ? "Bail bloqué" : "Sur un bail", criticite: critique ? "critique" : "normale",
  titre: `${cle} TEST`, detail: null, echeance: null, href: `/agence/${ORG}/baux/${cle}`,
  action: createElement("a", { href: `/agence/${ORG}/baux/${cle}` }, "Résoudre"),
});

const alerte = (id: string, criticite: string, assignee: string | null) => ({
  id, type: "manuelle", criticite, titre: `Alerte ${id} TEST`, echeance: null, created_at: "2026-12-15T08:00:00Z",
  assignee_account_id: assignee, assigned_all: assignee === null, escalades: null, details: null,
});

/** Le chiffre de chaque filtre, par libellé. */
function filtres(html: string): Record<string, string> {
  return Object.fromEntries([...html.matchAll(/<button[^>]*class="filtre[^"]*"[^>]*>([^<]*?)\s*(?:<!-- -->)?\s*<span class="mono-discret">(\d+)<\/span><\/button>/g)]
    .map((m) => [m[1].replace(/<!-- -->/g, "").trim(), m[2]]));
}

function rendre(props: Partial<Parameters<typeof ListeAlertes>[0]> = {}) {
  return renderToStaticMarkup(createElement(ListeAlertes, {
    orgId: ORG, membres: [], monCompte: "moi", estResponsable: true, aujourdhui: "2026-12-15",
    alertes: [alerte("a1", "normale", null), alerte("a2", "critique", "collegue")] as never,
    actionsAuDessus: 3,
    groupes: [
      { titre: "À débloquer sur les baux", actions: [bail("impaye", true), bail("edl"), bail("assurance")] },
      { titre: "Rapports de gestion à valider", actions: [] },
    ],
    ...props,
  }));
}

describe("écran Alertes de l'agence : un seul décompte pour la phrase, les filtres et la pastille", () => {
  it("les filtres comptent les baux à débloquer et mes alertes, comme l'en-tête et la pastille du menu", () => {
    // Pastille et en-tête : 3 baux + 1 alerte qui m'est confiée = 4, dont 1 critique (le bail bloqué).
    expect(filtres(rendre())).toEqual({ "Tous les niveaux": "4", Critiques: "1", Normales: "3", Informatives: "0" });
  });

  it("les baux sont listés sous les filtres, et la légende qui disait qu'ils n'y étaient pas comptés disparaît", () => {
    const html = rendre();
    expect(html).not.toContain("n’y sont pas comptés");
    expect(html.indexOf("À débloquer sur les baux")).toBeGreaterThan(html.indexOf("Tous les niveaux"));
    expect(html).toContain("impaye TEST");
    // L'alerte d'un collègue reste lisible en bas, avec son propre compte.
    expect(html).toContain("Confiées à d’autres");
    expect(html).toContain("Alerte a2 TEST");
  });

  it("sans rang du plan, les filtres gardent leur libellé et ne comptent que mes alertes", () => {
    expect(filtres(rendre({ groupes: [], actionsAuDessus: 0 }))).toEqual({ "Toutes les alertes": "1", Critiques: "0", Normales: "1", Informatives: "0" });
  });

  it("chez le propriétaire et sans plan transmis, la liste compte la table comme avant", () => {
    expect(filtres(rendre({ groupes: undefined, actionsAuDessus: 0 }))).toEqual({ "Toutes les alertes": "2", Critiques: "1", Normales: "1", Informatives: "0" });
  });

  it("une lecture incomplète sans alerte ne cache pas les baux à débloquer, et ne conclut pas à une journée dégagée", () => {
    const html = rendre({ alertes: [], listeIncomplete: true });
    expect(html).toContain("impaye TEST");
    expect(html).not.toContain("Votre journée est dégagée");
    expect(html).not.toContain("Aucune alerte ouverte");
  });
});

describe("relance du bailleur pour les pièces déposées par le locataire", () => {
  it("affiche le délai dépassé dans À faire et mène à la fiche de la personne", () => {
    const piece = {
      ...alerte("ancienne", "normale", null),
      type: "piece_deposee", created_at: "2026-12-07T08:00:00Z", details: { person_id: "locataire" },
    };
    const recente = { ...piece, id: "recente", created_at: "2026-12-08T08:00:00Z" };
    const html = rendre({ alertes: [recente, piece], estProprietaire: true, groupes: undefined, actionsAuDessus: 0 });
    expect(html.match(/Pièce du locataire à vérifier · déposée il y a 8 jours/g)).toHaveLength(1);
    expect(html).toContain(`/espace/${ORG}/personnes/locataire#pieces`);
  });

  it("passe la même alerte en retard au huitième jour calendaire de Paris", () => {
    const attente = {
      ...alerte("assurance", "normale", null),
      type: "attestation_a_verifier",
      created_at: "2026-10-24T22:30:00Z", // 25 octobre à Paris, avant le changement d'heure
    };
    const entree = { orgId: ORG, userId: "moi", portefeuille: null, attendues: [], rapports: [], alertes: [attente] };
    expect(regrouperActionsDuJour({ ...entree, aujourdhui: "2026-11-01" }).enRetard).toHaveLength(0);
    const plan = regrouperActionsDuJour({ ...entree, aujourdhui: "2026-11-02" });
    expect(plan.total).toBe(1);
    expect(plan.enRetard).toEqual([expect.objectContaining({
      cle: "a-assurance", echeance: "2026-11-01", detail: "Pièce du locataire à vérifier · déposée il y a 8 jours",
    })]);
  });
});
