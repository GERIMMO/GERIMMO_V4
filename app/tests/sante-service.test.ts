/**
 * La santé du service (préparation du lancement, 20/09).
 *
 * La tâche des abonnements n'avait jamais tourné en production, et rien ne
 * le disait : elle répond 503 avant tout journal quand Stripe manque. Ces
 * tests gardent la lecture des variables (présence, jamais valeur) et la
 * lecture des passes (à l'heure, en retard, jamais, en échec).
 */
import { describe, expect, it } from "vitest";
import {
  adoptionAutomatique,
  chargerEtatTaches,
  chargerSante,
  domaineDeLAdresse,
  etatConfiguration,
  etatTaches,
  pointsBloquants,
  verificationCreditIA,
  resumerBilan,
  TACHES,
} from "../src/lib/sante-service";
import { dernieresTaches } from "../src/lib/tache";

// Le régime de TVA de l'éditeur vit dans le code (lib/editeur.ts), pas dans
// l'environnement : les tests le posent explicitement.
const REGIME = { nature: "franchise" } as const;

const COMPLET = {
  STRIPE_SECRET_KEY: "sk_live_xxx",
  STRIPE_WEBHOOK_SECRET: "whsec_xxx",
  STRIPE_PRIX_BIEN: "price_1",
  STRIPE_PRIX_LOT_AGENCE: "price_2",
  RESEND_API_KEY: "re_xxx",
  RESEND_EXPEDITEUR: "Thira <no-reply@gerimmo.app>",
  ZOHO_SIGN_CLIENT_ID: "test",
  ZOHO_SIGN_CLIENT_SECRET: "test",
  ZOHO_SIGN_REFRESH_TOKEN: "test",
  ZOHO_SIGN_ENV: "production",
  ZOHO_SIGN_WEBHOOK_SECRET: "test",
  ZOHO_SIGN_CAUTIONNEMENT_FERME: "1",
  CRON_SECRET: "un-secret",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  OPENAI_API_KEY: "sk-xxx",
  NEXT_PUBLIC_SITE_URL: "https://gerimmo.app",
};

describe("les variables de production", () => {
  it("un environnement complet ne manque de rien", () => {
    const v = etatConfiguration(COMPLET, REGIME);
    expect(v.every((x) => x.etat === "ok")).toBe(true);
    // Le domaine se dit ; la valeur, jamais.
    expect(v.find((x) => x.cle === "RESEND_EXPEDITEUR")!.detail).toContain("gerimmo.app");
    expect(JSON.stringify(v)).not.toContain("sk_live_xxx");
    expect(JSON.stringify(v)).not.toContain("un-secret");
  });

  it("nomme chaque variable absente, et rien d'autre", () => {
    const v = etatConfiguration({}, null);
    const manque = v.filter((x) => x.etat === "manque").map((x) => x.cle);
    expect(manque).toEqual([
      "STRIPE_SECRET_KEY",
      "STRIPE_WEBHOOK_SECRET",
      "REGIME_TVA",
      "RESEND_API_KEY",
      "CRON_SECRET",
      "SUPABASE_SERVICE_ROLE_KEY",
      "OPENAI_API_KEY",
      "NEXT_PUBLIC_SITE_URL",
    ]);
    // L'expéditeur absent n'est pas un manque : le repli est l'adresse cible.
    expect(v.find((x) => x.cle === "RESEND_EXPEDITEUR")!.etat).toBe("attention");
  });

  it("la signature électronique désactivée ne déclenche ni envoi ni alerte", () => {
    const v = etatConfiguration({ ...COMPLET, ZOHO_SIGN_ENV: "sandbox" }, REGIME);
    expect(v.find((x) => x.cle === "ZOHO_SIGN_CLIENT_ID")).toMatchObject({
      etat: "ok",
      detail: expect.stringContaining("envoi désactivé"),
    });
    // Son webhook n'est pas réclamé tant qu'elle est éteinte.
    expect(v.find((x) => x.cle === "ZOHO_SIGN_WEBHOOK_SECRET")).toBeUndefined();
    // Activée, la ligne redevient celle de l'environnement réel, webhook compris.
    const active = etatConfiguration({ ...COMPLET, ZOHO_SIGN_BAIL_ACTIF: "true" }, REGIME);
    expect(active.find((x) => x.cle === "ZOHO_SIGN_CLIENT_ID")!.detail).toContain("envoi réel activé");
    expect(active.find((x) => x.cle === "ZOHO_SIGN_WEBHOOK_SECRET")!.etat).toBe("ok");
  });

  it("montre les interrupteurs sans divulguer la liste d’essai ni les clés", () => {
    const org = "10000000-0000-0000-0000-000000000001";
    const etats = etatConfiguration({ ...COMPLET, SIGNATURE_BAIL_ORGS_ESSAI: org,
      ZOHO_SIGN_DOCUMENTS_ACTIF: "true", ZOHO_SIGN_DEVIS_ACTIF: "false",
      ZOHO_SIGN_RELANCES_ACTIVES: " true " }, REGIME);
    expect(etats.find(v => v.cle === "ZOHO_SIGN_DOCUMENTS_ACTIF")).toMatchObject({ estConnexion: false, detail: expect.stringContaining("interrupteur activé") });
    expect(etats.find(v => v.cle === "ZOHO_SIGN_DEVIS_ACTIF")?.detail).toBe("interrupteur désactivé");
    expect(etats.find(v => v.cle === "ZOHO_SIGN_RELANCES_ACTIVES")?.detail).toBe("interrupteur désactivé");
    expect(etats.find(v => v.cle === "SIGNATURE_BAIL_ORGS_ESSAI")?.detail).toContain("liste explicite configurée");
    expect(JSON.stringify(etats)).not.toContain(org);
    expect(JSON.stringify(etats)).not.toContain("sk_live_xxx");
  });

  it.each(["1", "true", " true "])("rend la fermeture effective du cautionnement pour %s", fermeture => {
    expect(etatConfiguration({ ...COMPLET, ZOHO_SIGN_CAUTIONNEMENT_FERME: fermeture }, REGIME)
      .find(v => v.cle === "ZOHO_SIGN_CAUTIONNEMENT_FERME")).toMatchObject({ etat: "ok", detail: expect.stringContaining("suspendu") });
  });

  it("distingue un cautionnement ouvert d’une liste d’essai invalide", () => {
    const etats = etatConfiguration({ ...COMPLET, ZOHO_SIGN_CAUTIONNEMENT_FERME: undefined, SIGNATURE_BAIL_ORGS_ESSAI: "*" }, REGIME);
    expect(etats.find(v => v.cle === "ZOHO_SIGN_CAUTIONNEMENT_FERME")).toMatchObject({ etat: "ok", detail: expect.stringContaining("interrupteur ouvert") });
    expect(etats.find(v => v.cle === "SIGNATURE_BAIL_ORGS_ESSAI")?.detail).toContain("liste invalide");
  });

  it("distingue une clé Stripe de test d'une clé réelle", () => {
    const test = etatConfiguration({ ...COMPLET, STRIPE_SECRET_KEY: "sk_test_abc" }, REGIME);
    expect(test.find((x) => x.cle === "STRIPE_SECRET_KEY")).toMatchObject({
      etat: "attention",
      detail: expect.stringContaining("test"),
    });
  });

  it("refuse l'expéditeur de test de Resend, qui ne livre qu'au titulaire", () => {
    const v = etatConfiguration({ ...COMPLET, RESEND_EXPEDITEUR: "Thira <onboarding@resend.dev>" }, REGIME);
    expect(v.find((x) => x.cle === "RESEND_EXPEDITEUR")!.etat).toBe("manque");
  });

  it.each([
    ["adresse locale", "http://localhost:3000", "manque"],
    ["sans https", "http://gerimmo.app", "attention"],
    ["définitive", "https://gerimmo.app/", "ok"],
  ])("l'adresse du site — %s", (_, url, etat) => {
    const v = etatConfiguration({ ...COMPLET, NEXT_PUBLIC_SITE_URL: url }, REGIME);
    expect(v.find((x) => x.cle === "NEXT_PUBLIC_SITE_URL")!.etat).toBe(etat);
  });

  it("sans adresse posée, le repli Vercel se signale sans bloquer", () => {
    const v = etatConfiguration({
      ...COMPLET,
      NEXT_PUBLIC_SITE_URL: "",
      VERCEL_PROJECT_PRODUCTION_URL: "gerimmo.vercel.app",
    });
    expect(v.find((x) => x.cle === "NEXT_PUBLIC_SITE_URL")).toMatchObject({
      etat: "attention",
      detail: expect.stringContaining("gerimmo.vercel.app"),
    });
  });
});

describe("le domaine d'une adresse", () => {
  it("lit les deux formes", () => {
    expect(domaineDeLAdresse("Gerimmo <no-reply@Gerimmo.app>")).toBe("gerimmo.app");
    expect(domaineDeLAdresse("x@resend.dev")).toBe("resend.dev");
    expect(domaineDeLAdresse("pas une adresse")).toBeNull();
  });
});

describe("les tâches planifiées", () => {
  const maintenant = new Date("2026-09-20T10:00:00.000Z");
  const passe = (nom: string, il_y_a_heures: number, bilan: unknown = { envoyees: 0, echecs: 0 }) => ({
    evenement: `tache_${nom}`,
    details: bilan,
    created_at: new Date(maintenant.getTime() - il_y_a_heures * 3_600_000).toISOString(),
  });

  it("couvre les tâches suivies, y compris la veille", () => {
    expect(TACHES.map((t) => t.nom)).toEqual([
      "orchestrateur",
      "signatures",
      "purge",
      "abonnements",
      "rappels",
      "quittances",
      "appels",
      "relances",
      "veille",
      "marketing",
      "territoire",
      "sauvegarde",
      // Audit du 10/12 (CON-08) : la tâche de chaque minute (/api/cron/factures).
      "factures",
    ]);
  });

  it("à l'heure, en retard, jamais, en échec — chacune selon sa dernière passe", () => {
    const lignes = [
      passe("quittances", 3),
      passe("appels", 30),
      passe("rappels", 4, { erreur: "lecture impossible" }),
      passe("territoire", 20 * 24),
      passe("sauvegarde", 20, { echecs: 0, octets: 1583743, fichiers: 62 }),
    ];
    const etats = Object.fromEntries(
      etatTaches(dernieresTaches(lignes), maintenant).map((t) => [t.nom, t.etat])
    );
    expect(etats).toEqual({
      orchestrateur: "jamais",
      signatures: "jamais",
      purge: "jamais",
      quittances: "ok",
      appels: "retard",
      rappels: "echec",
      territoire: "retard", // quotidienne : vingt jours sans collecte est un retard
      abonnements: "jamais",
      relances: "jamais",
      marketing: "jamais",
      veille: "jamais",
      sauvegarde: "ok", // quotidienne depuis le 27/09 (RPO 24 h) : vingt heures, c'est à l'heure
      factures: "jamais",
    });
  });

  // Audit du 10/12 (CON-08) : la tâche de chaque minute écrivait `tache_factures` (depuis la ronde des rappels) sans
  // que personne la lise, et ne consignait ni ses échecs ni son passage. Elle est suivie, en continu.
  describe("la tâche des factures, chaque minute (audit du 10/12, CON-08)", () => {
    const factures = (lignes: ReturnType<typeof passe>[]) => etatTaches(dernieresTaches(lignes), maintenant).find((t) => t.nom === "factures")!;

    it("est suivie sous son nom, en continu, sans « Lancer maintenant »", () => {
      const t = TACHES.find((x) => x.nom === "factures")!;
      expect(t).toMatchObject({ libelle: "Factures de fourniture et reprise des e-mails", periodicite: "continue", horaire: "Chaque minute", commandable: false, equipe: "finance" });
      // Les autres gardent leur rythme quotidien.
      expect(TACHES.filter((x) => x.nom !== "factures").every((x) => x.periodicite === "quotidienne")).toBe(true);
    });

    it("un battement de l'heure la garde à l'heure ; trois heures sans battement, elle est en retard", () => {
      const battement = { traitees: 4, a_verifier: 0, echecs: 0, notifications_en_echec: 0 };
      expect(factures([passe("factures", 1, battement)])).toMatchObject({ etat: "ok", bilan: "actions réalisées : 4, actions à reprendre : 0" });
      expect(factures([passe("factures", 2.5, battement)]).etat).toBe("ok");
      expect(factures([passe("factures", 3.5, battement)]).etat).toBe("retard");
      expect(pointsBloquants([], [factures([passe("factures", 3.5, battement)])], 0)).toBe(1);
    });

    it("un échec partiel ou une passe interrompue la met en échec", () => {
      expect(factures([passe("factures", 0.1, { traitees: 0, a_verifier: 0, echecs: 1, notifications_en_echec: 0, etapes_indisponibles: ["suivi_courriels"] })]).etat).toBe("echec");
      expect(factures([passe("factures", 0.1, { erreur: "Traitement des factures et des e-mails interrompu", echecs: 1 })]).etat).toBe("echec");
      // La dernière ligne fait foi : une réussite après l'échec la remet à l'heure.
      expect(factures([passe("factures", 0.05, { traitees: 0, echecs: 0 }), passe("factures", 0.1, { echecs: 1 })]).etat).toBe("ok");
    });
  });

  it("une sauvegarde en retard ou en échec est un point bloquant, comme un échec de tâche (25/09)", () => {
    // Quotidienne depuis le 27/09 : au-delà de 26 h, elle est en retard — et bloquante.
    const enRetard = etatTaches(dernieresTaches([passe("sauvegarde", 30, { echecs: 0 })]), maintenant).find((t) => t.nom === "sauvegarde")!;
    expect(enRetard.etat).toBe("retard");
    expect(pointsBloquants([], [enRetard], 0)).toBe(1);
    const enEchec = etatTaches(dernieresTaches([passe("sauvegarde", 2, { echecs: 1, etape: "failure" })]), maintenant).find((t) => t.nom === "sauvegarde")!;
    expect(enEchec.etat).toBe("echec");
    expect(enEchec.commandable).toBe(false);
    // Audit console 27/09 : une quotidienne en retard (elle a tourné, puis s'est
    // arrêtée) compte aussi — elle n'atteignait jamais « À décider ».
    const quotidienneEnRetard = etatTaches(dernieresTaches([passe("appels", 30)]), maintenant).find((t) => t.nom === "appels")!;
    expect(quotidienneEnRetard.etat).toBe("retard");
    expect(pointsBloquants([], [quotidienneEnRetard], 0)).toBe(1);
  });

  it("signale aussi un bilan qui contient des échecs partiels", () => {
    const lignes = [passe("quittances", 3, { envoyees: 0, echecs: 2 })];
    const quittances = etatTaches(dernieresTaches(lignes), maintenant)
      .find((t) => t.nom === "quittances");
    expect(quittances?.etat).toBe("echec");
  });

  it("une liste d'échecs vide ne déclenche pas de fausse alerte", () => {
    const lignes = [passe("veille", 3, { preparees: 5, etudiees: 2, echecs: [] })];
    const veille = etatTaches(dernieresTaches(lignes), maintenant).find((t) => t.nom === "veille");
    expect(veille).toMatchObject({ etat: "ok", bilan: "nouvelles actualités collectées : 5, actualités étudiées : 2, actions à reprendre : 0" });
  });

  // Audit du 10/12 (CON-02 et CON-05) : un envoi retenu, interrupteur fermé, et les étapes payantes suspendues pendant le
  // lancement gratuit se lisent dans le bilan, sans mettre la tâche en échec.
  it("des envois retenus ou des étapes payantes suspendues ne sont pas des échecs", () => {
    const rappels = etatTaches(dernieresTaches([passe("rappels", 3, { rappeles: 0, echecs: 0, suspendus: 3 })]), maintenant).find((t) => t.nom === "rappels");
    expect(rappels).toMatchObject({ etat: "ok", bilan: "rappels envoyés : 0, actions à reprendre : 0, envois retenus (envoi automatique fermé) : 3" });
    const abonnements = etatTaches(dernieresTaches([passe("abonnements", 3, { echecs: 0, suspendue_lancement: true })]), maintenant).find((t) => t.nom === "abonnements");
    expect(abonnements).toMatchObject({ etat: "ok", bilan: "actions à reprendre : 0, étapes payantes suspendues (lancement gratuit) : oui" });
  });

  it("conserve l'alerte pour une liste d'échecs non vide", () => {
    const lignes = [passe("veille", 3, { preparees: 5, echecs: ["source privée"] })];
    const veille = etatTaches(dernieresTaches(lignes), maintenant).find((t) => t.nom === "veille");
    expect(veille?.etat).toBe("echec");
    expect(veille?.bilan).toBe("nouvelles actualités collectées : 5, actions à reprendre : 1");
  });

  it("distingue les publications, actualités collectées et propositions territoriales", () => {
    expect(resumerBilan({ preparees: 62 }, "veille")).toBe("nouvelles actualités collectées : 62");
    expect(resumerBilan({ preparees: 1 }, "territoire")).toBe("propositions de recrutement préparées : 1");
    expect(resumerBilan({ preparees: 2 }, "marketing")).toBe("publications préparées : 2");
    expect(resumerBilan({ preparees: 2 }, "constructor")).toBe("éléments préparés : 2");
    expect(resumerBilan({ preparees: 2 })).toBe("éléments préparés : 2");
  });

  it("résume un bilan en français, sans jargon de clé", () => {
    expect(resumerBilan({ envoyees: 3, echecs: 0, sans_adresse: ["a", "b"] })).toBe(
      "envois réussis : 3, actions à reprendre : 0, adresses manquantes : 2"
    );
    expect(resumerBilan(null)).toBe("—");
    expect(resumerBilan({})).toBe("—");
  });

  it("ne publie aucun texte libre, même sous le nom d'un compteur connu", () => {
    const bilan = resumerBilan({ envoyees: "Bearer secret-prive", facebook: "identifiant-prive",
      constructor: 1, echecs: ["destinataire@prive.fr", "réponse prestataire privée"],
      erreur: "secret de diagnostic", code_inconnu: "secret interne" });
    expect(bilan).toContain("actions à reprendre : 2");
    expect(bilan).toContain("Action à reprendre");
    expect(bilan).not.toMatch(/secret|prive|destinataire|constructor/);
  });

  it("affiche les nouveaux résultats sans déduire une réussite d'un bilan inconnu", () => {
    expect(resumerBilan({ etudiees: 2, sources: 2, traites: 1, rapports_prepares: 3 }))
      .toBe("actualités étudiées : 2, sources consultées : 2, actions réalisées : 1, comptes rendus préparés : 3");
    expect(resumerBilan({ envoyees: "3", echecs: 0, facebook: true })).toBe("envois réussis : 3, actions à reprendre : 0, publication sur Facebook : oui");
    expect(resumerBilan({ inconnu: "termine" })).toBe("Résultat détaillé indisponible");
    expect(resumerBilan({ envoyees: -1, echecs: Infinity, preparees: 1.5 })).toBe("Résultat détaillé indisponible");
    expect(resumerBilan([1, 2])).toBe("—");
  });

  it("garde une difficulté visible même lorsqu'une partie du travail a réussi", () => {
    expect(resumerBilan({ publiees: 1, erreur: "réponse technique à masquer" })).toBe(
      "publications diffusées : 1 · Action à reprendre : ouvrir le dossier concerné pour connaître la difficulté."
    );
  });
});

describe("l'adoption des envois automatiques", () => {
  it("ne compte que les organisations vivantes", () => {
    const a = adoptionAutomatique([
      { status: "active", quittances_envoi_auto: true, appels_envoi_auto: false, relances_envoi_auto: false },
      { status: "essai", quittances_envoi_auto: false, appels_envoi_auto: false, relances_envoi_auto: false },
      { status: "suspendue", quittances_envoi_auto: true, appels_envoi_auto: true, relances_envoi_auto: true },
      { status: "archivee", quittances_envoi_auto: null, appels_envoi_auto: null, relances_envoi_auto: null },
    ]);
    expect(a).toEqual({ vivantes: 2, quittances: 1, appels: 0, relances: 0, toutManuel: 1 });
  });
});

describe("une passe sans service relié (25/09)", () => {
  const maintenant = new Date("2026-09-20T10:00:00.000Z");
  const passe = (nom: string, il_y_a_heures: number, bilan: unknown) => ({
    evenement: `tache_${nom}`,
    details: bilan,
    created_at: new Date(maintenant.getTime() - il_y_a_heures * 3_600_000).toISOString(),
  });

  it("est « non configurée », comme la sandbox : à vérifier, pas bloquante", () => {
    const lignes = [passe("signatures", 3, { ignores: 0, non_configuree: true, motif: "youtrust_sandbox" })];
    const taches = etatTaches(dernieresTaches(lignes), maintenant);
    const signatures = taches.find((t) => t.nom === "signatures")!;
    expect(signatures.etat).toBe("non_configuree");
    expect(signatures.bilan).toMatch(/non configuré/);
    expect(signatures.bilan).not.toContain("youtrust_sandbox");
    expect(pointsBloquants([], [signatures], 0)).toBe(0);
  });

  it("redevient un retard si elle cesse de consigner", () => {
    const lignes = [passe("abonnements", 40, { ignores: 0, non_configuree: true })];
    expect(etatTaches(dernieresTaches(lignes), maintenant).find((t) => t.nom === "abonnements")?.etat).toBe("retard");
  });
});

describe("le chargement partagé par Santé, Équipes, l’accueil et le point (audit console 27/09)", () => {
  const maintenant = new Date("2026-09-20T10:00:00.000Z");
  type Tables = Record<string, unknown[] | null>;
  const client = (tables: Tables, error: unknown = null) => {
    const appels: unknown[][] = [];
    const db = {
      from: (table: string) => {
        appels.push(["from", table]);
        const q: Record<string, unknown> = {};
        for (const m of ["select", "like", "in", "is", "gte", "order", "limit"]) q[m] = (...a: unknown[]) => { appels.push([m, table, ...a]); return q; };
        q.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: tables[table] ?? [], error }).then(ok);
        return q;
      },
    };
    return { db, appels };
  };
  const passage = (mission: string, heures: number, extra: Record<string, unknown> = {}) => ({
    mission, debut: new Date(maintenant.getTime() - heures * 3_600_000).toISOString(), fin: new Date(maintenant.getTime() - heures * 3_600_000 + 60_000).toISOString(),
    expiration: null, etat: "reussi", compte: 0, bilan: null, ...extra,
  });

  it("lit une MISSION dans ses passages et une tâche hors mission dans le journal", async () => {
    const c = client({
      tech_log: [
        { evenement: "tache_orchestrateur", details: { dossiers: 2 }, created_at: "2026-09-20T05:45:00.000Z" },
        // Une ligne de journal ne fait plus foi pour une mission : seule compte agent_passages.
        { evenement: "tache_appels", details: { envoyees: 1 }, created_at: "2026-09-20T07:30:00.000Z" },
      ],
      agent_passages: [passage("quittances", 3, { bilan: { envoyees: 4, echecs: 0 }, compte: 4 }), passage("rappels", 50)],
      agent_missions: [],
    });
    const taches = await chargerEtatTaches(c.db, maintenant);
    expect(c.appels).toContainEqual(["like", "tech_log", "evenement", "tache_%"]);
    // 27/09 (audit sécurité) : seules les lignes écrites par le service valent passe.
    expect(c.appels).toContainEqual(["is", "tech_log", "account_id", null]);
    expect(c.appels).toContainEqual(["gte", "tech_log", "created_at", "2026-08-21T10:00:00.000Z"]);
    // Les passages n'ont pas de fenêtre de 30 jours.
    expect(c.appels.some((a) => a[0] === "gte" && a[1] === "agent_passages")).toBe(false);
    const par = (n: string) => taches!.find((t) => t.nom === n)!;
    expect(par("quittances").etat).toBe("ok");
    expect(par("quittances").bilan).toBe("envois réussis : 4, actions à reprendre : 0");
    expect(par("orchestrateur").etat).toBe("ok");
    expect(par("appels").etat).toBe("jamais");
    // Même seuil que Travail des équipes : 26 heures.
    expect(par("rappels").etat).toBe("retard");
    expect(par("rappels").bilan).toBe("0 résultat(s) comptabilisé(s), sans détail conservé");
  });

  it("une mission en pause n’est pas une alerte, ni un point bloquant", async () => {
    const c = client({ tech_log: [], agent_passages: [passage("territoire", 80)], agent_missions: [{ cle: "territoire", active: false }, { cle: "veille", active: false }] });
    const taches = (await chargerEtatTaches(c.db, maintenant))!;
    expect(taches.find((t) => t.nom === "territoire")!.etat).toBe("pause");
    expect(taches.find((t) => t.nom === "veille")!.etat).toBe("pause");
    expect(pointsBloquants([], taches.filter((t) => t.nom === "territoire" || t.nom === "veille"), 0)).toBe(0);
  });

  it("un passage à reprendre ou resté en cours au-delà de son délai est un échec", async () => {
    const c = client({ tech_log: [], agent_missions: [], agent_passages: [
      passage("veille", 2, { etat: "a_reprendre", bilan: { echecs: 0 } }),
      passage("marketing", 2, { etat: "en_cours", fin: null, expiration: "2026-09-20T09:00:00.000Z" }),
    ] });
    const taches = (await chargerEtatTaches(c.db, maintenant))!;
    expect(taches.find((t) => t.nom === "veille")!.etat).toBe("echec");
    expect(taches.find((t) => t.nom === "marketing")!.etat).toBe("echec");
  });

  it("rend null quand la lecture échoue, et le bandeau compte tout de même les faits sûrs", async () => {
    const c = client({}, { message: "indisponible" });
    const sante = await chargerSante(c.db, { ...COMPLET, CRON_SECRET: "" }, 2, maintenant, REGIME);
    expect(sante.taches).toBeNull();
    expect(sante.tachesIllisibles).toBe(true);
    expect(sante.bloquants).toBe(2);
  });

  it("donne le même chiffre qu'un calcul à la main", async () => {
    const c = client({});
    const sante = await chargerSante(c.db, COMPLET, 0, maintenant, REGIME);
    expect(sante.bloquants).toBe(pointsBloquants(etatConfiguration(COMPLET, REGIME), etatTaches({}, maintenant), 0));
    expect(sante.bloquants).toBe(TACHES.length);
  });

  it("un crédit IA épuisé est une connexion manquante, en clair, jusqu'à la passe suivante réussie (25/09)", async () => {
    const refus = { evenement: "tache_marketing", details: { erreur: "Le compte IA n’a plus de crédit. Ajoutez des crédits chez OpenAI avant de relancer." }, created_at: "2026-09-25T20:00:00.000Z" };
    const reussite = { evenement: "tache_veille", details: { echecs: [], etudiees: 3 }, created_at: "2026-09-25T22:00:00.000Z" };
    const rouge = verificationCreditIA([refus]);
    expect(rouge.etat).toBe("manque");
    expect(rouge.prestataire).toBe("OpenAI");
    expect(rouge.commande).toMatch(/Recharger/);
    expect(verificationCreditIA([refus, reussite]).etat).toBe("ok");
    expect(verificationCreditIA([]).etat).toBe("ok");
    // Compté dans les points bloquants, donc dans « À décider ».
    const c = client({ tech_log: [refus] });
    const sante = await chargerSante(c.db, COMPLET, 0, maintenant, REGIME);
    expect(sante.configuration.find((v) => v.usage === "Crédit du compte IA")?.etat).toBe("manque");
    expect(sante.bloquants).toBe(pointsBloquants(etatConfiguration(COMPLET, REGIME), etatTaches({}, maintenant), 0) + 1);
  });

  it("ne lit que les événements IA pour le crédit (audit console 27/09)", async () => {
    const c = client({ tech_log: [] });
    await chargerSante(c.db, COMPLET, 0, maintenant, REGIME);
    expect(c.appels).toContainEqual(["in", "tech_log", "evenement", ["tache_marketing", "tache_veille", "veille_analyse_echec"]]);
    expect(c.appels).not.toContainEqual(["like", "tech_log", "evenement", "%"]);
  });

  it("sans clé OpenAI, le crédit n’est pas vert et la clé ne compte qu’une fois", async () => {
    const sansCle = { ...COMPLET, OPENAI_API_KEY: "" };
    const credit = verificationCreditIA([], false);
    expect(credit.etat).toBe("manque");
    expect(credit.estConnexion).toBe(false);
    const sante = await chargerSante(client({}).db, sansCle, 0, maintenant, REGIME);
    expect(sante.configuration.filter((v) => v.cle === "OPENAI_API_KEY").map((v) => v.etat)).toEqual(["manque", "manque"]);
    expect(sante.bloquants).toBe(TACHES.length + 1);
  });

  it("l’expéditeur absent se dit « à poser », pas « posée »", () => {
    const sans = etatConfiguration({ ...COMPLET, RESEND_EXPEDITEUR: "" }, REGIME).find((v) => v.cle === "RESEND_EXPEDITEUR")!;
    expect(sans.absente).toBe(true);
    expect(etatConfiguration(COMPLET, REGIME).find((v) => v.cle === "RESEND_EXPEDITEUR")!.absente).toBe(false);
  });
});

describe("ce qui bloque, en un chiffre", () => {
  it("additionne les manques, les tâches jamais passées ou en échec, et l'éditeur incomplet", () => {
    const config = etatConfiguration({ ...COMPLET, CRON_SECRET: "" }, REGIME);
    const taches = etatTaches({}, new Date());
    expect(pointsBloquants(config, taches, 3)).toBe(1 + TACHES.length + 1);
    expect(pointsBloquants(etatConfiguration(COMPLET, REGIME), [], 0)).toBe(0);
  });
});

describe("Configuration Zoho Sign",()=>{
 it("n’annonce pas une connexion vérifiée à partir des seules variables",()=>{
  const row=etatConfiguration({SIGNATURE_BAIL_PRESTATAIRE:"zoho"}).find(v=>v.cle==="ZOHO_SIGN_CLIENT_ID")!;
  expect(row.detail).toContain("désactivé");
  const res=etatConfiguration({ZOHO_SIGN_BAIL_ACTIF:"true",ZOHO_SIGN_ENV:"production"});
  expect(res.find(v=>v.cle==="ZOHO_SIGN_CLIENT_ID")!.etat).toBe("attention");
  expect(res.find(v=>v.cle==="ZOHO_SIGN_REFRESH_TOKEN")!.etat).toBe("attention");
 });
});

it("distingue un réglage facultatif ou désactivé d’un service configuré", () => {
  const config = etatConfiguration({});
  expect(config.find(v => v.cle === "STRIPE_PRIX_BIEN")?.information).toBe("Facultatif");
  expect(config.some(v => v.information === "Désactivé")).toBe(true);
  expect(config.find(v => v.cle === "STRIPE_WEBHOOK_SECRET")).toMatchObject({ etat:"manque" });
});
