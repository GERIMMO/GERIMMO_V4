/**
 * Décision D29 B (fiche DES-A-11 du 13/10/2026) : l'adresse du propriétaire reste FACULTATIVE à l'inscription, mais sur
 * « Mes lots » vide, quand il manque de quoi le désigner comme bailleur, le bouton annonce l'adresse à indiquer au lieu de
 * promettre seulement « Créer mon premier bien ». Le bouton reprend la même règle que la porte de « Créer un lot », où ces
 * coordonnées se remplissent sur place depuis le 20/11/2026 (coordonnees-bailleur-sur-place.test.ts).
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { boutonPremierBien, doitLireLeProfilBailleur, elementsManquantsDuBailleur } from "../src/lib/profil-bailleur";

// Les écrans sont RENDUS (pas lus comme du texte) avec un faux accès : la décision du bouton de « Mes lots » vide et la
// porte de « Créer un lot » se vérifient sur ce que la personne voit. Le formulaire de création, lui, est remplacé par
// une pastille : seul compte ici le choix entre la porte et le formulaire.
const banc = vi.hoisted(() => ({ acces: vi.fn() }));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: banc.acces }));
vi.mock("@/app/actions/auth", () => ({ inscrireProprietaire: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/agence/org-1/parc",
  useSearchParams: () => new URLSearchParams(),
  notFound: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("@/app/agence/[orgId]/parc/nouveau/formulaire-avec-brouillon", () => ({
  FormulaireAvecBrouillon: () => createElement("form", { "data-test": "formulaire-de-creation" }),
}));
import PageParc from "@/app/agence/[orgId]/parc/page";
import PageNouveauBien from "@/app/agence/[orgId]/parc/nouveau/page";
import PageInscription from "@/app/inscription/page";

describe("ce qui manque pour désigner le propriétaire comme bailleur", () => {
  const complet = { address_line1: "12 rue des Lilas", postal_code: "75011", city: "Paris", email_contact: "a@exemple.fr" };

  it("ne manque rien quand adresse, code postal, ville et e-mail sont là", () => {
    expect(elementsManquantsDuBailleur(complet)).toEqual([]);
  });

  it("nomme l'adresse dès qu'un de ses trois champs manque ou n'est que des espaces", () => {
    expect(elementsManquantsDuBailleur({ ...complet, address_line1: null })).toEqual(["votre adresse"]);
    expect(elementsManquantsDuBailleur({ ...complet, postal_code: "" })).toEqual(["votre adresse"]);
    expect(elementsManquantsDuBailleur({ ...complet, city: "   " })).toEqual(["votre adresse"]);
  });

  it("nomme l'e-mail de contact quand il manque", () => {
    expect(elementsManquantsDuBailleur({ ...complet, email_contact: null })).toEqual(["votre e-mail de contact"]);
  });

  it("nomme les deux, dans cet ordre, pour un profil absent ou vide", () => {
    expect(elementsManquantsDuBailleur(null)).toEqual(["votre adresse", "votre e-mail de contact"]);
    expect(elementsManquantsDuBailleur(undefined)).toEqual(["votre adresse", "votre e-mail de contact"]);
    expect(elementsManquantsDuBailleur({})).toEqual(["votre adresse", "votre e-mail de contact"]);
  });
});

describe("quand lire le profil pour choisir le bouton de « Mes lots » vide", () => {
  const vide = { role: "proprietaire_direct", erreurBiens: false, portefeuille: false, nbBiensVisibles: 0, nbBiensRetires: 0 };

  it("le lit pour un propriétaire direct devant un parc vide et lisible", () => {
    expect(doitLireLeProfilBailleur(vide)).toBe(true);
  });

  it("ne le lit dans aucun autre cas", () => {
    expect(doitLireLeProfilBailleur({ ...vide, role: "admin_agence" })).toBe(false);
    expect(doitLireLeProfilBailleur({ ...vide, role: "agent" })).toBe(false);
    expect(doitLireLeProfilBailleur({ ...vide, erreurBiens: true })).toBe(false);
    expect(doitLireLeProfilBailleur({ ...vide, portefeuille: true })).toBe(false);
    expect(doitLireLeProfilBailleur({ ...vide, nbBiensVisibles: 1 })).toBe(false);
    expect(doitLireLeProfilBailleur({ ...vide, nbBiensRetires: 1 })).toBe(false);
  });
});

describe("le bouton de « Mes lots » vide : toute la table de vérité", () => {
  const BASE = "/agence/org-1";
  const manque = ["votre adresse"];

  it("annonce le détour quand la lecture a réussi et qu'il manque quelque chose", () => {
    expect(boutonPremierBien({ base: BASE, manquants: manque, erreurLecture: false })).toEqual({
      libelle: "Indiquer mon adresse et créer mon premier bien",
      href: "/agence/org-1/parc/nouveau",
      detourParProfil: true,
    });
    expect(boutonPremierBien({ base: BASE, manquants: ["votre adresse", "votre e-mail de contact"], erreurLecture: false }).detourParProfil).toBe(true);
  });

  it("garde « Créer mon premier bien » quand rien ne manque", () => {
    expect(boutonPremierBien({ base: BASE, manquants: [], erreurLecture: false })).toEqual({
      libelle: "Créer mon premier bien",
      href: "/agence/org-1/parc/nouveau",
      detourParProfil: false,
    });
  });

  it("garde « Créer mon premier bien » quand la lecture du profil a échoué, même si tout paraît manquer", () => {
    expect(boutonPremierBien({ base: BASE, manquants: ["votre adresse", "votre e-mail de contact"], erreurLecture: true }).detourParProfil).toBe(false);
    expect(boutonPremierBien({ base: BASE, manquants: manque, erreurLecture: true }).libelle).toBe("Créer mon premier bien");
    expect(boutonPremierBien({ base: BASE, manquants: [], erreurLecture: true }).libelle).toBe("Créer mon premier bien");
  });

  it("compose ses deux liens à partir de l'adresse de l'espace qu'on lui donne (D27 : /espace pour un propriétaire direct)", () => {
    expect(boutonPremierBien({ base: "/espace/org-1", manquants: manque, erreurLecture: false }).href).toBe("/espace/org-1/parc/nouveau");
    expect(boutonPremierBien({ base: "/espace/org-1", manquants: [], erreurLecture: false }).href).toBe("/espace/org-1/parc/nouveau");
  });
});

// ── Les écrans rendus, avec un faux accès aux données ───────────────────────────────────────────────────────────
type Reponse = { data: unknown; error: unknown; count?: number | null };

/** Tables distinctes, compte exact avant pagination et plages inclusives comme l'API réelle. */
function fauxClient(reponses: Record<string, Reponse>) {
  const tablesLues: string[] = [];
  const chaine = (table: string, compteExact = false): unknown => {
    let compter = compteExact;
    let plage: [number, number] | null = null;
    const ordres: string[] = [];
    const p: unknown = new Proxy(() => undefined, {
      get: (_, nom) => {
        if (nom === "select") return (_colonnes: string, options?: { count?: string }) => { compter = options?.count === "exact"; return p; };
        if (nom === "range") return (debut: number, fin: number) => { plage = [debut, fin]; return p; };
        if (nom === "order") return (colonne: string) => { ordres.push(colonne); return p; };
        if (nom === "then") return (ok: (r: Reponse) => unknown, ko: (e: unknown) => unknown) => {
          const retour = reponses[table] ?? { data: [], error: null };
          let data = retour.data;
          const count = compter ? retour.count !== undefined ? retour.count : retour.error ? null : Array.isArray(data) ? data.length : data == null ? 0 : 1 : null;
          if (Array.isArray(data)) {
            data = [...data].sort((a, b) => { for (const colonne of ordres) { const comparaison = String(a[colonne] ?? "").localeCompare(String(b[colonne] ?? "")); if (comparaison) return comparaison; } return 0; });
            if (plage) data = (data as unknown[]).slice(plage[0], plage[1] + 1);
          }
          return Promise.resolve({ ...retour, data, count }).then(ok, ko);
        };
        return () => p;
      },
      apply: () => p,
    });
    return p;
  };
  return {
    tablesLues,
    supabase: {
      from: (table: string) => {
        tablesLues.push(table);
        return chaine(table);
      },
      rpc: (nom: string, _args?: unknown, options?: { count?: string }) => chaine(nom, options?.count === "exact"),
    },
  };
}

const COMPLET = { address_line1: "12 rue des Lilas", postal_code: "75011", city: "Paris", email_contact: "a@exemple.fr" };
const bien = (extra: Record<string, unknown> = {}) => ({
  id: "bien-1", nom: "Rue des Lilas", type: "appartement", address_line1: "12 rue des Lilas", postal_code: "75011", city: "Paris",
  organization_id: "org-1", archived_at: null,
  ...extra,
});
const lot = () => ({ id: "lot-1", organization_id: "org-1", bien_id: "bien-1", nom: "Lot unique", etat: "brouillon", meuble: false, surface_m2: null, pieces: null, identifiant_fiscal: null, chauffage: null, eau_chaude: null, locaux_privatifs: null, description: null });
const OK = (data: unknown): Reponse => ({ data, error: null });
const PANNE: Reponse = { data: null, error: { message: "indisponible" } };

function acces(role: string, reponses: Record<string, Reponse>) {
  const faux = fauxClient(reponses);
  banc.acces.mockResolvedValue({ supabase: faux.supabase, user: { id: "compte-1" }, role, estProprietaire: role === "proprietaire_direct" });
  return faux;
}
const rendreParc = async () => renderToStaticMarkup(await PageParc({ params: Promise.resolve({ orgId: "org-1" }), searchParams: Promise.resolve({}) } as never));
const rendreNouveau = async () => renderToStaticMarkup(await PageNouveauBien({ params: Promise.resolve({ orgId: "org-1" }) } as never));
// La racine des adresses (« /agence » ; « /espace » pour un propriétaire direct une fois la décision D27 en place) n'est
// pas l'objet de ces tests, qui disent OÙ mène chaque bouton : elle est ramenée à « /agence ». D27 a ses propres tests.
const liens = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
  href: m[1].replaceAll("&amp;", "&").replace(/^\/espace\//, "/agence/"),
  texte: m[2].replace(/<[^>]*>/g, "").trim(),
}));

beforeEach(() => banc.acces.mockReset());

describe("« Mes lots » vide (D29 B) : le bouton que voit le propriétaire", () => {
  it("annonce l'adresse à indiquer quand elle manque, et le lien mène à « Ajouter un bien », où elle se remplit", async () => {
    acces("proprietaire_direct", { biens: OK([]), organizations: OK({ ...COMPLET, address_line1: null }) });
    const html = await rendreParc();
    expect(html).toContain("Votre parc est vide");
    expect(liens(html)).toContainEqual({ href: "/agence/org-1/parc/nouveau", texte: "Indiquer mon adresse et créer mon premier bien" });
    expect(html).not.toContain(">Créer mon premier bien<");
  });

  it("annonce le détour aussi quand seul l'e-mail de contact manque", async () => {
    acces("proprietaire_direct", { biens: OK([]), organizations: OK({ ...COMPLET, email_contact: "" }) });
    expect(liens(await rendreParc())).toContainEqual({ href: "/agence/org-1/parc/nouveau", texte: "Indiquer mon adresse et créer mon premier bien" });
  });

  it("garde « Créer mon premier bien » quand le profil est complet", async () => {
    acces("proprietaire_direct", { biens: OK([]), organizations: OK(COMPLET) });
    const html = await rendreParc();
    expect(liens(html)).toContainEqual({ href: "/agence/org-1/parc/nouveau", texte: "Créer mon premier bien" });
    expect(html).not.toContain("Indiquer mon adresse");
  });

  it("garde « Créer mon premier bien » quand le profil est illisible : la porte de « Créer un lot » décidera", async () => {
    acces("proprietaire_direct", { biens: OK([]), organizations: PANNE });
    const html = await rendreParc();
    expect(liens(html)).toContainEqual({ href: "/agence/org-1/parc/nouveau", texte: "Créer mon premier bien" });
    expect(html).not.toContain("Indiquer mon adresse");
  });

  it("ne lit le profil que pour un propriétaire direct : l'agence et son agent gardent leur écran", async () => {
    for (const role of ["admin_agence", "agent"]) {
      const faux = acces(role, { biens: OK([]), organizations: OK({}) });
      const html = await rendreParc();
      expect(faux.tablesLues, role).not.toContain("organizations");
      expect(html, role).not.toContain("Indiquer mon adresse");
    }
    // L'admin d'agence voit bien « Créer mon premier bien » ; l'agent, devant un portefeuille vide, « Ajouter un bien ».
    acces("admin_agence", { biens: OK([]) });
    expect(liens(await rendreParc())).toContainEqual({ href: "/agence/org-1/parc/nouveau", texte: "Créer mon premier bien" });
  });

  it("ne lit pas le profil, et ne l'annonce pas, quand le parc a un bien visible", async () => {
    const faux = acces("proprietaire_direct", { biens: OK([bien()]), lots: OK([lot()]), organizations: OK({}) });
    const html = await rendreParc();
    expect(faux.tablesLues).not.toContain("organizations");
    expect(html).not.toContain("Indiquer mon adresse");
    expect(html).not.toContain("Votre parc est vide");
  });

  it("n'annonce rien quand le parc ne contient que des biens retirés : ce n'est pas l'état vide du premier bien", async () => {
    const faux = acces("proprietaire_direct", { biens: OK([bien({ archived_at: "2026-10-01T08:00:00Z" })]), organizations: OK({}) });
    const html = await rendreParc();
    expect(faux.tablesLues).not.toContain("organizations");
    expect(html).not.toContain("Indiquer mon adresse");
    expect(html).not.toContain("Votre parc est vide");
  });

  it("n'annonce rien quand le parc est illisible : ni état vide, ni bouton de création", async () => {
    const faux = acces("proprietaire_direct", { biens: PANNE, organizations: OK({}) });
    const html = await rendreParc();
    expect(faux.tablesLues).not.toContain("organizations");
    expect(html).not.toContain("Indiquer mon adresse");
    expect(html).not.toContain("Créer mon premier bien");
  });
});

describe("« Créer un lot » (D29 B) : la porte devant le formulaire", () => {
  it("profil incomplet : les coordonnées manquantes se demandent sur place, le profil complet reste proposé, et le formulaire du bien n'est pas affiché", async () => {
    acces("proprietaire_direct", { organizations: OK({ ...COMPLET, address_line1: null, email_contact: null }) });
    const html = await rendreNouveau();
    expect(html).toContain("D&#x27;abord, vos coordonnées de bailleur");
    expect(html).toContain("Il manque votre adresse et votre e-mail de contact.");
    for (const nom of ["address_line1", "postal_code", "city", "email_contact"]) expect(html, nom).toMatch(new RegExp(`<input[^>]*name="${nom}"`));
    expect(liens(html)).toContainEqual({ href: "/agence/org-1/profil?retour=nouveau-lot", texte: "Compléter tout mon profil" });
    expect(html).not.toContain("formulaire-de-creation");
  });

  it("profil incomplet : les valeurs déjà connues sont reprises dans les champs", async () => {
    acces("proprietaire_direct", { organizations: OK({ ...COMPLET, address_line1: null }) });
    const html = await rendreNouveau();
    expect(html).toMatch(/<input[^>]*name="city"[^>]*value="Paris"|<input[^>]*value="Paris"[^>]*name="city"/);
    expect(html).toMatch(/<input[^>]*name="email_contact"[^>]*value="a@exemple.fr"|<input[^>]*value="a@exemple.fr"[^>]*name="email_contact"/);
  });

  it("n'annonce que le premier manque quand un seul manque", async () => {
    acces("proprietaire_direct", { organizations: OK({ ...COMPLET, postal_code: " " }) });
    expect(await rendreNouveau()).toContain("Il manque votre adresse.");
    acces("proprietaire_direct", { organizations: OK({ ...COMPLET, email_contact: null }) });
    const html = await rendreNouveau();
    expect(html).toContain("Il manque votre e-mail de contact.");
    expect(html).not.toContain("votre adresse");
  });

  it("profil complet : le formulaire s'affiche, sans écran d'attente", async () => {
    acces("proprietaire_direct", { organizations: OK(COMPLET) });
    const html = await rendreNouveau();
    expect(html).toContain("formulaire-de-creation");
    expect(html).not.toContain("vos coordonnées de bailleur");
    expect(html).not.toContain("Compléter tout mon profil");
  });

  it("la porte ne concerne que le propriétaire direct : l'agence crée un lot sans lire ce profil", async () => {
    const faux = acces("admin_agence", { organizations: OK({}) });
    const html = await rendreNouveau();
    expect(faux.tablesLues).not.toContain("organizations");
    expect(html).toContain("formulaire-de-creation");
    expect(html).not.toContain("vos coordonnées de bailleur");
  });

  it("« Mes lots » vide et « Créer un lot » ne se contredisent pas : même profil, même verdict", async () => {
    for (const profil of [COMPLET, { ...COMPLET, city: null }, { ...COMPLET, email_contact: null }, {}]) {
      acces("proprietaire_direct", { biens: OK([]), organizations: OK(profil) });
      const annonceLeDetour = liens(await rendreParc()).some((l) => l.texte === "Indiquer mon adresse et créer mon premier bien");
      const portePosee = !(await rendreNouveau()).includes("formulaire-de-creation");
      expect(annonceLeDetour, JSON.stringify(profil)).toBe(portePosee);
    }
  });
});

describe("l'inscription du propriétaire (D29 B)", () => {
  it("diffère les coordonnées à la création du bien sans retirer le contrôle du profil bailleur", async () => {
    const inscription = renderToStaticMarkup(await PageInscription({ searchParams: Promise.resolve({ parrain: "ABCD1234" }), params: Promise.resolve({}) }));
    const champ = (nom: string) => inscription.match(/<input\b[^>]*>/g)?.find(tag => tag.includes(`name="${nom}"`));
    expect(champ("nom")).toContain('required=""');
    expect(champ("email")).toContain('required=""');
    expect(champ("email")).toContain('type="email"');
    expect(inscription).toContain('name="qualite"');
    expect(inscription).toContain('value="ABCD1234"');
    expect(inscription).toContain('href="/conditions"');
    // Thira, phase 5 (07/12/2026) : « sans carte ni abonnement automatique » laisse la place au texte du dirigeant sur
    // la période de lancement gratuite (lib/lancement.ts), qui porte la même promesse.
    expect(inscription).toContain("rien ne sera jamais prélevé sans votre accord");
    expect(inscription).toContain("data-lancement-gratuit");
    expect(inscription).not.toMatch(/name="(?:adresse|code_postal|ville|telephone)"/);
    acces("proprietaire_direct", { organizations: OK({ ...COMPLET, address_line1: null }) });
    const avantPremierBien = await rendreNouveau();
    expect(avantPremierBien).toContain("vos coordonnées de bailleur");
    expect(avantPremierBien).not.toContain("formulaire-de-creation");
  });
});
