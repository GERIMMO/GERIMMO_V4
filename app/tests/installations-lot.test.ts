import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FormulaireLot, type LotFormulaire } from "@/app/agence/[orgId]/parc/[bienId]/lots/[lotId]/formulaire-lot";

vi.mock("@/app/actions/parc", () => ({ modifierLot: vi.fn() }));

const lot: LotFormulaire = {
  id: "lot", nom: "Lot de test", surface_m2: 42, surface_carrez: null, pieces: 2,
  meuble: false, etage: null, description: "Néant", tantieme: null, identifiant_fiscal: "fictif",
  chauffage: "Installation mixte et historique", eau_chaude: "Individuelle : Ballon électrique", locaux_privatifs: "Néant",
};

it("présente les deux listes et rend les valeurs existantes sélectionnables sans les transformer", () => {
  const html = renderToStaticMarkup(createElement(FormulaireLot, { orgId: "org", bienId: "bien", lot, verrouille: false }));
  expect(html).toMatch(/<select[^>]+name="chauffage"[^>]+required/);
  expect(html).toMatch(/<select[^>]+name="eau_chaude"[^>]+required/);
  expect(html).toContain('<option value="Installation mixte et historique" selected="">Valeur enregistrée : Installation mixte et historique</option>');
  expect(html).toContain('<option value="Individuelle : Ballon électrique" selected="">Individuelle : Ballon électrique</option>');
});
