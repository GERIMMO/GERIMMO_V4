/**
 * Audit du 10/12 (CON-08) — la tâche de chaque minute laisse enfin une trace.
 *
 * Constat : `/api/cron/factures` (vercel.json « * * * * * ») traite les factures de fourniture et reprend les e-mails
 * en attente. Ses échecs partiels (notifications, suivi, reprises, retenus, finalisations) et son interruption n'étaient
 * consignés nulle part, et Santé ne la suivait pas : elle pouvait tomber en silence.
 *
 * Désormais elle consigne `tache_factures` : un échec dès la première passe ratée, puis un rappel par quart d'heure tant
 * qu'il dure ; une réussite une fois par heure (minute 0 UTC) et dès la première passe réussie après un échec. Un arrêt
 * d'urgence n'est pas un échec : rien n'est consigné. Ici, chaque étape est remplacée ; aucune base, aucun envoi.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArretSupervision } from "@/lib/controle-effets";
import { dernieresTaches } from "@/lib/tache";
import { etatTaches } from "@/lib/sante-service";

const m = vi.hoisted(() => ({
  consigner: vi.fn(),
  controle: vi.fn(),
  notifications: vi.fn(),
  suivi: vi.fn(),
  reprises: vi.fn(),
  retenus: vi.fn(),
  finalisations: vi.fn(),
  file: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/lib/tache", async (importer) => ({ ...(await importer<typeof import("@/lib/tache")>()), consignerTache: m.consigner }));
vi.mock("@/lib/controle-effets", async (importer) => ({ ...(await importer<typeof import("@/lib/controle-effets")>()), verifierAvantEffet: m.controle }));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => ({ rpc: m.rpc }) }));
vi.mock("@/lib/notifications-transactionnelles", () => ({ reprendreNotificationsCapturees: m.notifications }));
vi.mock("@/lib/rapprochement-courriels", () => ({ verifierCourrielsAcceptes: m.suivi }));
vi.mock("@/lib/reprise-courriels", () => ({ reprendreCourriels: m.reprises }));
vi.mock("@/lib/plafond-courriels", () => ({ reprendreCourrielsPlafond: m.retenus }));
vi.mock("@/lib/finalisation-courriels", () => ({ reprendreFinalisationsCourriels: m.finalisations, exigerContexteCourriel: vi.fn() }));
vi.mock("@/lib/automatisation-factures", () => ({ traiterFileFactures: m.file }));
vi.mock("@/lib/courriel-contact-durable", () => ({ transporterContact: vi.fn() }));
vi.mock("@/lib/email", () => ({ envoyerEmail: vi.fn(), envoyerEmailTransport: vi.fn() }));

const SECRET = "secret-de-recette-suffisamment-long";
const BILAN_FILE = { traitees: 2, terminees: 1, a_verifier: 1, reprises: 0 };

/** Une route neuve (la série d'échecs est retenue par le serveur), à l'heure UTC donnée. */
async function route() {
  vi.resetModules();
  return (await import("../src/app/api/cron/factures/route")).GET;
}
async function passer(GET: (r: Request) => Promise<Response>, heure: string) {
  vi.setSystemTime(new Date(`2026-12-10T${heure}:20.000Z`));
  return GET(new Request("https://exemple.fr/api/cron/factures", { headers: { authorization: `Bearer ${SECRET}` } }));
}
const consignes = () => m.consigner.mock.calls.map(([, tache, bilan]) => ({ tache, bilan: bilan as Record<string, unknown> }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("GERIMMO_TRANSITION_LOTS", "");
  m.controle.mockResolvedValue(undefined);
  m.notifications.mockResolvedValue({ traitees: 0, erreurs: 0 });
  m.suivi.mockResolvedValue(undefined);
  m.reprises.mockResolvedValue({ traites: 0 });
  m.retenus.mockResolvedValue({ traites: 0 });
  m.finalisations.mockResolvedValue(undefined);
  m.file.mockResolvedValue(BILAN_FILE);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("CON-08 — la tâche des factures consigne ses passages, sans noyer le journal", () => {
  it("une passe réussie ne consigne rien, sauf le battement de l'heure (minute 0 UTC), que Santé lit « à l'heure »", async () => {
    const GET = await route();
    expect((await passer(GET, "10:07")).status).toBe(200);
    expect(m.consigner).not.toHaveBeenCalled();
    expect((await passer(GET, "11:00")).status).toBe(200);
    expect(consignes()).toEqual([{ tache: "factures", bilan: { traitees: 2, a_verifier: 1, echecs: 0, notifications_en_echec: 0 } }]);
    // La ligne consignée est celle que Santé attend : la tâche des factures est « ok ».
    const ligne = { evenement: "tache_factures", details: consignes()[0].bilan, created_at: new Date().toISOString() };
    const factures = etatTaches(dernieresTaches([ligne]), new Date()).find((t) => t.nom === "factures");
    expect(factures).toMatchObject({ etat: "ok", periodicite: "continue" });
  });

  it("un échec partiel est consigné dès la première passe, rappelé au quart d'heure, et la réussite qui suit l'est aussi", async () => {
    const GET = await route();
    m.suivi.mockRejectedValue(new Error("Resend indisponible : clé re_secrète"));
    m.notifications.mockResolvedValue({ traitees: 3, erreurs: 1 });
    await passer(GET, "10:07");
    expect(consignes()).toEqual([{ tache: "factures", bilan: {
      traitees: 2, a_verifier: 1, echecs: 2, notifications_en_echec: 1, etapes_indisponibles: ["suivi_courriels"],
    } }]);
    // Aucun texte d'erreur ne passe au journal.
    expect(JSON.stringify(consignes())).not.toContain("re_secrète");
    await passer(GET, "10:08");
    await passer(GET, "10:14");
    expect(m.consigner).toHaveBeenCalledTimes(1);
    await passer(GET, "10:15");
    expect(m.consigner).toHaveBeenCalledTimes(2);
    // Rétablie : la première réussite est consignée tout de suite, les suivantes attendent l'heure.
    m.suivi.mockResolvedValue(undefined);
    m.notifications.mockResolvedValue({ traitees: 0, erreurs: 0 });
    await passer(GET, "10:16");
    expect(consignes().at(-1)?.bilan).toMatchObject({ echecs: 0 });
    await passer(GET, "10:17");
    expect(m.consigner).toHaveBeenCalledTimes(3);
  });

  it.each([
    ["la reprise des e-mails", () => m.reprises.mockRejectedValue(new Error("x")), "reprises_courriels"],
    ["la reprise des retenus", () => m.retenus.mockRejectedValue(new Error("x")), "courriels_retenus"],
    ["la reprise des finalisations", () => m.finalisations.mockRejectedValue(new Error("x")), "finalisations"],
  ])("%s indisponible : un échec partiel nommé", async (_libelle, panne, etape) => {
    const GET = await route();
    panne();
    expect((await passer(GET, "10:07")).status).toBe(200);
    expect(consignes()[0].bilan).toMatchObject({ echecs: 1, etapes_indisponibles: [etape] });
  });

  it("une passe interrompue est consignée en échec, avec un texte fixe", async () => {
    const GET = await route();
    m.file.mockRejectedValue(new Error("Fin de traitement non confirmée ; reprise sécurisée nécessaire."));
    const r = await passer(GET, "10:07");
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ erreur: "Traitement suspendu. Aucun encaissement automatique." });
    expect(consignes()).toEqual([{ tache: "factures", bilan: { erreur: "Traitement des factures et des e-mails interrompu", echecs: 1 } }]);
    const ligne = { evenement: "tache_factures", details: consignes()[0].bilan, created_at: new Date().toISOString() };
    expect(etatTaches(dernieresTaches([ligne]), new Date()).find((t) => t.nom === "factures")?.etat).toBe("echec");
  });

  it("un arrêt d'urgence n'est pas un échec : rien n'est consigné ; un contrôle d'arrêt indisponible, si", async () => {
    const GET = await route();
    m.controle.mockRejectedValue(new ArretSupervision());
    expect((await passer(GET, "10:07")).status).toBe(503);
    expect((await passer(GET, "10:15")).status).toBe(503);
    expect(m.consigner).not.toHaveBeenCalled();
    m.controle.mockRejectedValue(new ArretSupervision("Le contrôle des arrêts est indisponible.", "indisponible"));
    await passer(GET, "10:16");
    expect(consignes()).toEqual([{ tache: "factures", bilan: { erreur: "Contrôle des arrêts indisponible", echecs: 1 } }]);
  });
});
