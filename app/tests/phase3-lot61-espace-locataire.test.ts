/**
 * Phase 3, lot 61 — défauts d'écran de l'espace du LOCATAIRE (et de /compte vu par un locataire), relevés sur les
 * captures de la passe 1.
 *
 * Trois sujets majeurs :
 *  1. « Mes paiements » et la FAQ promettaient « quittance établie et disponible ici — rien à demander » alors qu'un
 *     document du même historique attend que l'émetteur complète ses informations obligatoires (E013, E130) ;
 *  2. « Mes demandes » rendait la « Discussion de l'intervention » après TOUTES les demandes, sans dire laquelle elle
 *     concernait : elle se lisait sous la mauvaise (E014, E131) ;
 *  3. /compte dit au locataire d'écrire à son gestionnaire pour les données de sa location ; /compte/donnees, où mène
 *     le bouton, ne le disait pas et n'avait ni bandeau ni déconnexion (E019, E140, E021, E143).
 * Et les défauts mineurs : textes (E015, E016, E017, E018, E020, E022, E132, E136, E142), titres (E023), initiales
 * (E137), ancienne adresse des règles (E138).
 *
 * Reprise du lot 61 (relecture de 4405265a, M1 à M5) : l'ancien locataire sur /compte/donnees, la promesse de quittance
 * chez un émetteur au profil incomplet AVANT tout document, « loyers échus », la cible tactile du lien de
 * confidentialité, et la discussion d'une demande déclarée par un autre occupant.
 *
 * Sans base : la session et les lectures sont des doublures ; aucun appel réel.
 */
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "11111111-1111-4111-8111-111111111111";
const banc = vi.hoisted(() => ({
  donnees: {} as Record<string, unknown>,
  disponibilites: {} as Record<string, string>,
  type: "agence" as "agence" | "proprietaire_direct",
  adhesions: [] as { role: string; organization_id: string }[],
  demandesDonnees: [] as Record<string, unknown>[],
  erreurDepart: false,
  // Reprise (M2) : ce que rend `attestation_emetteur_locataire`. `undefined` : l'émetteur complet du type courant ;
  // `null` : aucune ligne ; "erreur" : lecture en échec.
  emetteur: undefined as Record<string, unknown> | null | "erreur" | undefined,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/components/suivi-echeanciers-charges", () => ({ SuiviEcheanciersCharges: () => null }));
vi.mock("@/lib/marque-organisation-serveur", () => ({ chargerMarque: async () => null }));
// Reprise (M2) : seule la lecture des documents est doublée ; le contrôle de l'émetteur est le vrai.
vi.mock("@/lib/quittance-conforme", async (original) => ({
  ...(await original<typeof import("@/lib/quittance-conforme")>()),
  disponibilitesQuittances: async () => banc.disponibilites,
}));
// La discussion est un composant serveur asynchrone : une doublure qui dit quelle intervention et quelle demande
// (reprise, M5 : et si la demande est celle d'un autre occupant).
vi.mock("@/components/echanges-intervention", () => ({
  EchangesIntervention: ({ intervention, demande, demandeDUnAutre }: { intervention: string; demande?: string; demandeDUnAutre?: boolean }) =>
    createElement("section", { "data-discussion": intervention }, `Discussion ${intervention} | ${demande ?? "sans demande"}${demandeDUnAutre ? " | d'un autre" : ""}`),
}));
vi.mock("@/app/compte/formulaire-mot-de-passe", () => ({ FormulaireMotDePasse: () => null }));
vi.mock("@/app/compte/second-facteur", () => ({ SecondFacteur: () => null }));
vi.mock("@/app/compte/conditions-acceptees", () => ({ ConditionsAcceptees: () => null }));
vi.mock("@/app/compte/donnees/archive", () => ({ ArchiveComplete: () => null }));
vi.mock("@/app/compte/donnees/formulaire", () => ({ FormulaireDonnees: () => createElement("form", null, "Formulaire de demande") }));

/** L'émetteur au profil COMPLET de l'espace courant (agence ou propriétaire), tel que la base le rend au locataire. */
const emetteurComplet = () => ({
  type: banc.type, nom: "ESSAI espace", adresse: "12 rue des Essais", code_postal: "69003", ville: "Lyon",
  email: "espace@exemple.invalid", siret: null, bailleurs: [{ prenom: "Claire", nom: "Moreau" }],
});
// Une base minimale : les RPC rendent ce que le test a posé ; les tables, des listes.
function client() {
  const table = (nom: string) => {
    const lignes = nom === "memberships" ? banc.adhesions : nom === "retours_utilisateurs" ? banc.demandesDonnees : [];
    const resultat = { data: lignes, error: null, count: lignes.length };
    const q: Record<string, unknown> = {};
    for (const op of ["select", "eq", "is", "like", "in", "order", "limit", "range", "contains"]) q[op] = () => q;
    q.maybeSingle = async () => ({ data: null, error: null });
    q.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(resultat).then(ok, ko);
    return q;
  };
  return {
    auth: { getUser: async () => ({ data: { user: { id: "compte-1", email: "zoe@exemple.invalid", last_sign_in_at: null } } }) },
    from: table,
    rpc: (nom: string) => {
      const emetteur = banc.emetteur === undefined ? emetteurComplet() : banc.emetteur === "erreur" ? null : banc.emetteur;
      const erreur = (nom === "attestation_emetteur_locataire" && banc.emetteur === "erreur")
        || (nom === "mon_depart_individuel_locataire" && banc.erreurDepart);
      const resultat = {
        data: erreur ? null : nom === "attestation_emetteur_locataire" ? emetteur
          : banc.donnees[nom] ?? (nom === "mon_depart_individuel_locataire" ? false : []),
        error: erreur ? { message: "lecture en échec" } : null,
        count: ((banc.donnees[nom] as unknown[] | undefined) ?? []).length,
      };
      const q = { order: () => q, range: () => Promise.resolve(resultat), then: (ok: (r: typeof resultat) => unknown) => Promise.resolve(resultat).then(ok) };
      return q;
    },
  };
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client() }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspaceLocataire: async (orgId: string) => ({
    supabase: client(),
    user: { id: "compte-1" },
    organisation: { id: orgId, name: "ESSAI espace" },
    personne: { id: "personne-1", nom: "Martin", prenom: "Zoé" },
    adhesionActive: true,
  }),
}));

import PageLoyers from "@/app/locataire/[orgId]/loyers/page";
import PageAccueil from "@/app/locataire/[orgId]/page";
import PageAttestation from "@/app/attestation-loyer/[orgId]/page";
import PageFaq from "@/app/locataire/[orgId]/faq/page";
import PageDemandes from "@/app/locataire/[orgId]/demandes/page";
import PageReleves from "@/app/locataire/[orgId]/releves/page";
import PageCompte from "@/app/compte/page";
import PageDonnees from "@/app/compte/donnees/page";
import PageVeille from "@/app/veille/page";
import { IncidentsLocataire, type IncidentLocataire } from "@/app/locataire/[orgId]/incidents-locataire";
import { nomDemande } from "@/lib/incidents";
import { manquantsEmetteurQuittance } from "@/lib/quittance-conforme";
import { CONSERVATION_DOCUMENTS_LOCATAIRE } from "@/lib/locataire-textes";

const texteDe = (html: string) =>
  html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&nbsp;| /g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
/** Le code sans ses commentaires (ils citent l'ancien texte pour dire pourquoi il a changé). */
const sansCommentaires = (source: string) => source.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "");
const props = { params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve({}) } as never;
const rendre = async (page: (p: never) => Promise<unknown>) => renderToStaticMarkup((await page(props)) as never);
const bail = { bail_id: "bail", etat: "actif", type: "nu", date_debut: "2026-10-01", loyer_hc: 650, charges: 50, document_signe: null, lot_nom: "Lot 1" };
const novembre = { bail_id: bail.bail_id, periode: "2026-11-01", date_echeance: "2026-11-05", montant_du: 700, montant_couvert: 300, statut: "partiel", quittance_id: "q-nov" };

beforeEach(() => {
  banc.donnees = {};
  banc.disponibilites = {};
  banc.type = "agence";
  banc.adhesions = [{ role: "locataire", organization_id: ORG }];
  banc.demandesDonnees = [];
  banc.erreurDepart = false;
  banc.emetteur = undefined;
});

// ─── 1. La quittance promise (E013, E130) ────────────────────────────────────────────────────────────────────────────
describe("Mes paiements : la promesse de quittance suit l'état réel du document", () => {
  it("un document « en préparation » : la phrase dit ce qui manque et mène à l'interlocuteur, plus « rien à demander »", async () => {
    banc.donnees = { mon_echeancier_locataire: [novembre], mon_bail_locataire: [bail] };
    banc.disponibilites = { "q-nov": "en_preparation" };
    const html = await rendre(PageLoyers);
    const texte = texteDe(html);
    expect(texte).toContain("Document en préparation");
    expect(texte).toContain("Votre gestionnaire doit compléter les informations nécessaires avant que vous puissiez ouvrir le reçu.");
    expect(texte).toContain("Écrire à mon gestionnaire");
    expect(texte).not.toContain("rien à demander");
    expect(html).toContain(`href="/locataire/${ORG}/contact"`);
    expect(html).not.toContain('href="/quittance/q-nov"');
  });

  it("chez un propriétaire qui gère lui-même : « votre bailleur » (Q42), jamais « gestionnaire »", async () => {
    banc.type = "proprietaire_direct";
    banc.donnees = { mon_echeancier_locataire: [novembre], mon_bail_locataire: [bail] };
    banc.disponibilites = { "q-nov": "en_preparation" };
    const texte = texteDe(await rendre(PageLoyers));
    expect(texte).toContain("Votre bailleur doit compléter les informations nécessaires avant que vous puissiez ouvrir le reçu.");
    expect(texte).toContain("Écrire à mon bailleur");
  });

  it("témoin : le reçu disponible est directement accessible", async () => {
    banc.donnees = { mon_echeancier_locataire: [novembre], mon_bail_locataire: [bail] };
    banc.disponibilites = { "q-nov": "disponible" };
    const texte = texteDe(await rendre(PageLoyers));
    expect(texte).toContain("Ouvrir mon reçu");
    expect(texte).not.toContain("doit compléter les informations");
  });

  // ── Reprise (M2) : le NOUVEAU locataire, sans aucun reçu, chez un émetteur au profil incomplet.
  const attendu = { periode: "2026-11-01", montant_du: 700, montant_couvert: 0, statut: "attendu", quittance_id: null };
  for (const cas of [{ type: "agence" as const, qui: "gestionnaire" }, { type: "proprietaire_direct" as const, qui: "bailleur" }]) {
    it(`aucun document, émetteur (${cas.type}) sans adresse : la phrase bascule déjà, plus « rien à demander »`, async () => {
      banc.type = cas.type;
      banc.emetteur = { ...emetteurComplet(), adresse: null, code_postal: null, ville: null };
      banc.donnees = { mon_echeancier_locataire: [attendu], mon_bail_locataire: [bail] };
      const html = await rendre(PageLoyers);
      const texte = texteDe(html);
      // Avant la reprise : aucun document dans l'historique, donc « rien à demander ».
      expect(texte).not.toContain("Document en préparation");
      expect(html).toContain('data-phrase-quittance="en-preparation"');
      expect(texte).toContain(`Votre ${cas.qui} doit compléter les informations du document pour que la quittance soit disponible après paiement intégral.`);
      expect(texte).not.toContain("rien à demander");
    });
  }
  it("aucun document, propriétaire qui gère lui-même sans bailleur nommé : la phrase bascule aussi", async () => {
    banc.type = "proprietaire_direct";
    banc.emetteur = { ...emetteurComplet(), bailleurs: [] };
    banc.donnees = { mon_echeancier_locataire: [attendu], mon_bail_locataire: [bail] };
    expect(await rendre(PageLoyers)).toContain('data-phrase-quittance="en-preparation"');
  });
  it("témoin : aucun document, émetteur complet (agence puis propriétaire) : la quittance suit le paiement intégral", async () => {
    for (const type of ["agence", "proprietaire_direct"] as const) {
      banc.type = type;
      banc.donnees = { mon_echeancier_locataire: [attendu], mon_bail_locataire: [bail] };
      const html = await rendre(PageLoyers);
      expect(html).toContain('data-phrase-quittance="disponible"');
      const situation = html.match(/<div[^>]*data-phrase-quittance="disponible"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? "";
      expect(texteDe(situation)).toContain("Votre quittance apparaît dans l’historique après paiement intégral.");
      expect(html).toMatch(/href="#historique-loyers"[^>]*>Voir l’historique des paiements/);
    }
  });
  for (const illisible of [null, "erreur"] as const) {
    it(`émetteur illisible (${illisible ?? "aucune ligne"}) : l’écran invite à vérifier l’historique`, async () => {
      banc.emetteur = illisible;
      banc.donnees = { mon_echeancier_locataire: [attendu], mon_bail_locataire: [bail] };
      const html = await rendre(PageLoyers);
      expect(html).toContain('data-phrase-quittance="en-principe"');
      expect(texteDe(html)).toContain("Après paiement intégral, vérifiez si votre quittance apparaît dans l’historique.");
    });
  }
  it("le contrôle de l'émetteur est la barrière de la vraie quittance : rien ne manque à un émetteur complet, et chaque champ obligatoire vide est relevé", () => {
    const agence = { type: "agence", nom: "ESSAI Agence", adresse: "12 rue des Essais", code_postal: "69003", ville: "Lyon", email: "a@exemple.invalid", siret: null, bailleurs: [{ nom: "Moreau", prenom: "Claire" }] };
    const parc = { ...agence, type: "proprietaire_direct", nom: "Parc de Claire Moreau" };
    expect(manquantsEmetteurQuittance(agence)).toEqual([]);
    expect(manquantsEmetteurQuittance(parc)).toEqual([]);
    expect(manquantsEmetteurQuittance({ ...agence, adresse: null }).length).toBeGreaterThan(0);
    expect(manquantsEmetteurQuittance({ ...agence, ville: "" }).length).toBeGreaterThan(0);
    expect(manquantsEmetteurQuittance({ ...agence, email: null }).length).toBeGreaterThan(0);
    expect(manquantsEmetteurQuittance({ ...agence, bailleurs: [] }).length).toBeGreaterThan(0);
    // Chez un propriétaire qui gère lui-même, c'est le bailleur qui émet : sans bailleur, pas d'émetteur.
    expect(manquantsEmetteurQuittance({ ...parc, bailleurs: [] }).length).toBeGreaterThan(0);
    expect(manquantsEmetteurQuittance({}).length).toBeGreaterThan(0);
  });

  it("la FAQ ne promet plus « Rien à demander » sans réserve", async () => {
    const texte = texteDe(await rendre(PageFaq));
    expect(texte).not.toContain("Mes documents. Rien à demander.");
    expect(texte).toContain(
      "En principe, rien à demander. Si le document reste marqué « en préparation », votre gestionnaire doit encore compléter des informations obligatoires : vous pouvez le lui demander depuis Mon gestionnaire.",
    );
  });
});

// ─── E016, E134, E136 : l'historique et la dette ─────────────────────────────────────────────────────────────────────
describe("Mes paiements : historique et dette", () => {
  it("affiche la durée de conservation et conseille de garder un PDF sans ouvrir d’aide", async () => {
    banc.donnees = { mon_echeancier_locataire: [novembre], mon_bail_locataire: [bail] };
    const html = await rendre(PageLoyers);
    expect(texteDe(html)).toContain(CONSERVATION_DOCUMENTS_LOCATAIRE);
  });

  const carteSituation = (html: string) => html.match(/<section[^>]*aria-labelledby="situation-loyers"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";

  it("sépare le reste, le total de l’échéance et les paiements, puis ouvre le véritable reçu", async () => {
    banc.donnees = { mon_echeancier_locataire: [{ ...novembre, date_echeance: "2025-11-05", loyer_hc: 600, charges: 100 }], mon_bail_locataire: [bail] };
    banc.disponibilites = { "q-nov": "disponible" };
    const situation = carteSituation(await rendre(PageLoyers));
    expect(texteDe(situation)).toMatch(/Reste à payer.*Échu le 5 novembre 2025.*400,00 €.*Loyer et charges700,00 €.*Paiements enregistrés300,00 €/);
    expect(texteDe(situation)).toContain("dont 600,00 € de loyer et 100,00 € de provision de charges");
    expect(texteDe(situation)).not.toContain("prorata");
    expect(situation).toMatch(/href="\/quittance\/q-nov"[^>]*>Ouvrir mon reçu/);
    expect(situation).toContain('href="#historique-loyers"');
  });

  it("affiche le forfait du terme proratisé et la date du premier jour du mois", async () => {
    banc.donnees = {
      mon_echeancier_locataire: [{ ...novembre, periode: "2026-12-01", date_echeance: "2026-12-01", montant_du: 350, montant_couvert: 150, loyer_hc: 300, charges: 50, prorata: true }],
      mon_bail_locataire: [{ ...bail, charges_mode: "forfait" }],
    };
    const situation = carteSituation(await rendre(PageLoyers));
    expect(situation).toContain('<time dateTime="2026-12-01">1ᵉʳ décembre 2026</time>');
    expect(texteDe(situation)).toContain("dont 300,00 € de loyer et 50,00 € de forfait de charges (au prorata des jours occupés)");
  });

  it.each([
    [1, "novembre 2026 sera soldé"],
    // Audit du 10/12 (ECR-06) : la phrase nomme les mois restant dus, et non « 1 autre mois ».
    [2, "septembre et novembre 2026 seront soldés"],
    [3, "les 3 mois restant dus, de septembre à novembre 2026, seront soldés"],
  ])("accorde le message d’attestation quand %i mois restent à régler", async (nombre, finDePhrase) => {
    const autresMois = ["2026-09-01", "2026-10-01"].slice(0, nombre - 1).map(periode => ({ ...novembre, periode }));
    banc.donnees = { mon_echeancier_locataire: [...autresMois, novembre], mon_bail_locataire: [bail] };
    const html = await rendre(PageLoyers);
    expect(html).not.toContain(`href="/attestation-loyer/${ORG}"`);
    expect(texteDe(html)).toContain(`Disponible dès que ${finDePhrase}.`);
  });

  it("élide « de » devant un mois à voyelle : « d’août », jamais « de août » (attestation et détail du plus ancien mois)", async () => {
    const aout = { ...novembre, periode: "2026-08-01", date_echeance: "2025-08-05" };
    const septembre = { ...novembre, periode: "2026-09-01", date_echeance: "2025-09-05" };
    banc.donnees = { mon_echeancier_locataire: [aout, septembre, { ...novembre, date_echeance: "2025-11-05" }], mon_bail_locataire: [bail] };
    const texte = texteDe(await rendre(PageLoyers));
    expect(texte).toContain("Disponible dès que les 3 mois restant dus, d’août à novembre 2026, seront soldés.");
    expect(texte).toContain("Détail d’août 2026, le mois le plus ancien");
    expect(texte).not.toMatch(/de août/);
  });

  it("une lecture du départ en échec laisse visible le loyer du bail en cours sans ouvrir la demande de plan", async () => {
    banc.erreurDepart = true;
    banc.donnees = { mon_echeancier_locataire: [{ ...novembre, date_echeance: "2025-11-05" }], mon_bail_locataire: [bail] };
    const html = await rendre(PageLoyers);
    const situation = texteDe(carteSituation(html));
    expect(situation).toMatch(/Reste à payer.*Échu le 5 novembre 2025.*400,00 €/);
    expect(situation).not.toContain("Impossible d’afficher");
    expect(texteDe(html)).toContain("Impossible d’afficher le statut de votre départ");
    expect(texteDe(html)).not.toContain("Demander un plan de paiement");
  });

  it("le bail soldé reste visible si le départ est illisible, avec l’attestation protégée", async () => {
    banc.erreurDepart = true;
    banc.donnees = {
      mon_echeancier_locataire: [{ ...novembre, statut: "paye", montant_couvert: novembre.montant_du }],
      mon_bail_locataire: [bail],
    };
    const html = await rendre(PageLoyers);
    expect(texteDe(carteSituation(html))).toContain("Tous vos loyers sont à jour");
    expect(texteDe(carteSituation(html))).not.toContain("Rien à régler pour l’instant");
    expect(html).not.toContain(`href="/attestation-loyer/${ORG}"`);
  });

  it("une lecture du départ en échec sans bail en cours est signalée dans la carte", async () => {
    banc.erreurDepart = true;
    expect(texteDe(carteSituation(await rendre(PageLoyers)))).toContain("Impossible d’afficher la situation de votre bail");
  });

  it("le bail commence avant le premier mois de l'historique : l'écran le dit", async () => {
    banc.donnees = { mon_echeancier_locataire: [novembre], mon_bail_locataire: [bail] };
    const texte = texteDe(await rendre(PageLoyers));
    expect(texte).toContain(
      "Cet historique commence en novembre 2026 : les mois antérieurs de votre bail (depuis le 01/10/2026) n’y figurent pas. Pour un mois plus ancien, écrivez à votre gestionnaire.",
    );
  });
  it("témoin : l'historique commence le mois du bail, aucune mention", async () => {
    banc.donnees = { mon_echeancier_locataire: [novembre], mon_bail_locataire: [{ ...bail, date_debut: "2026-11-15" }] };
    expect(texteDe(await rendre(PageLoyers))).not.toContain("Cet historique commence");
  });
  it("une seule échéance arrivée à date s’affiche sans total distinct", async () => {
    banc.donnees = { mon_echeancier_locataire: [{ ...novembre, date_echeance: "2025-11-05" }], mon_bail_locataire: [bail] };
    const texte = texteDe(await rendre(PageLoyers));
    expect(texte).not.toContain("Des loyers restent dus");
    expect(texte).toMatch(/Reste à payer.*Échu le 5 novembre 2025.*400,00 €/);
    expect(texte).not.toContain("Total à régler à ce jour");
  });
  it("reprise (M3) : un terme PAS ENCORE ÉCHU payé en partie n'est plus dit « échu »", async () => {
    // « partiel » se dit en base dès qu'un versement entame le terme, que son échéance soit passée ou non.
    banc.donnees = { mon_echeancier_locataire: [{ ...novembre, date_echeance: "2999-11-28", loyer_hc: 650, charges: 50 }], mon_bail_locataire: [{ ...bail, jour_echeance: 28 }] };
    const texte = texteDe(await rendre(PageLoyers));
    expect(texte).not.toMatch(/Échu le|loyers échus|Reste à payer/);
    expect(texte).toMatch(/Prochain loyer.*À régler le 28 novembre 2999.*400,00 €/);
    expect(texte).toContain("Paiements enregistrés300,00 €");
    expect(texte).not.toContain("Demander un plan de paiement");
  });
});

describe("Paiements après un départ individuel", () => {
  const septembre = { ...novembre, bail_id: "bail-quitte", periode: "2026-09-01", date_echeance: "2026-09-05", montant_du: 640, montant_couvert: 0, quittance_id: null };
  const moisPaye = { ...novembre, montant_couvert: 700, statut: "paye" };

  it("une période de solidarité à vérifier interdit l’attestation et l’état à jour", async () => {
    banc.donnees = { mon_echeancier_locataire: [{ ...septembre, statut: "solidarite_a_verifier" }, moisPaye], mon_bail_locataire: [bail] };
    const paiements = await rendre(PageLoyers);
    expect(texteDe(paiements)).toMatch(/640,00 € à vérifier/);
    expect(texteDe(paiements)).not.toContain("Tous vos loyers sont à jour");
    expect(paiements).not.toContain(`href="/attestation-loyer/${ORG}"`);
    const attestation = texteDe(await rendre(PageAttestation));
    expect(attestation).toContain("Attestation indisponible");
    expect(attestation).toContain("solidarité");
    expect(attestation).not.toContain("est à jour du paiement");
  });

  it("une période entièrement postérieure à la solidarité laisse attester le seul bail occupé qui est soldé", async () => {
    const aoutPaye = { ...septembre, periode: "2026-08-01", statut: "paye", montant_couvert: 640 };
    banc.donnees = { mon_echeancier_locataire: [aoutPaye, { ...septembre, statut: "hors_engagement" }, moisPaye], mon_bail_locataire: [bail] };
    const paiements = await rendre(PageLoyers);
    expect(paiements).toContain(`href="/attestation-loyer/${ORG}"`);
    const attestation = texteDe(await rendre(PageAttestation));
    expect(attestation).toContain("est à jour du paiement");
    expect(attestation).toContain("1 mois");
    expect(attestation).not.toContain("août");
  });

  it("montre la dette historique sans proposer de plan ni afficher les montants du plan de l’ancien bail", async () => {
    // Le plan du bail quitté comme colocataire n'est pas rendu par la base (20261130150000, tests/plan-apurement-base.test.ts) :
    // l'écran affiche les plans que la base rend.
    banc.donnees = {
      mon_depart_individuel_locataire: true,
      mon_echeancier_locataire: [{ ...septembre, statut: "impaye" }],
      mon_plan_apurement: [],
    };
    const texte = texteDe(await rendre(PageLoyers));
    expect(texte).toContain("640,00 €");
    expect(texte).not.toContain("2 560,00 €");
    expect(texte).not.toContain("Mon plan de paiement");
    expect(texte).not.toContain("Demander un plan de paiement");
  });

  it("la demande de plan ne porte que sur le reste réellement échu du bail occupé", async () => {
    banc.donnees = {
      mon_bail_locataire: [bail],
      mon_echeancier_locataire: [
        { ...septembre, date_echeance: "2025-09-05", statut: "impaye" },
        { ...novembre, date_echeance: "2025-11-05", montant_du: 500, montant_couvert: 0, statut: "impaye" },
        { ...novembre, date_echeance: "2999-12-05", montant_du: 640, montant_couvert: 300, statut: "partiel" },
      ],
    };
    const texte = texteDe(await rendre(PageLoyers));
    // Audit du 10/12 (ECR-06) : le total dû à ce jour est le titre et le montant en gros, puis chaque échéance.
    expect(texte).toMatch(/Total à régler à ce jour \(2 échéances\)1\s*140,00 €septembre 2026 · Échu le 5 septembre 2025640,00 €novembre 2026 · Échu le 5 novembre 2025500,00 €Détail de septembre 2026, le mois le plus ancien/);
    expect(texte).toMatch(/Il reste 500,00 € à régler/);
    expect(texte).not.toMatch(/Il reste 1\s*480,00 € à régler/);
    banc.donnees.mon_echeancier_locataire = [{ ...septembre, statut: "impaye" }, moisPaye];
    expect(texteDe(await rendre(PageLoyers))).not.toContain("Demander un plan de paiement");
  });

  // T20 (septième relecture de la PR #378) : fin de solidarité au 30/09, septembre reste dû — une dette née PENDANT
  // l'engagement, sur le bail quitté. Elle refuse l'attestation, même si le bail occupé est soldé.
  it("un impayé né pendant l’engagement sur le bail quitté refuse l’attestation", async () => {
    const octobre = { ...septembre, periode: "2026-10-01", date_echeance: "2026-10-05", statut: "hors_engagement" };
    banc.donnees = { mon_echeancier_locataire: [{ ...septembre, statut: "impaye" }, octobre, moisPaye], mon_bail_locataire: [bail] };
    const attestation = texteDe(await rendre(PageAttestation));
    expect(attestation).toContain("Attestation indisponible");
    expect(attestation).toContain("1 loyer reste dû sur votre échéancier.");
    expect(attestation).not.toContain("est à jour du paiement");
    expect(await rendre(PageLoyers)).not.toContain(`href="/attestation-loyer/${ORG}"`);
  });
});

// Réserve 1 de la septième relecture de la PR #378 : la base rend les plans de tous les baux de la personne, sauf celui
// d'un bail quitté comme colocataire (20261130150000). L'écran les affiche tous, le bail occupé gardant la demande.
describe("Mes paiements : le plan de paiement d’un autre bail reste affiché à son titulaire", () => {
  const tranche = (rang: number, statut: string) => ({ rang, echeance: `2026-1${rang}-05`, montant: 320, statut, constatee_le: null, en_retard: false });
  const planDe = (bailId: string, etat: string, tranches: unknown[], dette: number) => ({
    bail_id: bailId, plan_id: `plan-${bailId}`, etat, dette_initiale: dette, dette_restante: dette, acompte: 0, mensualite: dette / tranches.length,
    nombre_tranches: tranches.length, premiere_echeance: "2026-11-05", date_arrete: "2026-10-15", date_acceptation: null, conditions: null,
    document_id: null, document_signe_id: null, tranches, demande_en_cours: false,
  });
  const moisPaye = { ...novembre, montant_couvert: 700, statut: "paye" };
  // Bail A terminé le 30/09 : août et septembre impayés (1 280 €) sous un plan, une tranche en retard ; bail B (occupé) soldé.
  const planA = planDe("bail-a", "en_defaut", [tranche(1, "manquee"), tranche(2, "a_venir"), tranche(3, "a_venir"), tranche(4, "a_venir")], 1280);

  it("titulaire seul : le plan du bail terminé, ses tranches et la tranche en retard sont affichés", async () => {
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [moisPaye], mon_plan_apurement: [planA] };
    const html = await rendre(PageLoyers);
    const texte = texteDe(html);
    expect(texte).toContain("Mon plan de paiement");
    expect(texte).toContain("Une tranche est en retard");
    expect(texte).toContain("Dette arrêtée au 15/10/2026 : 1 280,00 €");
    expect(texte).toMatch(/Tranche en retard : 320,00 € le 05\/11\/2026\./);
    expect(texte).not.toContain("Demander un plan de paiement");
    expect(html).toContain('id="plan-apurement-plan-bail-a"');
  });

  it("deux plans (deux baux) : les deux sont affichés, chacun dans sa carte, sans identifiant en double", async () => {
    const planB = planDe(bail.bail_id, "propose", [tranche(1, "a_venir"), tranche(2, "a_venir")], 500);
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [moisPaye], mon_plan_apurement: [planA, planB] };
    const html = await rendre(PageLoyers);
    expect(html.match(/Mon plan de paiement/g)).toHaveLength(2);
    expect(texteDe(html)).toContain("Dette arrêtée au 15/10/2026 : 1 280,00 €");
    expect(texteDe(html)).toContain("Dette arrêtée au 15/10/2026 : 500,00 €");
    expect(html.match(/id="plan-apurement"/g)).toHaveLength(1);
    expect(html.match(/id="plan-apurement-plan-bail-a"/g)).toHaveLength(1);
  });

  it("témoin : un plan terminé (soldé) d’un autre bail ne prend pas de carte", async () => {
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [moisPaye], mon_plan_apurement: [{ ...planA, etat: "solde" }] };
    expect(texteDe(await rendre(PageLoyers))).not.toContain("Mon plan de paiement");
  });
});

// T10, T16 à T18 (septième relecture de la PR #378) : un terme « à vérifier » (période à cheval sur la fin de solidarité)
// n'est jamais présenté comme réglé — ni « À jour », ni « Rien à régler » sur l'accueil.
describe("Accueil : un terme à vérifier n'est pas dit « à jour »", () => {
  const aVerifier = { bail_id: "bail-quitte", periode: "2026-09-01", date_echeance: "2026-09-05", montant_du: 640, montant_couvert: 0, statut: "solidarite_a_verifier", quittance_id: null };
  const decembre = { bail_id: bail.bail_id, periode: "2026-12-01", date_echeance: "2999-12-05", montant_du: 500, montant_couvert: 0, statut: "attendu", quittance_id: null };
  const moisPaye = { ...novembre, montant_couvert: 700, statut: "paye" };

  it("prochain loyer à échoir et terme à vérifier : le montant à vérifier, sans « À jour »", async () => {
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [aVerifier, decembre] };
    const texte = texteDe(await rendre(PageAccueil));
    expect(texte).toContain("500,00 €");
    expect(texte).toContain("640,00 € à vérifier pour les périodes à cheval sur la fin de solidarité.");
    expect(texte).not.toContain("À jour");
  });

  // Audit du 10/12 (ECR-06) : deux mois en retard → la tâche de l'accueil donne le total, comme la tuile voisine.
  it("deux échéances en retard : la tâche cite le total dû, pas seulement le reste du plus ancien mois", async () => {
    const octobre = { ...novembre, periode: "2026-10-01", date_echeance: "2026-10-05", montant_du: 700, montant_couvert: 0, statut: "impaye", quittance_id: null };
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [octobre, novembre] };
    const texte = texteDe(await rendre(PageAccueil));
    expect(texte).toContain("2 échéances de loyer à régler");
    expect(texte).toMatch(/1\s100,00 € à régler au total par virement à votre gestionnaire, en commençant par octobre 2026\./);
    expect(texte).not.toContain("Loyer d’octobre 2026 à régler");
  });

  it("témoin : sans terme à vérifier, le prochain loyer est dit « À jour »", async () => {
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [decembre] };
    expect(texteDe(await rendre(PageAccueil))).toContain("✓ À jour");
  });

  it("aucun loyer à suivre et un terme à vérifier : jamais « Rien à régler pour l’instant » (bail en cours, puis départ)", async () => {
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [aVerifier, moisPaye] };
    const enCours = texteDe(await rendre(PageAccueil));
    expect(enCours).toContain("640,00 € à vérifier");
    expect(enCours).not.toContain("Rien à régler pour l'instant");
    banc.donnees = { mon_depart_individuel_locataire: true, mon_echeancier_locataire: [aVerifier] };
    const apresDepart = texteDe(await rendre(PageAccueil));
    expect(apresDepart).toContain("Vous avez quitté ce logement");
    expect(apresDepart).toContain("640,00 € à vérifier");
    expect(apresDepart).not.toContain("Rien à régler pour l'instant");
  });

  it("témoin : sans terme à vérifier, l'accueil dit « Rien à régler pour l'instant »", async () => {
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [moisPaye] };
    expect(texteDe(await rendre(PageAccueil))).toContain("Rien à régler pour l’instant");
    banc.donnees = { mon_depart_individuel_locataire: true, mon_echeancier_locataire: [] };
    expect(texteDe(await rendre(PageAccueil))).toContain("Rien à régler pour l’instant");
  });
});

// ─── 2. La discussion de l'intervention (E014, E131) ─────────────────────────────────────────────────────────────────
describe("Mes demandes : la discussion suit SA demande et la nomme", () => {
  const incident = (id: string, description: string): IncidentLocataire => ({
    id, numero: `INC-${id}`, categorie: "plomberie_fuite", piece: "Cuisine", description, urgence: "normale", etat: "en_cours",
    imputation: "proprietaire", imputation_justification: null, imputation_contestee_le: null, clos_le: null,
    declare_le: "2026-11-20T10:00:00Z", nb_photos: 0, est_declarant: true,
  });
  const suivi = (incident_id: string, etape: string, intervention_id: string | null) => ({
    incident_id, etape, intervention_id, artisan: intervention_id ? "ESSAI Plomberie" : null, nb_artisans_consultes: 1, nb_devis_recus: 1,
    rdv_debut: null, rdv_fin: null, terminee_le: null, creneaux_a_choisir: 0, mes_creneaux_en_attente: 0, creneaux_refuses: 0,
    arbitrage: false, travaux_realises: null, nouvelle_intervention_necessaire: false, photos_apres: [], deja_notee: false,
  });

  it("le nom d'une demande : sa catégorie puis les premiers mots du locataire", () => {
    const titre = nomDemande({ categorie: "plomberie_fuite" });
    expect(nomDemande({ categorie: "plomberie_fuite", description: "Fuite sous l'évier\nDepuis hier" })).toBe(`${titre} — Fuite sous l'évier`);
    expect(nomDemande({ categorie: "plomberie_fuite", description: "x".repeat(200) })).toBe(`${titre} — ${"x".repeat(77)}…`);
    expect(nomDemande({ categorie: "plomberie_fuite", description: "  " })).toBe(titre);
  });

  it("deux demandes, une seule intervention : la discussion est rendue sous la PREMIÈRE, avant la seconde, et la nomme", async () => {
    // L'ordre de la capture : la demande avec artisan d'abord, la demande « devis encore ouverte » ensuite.
    banc.donnees = {
      mes_incidents_locataire: [incident("a", "Fuite sous l’évier"), incident("b", "Demande de devis encore ouverte")],
      mon_suivi_intervention: [suivi("a", "artisan_retenu", "mission-a"), suivi("b", "recherche_artisan", null)],
      mon_bail_locataire: [bail],
    };
    const html = await rendre(PageDemandes);
    const carteA = html.indexOf('id="demande-a"'), carteB = html.indexOf('id="demande-b"'), discussion = html.indexOf('data-discussion="mission-a"');
    expect(carteA).toBeGreaterThan(-1);
    expect(discussion).toBeGreaterThan(carteA);
    // Avant le correctif : la discussion venait APRÈS la carte de la demande « b » (elle se lisait comme la sienne).
    expect(discussion).toBeLessThan(carteB);
    expect(html.match(/data-discussion=/g)).toHaveLength(1);
    expect(texteDe(html)).toContain(`Discussion mission-a | ${nomDemande({ categorie: "plomberie_fuite", description: "Fuite sous l’évier" })}`);
    // La carte et sa discussion sont dans un même bloc.
    expect(html).toMatch(/<div class="space-y-1.5" data-demande-et-discussion="a">/);
  });

  it("chaque demande a sa discussion quand les deux ont une intervention", async () => {
    banc.donnees = {
      mes_incidents_locataire: [incident("a", "Fuite sous l’évier"), incident("b", "Chasse d'eau")],
      mon_suivi_intervention: [suivi("a", "artisan_retenu", "mission-a"), suivi("b", "artisan_retenu", "mission-b")],
      mon_bail_locataire: [bail],
    };
    const html = await rendre(PageDemandes);
    const ordre = ['id="demande-a"', 'data-discussion="mission-a"', 'id="demande-b"', 'data-discussion="mission-b"'].map((m) => html.indexOf(m));
    expect(ordre.every((p) => p > -1)).toBe(true);
    expect([...ordre].sort((x, y) => x - y)).toEqual(ordre);
    expect(texteDe(html)).toContain("Discussion mission-b | " + nomDemande({ categorie: "plomberie_fuite", description: "Chasse d'eau" }));
  });

  it("reprise (M5) : la demande d'un colocataire n'est pas dite « votre demande » à celui qui ne l'a pas déclarée", async () => {
    banc.donnees = {
      mes_incidents_locataire: [incident("a", "La mienne"), { ...incident("b", "Celle de mon colocataire"), est_declarant: false }],
      mon_suivi_intervention: [suivi("a", "artisan_retenu", "mission-a"), suivi("b", "artisan_retenu", "mission-b")],
      mon_bail_locataire: [bail],
    };
    const texte = texteDe(await rendre(PageDemandes));
    expect(texte).toContain("Discussion mission-b | " + nomDemande({ categorie: "plomberie_fuite", description: "Celle de mon colocataire" }) + " | d'un autre");
    // Témoin : sa propre demande reste « votre demande ».
    expect(texte).toMatch(/Discussion mission-a \| [^|]*La mienne(?! \| d'un autre)/);
  });

  it("la liste pose la discussion reçue juste sous la carte de sa demande (composant seul)", () => {
    const html = renderToStaticMarkup(createElement(IncidentsLocataire, {
      orgId: ORG, incidents: [incident("a", "Un"), incident("b", "Deux")], interlocuteur: "gestionnaire",
      discussions: { b: createElement("p", { "data-essai": "b" }, "discussion de b") },
    }));
    expect(html.indexOf('data-essai="b"')).toBeGreaterThan(html.indexOf('id="demande-b"'));
    expect(html).not.toContain('data-demande-et-discussion="a"');
  });

  it("le vrai composant de discussion affiche la demande concernée et la porte dans son nom accessible", () => {
    const source = readFileSync("src/components/echanges-intervention.tsx", "utf8");
    // Reprise (M5) : « votre demande » pour le déclarant, « la demande » pour un autre occupant du bail.
    expect(source).toContain("{demande&&<p data-demande-concernee className=\"text-sm\">Pour {demandeDUnAutre?\"la\":\"votre\"} demande : <strong className=\"font-medium\">{demande}</strong></p>}");
    expect(source).toContain("aria-label={demande?`Discussion de l’intervention — ${demande}`:\"Discussion de l’intervention\"}");
  });
});

// ─── 3. Les données personnelles : /compte et /compte/donnees disent la même chose (E019, E140…) ─────────────────────
describe("/compte/donnees : même renvoi, même bandeau que /compte", () => {
  const donnees = async (recherche: Record<string, string> = {}) =>
    renderToStaticMarkup((await PageDonnees({ searchParams: Promise.resolve(recherche) })) as never);
  for (const cas of [
    { type: "agence" as const, phrase: "Pour tout ce qui concerne votre location, écrivez à votre gestionnaire depuis Mon gestionnaire : c’est lui qui y répond, sous un mois." },
    { type: "proprietaire_direct" as const, phrase: "Pour tout ce qui concerne votre location, écrivez à votre bailleur depuis Mon bailleur : c’est lui qui y répond, sous un mois." },
  ]) {
    it(`locataire (${cas.type}) : la phrase de /compte est reprise mot pour mot, AVANT le formulaire, avec le lien`, async () => {
      banc.type = cas.type;
      const compte = texteDe(renderToStaticMarkup((await PageCompte()) as never));
      const html = await donnees();
      const texte = texteDe(html);
      expect(compte).toContain(cas.phrase);
      expect(texte).toContain(cas.phrase);
      expect(texte.indexOf(cas.phrase)).toBeLessThan(texte.indexOf("Formulaire de demande"));
      expect(html).toContain(`href="/locataire/${ORG}/contact"`);
      expect(texte).toContain("Le formulaire ci-dessous ne lui est pas transmis");
      expect(texte).toContain("Faire une demande sur mon compte");
    });
  }

  it("locataire de plusieurs espaces : la tournure de /compte, sans choisir un interlocuteur", async () => {
    banc.adhesions = [{ role: "locataire", organization_id: ORG }, { role: "locataire", organization_id: "22222222-2222-4222-8222-222222222222" }];
    const texte = texteDe(await donnees());
    expect(texte).toContain("Pour les données d’une location, adressez-vous à son bailleur ou à son gestionnaire, depuis la messagerie de l’espace concerné.");
  });

  // Reprise (M1). Ce test affirmait qu'un compte sans adhésion ACTIVE de locataire ne recevait aucun renvoi : c'est
  // aussi le cas de l'ANCIEN locataire (bail terminé, adhésion inactive), à qui /compte dit pourtant de s'adresser à son
  // bailleur ou à son gestionnaire. Il lit désormais la tournure générique de /compte, avant le formulaire.
  for (const cas of [
    { nom: "ancien locataire (aucune adhésion active)", adhesions: [] },
    { nom: "compte de propriétaire", adhesions: [{ role: "proprietaire_direct", organization_id: ORG }] },
  ]) {
    it(`${cas.nom} : la tournure générique de /compte, avant le formulaire, sans lien vers un espace`, async () => {
      banc.adhesions = cas.adhesions;
      const generique = "Pour les données d’une location, adressez-vous à son bailleur ou à son gestionnaire";
      expect(texteDe(renderToStaticMarkup((await PageCompte()) as never))).toContain(generique);
      const html = await donnees();
      const texte = texteDe(html);
      expect(html).toContain('data-renvoi-location="generique"');
      expect(texte).toContain(`Les données d’une location${generique}.`);
      expect(texte.indexOf(generique)).toBeLessThan(texte.indexOf("Formulaire de demande"));
      expect(texte).toContain("Le formulaire ci-dessous ne lui est pas transmis");
      expect(texte).toContain("Faire une demande sur mon compte");
      expect(html).not.toContain("/contact");
      expect(html.match(/<h1/g)).toHaveLength(1);
    });
  }
  it("témoin : un artisan (qui n'a ni bailleur ni gestionnaire) ne reçoit pas le renvoi et garde « Faire une demande »", async () => {
    banc.adhesions = [];
    banc.donnees = { mon_artisan: [{ id: "artisan-1" }] };
    const html = await donnees();
    expect(html).not.toContain("data-renvoi-location");
    expect(texteDe(html)).toContain("Faire une demande");
    expect(texteDe(html)).not.toContain("Faire une demande sur mon compte");
  });

  it("le bandeau de /compte : retour à « Mon espace » et « Se déconnecter » (E021, E143)", async () => {
    const html = await donnees();
    expect(html).toContain('class="bandeau-appli"');
    expect(html).toMatch(new RegExp(`<a[^>]*href="/locataire/${ORG}"[^>]*>← Mon espace</a>`));
    expect(texteDe(html)).toContain("Se déconnecter");
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("la liste dit de quelles demandes il s'agit, et qu'il n'y en a aucune (E020, E142)", async () => {
    const texte = texteDe(await donnees());
    expect(texte).toContain("Mes demandes sur mes données");
    expect(texte).toContain("Vous n’avez fait aucune demande sur vos données.");
    expect(texte).not.toContain("Aucune demande sur cette page.");
    // Sur une page suivante vide, la formule d'origine reste juste.
    expect(texteDe(await donnees({ page: "2" }))).toContain("Aucune demande sur cette page.");
  });

  it("le titre d'une demande est un h3 sous le h2 de la liste (E023)", async () => {
    banc.demandesDonnees = [{ id: "abcdef12-0000-4000-8000-000000000000", titre: "Recevoir une copie de mes données", description: "Ma demande", etat: "nouveau", reponse: null, cree_le: "2026-11-20T10:00:00Z" }];
    const html = await donnees();
    expect(html).toMatch(/<h3 class="titre-carte" data-titre-demande-donnees="true">[^<]*Recevoir une copie de mes données<\/h3>/);
    expect(html).not.toMatch(/<h2[^>]*>[^<]*Recevoir une copie de mes données<\/h2>/);
  });

  it("le lien vers la confidentialité porte le même nom et le même dessin sur les deux écrans (E022, E144, E139)", async () => {
    // Reprise (M4) : la hauteur tactile (44 px au doigt) que le passage de `.lien-discret` à `.lien-texte` avait retirée.
    const lien = /<a class="lien-texte inline-flex min-h-6 items-center text-sm pointer-coarse:min-h-11" href="\/confidentialite">Lire la politique de confidentialité<\/a>/;
    expect(await donnees()).toMatch(lien);
    expect(renderToStaticMarkup((await PageCompte()) as never)).toMatch(lien);
    expect(await donnees()).not.toContain("règles de confidentialité");
  });

  it("l'adresse de connexion ne se coupe plus au milieu d'un mot (E135)", async () => {
    const html = renderToStaticMarkup((await PageCompte()) as never);
    expect(html).not.toContain("break-all");
    // Audit visuel du 15/12 (lot E) : l'adresse se coupe d'abord après « @ », puis devant les points du domaine.
    expect(html).toContain('<dd class="font-medium [overflow-wrap:anywhere]">zoe@<wbr/>exemple<wbr/>.invalid</dd>');
  });
});

// ─── Les autres textes ───────────────────────────────────────────────────────────────────────────────────────────────
describe("textes de l'espace", () => {
  it("attestation refusée : « sera disponible », pas « redeviendra » (E015, E136)", async () => {
    const source = sansCommentaires(readFileSync("src/app/attestation-loyer/[orgId]/page.tsx", "utf8"));
    expect(source).not.toContain("redeviendra");
    expect(source.replace(/\s+/g, " ")).toContain("L’attestation sera disponible dès que votre compte sera soldé.");
  });

  it("Mes relevés : la consigne ne s'affiche que s'il y a un relevé à transmettre, et ne promet plus de préremplissage (E017, E133)", async () => {
    const vide = texteDe(await rendre(PageReleves));
    expect(vide).toContain("Aucun relevé à transmettre pour le moment");
    expect(vide).not.toContain("Renseignez l’index");
    expect(vide).not.toContain("Recopiez l’index affiché sur le compteur. Vous pouvez joindre");
    banc.donnees = { mes_releves_consommation: [{ demande_id: "d1", peut_repondre: true, echeance: "2026-12-01", libelle: "Eau froide", unite: "m3", lot_nom: "Lot 1", numero: null, emplacement: null, index_precedent: 10, date_precedente: "2026-06-01", index_releve: null, date_releve: null, statut: "ouverte" }] };
    const avec = texteDe(await rendre(PageReleves));
    expect(avec).toContain("Recopiez l’index affiché sur le compteur. Vous pouvez joindre une photo du compteur (facultatif).");
    expect(avec).not.toContain("peut vous aider à le préremplir");
  });

  it("Signaler un problème : l'encart ne promet plus « immédiatement… Aucune surprise à la sortie » (E132)", () => {
    const source = sansCommentaires(readFileSync("src/app/locataire/[orgId]/incident/formulaire-incident-locataire.tsx", "utf8"));
    expect(source).not.toContain("Aucune surprise à la sortie");
    expect(source).not.toContain("nous vous indiquons immédiatement");
    expect(source.replace(/\s+/g, " ")).toContain("Ce repère est indicatif : la décision revient à votre {interlocuteur}, après examen de votre demande.");
  });

  it("le titre du reçu ne met plus de majuscule au mois (E018)", () => {
    const source = readFileSync("src/app/quittance/[quittanceId]/page.tsx", "utf8");
    expect(source).not.toContain('className="capitalize"');
    expect(source).toContain("const titre = `${nature} — ${mois}`;");
  });

  it("les initiales de l'avatar suivent le nom affiché : nom puis prénom (E137)", () => {
    const source = readFileSync("src/app/locataire/[orgId]/layout.tsx", "utf8");
    expect(source).toContain('`${(personne.nom?.[0] ?? "").toUpperCase()}${(personne.prenom?.[0] ?? "").toUpperCase()}`');
    expect(source).not.toContain('`${(personne.prenom?.[0] ?? "").toUpperCase()}${(personne.nom?.[0] ?? "").toUpperCase()}`');
  });
});

// ─── E138 : l'ancienne adresse des règles ────────────────────────────────────────────────────────────────────────────
describe("/veille?public=locataire renvoie dans l'espace du locataire", () => {
  const veille = async (recherche: Record<string, string>) => {
    try {
      await PageVeille({ searchParams: Promise.resolve(recherche) });
      return null;
    } catch (e) {
      return (e as { url?: string }).url ?? null;
    }
  };
  it("un seul espace de locataire : ses règles, avec son menu", async () => {
    expect(await veille({ public: "locataire" })).toBe(`/locataire/${ORG}/regles`);
  });
  it("le paramètre « retour » désigne l'espace", async () => {
    banc.adhesions = [];
    expect(await veille({ public: "locataire", retour: `/locataire/${ORG}` })).toBe(`/locataire/${ORG}/regles`);
  });
  it("témoins : un compte d'agence, ou un autre public, restent sur la page", async () => {
    banc.adhesions = [{ role: "admin_agence", organization_id: ORG }];
    expect(await veille({ public: "locataire" })).toBeNull();
    banc.adhesions = [{ role: "locataire", organization_id: ORG }];
    expect(await veille({ public: "bailleur" })).toBeNull();
  });
});

// ─── Audit visuel du 15/12/2026 (L2, L3, L8, L11) ───────────────────────────────────────────────────────────────────
describe("Audit visuel du 15/12/2026 : un même état, un même mot, d'un écran à l'autre", () => {
  const octobrePartiel = { ...novembre, periode: "2025-10-01", date_echeance: "2025-10-05", quittance_id: null };
  const novembreImpaye = { ...novembre, periode: "2025-11-01", date_echeance: "2025-11-05", montant_couvert: 0, statut: "impaye", quittance_id: null };
  /** La couleur de la pastille qui porte ce texte, quel que soit l'ordre des classes. */
  const couleurDe = (html: string, texte: string) => new RegExp(`class="[^"]*loc-tag (\\w+)[^"]*">${texte}<`).exec(html)?.[1];

  it("L2 : un mois payé en partie se dit « Paiement partiel », en ambre, à l'accueil comme dans « Mes paiements »", async () => {
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [octobrePartiel, novembreImpaye] };
    const accueil = await rendre(PageAccueil);
    const paiements = await rendre(PageLoyers);
    expect(couleurDe(accueil, "Paiement partiel")).toBe("ambre");
    expect(couleurDe(paiements, "Paiement partiel")).toBe("ambre");
    expect(texteDe(accueil)).not.toContain("Partiellement réglé");
    // Un seul verbe, celui de « Mes paiements » (« Total à régler à ce jour ») : plus « à régulariser ».
    expect(texteDe(accueil)).toContain("2 échéances à régler");
    expect(texteDe(accueil)).not.toContain("à régulariser");
    expect(texteDe(paiements)).toContain("Total à régler à ce jour (2 échéances)");
    // Témoin : l'impayé garde le rouge.
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [novembreImpaye] };
    expect(couleurDe(await rendre(PageAccueil), "En retard — régularisez vite")).toBe("rouge");
  });

  it("L3 : la carte « Mes documents » dit ce qu'elle compte, avec le mot de la page Documents", async () => {
    const piece = (type: string, id: string) => ({ document_id: id, type, titre: null, depose_le: "2026-10-01", expire_le: null, verifie_le: null });
    banc.donnees = { mon_bail_locataire: [bail], mes_pieces_locataire: [piece("bail", "d1")] };
    expect(texteDe(await rendre(PageAccueil))).toMatch(/Mes documents\s*1\s*document disponible : votre bail/);
    // Une pièce comptée sans être nommée : « dont », jamais une liste qui se donnerait pour complète.
    banc.donnees = { mon_bail_locataire: [bail], mes_pieces_locataire: [piece("bail", "d1"), piece("edl", "d2")] };
    expect(texteDe(await rendre(PageAccueil))).toMatch(/Mes documents\s*2\s*documents disponibles, dont votre bail/);
  });

  it("L11 : « dû » au singulier, « dus » au pluriel", async () => {
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [{ ...novembreImpaye, periode: "2025-10-01", date_echeance: "2025-10-05" }, novembreImpaye] };
    const pluriel = texteDe(await rendre(PageAttestation));
    expect(pluriel).toContain("2 loyers restent dus sur votre échéancier.");
    expect(pluriel).not.toContain("dûs");
    banc.donnees = { mon_bail_locataire: [bail], mon_echeancier_locataire: [novembreImpaye] };
    expect(texteDe(await rendre(PageAttestation))).toContain("1 loyer reste dû sur votre échéancier.");
  });

  it("L8 : la description n'est plus marquée obligatoire ; « ni photo ni texte » reste refusé avant l'envoi", () => {
    const source = sansCommentaires(readFileSync("src/app/locataire/[orgId]/incident/formulaire-incident-locataire.tsx", "utf8"));
    const champ = /<textarea\s+id="description"[\s\S]*?\/>/.exec(source)?.[0] ?? "";
    expect(champ).toContain("ref={champDescription}");
    // La pastille rouge suit `:required:invalid` (composants.css) : le champ n'est plus `required`.
    expect(champ).not.toMatch(/\brequired\b/);
    expect(source).toContain('photos.length === 0 && !saisie.description.trim() ? "Ajoutez au moins une photo, ou décrivez le problème en une phrase." : ""');
    expect(readFileSync("src/app/actions/incidents.ts", "utf8")).toContain("Ajoutez au moins une photo, ou décrivez le problème en une phrase.");
  });
});
