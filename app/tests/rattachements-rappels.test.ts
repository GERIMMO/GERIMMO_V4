import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FormulaireAlerte } from "@/app/agence/[orgId]/alertes/formulaire-alerte";
import { chargerCiblesRappels, lierRattachementRappel, valeurRattachement } from "@/lib/rattachements-rappels";
import { baseSimulee } from "./fixtures/base-simulee";

vi.mock("@/app/actions/alertes", () => ({ creerAlerte: vi.fn() }));

describe("rattachements d’un rappel", () => {
  it("distingue le bien et son lot homonymes, et exclut les cibles retirées", async () => {
    const orgId = "org";
    const base = `/espace/${orgId}`;
    const bien = "10000000-0000-4000-8000-000000000001";
    const lot = "10000000-0000-4000-8000-000000000002";
    const lotDistinct = "10000000-0000-4000-8000-000000000003";
    const nom = "Recette BAN · Adresse publique 02";
    const { client } = baseSimulee({
      biens: [
        { id: bien, nom, organization_id: orgId, archived_at: null },
        { id: "retire", nom: "Bien retiré", organization_id: orgId, archived_at: "2026-12-29" },
        { id: "voisin", nom: "Bien voisin", organization_id: "autre", archived_at: null },
      ],
      lots: [
        { id: lot, bien_id: bien, nom, organization_id: orgId, etat: "libre" },
        { id: lotDistinct, bien_id: bien, nom: "Cave", organization_id: orgId, etat: "libre" },
        { id: "lot-retire", bien_id: "retire", nom: "Lot du bien retiré", organization_id: orgId, etat: "libre" },
        { id: "lot-archive", bien_id: bien, nom: "Lot archivé", organization_id: orgId, etat: "archive" },
        { id: "lot-voisin", bien_id: "voisin", nom: "Lot voisin", organization_id: "autre", etat: "libre" },
      ],
    });

    const cibles = await chargerCiblesRappels(client, orgId, base);
    expect(cibles?.map((cible) => cible.id)).toEqual([bien, lot, lotDistinct]);
    const html = renderToStaticMarkup(createElement(FormulaireAlerte, {
      orgId,
      estResponsable: false,
      estProprietaire: true,
      membres: [{ account_id: "membre", email: "fictif@example.test", role: "gestionnaire" }],
      ciblesRappel: cibles,
    }));
    expect(html).toContain(`<option value="bien:${bien}">Bien — ${nom}</option>`);
    expect(html).toContain(`<option value="lot:${lot}">Lot — ${nom}</option>`);
    expect(html).toContain(`<option value="lot:${lotDistinct}">${nom} · Cave</option>`);
    expect(
      lierRattachementRappel({ rattachement_rappel: { type: "lot", id: lot } },
        new Map(cibles?.map((cible) => [valeurRattachement(cible), cible]))),
    ).toEqual({ href: `${base}/parc/${bien}/lots/${lot}`, libelle: `Lot — ${nom}` });
  });
});
