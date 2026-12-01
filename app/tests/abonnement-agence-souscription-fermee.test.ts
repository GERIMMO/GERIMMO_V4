/**
 * « Mon abonnement » d'une AGENCE quand la souscription est fermée — audit « concurrent hostile » du 01/12/2026, constat 2.
 *
 * Constat : l'écran montrait d'abord la pastille « À souscrire », puis « Souscrire à Gerimmo », un « Récapitulatif avant
 * paiement » avec « Total à payer … / mois », « Premier prélèvement à la validation du paiement » et « Paiement par carte
 * bancaire » ; la fermeture des souscriptions n'était dite qu'en bas du récapitulatif. Le particulier, lui, avait déjà sa
 * vue de consultation (« Tarifs à titre d’information »).
 *
 * Attendu : la fermeture d'abord, puis le montant présenté comme un tarif indicatif, sans bouton ni libellé qui laisse
 * croire qu'un paiement est possible. Témoin : souscription ouverte (banc Stripe de test), le vrai formulaire reste.
 * Rendu serveur (sans navigateur), lectures simulées.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const EDITEUR_COMPLET: Record<string, string | null> = {
  denomination: "Éditeur de test", forme: "SAS", typeVendeur: "personne_morale", capital: null, siege: "1 rue de l'Essai, 75000 Paris",
  rcs: "RCS Paris 000 000 000", siret: "00000000000000", tvaIntracommunautaire: null,
  directeurPublication: "Personne de test", email: "contact@example.com", telephone: "01 00 00 00 00",
  mediateurNom: "Médiateur de test", mediateurAdresse: "1 rue Exemple, Paris", mediateurSite: "https://example.test/mediateur",
};

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), stripePret: true }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => ({
    supabase: {
      rpc: mocks.rpc,
      from: (table: string) => {
        const q = {
          select: () => q, eq: () => q, not: () => q, order: () => q, limit: () => q,
          maybeSingle: async () => ({
            data: table === "versions_conditions" ? { identite_editeur: EDITEUR_COMPLET } : table === "acceptations_cgu" ? { id: "acceptation-1" } : null,
            error: null,
          }),
        };
        return q;
      },
    },
    user: { id: "compte-test" },
    organisation: { type: "agence", name: "Agence de test" },
    role: "admin_agence",
    estProprietaire: false,
  }),
}));
vi.mock("@/lib/stripe", () => ({
  configurationStripe: () => (mocks.stripePret ? { pret: true, config: { cle: "sk_test_x", secretWebhook: "whsec_x", prix: {} } } : { pret: false }),
  clientStripe: vi.fn(),
}));
vi.mock("@/lib/editeur-serveur", () => ({ lireEditeur: async () => ({ editeur: EDITEUR_COMPLET, indisponible: false }) }));
vi.mock("@/lib/reglage-souscription-serveur", () => ({ lireReglageSouscription: async () => ({ blocageIdentiteActif: true, venteSansMediateurLe: null, revision: 1, indisponible: false }) }));
vi.mock("@/app/actions/abonnement", () => ({ accepterConditionsGenerales: vi.fn(), demarrerAbonnement: vi.fn(), confirmerHausse: vi.fn(), demanderPeriodicite: vi.fn(), ouvrirPortailAbonnement: vi.fn(), resilierAbonnement: vi.fn() }));
import { PageAbonnement2026 } from "@/app/agence/[orgId]/abonnement/abonnement-2026";

/** Une agence du pilote : écriture ouverte, aucun abonnement, 12 lots sous mandat. */
const etatPilote = { statut: "active", ecriture_ouverte: true, essai_fin: null, jours_essai_restants: null, public_tarif: "agence", unites_a_couvrir: 12, unites_souscrites: null };
const paiementVide = { souscrit: false, paye: false, paiement_en_retard: false, annulation_demandee: false, formule: null, periodicite: "mensuel", unites_souscrites: null, montant_periode_cents: null, periode_fin: null, periodicite_suivante: null };
let etat: Record<string, unknown>;
const FERMETURE = "Les nouvelles souscriptions payantes sont fermées pendant le pilote gratuit.";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
  etat = { ...etatPilote };
  mocks.stripePret = true;
  // Hors du banc Stripe de test isolé (le mode « simulation » des tests), les ventes sont fermées : le pilote gratuit.
  vi.stubEnv("GERIMMO_MODE", "commercial");
  mocks.rpc.mockImplementation(async (nom: string) => ({ data: nom === "lire_mois_offerts" || nom === "fermeture_programmee_de" ? [] : [nom === "etat_abonnement" ? etat : paiementVide], error: null }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

const texteDe = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/[  ]/g, " ").replace(/\s+/g, " ").trim();
async function rendre() {
  return renderToStaticMarkup(await PageAbonnement2026({ params: Promise.resolve({ orgId: "org-agence" }), searchParams: Promise.resolve({}) } as never));
}

describe("Agence, souscription fermée (pilote gratuit) : la fermeture d'abord, un tarif indicatif ensuite", () => {
  it("rien ne laisse croire qu'un paiement est possible", async () => {
    const html = await rendre();
    const texte = texteDe(html);
    for (const faux of ["À souscrire", "Souscrire à Gerimmo", "Récapitulatif avant paiement", "Total à payer", "Premier prélèvement",
      "Paiement par carte bancaire", "Continuer vers le paiement sécurisé", "J'ai vérifié le montant"]) {
      expect(texte, faux).not.toContain(faux);
    }
    expect(html).not.toContain("<form");
    expect(html).not.toContain('name="montant_attendu_cents"');
  });

  it("la fermeture est dite en premier, avant l'état du compte et avant tout montant", async () => {
    const texte = texteDe(await rendre());
    const fermeture = texte.indexOf(FERMETURE);
    expect(fermeture).toBeGreaterThan(-1);
    expect(texte.indexOf("Souscription en ligne fermée")).toBeLessThan(fermeture);
    expect(fermeture).toBeLessThan(texte.indexOf("Aucun abonnement en cours"));
    expect(fermeture).toBeLessThan(texte.indexOf("€"));
    // Une seule fois : la fermeture n'est pas redite en bas du tarif.
    expect(texte.split(FERMETURE).length - 1).toBe(1);
    expect(texte).toContain("Souscription fermée"); // la pastille, à la place de « À souscrire »
  });

  it("le montant se lit comme un tarif indicatif, avec son détail et sans engagement", async () => {
    const html = await rendre();
    // La section est une région nommée « Tarif indicatif » (l'E2E e2e/abonnement.spec.ts la cherche par ce nom).
    expect(html).toMatch(/<section[^>]*aria-labelledby="choisir-abonnement"/);
    expect(html).toMatch(/<h2 id="choisir-abonnement">Tarif indicatif<\/h2>/);
    const texte = texteDe(html);
    expect(texte).toContain("Tarif indicatif");
    expect(texte).toContain("Montant indicatif pour 12 lots sous mandat");
    expect(texte).toContain("Ce tarif ne constitue pas une commande : aucun abonnement ni prélèvement ne démarre.");
    expect(texte).toContain("Contacter Gerimmo");
  });

  it("paiement en ligne pas encore ouvert (Stripe absent) : même présentation, motif dit en premier", async () => {
    mocks.stripePret = false;
    const texte = texteDe(await rendre());
    const motif = texte.indexOf("Le paiement en ligne n'est pas encore ouvert.");
    expect(motif).toBeGreaterThan(-1);
    expect(motif).toBeLessThan(texte.indexOf("Aucun abonnement en cours"));
    expect(texte).toContain("Tarif indicatif");
    expect(texte).not.toContain("Récapitulatif avant paiement");
    expect(texte).not.toContain("Total à payer");
  });

  it("essai en cours : pas de « Souscrire avant la fin ne raccourcit pas l'essai » quand on ne peut pas souscrire", async () => {
    etat = { ...etatPilote, statut: "essai", essai_fin: "2026-12-20" };
    const texte = texteDe(await rendre());
    expect(texte).toContain("Essai gratuit jusqu'au 20/12/2026");
    expect(texte).not.toContain("Souscrire avant la fin");
    expect(texte).not.toContain("À son terme, la saisie se suspend jusqu'à votre souscription");
  });
});

describe("Témoin : souscription ouverte (banc Stripe de test isolé)", () => {
  it("le vrai formulaire et son récapitulatif restent", async () => {
    vi.unstubAllEnvs(); // le mode « simulation » des tests, sans VERCEL_ENV : le banc isolé, ventes ouvertes
    const html = await rendre();
    const texte = texteDe(html);
    expect(texte).toContain("Souscrire à Gerimmo");
    expect(texte).toContain("Récapitulatif avant paiement");
    expect(texte).toContain("Continuer vers le paiement sécurisé");
    expect(html).toContain('name="montant_attendu_cents"');
    expect(texte).not.toContain(FERMETURE);
    expect(texte).not.toContain("Tarif indicatif");
  });
});
