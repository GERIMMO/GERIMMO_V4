/**
 * Mission Thira, phase 3 (06/12/2026) : les garde-fous des e-mails, vus depuis le point d'entrée unique `envoyerEmail`.
 *
 *  1. Un e-mail ne part qu'à une personne enregistrée : sans contexte métier admis (adresse saisie librement), il ne part
 *     jamais ; il est suspendu. Avec un contexte admis, la base refait la preuve du destinataire juste avant l'envoi
 *     (prouvé sur la vraie base : tests/finalisation-courriels-base.test.ts, « bloque un changement de destinataire »).
 *  2. Le plafond par espace et par jour est compté AVANT la conservation et le journal des e-mails : un message retenu n'y
 *     entre pas, n'est pas envoyé, est gardé chiffré, et le superviseur est alerté au premier dépassement du jour.
 *  3. Les e-mails de la plateforme (sans espace) ne sont jamais comptés ni retenus.
 *  4. Compteur illisible : aucun envoi, refus momentané (rien n'est perdu : l'appelant recommence).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const banc = vi.hoisted(() => ({ rpc: vi.fn(), alerter: vi.fn(), inserer: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => ({ rpc: banc.rpc, from: () => ({ insert: banc.inserer }) }) }));
vi.mock("@/lib/alerte-plafond-courriels", () => ({ alerterPlafondCourriels: banc.alerter }));

import { envoyerEmail } from "@/lib/email";
import { MESSAGE_PLAFOND, MESSAGE_PLAFOND_NON_GARDE, compteAuPlafond } from "@/lib/plafond-courriels";
import { dechiffrerCourriel, identiteCourriel } from "@/lib/reprise-courriels";

const ORG = "6b9f4c1e-3d2a-4f5b-8c7d-0e1f2a3b4c5d";
const QUITTANCE = "0d4c2a1b-5e6f-4a7b-9c8d-1e2f3a4b5c6d";
const reseau = vi.fn();
const appels = () => banc.rpc.mock.calls.map(([nom]) => nom as string);
const message = (extra: Record<string, unknown> = {}) => ({
  circuit: "test-plafond",
  to: "locataire@example.invalid",
  subject: "Votre quittance fictive",
  html: "<p>Sans réseau</p>",
  cleIdempotence: "quittance-fictive-1",
  organisation: { db: { rpc: banc.rpc } as never, id: ORG },
  contexteMetier: { type: "quittance" as const, id: QUITTANCE, montant: 550, est_quittance: true, automatique: true },
  ...extra,
});
function repondre(reponses: Record<string, unknown>) {
  banc.rpc.mockImplementation(async (nom: string) => (nom in reponses ? reponses[nom] : { data: null, error: { message: `inattendu : ${nom}` } }));
}

beforeEach(() => {
  banc.rpc.mockReset();
  banc.alerter.mockReset();
  banc.alerter.mockResolvedValue(1);
  vi.stubGlobal("fetch", reseau);
  reseau.mockReset();
  vi.stubEnv("RESEND_API_KEY", "cle-fictive");
  vi.stubEnv("COURRIELS_CHIFFREMENT_CLE", "ef".repeat(32));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("garde-fou 1 : seulement les personnes enregistrées", () => {
  it("une adresse saisie librement, sans contexte métier, ne part jamais : elle est suspendue, sans compteur ni envoi", async () => {
    repondre({ suspendre_courriel_pilote: { data: { etat: "en_attente" }, error: null } });
    const r = await envoyerEmail({ ...message(), contexteMetier: undefined, to: "nimporte-qui@example.invalid" });
    expect(r).toMatchObject({ interventionRequise: true });
    expect(appels()).toEqual(["suspendre_courriel_pilote"]);
    expect(reseau).not.toHaveBeenCalled();
  });

  it("un contexte admis passe par la preuve de la base : conservation avec le destinataire, puis vérification juste avant l'envoi", () => {
    const source = readFileSync("src/lib/email.ts", "utf8");
    expect(source).toMatch(/if\(params\.contexteMetier\)await exigerContexteCourriel\(db,reference\);/);
    expect(readFileSync("src/lib/reprise-courriels.ts", "utf8")).toContain("destinataire:empreinteCourriel(p.to.trim().toLowerCase())");
  });
});

describe("garde-fou 2 : le plafond par espace et par jour", () => {
  it("sous le plafond : compté puis conservé et envoyé normalement", async () => {
    repondre({
      reserver_envoi_courriel: { data: "ok", error: null },
      conserver_courriel: { data: true, error: null },
      attacher_contexte_courriel: { data: true, error: null },
      prendre_courriel: { data: { etat: "en_cours" }, error: null },
    });
    await envoyerEmail(message());
    expect(appels().slice(0, 3)).toEqual(["reserver_envoi_courriel", "conserver_courriel", "attacher_contexte_courriel"]);
    const id = identiteCourriel({ ...message(), organisationId: ORG }).id;
    expect(banc.rpc.mock.calls[0][1]).toEqual({ p_id: id, p_org: ORG });
  });

  it("au-delà : retenu chiffré, jamais conservé ni envoyé, superviseur alerté au premier dépassement du jour", async () => {
    repondre({ reserver_envoi_courriel: { data: "plafond", error: null }, garder_courriel_plafond: { data: true, error: null } });
    const r = await envoyerEmail(message());
    expect(r).toEqual({ erreur: MESSAGE_PLAFOND, recuperable: true, plafond: true });
    expect(appels()).toEqual(["reserver_envoi_courriel", "garder_courriel_plafond"]);
    expect(reseau).not.toHaveBeenCalled();
    const garde = banc.rpc.mock.calls[1][1] as { p_id: string; p_org: string; p_empreinte: string; p_charge: string };
    expect(garde.p_org).toBe(ORG);
    expect(garde.p_empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(garde.p_charge).not.toContain("locataire@example.invalid");
    expect(dechiffrerCourriel(garde.p_id, garde.p_charge)).toMatchObject({ to: "locataire@example.invalid", subject: "Votre quittance fictive", organisationId: ORG });
    expect(banc.alerter).toHaveBeenCalledTimes(1);
    expect(banc.alerter.mock.calls[0][1]).toBe(ORG);
    expect(MESSAGE_PLAFOND).toMatch(/gardé et partira automatiquement/);
    expect(MESSAGE_PLAFOND).toMatch(/Rien n’est perdu/);
  });

  it("déjà alerté aujourd'hui : pas de seconde alerte ; une alerte en panne n'empêche pas de garder le message", async () => {
    repondre({ reserver_envoi_courriel: { data: "plafond", error: null }, garder_courriel_plafond: { data: false, error: null } });
    await envoyerEmail(message());
    expect(banc.alerter).not.toHaveBeenCalled();
    repondre({ reserver_envoi_courriel: { data: "plafond", error: null }, garder_courriel_plafond: { data: true, error: null } });
    banc.alerter.mockRejectedValue(new Error("relais indisponible"));
    expect(await envoyerEmail(message())).toMatchObject({ plafond: true, erreur: MESSAGE_PLAFOND });
  });

  it("un message que l'appelant ne veut pas voir rejoué ailleurs est noté sans contenu, et la personne est invitée à le renvoyer", async () => {
    repondre({ reserver_envoi_courriel: { data: "plafond", error: null }, garder_courriel_plafond: { data: false, error: null } });
    const r = await envoyerEmail(message({ repriseAutonome: false }));
    expect(r).toEqual({ erreur: MESSAGE_PLAFOND_NON_GARDE, recuperable: true, plafond: true });
    expect(banc.rpc.mock.calls[1][1]).toMatchObject({ p_charge: null });
  });

  it("compteur ou file illisibles : aucun envoi, refus momentané", async () => {
    repondre({ reserver_envoi_courriel: { data: null, error: { message: "panne" } } });
    expect(await envoyerEmail(message())).toMatchObject({ recuperable: true, erreur: expect.stringContaining("ne peut pas être vérifié") });
    expect(appels()).toEqual(["reserver_envoi_courriel"]);
    repondre({ reserver_envoi_courriel: { data: "plafond", error: null }, garder_courriel_plafond: { data: null, error: { message: "panne" } } });
    expect(await envoyerEmail(message())).toEqual({ erreur: MESSAGE_PLAFOND_NON_GARDE, recuperable: true, plafond: true });
    expect(reseau).not.toHaveBeenCalled();
  });
});

describe("garde-fou 3 : les e-mails de la plateforme ne sont jamais retenus", () => {
  it("sans espace, le compteur n'est pas appelé", async () => {
    repondre({ suspendre_courriel_pilote: { data: { etat: "en_attente" }, error: null }, conserver_courriel: { data: true, error: null },
      attacher_contexte_courriel: { data: true, error: null }, prendre_courriel: { data: { etat: "en_cours" }, error: null } });
    await envoyerEmail({ ...message(), organisation: undefined, contexteMetier: { type: "acces", usage: "recovery", jeton_empreinte: "a".repeat(64) } as never });
    expect(appels()).not.toContain("reserver_envoi_courriel");
  });
});

describe("garde-fou 3 bis : les courriers de la plateforme à un espace ne sont jamais comptés", () => {
  it("connexion, alertes et courriers de l'abonnement passent hors plafond, même avec l'espace du client", () => {
    for (const type of ["acces", "alerte_direction", "decision_artisan", "fin_essai_choisi", "avertissement_inactivite", "reconduction",
      "confirmation_abonnement", "accuse_resiliation", "relance_abonnement", "resiliation_impaye", "retractation_abonnement"]) {
      expect(compteAuPlafond({ organisationId: ORG, contexteMetier: { type } as never }), type).toBe(false);
    }
    for (const type of ["quittance", "bail_signe", "notification", "avis_echeance", "relance_loyer", "relance_loyer_manuelle", "rappel_rendez_vous",
      "relance_invitation", "relance_report_rdv", "invitation_artisan", "confirmation_mobile_garant"]) {
      expect(compteAuPlafond({ organisationId: ORG, contexteMetier: { type } as never }), type).toBe(true);
    }
    expect(compteAuPlafond({ organisationId: undefined, contexteMetier: { type: "quittance" } as never })).toBe(false);
  });

  it("un lien de connexion avec l'espace du client part sans passer par le compteur", async () => {
    repondre({ conserver_courriel: { data: true, error: null }, attacher_contexte_courriel: { data: true, error: null },
      prendre_courriel: { data: { etat: "en_cours" }, error: null } });
    await envoyerEmail({ ...message(), contexteMetier: { type: "acces", id: "x", usage: "recovery", jeton_empreinte: "a".repeat(64) } as never });
    expect(appels()).not.toContain("reserver_envoi_courriel");
    expect(appels()).toContain("conserver_courriel");
  });
});

describe("la reprise des retenus est branchée sur la tâche de chaque minute", () => {
  it("la tâche fait repartir les retenus par le point d'entrée unique, avec le contrôle d'arrêt", () => {
    const route = readFileSync("src/app/api/cron/factures/route.ts", "utf8");
    expect(route).toContain("retenus=await reprendreCourrielsPlafond(db,p=>envoyerEmail({");
    expect(route).toContain("courriels_retenus_repris:retenus.traites");
  });
});
