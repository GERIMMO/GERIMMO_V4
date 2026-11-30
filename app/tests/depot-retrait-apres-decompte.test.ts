/**
 * Audit des gestes du 30/11/2026, défaut D1, côté ÉCRAN : une fois le décompte de restitution finalisé, la carte « Dépôt
 * de garantie » ne propose plus « Retirer l'encaissement » (la base le refuse, migration 20261130140000 ; voir
 * tests/garde-fous-audit-gestes-base.test.ts et tests/audit-gestes-defauts-argent.test.ts pour le refus lui-même).
 *
 * Ce fichier ne voit que le HTML du serveur : ce que la carte affiche selon que le retrait est ouvert ou non, et la
 * règle que la page du bail lui transmet. Le clic dans un navigateur n'est pas joué ici.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/depot", () => ({ encaisserDepot: vi.fn(), supprimerEncaissementDepot: vi.fn() }));
vi.mock("@/components/bouton-generer-document", () => ({ BoutonGenererDocument: () => null }));
vi.mock("@/components/input-date-jour", async () => {
  const { createElement } = await import("react");
  return { InputDateJour: (props: { name: string }) => createElement("input", { name: props.name, type: "date" }) };
});

import { FormulaireDepot } from "@/app/agence/[orgId]/baux/[bailId]/formulaire-depot";

const encaissement = { id: "enc-test", montant: 780, date_encaissement: "2026-01-05", moyen: "virement", versant_libelle: null, versant_person_id: null };
const rendre = (props: { retraitOuvert?: boolean; encaissements?: (typeof encaissement)[] }) => renderToStaticMarkup(
  createElement(FormulaireDepot, {
    orgId: "org-test", bailId: "bail-test", depotDu: 780, personnes: [], locataireNom: "Locataire FICTIF",
    encaissements: props.encaissements ?? [encaissement], ...(props.retraitOuvert === undefined ? {} : { retraitOuvert: props.retraitOuvert }),
  })
);

describe("carte « Dépôt de garantie » : le retrait d'un encaissement après le décompte finalisé", () => {
  it("tant que le décompte n'est pas finalisé, « Retirer l'encaissement » est proposé (comportement par défaut)", () => {
    for (const html of [rendre({}), rendre({ retraitOuvert: true })]) {
      expect(html).toContain("Retirer l&#x27;encaissement");
      expect(html).not.toContain("ne se retirent plus");
    }
  });

  it("décompte finalisé : le bouton n'est plus proposé, la carte dit pourquoi, et l'encaissement reste affiché", () => {
    const html = rendre({ retraitOuvert: false });
    expect(html).not.toContain("Retirer l&#x27;encaissement");
    expect(html).not.toContain("Motif du retrait");
    expect(html).toContain("Le décompte de restitution est finalisé : les encaissements du dépôt ne se retirent plus.");
    expect(html).toMatch(/780,00\s€/);
  });

  it("sans encaissement, aucune phrase sur le retrait n'est affichée", () => {
    expect(rendre({ retraitOuvert: false, encaissements: [] })).not.toContain("ne se retirent plus");
  });

  it("la page du bail ferme le retrait dès que la restitution est finalisée", () => {
    const page = readFileSync(resolve(__dirname, "..", "src/app/agence/[orgId]/baux/[bailId]/page.tsx"), "utf8");
    expect(page).toMatch(/<FormulaireDepot[\s\S]{0,400}retraitOuvert=\{restitution\?\.statut !== "finalise"\}/);
  });
});
