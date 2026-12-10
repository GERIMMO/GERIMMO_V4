/**
 * La tâche de nuit qui aligne la facturation — ses verrous.
 *
 * Elle porte la clé `service_role`, celle qui voit toutes les organisations.
 * Comme la route des quittances, elle doit REFUSER de tourner dès qu'un réglage
 * manque plutôt que de basculer en mode ouvert — et refuser d'obéir à qui ne
 * présente pas le secret.
 *
 * Sans secret ni clé de service, 503 : elle ne peut rien consigner. Sans
 * Stripe, elle consigne d'abord (25/09) — c'est Santé qui dit la connexion
 * manquante, pas une tâche « jamais exécutée ».
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  consigner: vi.fn(),
  /**
   * Audit du 10/12 (CON-05) : `LANCEMENT_GRATUIT` est la constante `true`. Les cas d'avant décrivent la passe hors
   * lancement (`false`) ; ceux de la garde du lancement le remettent à `true`.
   */
  lancement: false,
  /** Une base et un Stripe fictifs pour les cas qui vont au bout de la passe ; `null` : les vrais modules. */
  db: null as null | { rpc: ReturnType<typeof vi.fn> },
  stripePret: false,
  // Chaque étape de la passe, pour voir lesquelles tournent.
  relances: vi.fn(), finsImpayees: vi.fn(), synchro: vi.fn(), crediter: vi.fn(), nonReconduction: vi.fn(),
  reconduction: vi.fn(), avisCapacite: vi.fn(), confirmations: vi.fn(), retractations: vi.fn(), evenements: vi.fn(),
  rapprochement: vi.fn(), inventaire: vi.fn(),
}));
vi.mock("@/lib/tache", async (importer) => ({
  ...(await importer<typeof import("@/lib/tache")>()),
  consignerTache: mocks.consigner,
}));
vi.mock("@/lib/lancement", async (importer) => ({
  ...(await importer<typeof import("@/lib/lancement")>()),
  get LANCEMENT_GRATUIT() { return mocks.lancement; },
}));
vi.mock("@/lib/supabase/service", async (importer) => {
  const vrai = await importer<typeof import("@/lib/supabase/service")>();
  return { ...vrai, clientDeService: () => mocks.db ?? vrai.clientDeService() };
});
vi.mock("@/lib/stripe", async (importer) => {
  const vrai = await importer<typeof import("@/lib/stripe")>();
  return {
    ...vrai,
    configurationStripe: () => mocks.stripePret ? { pret: true, config: { cle: "sk_test_x", secretWebhook: "whsec_x", prix: {} } } : vrai.configurationStripe(),
    clientStripe: () => ({}),
    synchroniserQuantite: mocks.synchro,
    crediterClientStripe: mocks.crediter,
  };
});
vi.mock("@/lib/relances-paiement", () => ({ envoyerRelancesDues: mocks.relances }));
vi.mock("@/lib/courriers-contrat-envoi", () => ({ reprendreFinsImpayees: mocks.finsImpayees, envoyerConfirmationsDues: mocks.confirmations }));
vi.mock("@/lib/retractation-execution", () => ({ reprendreRetractations: mocks.retractations }));
vi.mock("@/lib/avis-abonnement", () => ({ envoyerAvisReconduction: mocks.reconduction, envoyerAvisCapaciteDepassee: mocks.avisCapacite }));
vi.mock("@/lib/non-reconduction-conditions", () => ({ poserNonReconductionsConditions: mocks.nonReconduction }));
vi.mock("@/lib/stripe-file", () => ({ reprendreEvenementsStripe: mocks.evenements }));
vi.mock("@/lib/stripe-rapprochement", () => ({ rapprocherAbonnementsStripe: mocks.rapprochement }));
vi.mock("@/lib/stripe-inventaire", () => ({ inventorierSouscriptionsStripe: mocks.inventaire }));
import { traiterAbonnements as GET } from "../src/lib/missions-planifiees/abonnements";
import { bilanMission } from "../src/lib/missions";
import { resumerBilan } from "../src/lib/sante-service";

const SECRET = "secret-de-recette-suffisamment-long";

function appel(entete?: string): Request {
  return new Request("https://exemple.fr/api/cron/abonnements", {
    headers: entete ? { authorization: entete } : {},
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  mocks.lancement = false;
  mocks.db = null;
  mocks.stripePret = false;
});

describe("la tâche refuse plutôt que de s'ouvrir", () => {
  it("sans CRON_SECRET, elle ne tourne pas du tout", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const r = await GET(appel(`Bearer ${SECRET}`));
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ erreur: expect.stringContaining("CRON_SECRET") });
  });

  it("sans en-tête, ou avec le mauvais secret : 401", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await GET(appel())).status).toBe(401);
    expect((await GET(appel("Bearer autre-chose"))).status).toBe(401);
    // Un secret plus court n'est pas « presque bon » : la comparaison à temps
    // constant refuse d'abord sur la longueur, sans la révéler.
    expect((await GET(appel(`Bearer ${SECRET.slice(0, -1)}`))).status).toBe(401);
  });

  it("secret bon mais sans clé de service : 503, avec la variable nommée", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const r = await GET(appel(`Bearer ${SECRET}`));
    expect(r.status).toBe(503);
    expect((await r.json()).erreur).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(mocks.consigner).not.toHaveBeenCalled();
  });

  // Consigner AVANT de s'arrêter (25/09) : le 503 sans journal laissait la
  // tâche « aucune exécution » à vie dans Santé et « À vérifier » chaque nuit
  // dans Équipes. La connexion manquante est dite par la ligne de
  // configuration ; la passe dit seulement qu'elle n'a rien pu faire.
  it("Stripe non configuré : la passe est consignée « non configurée » et répond 200", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("STRIPE_PRIX_BIEN", "");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://recette.supabase.co");
    const r = await GET(appel(`Bearer ${SECRET}`));
    expect(r.status).toBe(200);
    const corps = await r.json();
    expect(corps).toMatchObject({ non_configuree: true, ignores: 0 });
    expect(corps.motif).toContain("STRIPE_SECRET_KEY");
    expect(mocks.consigner).toHaveBeenCalledWith(expect.anything(), "abonnements", expect.objectContaining({ non_configuree: true, motif: "stripe_absent" }));
  });
});

// ── Audit du 10/12 (CON-05) : la passe de nuit pendant le lancement gratuit ──────────────────────────────────────────
// Règle du dirigeant : « Pendant le lancement, aucun paiement ne doit pouvoir être déclenché (Stripe ou autre). » La passe
// ne regardait que `paiementsInterdits()`, faux en production commerciale. Elle saute maintenant chaque étape qui fait
// payer ou demande de l'argent, et garde celles qui ne font que rendre de l'argent, arrêter un prélèvement ou constater
// ce que Stripe a déjà fait.
describe("la passe pendant le lancement gratuit (audit du 10/12, CON-05)", () => {
  const LIGNE = { organization_id: "org-1", organisation: "Org", stripe_subscription_id: "sub_1", quantite_posee: 3, quantite_cible: 5 };
  const AVOIR = { avantage_id: "av-1", organization_id: "org-2", organisation: "Parrain", montant_cents: 990, stripe_customer_id: "cus_1" };

  function banc(lancement: boolean) {
    vi.stubEnv("CRON_SECRET", SECRET);
    mocks.lancement = lancement;
    mocks.stripePret = true;
    const rpc = vi.fn(async (nom: string) => {
      if (nom === "verifier_arret_supervision") return { data: true, error: null };
      if (nom === "abonnements_a_synchroniser") return { data: [LIGNE], error: null };
      if (nom === "avantages_parrainage_a_appliquer") return { data: [AVOIR], error: null };
      return { data: [], error: null };
    });
    mocks.db = { rpc };
    mocks.relances.mockResolvedValue({ envoyees: 1, sans_adresse: [], echecs: [] });
    mocks.finsImpayees.mockResolvedValue({ envoyees: 0, aVerifier: 0 });
    mocks.synchro.mockResolvedValue({ ok: true, quantite: 5, resiliee: false });
    mocks.crediter.mockResolvedValue({ ok: true, reference: "cbtxn_1" });
    mocks.nonReconduction.mockResolvedValue({ motif: null, examinees: 0, posees: 0, echecs: [] });
    mocks.reconduction.mockResolvedValue({ envoyes: 1, sans_adresse: [], echecs: [] });
    mocks.confirmations.mockResolvedValue({ envoyees: 0, echecs: [] });
    mocks.retractations.mockResolvedValue({ terminees: 1, echecs: [] });
    mocks.evenements.mockResolvedValue({ repris: 0, echecs: 0, attentes: 0 });
    mocks.rapprochement.mockResolvedValue({ controles: 0, ecarts: 0, echecs: 0, incomplet: false });
    mocks.inventaire.mockResolvedValue({ controles: 0, ecarts: 0, echecs: 0, incomplet: false });
    return rpc;
  }
  const passe = async () => {
    const r = await GET(appel(`Bearer ${SECRET}`));
    expect(r.status).toBe(200);
    return r.json();
  };

  it("aucune étape qui fait payer ou demande de l'argent : ni relance d'impayé, ni quantité, ni échéance, ni avis de reconduction", async () => {
    const rpc = banc(true);
    await passe();
    expect(mocks.relances).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalledWith("abonnements_a_synchroniser", expect.anything());
    expect(mocks.synchro).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalledWith("abonnements_echeance_a_preparer", expect.anything());
    expect(mocks.avisCapacite).not.toHaveBeenCalled();
    expect(mocks.reconduction).not.toHaveBeenCalled();
  });

  it("les étapes qui rendent de l'argent, arrêtent un prélèvement ou constatent ce que Stripe a fait tournent toujours", async () => {
    const rpc = banc(true);
    await passe();
    expect(mocks.retractations).toHaveBeenCalledTimes(1);
    expect(mocks.finsImpayees).toHaveBeenCalledTimes(1);
    expect(mocks.nonReconduction).toHaveBeenCalledTimes(1);
    expect(mocks.confirmations).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("avantages_parrainage_a_appliquer");
    expect(mocks.crediter).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ avantageId: "av-1", montantCents: 990 }));
    expect(mocks.evenements).toHaveBeenCalledTimes(1);
    expect(mocks.rapprochement).toHaveBeenCalledTimes(1);
    expect(mocks.inventaire).toHaveBeenCalledTimes(1);
  });

  it("le bilan dit la suspension pour le lancement, sans en faire un échec", async () => {
    banc(true);
    const corps = await passe();
    expect(corps).toMatchObject({ suspendue_lancement: true, examinees: 0, retractations: { terminees: 1 } });
    expect(mocks.consigner).toHaveBeenCalledWith(expect.anything(), "abonnements", expect.objectContaining({ suspendue_lancement: true, echecs: 0, retractations_terminees: 1 }));
    const passage = bilanMission(corps, 200);
    expect(passage.ok).toBe(true);
    expect(passage.bilan.suspendue_lancement).toBe(true);
    expect(resumerBilan(passage.bilan, "abonnements")).toContain("étapes payantes suspendues (lancement gratuit) : oui");
  });

  it("hors lancement, la passe fait toutes ses étapes, comme avant", async () => {
    const rpc = banc(false);
    const corps = await passe();
    expect(mocks.relances).toHaveBeenCalledTimes(1);
    expect(mocks.synchro).toHaveBeenCalledWith(expect.anything(), { subscription: "sub_1", quantite: 5 });
    expect(rpc).toHaveBeenCalledWith("abonnements_echeance_a_preparer", { p_jours: 3 });
    expect(mocks.reconduction).toHaveBeenCalledTimes(1);
    expect(mocks.retractations).toHaveBeenCalledTimes(1);
    expect(corps).not.toHaveProperty("suspendue_lancement");
    expect(mocks.consigner).toHaveBeenCalledWith(expect.anything(), "abonnements", expect.not.objectContaining({ suspendue_lancement: true }));
  });
});
