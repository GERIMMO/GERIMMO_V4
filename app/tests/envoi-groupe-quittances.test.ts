import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({
  lignes: [] as { id: string; email: string; accord: boolean; envoye: boolean; montant: number; estQuittance: boolean; statut: string }[],
  envoyer: vi.fn(),
  service: vi.fn(),
  panneDocument: false,
  sessionExpiree: false,
  lectures: [] as string[],
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: banc.service }));
vi.mock("@/lib/marque-organisation-serveur", () => ({ chargerMarque: async () => null }));
vi.mock("@/lib/portefeuille", async (original) => ({
  ...await original<typeof import("@/lib/portefeuille")>(), lotsDuPortefeuille: async () => null,
}));
vi.mock("@/lib/ged-acces", () => ({
  verifierGerant: async (_org: string, { geste }: { geste: string }) => ({
    user: banc.sessionExpiree && geste === "envoi_quittance" ? null : { id: "gestionnaire" },
    role: "admin_agence",
    supabase,
  }),
}));
vi.mock("@/lib/site", () => ({ adresseDeRetour: () => "http://127.0.0.1:3100" }));
vi.mock("@/lib/quittance-conforme", () => ({
  chargerQuittanceDocument: async (_db: unknown, id: string) => {
    banc.lectures.push("quittance_document");
    const ligne = banc.lignes.find((d) => d.id === id);
    return ligne ? { ...champ(), est_quittance: ligne.estQuittance, montant: ligne.montant, loyer_hc: 450, charges: 50 } : null;
  },
  manquantsQuittance: () => [], assemblerQuittanceDelivree: () => ({}), parties: () => ({ emetteur: "Agence fictive" }),
}));
vi.mock("@/lib/email", () => ({ envoyerEmail: banc.envoyer }));

import { envoyerQuittancesMois } from "@/app/actions/quittancement";

const org = "org-fictive", mois = "2026-11";
const champ = () => ({ periode: `${mois}-01` });
const supabase = {
  rpc(nom: string, args: Record<string, string>) {
    banc.lectures.push(nom);
    if (nom === "quittancement_mois") {
      const requete = { order: () => requete, range: async () => {
        const data = banc.lignes.map((d) => ({
          appel_id: `appel-${d.id}`, bail_id: `bail-${d.id}`, lot_id: `lot-${d.id}`, lot_nom: `Logement ${d.id}`,
          quittance_id: d.id, est_quittance: d.estQuittance, statut: d.statut,
          email_envoye_at: d.envoye ? "date-fictive" : null,
        }));
        return { data, error: null, count: data.length };
      } };
      return requete;
    }
    if (nom === "quittance_envoi_autorise") {
      const ligne = banc.lignes.find((d) => `bail-${d.id}` === args.p_bail);
      return Promise.resolve({ data: Boolean(ligne?.accord && (!args.p_destinataire || ligne.email === args.p_destinataire)), error: null });
    }
    if (nom === "quittance_detail") {
      const ligne = banc.lignes.find((d) => d.id === args.p_quittance);
      return Promise.resolve({ data: ligne ? [{ ...champ(), emetteur: "Agence fictive", loyer_hc: 450, charges: 50, montant: ligne.montant, est_quittance: ligne.estQuittance }] : [], error: null });
    }
    throw new Error(nom);
  },
  from(table: string) {
    let id = "", nouvelEnvoi: string | null = null;
    const requete = {
      select: () => requete, is: () => requete, limit: () => requete,
      eq: (colonne: string, valeur: string) => { if (colonne === "id" || (table === "restitutions" && colonne === "bail_id")) id = valeur; return requete; },
      update: (champs: { email_envoye_at: string }) => { nouvelEnvoi = champs.email_envoye_at; return requete; },
      // Forme de la requête groupée d’origine, pour constater son envoi direct sur la référence.
      then: (suite: (r: unknown) => unknown) => Promise.resolve(suite({ data: banc.lignes.map((d) => ({ id: d.id, bail_id: `bail-${d.id}`, appel: champ(), bail: { lot_id: `lot-${d.id}` } })), error: null })),
      maybeSingle: async () => {
        banc.lectures.push(table);
        if (table === "quittances" && banc.panneDocument) return { data: null, error: { message: "Lecture indisponible" } };
        const ligne = banc.lignes.find((d) => id === d.id || id === `bail-${d.id}` || id === `personne-${d.id}`);
        if (!ligne) return { data: null, error: null };
        if (table === "restitutions") return { data: ligne.statut === "au_decompte" ? { id: "decompte-fictif" } : null, error: null };
        if (table === "baux") return { data: { locataire_principal: `personne-${ligne.id}` }, error: null };
        if (table === "persons") return { data: { email: ligne.email, nom: `Locataire ${ligne.id}`, prenom: "Camille" }, error: null };
        if (nouvelEnvoi) ligne.envoye = true;
        return { data: { id: ligne.id, est_quittance: ligne.estQuittance, email_envoye_at: ligne.envoye ? nouvelEnvoi ?? "date-fictive" : null }, error: null };
      },
    };
    return requete;
  },
};

const document = (id: string, options: Partial<(typeof banc.lignes)[number]> = {}) => ({
  id, email: `${id}@example.invalid`, accord: true, envoye: false, montant: 500, estQuittance: true, statut: "paye", ...options,
});

beforeEach(() => {
  banc.lignes = [document("a"), document("b", { estQuittance: false, statut: "partiel", montant: 200 })];
  banc.envoyer.mockReset().mockImplementation(async ({ avantReservation, avantEnvoi }) => {
    await avantReservation?.();
    await avantEnvoi?.();
    return { id: "courriel-fictif" };
  });
  banc.service.mockReset();
  banc.panneDocument = false;
  banc.sessionExpiree = false;
  banc.lectures = [];
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Envoi groupé : document et destinataire confirmés avant toute émission", () => {
  it("le premier clic annonce les documents exacts, leurs adresses et les exclusions, sans envoyer", async () => {
    banc.lignes.push(document("sans-accord", { accord: false }), document("decompte", { statut: "au_decompte" }));
    const resultat = await envoyerQuittancesMois(org, mois);
    expect(banc.envoyer).not.toHaveBeenCalled();
    expect(resultat.apercu?.documents).toMatchObject([
      { id: "a", sujet: "Quittance de loyer — novembre 2026", email: "a@example.invalid", montant: 500 },
      { id: "b", sujet: "Reçu de paiement — novembre 2026", email: "b@example.invalid", montant: 200 },
    ]);
    expect(resultat.apercu?.exclus).toMatchObject([{ id: "sans-accord", motif: expect.stringContaining("pas accepté") }]);
  });

  it("un ajout ou une adresse modifiée depuis l’aperçu nécessite un nouveau clic de confirmation", async () => {
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    banc.lignes[0].email = "a-modifie@example.invalid";
    banc.lignes.push(document("c"));
    const change = await envoyerQuittancesMois(org, mois, avant.empreinte);
    expect(change.erreur).toMatch(/a changé/);
    expect(change.apercu?.documents.map((d) => d.email)).toEqual(["a-modifie@example.invalid", "b@example.invalid", "c@example.invalid"]);
    expect(banc.envoyer).not.toHaveBeenCalled();
    expect((await envoyerQuittancesMois(org, mois, change.apercu!.empreinte)).erreur).toBeUndefined();
    expect(banc.envoyer.mock.calls.map(([p]) => p.to)).toEqual(["a-modifie@example.invalid", "b@example.invalid", "c@example.invalid"]);
  });

  it("une adresse modifiée pendant le lot ne remplace jamais l’adresse confirmée", async () => {
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    banc.envoyer.mockImplementationOnce(async ({ avantReservation, avantEnvoi }) => {
      await avantReservation?.();
      await avantEnvoi();
      banc.lignes[1].email = "b-modifie@example.invalid";
      banc.lignes.push(document("c"));
      return { id: "courriel-fictif" };
    });
    const change = await envoyerQuittancesMois(org, mois, avant.empreinte);
    expect(change.erreur).toMatch(/a changé/);
    expect(banc.envoyer.mock.calls.map(([p]) => p.to)).toEqual(["a@example.invalid"]);
  });

  it("un document devenu disponible pendant le lot ne rejoint jamais les envois confirmés", async () => {
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    banc.envoyer.mockImplementationOnce(async ({ avantReservation, avantEnvoi }) => {
      await avantReservation?.();
      await avantEnvoi();
      banc.lignes.push(document("c"));
      return { id: "courriel-fictif" };
    });
    expect(await envoyerQuittancesMois(org, mois, avant.empreinte)).toEqual({ succes: "2 documents envoyés." });
    expect(banc.envoyer.mock.calls.map(([p]) => p.to)).toEqual(["a@example.invalid", "b@example.invalid"]);
    expect(banc.lignes[2].envoye).toBe(false);
  });

  it("si un reçu est repris au décompte pendant le lot, il reste en dehors de l’envoi", async () => {
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    banc.envoyer.mockImplementationOnce(async ({ avantReservation, avantEnvoi }) => {
      await avantReservation?.();
      await avantEnvoi();
      banc.lignes[1].statut = "au_decompte";
      return { id: "courriel-fictif" };
    });
    const change = await envoyerQuittancesMois(org, mois, avant.empreinte);
    expect(change.erreur).toMatch(/a changé/);
    expect(change.apercu?.documents).toEqual([]);
    expect(banc.envoyer.mock.calls.map(([p]) => p.to)).toEqual(["a@example.invalid"]);
  });

  it("une modification au dernier contrôle bloque le canal et exige une autre confirmation", async () => {
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    const reception = vi.fn();
    banc.envoyer.mockImplementationOnce(async ({ avantReservation, avantEnvoi, to }) => {
      banc.lignes[0].email = "a-modifie@example.invalid";
      try { await avantReservation?.(); await avantEnvoi(); }
      catch (e) { return { erreur: (e as Error).message }; }
      reception(to);
      return { id: "courriel-fictif" };
    });
    const change = await envoyerQuittancesMois(org, mois, avant.empreinte);
    expect(change.erreur).toMatch(/a changé/);
    expect(change.apercu?.documents[0].email).toBe("a-modifie@example.invalid");
    expect(reception).not.toHaveBeenCalled();
    expect(banc.envoyer).toHaveBeenCalledOnce();
  });

  it("une quittance refusée au dernier contrôle peut repartir avec la même clé après une nouvelle confirmation", async () => {
    banc.lignes = [document("a")];
    vi.stubEnv("GERIMMO_PILOTE_LIMITE", "false");
    vi.stubEnv("RESEND_API_KEY", "cle-fournisseur-fictif");
    vi.stubEnv("COURRIELS_CHIFFREMENT_CLE", "bc".repeat(32));
    const fetchFictif = vi.fn(async () => Response.json({ id: "courriel-accepte" }));
    vi.stubGlobal("fetch", fetchFictif);
    const journal = new Map<string, { etat: string; id?: string }>();
    const rpc = vi.fn(async (nom: string, p: Record<string, string>) => {
      // Thira, phase 3 : l'espace reste sous son plafond d'e-mails du jour (le plafond est prouvé à part).
      if (nom === "reserver_envoi_courriel") return { data: "ok", error: null };
      if (nom === "prendre_courriel") {
        const precedent = journal.get(p.p_id);
        if (precedent && precedent.etat !== "en_attente") return { data: precedent, error: null };
        journal.set(p.p_id, { etat: "en_cours" });
        return { data: { etat: "pris" }, error: null };
      }
      if (nom === "finir_courriel") journal.set(p.p_id, { etat: p.p_etat, id: p.p_fournisseur });
      return { data: true, error: null };
    });
    banc.service.mockImplementation(() => ({ rpc })).mockImplementationOnce(() => {
      banc.lignes[0].accord = false;
      return { rpc };
    });
    const { envoyerEmail } = await vi.importActual<typeof import("@/lib/email")>("@/lib/email");
    banc.envoyer.mockImplementation(envoyerEmail);
    const apercu = (await envoyerQuittancesMois(org, mois)).apercu!;
    const refuse = await envoyerQuittancesMois(org, mois, apercu.empreinte);
    expect(refuse.erreur).toMatch(/a changé/);
    expect(fetchFictif).not.toHaveBeenCalled();

    banc.lignes[0].accord = true;
    const nouvelApercu = (await envoyerQuittancesMois(org, mois)).apercu!;
    const renvoi = await envoyerQuittancesMois(org, mois, nouvelApercu.empreinte);
    expect(renvoi.succes).toBe("1 document envoyé.");
    expect(fetchFictif).toHaveBeenCalledOnce();
    expect(banc.envoyer.mock.calls[0][0].cleIdempotence).toBe(banc.envoyer.mock.calls[1][0].cleIdempotence);
    expect(rpc.mock.calls.filter(([nom]) => nom === "prendre_courriel")).toHaveLength(1);
    expect([...journal.values()]).toEqual([{ etat: "accepte", id: "courriel-accepte" }]);
  });

  it("distingue la session expirée d’une liste modifiée", async () => {
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    banc.sessionExpiree = true;
    const refuse = await envoyerQuittancesMois(org, mois, avant.empreinte);
    expect(refuse.erreur).toMatch(/reconnectez-vous/i);
    expect(refuse.erreur).not.toMatch(/a changé/);
    expect(banc.envoyer).not.toHaveBeenCalled();
  });

  it("distingue une lecture temporairement impossible d’une liste modifiée", async () => {
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    banc.envoyer.mockImplementationOnce(async ({ avantReservation, avantEnvoi }) => {
      banc.panneDocument = true;
      try { await (avantReservation ?? avantEnvoi)(); }
      catch (e) { return { erreur: (e as Error).message }; }
      return { id: "courriel-fictif" };
    });
    const refuse = await envoyerQuittancesMois(org, mois, avant.empreinte);
    expect(refuse.erreur).toMatch(/Impossible de vérifier le document/);
    expect(refuse.erreur).not.toMatch(/a changé/);
  });

  it("n’annonce pas une modification si le lot ne peut plus être relu intégralement", async () => {
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    banc.panneDocument = true;
    expect(await envoyerQuittancesMois(org, mois, avant.empreinte)).toEqual({
      erreur: "Impossible de vérifier la liste complète. Aucun envoi effectué.",
    });
    expect(banc.envoyer).not.toHaveBeenCalled();
  });

  it("compte les documents exclus dans les non envoyés", async () => {
    banc.lignes.push(document("sans-accord", { accord: false }), document("sans-adresse", { email: "" }));
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    expect(await envoyerQuittancesMois(org, mois, avant.empreinte)).toEqual({ succes: "2 documents envoyés, 2 non envoyés." });
  });

  it("affiche le singulier pour zéro envoi", async () => {
    banc.lignes = [document("a")];
    banc.envoyer.mockResolvedValue({ erreur: "Transport indisponible" });
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    expect((await envoyerQuittancesMois(org, mois, avant.empreinte)).erreur).toMatch(/^0 document envoyé, 1 non envoyé/);
  });

  it("n’interroge plus le détail en double sur un lot de 50 quittances", async () => {
    banc.lignes = Array.from({ length: 50 }, (_, index) => document(String(index)));
    const avant = (await envoyerQuittancesMois(org, mois)).apercu!;
    expect(await envoyerQuittancesMois(org, mois, avant.empreinte)).toEqual({ succes: "50 documents envoyés." });
    expect(banc.lectures).not.toContain("quittance_detail");
    // Deux lectures du lot, quatre préparations à 5 lectures par document, contrôle ultime de l’accord et marquage.
    expect(banc.lectures).toHaveLength(2 + 50 * (4 * 5 + 2));
  });
});
