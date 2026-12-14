/**
 * LE BLOC « ACTIVITÉ » ET LA MESURE D'AUDIENCE, côté application (mission Thira, phase 4, 07/12/2026).
 *  1. seules les pages publiques connues sont comptées, sous un nom court ; les adresses envoyées à Vercel ne portent
 *     ni paramètres ni identifiants (dossier, nombre, jeton de signature) ;
 *  2. la route du compteur répond toujours 204, n'appelle la base que pour une page publique de ce site ;
 *  3. la console affiche les chiffres, « lecture indisponible » (jamais zéro) sur une réponse illisible, et le bouton
 *     « Marquer comme test » au seul superviseur permanent ;
 *  4. l'action refait le contrôle d'accès et traduit chaque refus de la base.
 * Aucune base : clients simulés, valeurs fictives.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { rendreServeur } from "./fixtures/rendu-serveur";
import {
  adresseSansIdentifiant, cheminSansIdentifiant, libelleRoleActivite, lireActivite, mesureVercelActive, pageVisitee, tauxDeRetour,
} from "../src/lib/activite";

const banc = vi.hoisted(() => ({
  superviseur: true,
  permanent: true,
  lecture: { data: null as unknown, error: null as unknown },
  marquage: { data: true as unknown, error: null as null | { message: string } },
  appels: [] as { nom: string; args?: unknown }[],
  service: vi.fn(),
  revalider: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (nom: string, args?: unknown) => {
      banc.appels.push({ nom, args });
      if (nom === "is_super_admin") return { data: banc.superviseur, error: null };
      if (nom === "is_permanent_super_admin") return { data: banc.permanent, error: null };
      if (nom === "lire_activite") return banc.lecture;
      if (nom === "marquer_compte_test") return banc.marquage;
      return { data: null, error: { message: "inconnu" } };
    },
  }),
}));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => ({ rpc: banc.service }) }));
vi.mock("next/cache", () => ({ revalidatePath: banc.revalider }));

const ID = "11111111-1111-4111-8111-111111111111";
const ID_TEST = "22222222-2222-4222-8222-222222222222";
const reponse = () => ({
  genere_le: "2026-12-07T09:00:00+00:00",
  inscriptions: { total: 12, trente_jours: 5, proprietaires: 10, agences: 2 },
  actifs_mois: 4,
  retour: { eligibles: 8, revenus: 6 },
  pages: { aujourdhui: 3, sept_jours: 40, trente_jours: 150, depuis: "2026-12-07", detail: [{ page: "accueil", vues: 90 }, { page: "tarifs", vues: 60 }] },
  courriels: { mois: 2500, aujourdhui: 20 },
  comptes: [
    { id: ID, email: "proprietaire-fictif@example.invalid", role: "proprietaire_direct", espaces: "Espace fictif", cree_le: "2026-12-01T10:00:00+00:00",
      derniere_connexion: "2026-12-06T18:00:00+00:00", derniere_action: "quittance_emise", derniere_action_le: "2026-12-06T18:05:00+00:00", test: false },
    { id: ID_TEST, email: "essai-fictif@example.invalid", role: null, espaces: null, cree_le: "2026-12-02T10:00:00+00:00",
      derniere_connexion: null, derniere_action: null, derniere_action_le: null, test: true },
  ],
  comptes_test: [{ id: ID_TEST, email: "essai-fictif@example.invalid", modifie_le: "2026-12-07T08:00:00+00:00" }],
});

beforeEach(() => {
  banc.superviseur = true;
  banc.permanent = true;
  banc.lecture = { data: reponse(), error: null };
  banc.marquage = { data: true, error: null };
  banc.appels = [];
  banc.service.mockReset();
  banc.service.mockResolvedValue({ data: null, error: null });
  banc.revalider.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("pages comptées et adresses nettoyées", () => {
  it("compte les pages publiques connues sous un nom court, jamais un écran d'espace ni un texte libre", () => {
    expect(pageVisitee("/")).toBe("accueil");
    expect(pageVisitee("/tarifs?offre=agence#faq")).toBe("tarifs");
    expect(pageVisitee("/tarifs/")).toBe("tarifs");
    expect(pageVisitee("/artisan/inscription")).toBe("inscription-artisan");
    expect(pageVisitee("/journal/loyer-impaye-que-faire")).toBe("journal");
    expect(pageVisitee("/outils/simulateur")).toBe("outils");
    for (const autre of ["/journalisme", "/proprietaire", "/agence/abc/lots", "/admin/activite", "/artisan", "tarifs", "", null, 42, "/" + "a".repeat(250)]) {
      expect(pageVisitee(autre), String(autre)).toBeNull();
    }
  });

  it("retire paramètres, identifiants, nombres et jetons ; garde les noms lisibles", () => {
    expect(adresseSansIdentifiant(`https://thira.test/agence/${ID}/lots/${ID_TEST}?onglet=baux#x`)).toBe("https://thira.test/agence/:id/lots/:id");
    expect(adresseSansIdentifiant("https://thira.test/invitations/abc?jeton=secret&email=a@b.c")).toBe("https://thira.test/invitations/abc");
    expect(adresseSansIdentifiant("https://thira.test/outils/2044/annee/2025")).toBe("https://thira.test/outils/:id/annee/:id");
    // Le jeton de signature d'une caution : 43 caractères base64url, tirets compris, parfois sans chiffre.
    expect(adresseSansIdentifiant("https://thira.test/signature/caution/Ab-Cd_EfGhIjKlMnOpQrStUvWxYzAbCdEfGhIjKlMnOpQ")).toBe("https://thira.test/signature/caution/:id");
    expect(adresseSansIdentifiant("https://thira.test/signature/caution/abcdefabcdefabcdefabcdef")).toBe("https://thira.test/signature/caution/:id");
    expect(adresseSansIdentifiant("https://thira.test/journal/loyer-impaye-que-faire-en-2026")).toBe("https://thira.test/journal/loyer-impaye-que-faire-en-2026");
    expect(adresseSansIdentifiant("https://thira.test/mentions-legales")).toBe("https://thira.test/mentions-legales");
    expect(adresseSansIdentifiant("pas une adresse")).toBe("");
    expect(cheminSansIdentifiant(`/locataire/${ID}/documents/${ID_TEST}?vue=1`)).toBe("/locataire/:id/documents/:id");
  });

  it("lit la réponse de la base ; une forme inattendue rend null, jamais des zéros", () => {
    const lue = lireActivite(reponse());
    expect(lue?.inscriptions).toEqual({ total: 12, trenteJours: 5, proprietaires: 10, agences: 2 });
    expect(lue?.comptes[1]).toMatchObject({ id: ID_TEST, role: null, derniereAction: null, test: true });
    expect(lue?.pages.detail).toEqual([{ page: "accueil", vues: 90 }, { page: "tarifs", vues: 60 }]);
    expect(lireActivite(null)).toBeNull();
    expect(lireActivite({ ...reponse(), actifs_mois: -1 })).toBeNull();
    expect(lireActivite({ ...reponse(), courriels: { mois: "beaucoup", aujourdhui: 1 } })).toBeNull();
    expect(lireActivite({ ...reponse(), comptes: [{ id: ID }] })).toBeNull();
    expect(lireActivite({ ...reponse(), pages: { ...reponse().pages, detail: "accueil" } })).toBeNull();
    expect(tauxDeRetour({ eligibles: 8, revenus: 6 })).toBe(75);
    expect(tauxDeRetour({ eligibles: 0, revenus: 0 })).toBeNull();
    expect(libelleRoleActivite(null)).toBe("Sans espace");
    expect(libelleRoleActivite("role_inconnu")).toBe("Autre");
  });
});

describe("Vercel Web Analytics, seulement une fois activé", () => {
  // Recette de production du 07/12/2026 : le script chargé sans activation manquait (404 ou page de connexion),
  // et chaque écran relevait une erreur de console.
  it("ne se charge que sur Vercel avec GERIMMO_MESURE_VERCEL=1", () => {
    expect(mesureVercelActive({ VERCEL: "1", GERIMMO_MESURE_VERCEL: "1" })).toBe(true);
    expect(mesureVercelActive({ VERCEL: "1" })).toBe(false);
    expect(mesureVercelActive({ VERCEL: "1", GERIMMO_MESURE_VERCEL: "" })).toBe(false);
    expect(mesureVercelActive({ VERCEL: "1", GERIMMO_MESURE_VERCEL: "true" })).toBe(false);
    expect(mesureVercelActive({ GERIMMO_MESURE_VERCEL: "1" })).toBe(false);
    expect(mesureVercelActive({})).toBe(false);
  });

  it("la mise en page passe par cette règle, jamais par VERCEL seul", () => {
    const mise = fs.readFileSync(path.join(__dirname, "../src/app/layout.tsx"), "utf8");
    expect(mise).toContain("<MesureAudience vercel={mesureVercelActive(process.env)} />");
    expect(mise).not.toMatch(/vercel=\{process\.env\.VERCEL/);
  });
});

describe("la route du compteur de pages vues", () => {
  const appeler = async (corps: string, entetes: Record<string, string> = { "sec-fetch-site": "same-origin" }) => {
    const { POST } = await import("../src/app/api/visite/route");
    return POST(new Request("https://thira.test/api/visite", { method: "POST", body: corps, headers: entetes }));
  };

  it("ajoute une vue à une page publique connue, sous son nom court", async () => {
    const r = await appeler("/tarifs");
    expect(r.status).toBe(204);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(banc.service).toHaveBeenCalledWith("noter_visite", { p_page: "tarifs" });
  });

  it("ignore un écran d'espace, un texte libre et un envoi venu d'un autre site ; répond 204 même si la base échoue", async () => {
    for (const corps of [`/agence/${ID}`, "bonjour", ""]) expect((await appeler(corps)).status).toBe(204);
    expect((await appeler("/", { "sec-fetch-site": "cross-site" })).status).toBe(204);
    expect(banc.service).not.toHaveBeenCalled();
    banc.service.mockRejectedValueOnce(new Error("base fictive indisponible"));
    expect((await appeler("/")).status).toBe(204);
  });
});

describe("la page « Activité » de la console", () => {
  const rendre = async () => {
    const { default: PageActivite } = await import("../src/app/admin/activite/page");
    return rendreServeur(await PageActivite());
  };

  it("affiche les chiffres, la limite des e-mails, les comptes et la marque « test » au superviseur permanent", async () => {
    const html = await rendre();
    expect(html).toContain("Inscriptions");
    expect(html).toContain("75 %");
    // Définition de la mission : parmi les espaces actifs le mois précédent, ceux encore actifs ce mois-ci.
    expect(html).toContain("6 sur 8 espaces actifs le mois dernier, encore actifs ce mois-ci");
    expect(html).toContain("la part des espaces actifs le mois précédent qui le sont encore ce mois-ci");
    expect(html).toMatch(/2\s?500 \/ 3\s?000/);
    expect(html).toContain("20 / 100");
    // 2 500 sur 3 000 : au-delà de 80 % de la limite du mois, la tuile passe à l'ambre et l'alerte s'affiche.
    expect(html).toContain("kpi or");
    expect(html).toContain("approchent de la limite gratuite");
    expect(html).toContain("proprietaire-fictif@example.invalid");
    expect(html).toContain(">Test<");
    expect(html).toContain("Marquer comme test");
    expect(html).toContain("Compter de nouveau");
    // WCAG 2.5.3 (règle axe « label-content-name-mismatch », parcours a11y du 07/12) : le nom accessible du bouton
    // commence par son texte visible, puis désigne le compte.
    expect(html.match(/aria-label="(?:Marquer comme test|Compter de nouveau) : [^"]+@example\.invalid"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).not.toMatch(/aria-label="Marquer (?!comme test : )/);
    expect(html).toContain("Accueil");
  });

  it("sans superviseur permanent : les chiffres, sans bouton ; sans superviseur : rien", async () => {
    banc.permanent = false;
    const html = await rendre();
    expect(html).toContain("Inscriptions");
    expect(html).not.toContain("Marquer comme test");
    banc.superviseur = false;
    const refus = await rendre();
    expect(refus).toContain("Accès réservé à la supervision");
    expect(banc.appels.filter((a) => a.nom === "lire_activite")).toHaveLength(1);
  });

  it("une lecture en échec ou illisible dit « lecture indisponible », jamais zéro", async () => {
    banc.lecture = { data: null, error: { message: "panne fictive" } };
    let html = await rendre();
    expect(html).toContain("lecture indisponible");
    expect(html).not.toContain("Inscriptions");
    banc.lecture = { data: { inscriptions: {} }, error: null };
    html = await rendre();
    expect(html).toContain("lecture indisponible");
  });
});

describe("l'action « Marquer comme test »", () => {
  const formulaire = (champs: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(champs)) f.set(k, v);
    return f;
  };
  const marquer = async (champs: Record<string, string>) => {
    const { marquerCompteTest } = await import("../src/app/actions/activite");
    return marquerCompteTest({}, formulaire(champs));
  };

  it("refuse une demande incomplète et un superviseur non permanent, sans appeler la base", async () => {
    expect(await marquer({ compte: "pas-un-identifiant", test: "oui" })).toEqual({ erreur: "Demande incomplète. Rechargez la page et réessayez." });
    expect(await marquer({ compte: ID, test: "peut-être" })).toMatchObject({ erreur: expect.stringContaining("Demande incomplète") });
    banc.permanent = false;
    expect(await marquer({ compte: ID, test: "oui" })).toMatchObject({ erreur: expect.stringContaining("superviseur permanent") });
    expect(banc.appels.some((a) => a.nom === "marquer_compte_test")).toBe(false);
  });

  it("marque, démarque, dit quand rien ne change, et traduit chaque refus de la base", async () => {
    expect(await marquer({ compte: ID, test: "oui" })).toEqual({ succes: "Compte marqué « test » : il est retiré des chiffres." });
    expect(banc.appels.find((a) => a.nom === "marquer_compte_test")?.args).toEqual({ p_compte: ID, p_test: true });
    expect(banc.revalider).toHaveBeenCalledWith("/admin/activite");
    expect(await marquer({ compte: ID, test: "non" })).toEqual({ succes: "Marque « test » retirée : le compte est de nouveau compté." });
    banc.marquage = { data: false, error: null };
    expect(await marquer({ compte: ID, test: "oui" })).toEqual({ succes: "Ce compte était déjà marqué « test »." });
    banc.marquage = { data: null, error: { message: "Compte introuvable" } };
    expect(await marquer({ compte: ID, test: "oui" })).toEqual({ erreur: "Ce compte n’existe plus. Rechargez la page." });
    banc.marquage = { data: null, error: { message: "Un compte de supervision n'est jamais compté dans l'activité : inutile de le marquer" } };
    expect(await marquer({ compte: ID, test: "oui" })).toMatchObject({ erreur: expect.stringContaining("compte de supervision") });
    banc.marquage = { data: null, error: { message: "panne fictive" } };
    expect(await marquer({ compte: ID, test: "oui" })).toEqual({ erreur: "Le marquage n’a pas pu être enregistré. Réessayez dans un instant." });
  });
});
