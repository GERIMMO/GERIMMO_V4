import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { GroupeActions } from "@/app/agence/[orgId]/alertes/groupe-actions";
import { ModaleAlerte } from "@/app/agence/[orgId]/alertes/modale-alerte";
import { ListeAlertes } from "@/app/agence/[orgId]/alertes/liste-alertes";
import { SyntheseAlertes } from "@/components/synthese-alertes";

// Rendu serveur sans navigation, en ouvrant la synthèse sans attendre le stockage de session.
const etat = vi.hoisted(() => ({ ouvrirSynthese: false }));
vi.mock("react", async importer => {
  const react = await importer<typeof import("react")>();
  return { ...react, useState: (valeur: unknown) => {
    if (etat.ouvrirSynthese && valeur === false) {
      etat.ouvrirSynthese = false;
      return react.useState(true);
    }
    return react.useState(valeur);
  } };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/espace/org/alertes" }));
vi.mock("@/lib/use-action-state-protegee", () => ({ useActionStateProtegee: () => [{}, vi.fn()] }));
vi.mock("@/components/ui/modale", () => ({
  Modale: ({ titre, children }: { titre: string; children: ReactNode }) => createElement("div", null, titre, children),
}));

const titre = "Incident à qualifier — INC-2026-0018";
const alerte = { id: "alerte", titre, criticite: "normale", echeance: null, assigned_all: true,
  assignee_account_id: null, created_at: "2026-10-12T10:00:00Z", escalades: [], details: null };
const commun = { orgId: "org", membres: [], estResponsable: true };
function verifier(vue: ReactNode) {
  const html = renderToStaticMarkup(vue);
  expect(html).toContain("Incident à qualifier — Dossier n° 0018 de 2026");
  expect(html).not.toContain("INC-2026-0018");
}

it("liste des alertes, texte et noms accessibles", () => {
  verifier(createElement(ListeAlertes, { ...commun, estProprietaire: true, monCompte: "titulaire", alertes: [alerte] }));
});
it("titre de la fenêtre de traitement", () => {
  verifier(createElement(ModaleAlerte, { ...commun, alerte, fermer: vi.fn() }));
});
it("groupe des actions à traiter", () => {
  verifier(createElement(GroupeActions, { titre: "Demandes", total: 1, ouvert: true, actions: [{
    source: "bail", cle: "demande", nature: "Sur un bail", titre, criticite: "normale", detail: null,
    echeance: null, href: "/espace/org/incidents", action: "Voir",
  }] }));
});
it("synthèse ouverte à la connexion du bailleur", () => {
  etat.ouvrirSynthese = true;
  verifier(createElement(SyntheseAlertes, { alertes: [{ ...alerte, organisation: "Logement", organization_id: "org", proprietaire_direct: true }] }));
});
