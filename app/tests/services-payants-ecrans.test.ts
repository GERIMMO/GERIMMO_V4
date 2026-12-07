/**
 * MISSION THIRA, PHASE 2 — LES SERVICES PAYANTS À L'ACTE FERMÉS : CE QUE VOIT LA PERSONNE ET CE QUE REFUSE LE SERVEUR.
 *
 * La base (réglage fermé par défaut, accès, journal, retour arrière) est éprouvée dans services-payants-base.test.ts.
 * Ici, sans base ni réseau : chaque écran concerné montre « Disponible prochainement » à la place du service fermé, et
 * chaque geste serveur le refuse AVANT tout appel au prestataire, en disant que rien n'est parti et quoi faire à la place.
 * Le recommandé (actions) : recommandes-ar24-actions.test.ts ; l'assistant : conversation-privee.test.ts ; la
 * proposition de devis : plafond-ia-appels.test.ts.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

const m = vi.hoisted(() => ({
  db: null as unknown,
  revalider: vi.fn(),
  gerant: vi.fn(),
  locataire: vi.fn(),
  lireIA: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => m.db }));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalider }));
vi.mock("@/lib/ged-acces", () => ({ verifierGerant: m.gerant, verifierLocataire: m.locataire }));
vi.mock("@/lib/lecture-document-ia", () => ({ lireDocumentIA: m.lireIA }));
vi.mock("@/app/actions/signature-bail", () => ({}));
vi.mock("@/components/racine-espace-contexte", () => ({ useBaseEspace: () => "/espace/org", useRacineEspace: () => "/espace" }));
vi.mock("@/lib/use-action-state-protegee", () => ({ useActionStateProtegee: (_action: unknown, initial: unknown) => [initial, () => {}, false] }));

import { BADGE_BIENTOT, REFUS_SERVICE_PAYANT, SERVICES_PAYANTS_FERMES, lireEtatServicesPayants } from "@/lib/services-payants";
import { ServicePayantFerme, iaUtilisateursPermise, servicePayantOuvert, servicesPayantsOuverts } from "@/lib/services-payants-serveur";
import { voieElectronique, voiesSignature } from "@/lib/signature-ouverture";
import { libelleBoutonSignature, phraseVoiesSignature } from "@/lib/voie-signature";
import { OuvrirSignatureDocument } from "@/components/ouvrir-signature-document";
import { FournisseurVoiesSignature } from "@/components/voies-signature";
import { controlerEnvoi } from "@/lib/signature-envoi";
import { etatIA } from "@/lib/etat-ia";
import { proposerLectureDocument } from "@/app/actions/lecture-document";
import { modifierConsentementDocument } from "@/app/actions/consentements-documents";
import { reglerServicePayant } from "@/app/actions/services-payants-reglage";
import { ServicesPayants } from "../src/app/admin/parametres/services-payants";

const ORG = "3c1d1e95-3570-400b-8012-44530be145b1";
/** Signature électronique ouverte côté publication (compte d'essai du prestataire, sur un poste local). */
const OUVERT = {
  ZOHO_SIGN_BAIL_ACTIF: "true", ZOHO_SIGN_DOCUMENTS_ACTIF: "true", ZOHO_SIGN_ENV: "sandbox",
  ZOHO_SIGN_CLIENT_ID: "fictif", ZOHO_SIGN_CLIENT_SECRET: "fictif", ZOHO_SIGN_REFRESH_TOKEN: "fictif", ZOHO_SIGN_WEBHOOK_SECRET: "fictif",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
};

type SessionSimulee = SupabaseClient & { rpc: ReturnType<typeof vi.fn>; from: ReturnType<typeof vi.fn> };
/** Une session dont la base répond `reponses[nom]` à chaque fonction ; toute lecture de table est une faute. */
function session(reponses: Record<string, unknown>): SessionSimulee {
  const rpc = vi.fn(async (nom: string) => (nom in reponses ? { data: reponses[nom], error: null } : { data: null, error: { message: `inattendu : ${nom}` } }));
  const from = vi.fn(() => { throw new Error("aucune table ne doit être lue"); });
  return { rpc, from, auth: { getUser: vi.fn(async () => ({ data: { user: { id: "compte" } }, error: null })) } } as unknown as SessionSimulee;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.db = null;
});

describe("lecture de l'interrupteur : seul un « oui » lisible ouvre", () => {
  it("réponse fausse, erreur, exception ou valeur douteuse : fermé", async () => {
    expect(await servicePayantOuvert(session({ service_payant_ouvert: true }), "signature_electronique")).toBe(true);
    expect(await servicePayantOuvert(session({ service_payant_ouvert: false }), "signature_electronique")).toBe(false);
    expect(await servicePayantOuvert(session({ service_payant_ouvert: "true" }), "signature_electronique")).toBe(false);
    expect(await servicePayantOuvert(session({}), "signature_electronique")).toBe(false);
    expect(await servicePayantOuvert({ rpc: () => { throw new Error("réseau"); } } as unknown as SupabaseClient, "ia_utilisateurs")).toBe(false);
    expect(await servicesPayantsOuverts(session({}))).toEqual(SERVICES_PAYANTS_FERMES);
    expect(lireEtatServicesPayants({ signature_electronique: true, ia_utilisateurs: 1, recommande_electronique: "oui" }))
      .toEqual({ signature_electronique: true, ia_utilisateurs: false, recommande_electronique: false });
  });

  it("aides par IA fermées : seul le superviseur (lu par la base, double vérification comprise) peut les essayer", async () => {
    expect(await iaUtilisateursPermise(session({ service_payant_ouvert: false, is_super_admin: false }))).toBe(false);
    expect(await iaUtilisateursPermise(session({ service_payant_ouvert: false, is_super_admin: true }))).toBe(true);
    expect(await iaUtilisateursPermise(session({ service_payant_ouvert: true }))).toBe(true);
    expect(await iaUtilisateursPermise(session({ service_payant_ouvert: false }))).toBe(false);
  });
});

describe("signature électronique fermée par le superviseur", () => {
  it("la voie devient « bientot » pour le propriétaire direct, quels que soient les réglages de la publication", () => {
    expect(voieElectronique("bail", ORG, true, OUVERT, false)).toBe("bientot");
    expect(voieElectronique("edl", ORG, true, {}, false)).toBe("bientot");
    // Ouverte par le superviseur : le calcul d'avant, inchangé.
    expect(voieElectronique("bail", ORG, true, OUVERT, true)).toBe("ouverte");
    expect(voieElectronique("bail", ORG, true, OUVERT)).toBe("ouverte");
    // Agence ou lecture seule : rien n'est proposé, comme avant (le refus du serveur s'applique de toute façon).
    expect(voieElectronique("bail", ORG, false, OUVERT, false)).toBe("non_proposee");
    const voies = voiesSignature({ org: ORG, role: "proprietaire_direct", lectureSeule: false }, OUVERT, { signatureOuverte: false });
    expect(new Set(Object.values(voies))).toEqual(new Set(["bientot"]));
    const agence = voiesSignature({ org: ORG, role: "admin_agence", lectureSeule: false }, OUVERT, { signatureOuverte: false });
    expect(new Set(Object.values(agence))).toEqual(new Set(["non_proposee"]));
  });

  it("la phrase dit « disponible prochainement » et donne la voie papier ; le bouton garde son nom", () => {
    expect(phraseVoiesSignature("bientot", "déposez le document signé."))
      .toBe("La signature électronique sera disponible prochainement. En attendant, la signature se fait sur papier : déposez le document signé.");
    expect(libelleBoutonSignature("bientot")).toBe("Signature électronique");
  });

  it("le bouton porte le badge « Disponible prochainement » (il ouvre le suivi d'un envoi déjà parti)", () => {
    const voies = voiesSignature({ org: ORG, role: "proprietaire_direct", lectureSeule: false }, OUVERT, { signatureOuverte: false });
    const html = renderToStaticMarkup(createElement(FournisseurVoiesSignature, { voies },
      createElement(OuvrirSignatureDocument, { orgId: "org", selection: { code: "edl", cibleId: "edl-1" } })));
    expect(html).toContain(BADGE_BIENTOT);
    expect(html).toContain('data-bientot="true"');
    expect(html).toContain(">Signature électronique</button>");
    const ouvert = renderToStaticMarkup(createElement(FournisseurVoiesSignature, { voies: voiesSignature({ org: ORG, role: "proprietaire_direct", lectureSeule: false }, OUVERT, { signatureOuverte: true }) },
      createElement(OuvrirSignatureDocument, { orgId: "org", selection: { code: "edl", cibleId: "edl-1" } })));
    expect(ouvert).not.toContain(BADGE_BIENTOT);
  });

  it("le serveur refuse l'envoi en premier : ni lecture du dossier, ni lien, ni appel au prestataire", async () => {
    const db = session({ service_payant_ouvert: false });
    const refus = await controlerEnvoi({ db, org: ORG, bail: "bail", circuit: { modele: "bail" } as never }).then(() => null, (e: unknown) => e);
    expect(refus).toBeInstanceOf(ServicePayantFerme);
    expect((refus as Error).message).toBe(REFUS_SERVICE_PAYANT.signature_electronique);
    expect((refus as Error).message).toMatch(/Rien n’a été envoyé/);
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith("service_payant_ouvert", { p_service: "signature_electronique" });
    expect(db.from).not.toHaveBeenCalled();
  });
});

describe("aides par IA des espaces fermées", () => {
  const ia = (disponible: boolean) => session({ ia_disponible: disponible });
  const avecCle = { OPENAI_API_KEY: "cle-fictive", VERCEL_ENV: "production" };

  it("l'état des espaces devient « bientot » ; l'IA coupée par le superviseur garde son état ; la console n'est pas touchée", async () => {
    expect(await etatIA(ia(true), avecCle, { iaUtilisateurs: false })).toBe("bientot");
    expect(await etatIA(ia(false), avecCle, { iaUtilisateurs: false })).toBe("desactivee");
    expect(await etatIA(ia(true), avecCle, { iaUtilisateurs: true })).not.toBe("bientot");
    expect(await etatIA(ia(true), avecCle)).not.toBe("bientot");
  });

  it("la lecture d'une facture ou d'un compteur est refusée avant de lire le fichier, sans appel au fournisseur", async () => {
    const db = session({ service_payant_ouvert: false, is_super_admin: false });
    m.gerant.mockResolvedValue({ supabase: db, user: { id: "compte" } });
    const f = new FormData();
    f.set("fichier", new File(["facture fictive"], "facture.pdf", { type: "application/pdf" }));
    expect(await proposerLectureDocument(ORG, null, f)).toEqual({ erreur: REFUS_SERVICE_PAYANT.ia_utilisateurs });
    expect(m.lireIA).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalledWith("reserver_appel_ia_prive", expect.anything());
  });

  it("la permission passe avant l'interrupteur : un inconnu est refusé sans que le réglage soit lu", async () => {
    m.gerant.mockResolvedValue({ supabase: session({}), user: null });
    expect(await proposerLectureDocument(ORG, null, new FormData())).toEqual({ erreur: "Accès refusé." });
  });
});

describe("le locataire n'est pas invité à accepter un recommandé électronique fermé", () => {
  const accepter = () => { const f = new FormData(); f.set("accepte", "oui"); f.set("email", "lea@example.test"); return f; };

  it("accepter est refusé tant que le service est fermé, même s'il est relié", async () => {
    vi.stubEnv("AR24_TOKEN", "fictif"); vi.stubEnv("AR24_PRIVATE_KEY", "fictif"); vi.stubEnv("AR24_ENVIRONMENT", "sandbox");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321"); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fictif");
    const db = session({ service_payant_ouvert: false });
    m.db = db;
    const r = await modifierConsentementDocument(ORG, "recommandes", {}, accepter());
    expect(r.erreur).toMatch(/ne sont pas proposés pour le moment/);
    // Le service est relié (accès fictifs) : c'est bien l'interrupteur du superviseur qui refuse.
    expect(db.rpc).toHaveBeenCalledWith("service_payant_ouvert", { p_service: "recommande_electronique" });
    expect(db.rpc).not.toHaveBeenCalledWith("modifier_consentement_document", expect.anything());
    vi.unstubAllEnvs();
  });

  it("retirer son accord reste toujours possible", async () => {
    const db = session({ modifier_consentement_document: false });
    m.db = db;
    const f = new FormData(); f.set("accepte", "non");
    const r = await modifierConsentementDocument(ORG, "recommandes", {}, f);
    expect(r.erreur).toBeUndefined();
    expect(db.rpc).not.toHaveBeenCalledWith("service_payant_ouvert", expect.anything());
  });
});

describe("console du superviseur : ouvrir ou fermer un service", () => {
  const demande = (service: string, choix: string, confirmation?: string) => {
    const f = new FormData(); f.set("service", service); f.set("choix", choix); if (confirmation) f.set("confirmation", confirmation); return f;
  };

  it("service inconnu ou choix absent : refus, rien n'est lu ni écrit", async () => {
    m.db = session({});
    expect((await reglerServicePayant({}, demande("emails", "ouvrir", "oui"))).erreur).toMatch(/Rechargez/);
    expect((await reglerServicePayant({}, demande("ia_utilisateurs", "basculer"))).erreur).toMatch(/Rechargez/);
    expect((m.db as SessionSimulee).rpc).not.toHaveBeenCalled();
  });

  it("ouvrir demande la confirmation des frais ; fermer jamais", async () => {
    const db = session({ is_permanent_super_admin: true, regler_service_payant: null });
    m.db = db;
    expect((await reglerServicePayant({}, demande("signature_electronique", "ouvrir"))).erreur).toMatch(/facturé par le prestataire/);
    expect(db.rpc).not.toHaveBeenCalled();
    expect((await reglerServicePayant({}, demande("signature_electronique", "fermer"))).succes).toMatch(/Disponible prochainement/);
    expect(db.rpc).toHaveBeenCalledWith("regler_service_payant", { p_service: "signature_electronique", p_ouvert: false });
    expect((await reglerServicePayant({}, demande("recommande_electronique", "ouvrir", "oui"))).succes).toMatch(/proposé à tous les comptes/);
    expect(db.rpc).toHaveBeenCalledWith("regler_service_payant", { p_service: "recommande_electronique", p_ouvert: true });
    expect(m.revalider).toHaveBeenCalledWith("/", "layout");
  });

  it("sans superviseur permanent en double vérification : refus avant tout réglage", async () => {
    const db = session({ is_permanent_super_admin: false });
    m.db = db;
    expect((await reglerServicePayant({}, demande("ia_utilisateurs", "ouvrir", "oui"))).erreur).toMatch(/superviseur permanent/);
    expect(db.rpc).not.toHaveBeenCalledWith("regler_service_payant", expect.anything());
  });

  it("l'écran montre les trois services, fermés à la livraison, et dit qu'ouvrir engage des frais", () => {
    const html = renderToStaticMarkup(createElement(ServicesPayants, { etat: SERVICES_PAYANTS_FERMES, modifieLe: null }));
    expect(html).toContain("Tous fermés");
    for (const titre of ["Signature électronique", "Aides par IA des espaces", "Lettre recommandée électronique"]) expect(html).toContain(titre);
    expect(html).toContain("chaque usage de ce service par un compte sera facturé par le prestataire");
    expect(html).toContain("Les e-mails ne dépendent pas de ce réglage.");
    const illisible = renderToStaticMarkup(createElement(ServicesPayants, { etat: null, modifieLe: null }));
    expect(illisible).toContain("État indisponible");
  });
});
