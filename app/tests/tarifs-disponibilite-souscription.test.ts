import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { rendreServeur } from "./fixtures/rendu-serveur";
import PageTarifs from "@/app/tarifs/page";
import { FormulaireReprisePremierBien } from "@/app/agence/[orgId]/abonnement/formulaire-reprise-premier-bien";
import { finEssaiInitial, finReouverturePremierBien } from "@/lib/tarifs";

const banc = vi.hoisted(() => ({
  db: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({
    data: { souscriptions_payantes_ouvertes: true }, error: null,
  }) }) }) }) },
  identite: vi.fn(),
  reglage: vi.fn(),
}));

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/components/chrome-public", () => ({ EnTetePublic: () => null, PiedPublic: () => null }));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => banc.db }));
vi.mock("@/lib/reglage-souscription-serveur", () => ({ lireReglageSouscription: banc.reglage }));
vi.mock("@/lib/garde-souscription-serveur", () => ({ lireMotifIdentiteEditeur: banc.identite }));
vi.mock("@/lib/stripe", () => ({ configurationStripe: () => ({ pret: true }) }));
vi.mock("@/app/agence/[orgId]/abonnement/reprise-premier-bien", () => ({ reprendreEssaiPremierBien: vi.fn() }));
// Pendant le lancement gratuit (décision du dirigeant du 07/12/2026 : « Oui, aligne le site »), /tarifs ne montre ni
// grille ni abonnement. Ce fichier vérifie la page des prix telle qu'elle revient à la fin du lancement ; la page du
// lancement est vérifiée par tests/site-lancement-gratuit.test.ts.
vi.mock("@/lib/lancement", async (original) => ({ ...(await original<typeof import("@/lib/lancement")>()), LANCEMENT_GRATUIT: false }));

beforeEach(() => {
  vi.stubEnv("GERIMMO_MODE", "commercial");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.gerimmo.app");
  vi.stubEnv("GERIMMO_PREPRODUCTION_VALIDEE", "");
  vi.stubEnv("GERIMMO_PILOTE_LIMITE", "");
  vi.stubEnv("GERIMMO_PAIEMENTS_DESACTIVES", "");
  banc.identite.mockResolvedValue(null);
  banc.reglage.mockResolvedValue({ ventesOuvertes: true, indisponible: false });
});
afterEach(() => vi.unstubAllEnvs());

it("l’arrêt d’urgence maintient une présentation neutre même si les ventes ont été ouvertes", async () => {
  vi.stubEnv("GERIMMO_PAIEMENTS_DESACTIVES", "1");
  const html = await rendreServeur(createElement(PageTarifs));
  expect(html).not.toContain("Les souscriptions sont ouvertes");
  expect(html).toContain("pour connaître les modalités de souscription");
});

it("annonce l’ouverture seulement si la première souscription d’un particulier est permise", async () => {
  const ouvert = await rendreServeur(createElement(PageTarifs));
  expect(ouvert).toContain("Les souscriptions sont ouvertes");
  expect(banc.identite).toHaveBeenCalledWith(banc.db, false, true, true, expect.objectContaining({ ventesOuvertes: true }));
  banc.identite.mockResolvedValue("Le paiement est bloqué par l’identité du vendeur.");
  const bloque = await rendreServeur(createElement(PageTarifs));
  expect(bloque).not.toContain("Les souscriptions sont ouvertes");
});

it("annonce le dernier jour inclus et le retour en lecture seule avant de rouvrir", async () => {
  const html = await rendreServeur(createElement(FormulaireReprisePremierBien, {
    orgId: "org-fictive", base: "/espace/org-fictive", fin: "2026-12-04",
  }));
  expect(html).toContain("jusqu’au 4 décembre 2026 inclus");
  expect(html).toContain("repassera en lecture seule");
});

it("offre un lien vers l’assistance quand une réouverture n’est plus possible", async () => {
  const html = await rendreServeur(createElement(FormulaireReprisePremierBien, {
    orgId: "org-fictive", base: "/espace/org-fictive", fin: null,
  }));
  expect(html).toContain('href="/assistance?retour=%2Fespace%2Forg-fictive%2Fabonnement#nouvelle"');
  expect(html).not.toContain("Rouvrir mon espace 7 jours");
});

it("compte le jour parisien de la réouverture et garde deux mois calendaires pour l’inscription", () => {
  expect(finReouverturePremierBien(new Date("2026-12-31T23:15:00Z"))).toBe("2027-01-07");
  expect(finEssaiInitial(new Date("2026-12-31T23:15:00Z"))).toBe("2027-03-01");
  expect(finEssaiInitial(new Date("2026-12-31T12:00:00Z"))).toBe("2027-02-28");
});
