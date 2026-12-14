/**
 * La bascule vers www.thirahome.fr (décision du dirigeant, 08/12/2026 : « Bascule les deux »).
 *  1. une page demandée sur l'ancienne adresse est renvoyée vers l'adresse définitive, chemin et paramètres gardés ;
 *  2. rien n'est renvoyé tant que la configuration n'est pas l'adresse définitive (avant la bascule, retour arrière) ;
 *  3. les appels de serveurs (/api : webhooks, contrôle de santé) et les envois restent servis sur l'ancienne adresse ;
 *  4. la nouvelle adresse, l'adresse Vercel et tout autre hôte ne sont jamais renvoyés (pas de boucle).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ client: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.client }));
import { proxy } from "../src/proxy";
import { ORIGINE_DEFINITIVE_SITE, ORIGINE_PRODUCTION_HISTORIQUE, renvoiVersAdresseDefinitive } from "../src/lib/site";

const avant = process.env.NEXT_PUBLIC_SITE_URL;
const page = (hote: string, chemin = "/", recherche = "", methode = "GET") => ({ hote, methode, chemin, recherche });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.client.mockReturnValue({ auth: { getUser: async () => ({ data: { user: null } }) } });
});
afterEach(() => {
  if (avant === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = avant;
});

describe("la règle de renvoi", () => {
  it("renvoie une page de l'ancienne adresse, avec ou sans www, chemin et paramètres gardés", () => {
    expect(ORIGINE_DEFINITIVE_SITE).toBe("https://www.thirahome.fr");
    expect(ORIGINE_PRODUCTION_HISTORIQUE).toBe("https://www.gerimmo.app");
    const d = ORIGINE_DEFINITIVE_SITE;
    expect(renvoiVersAdresseDefinitive(page("www.gerimmo.app", "/tarifs", "?offre=1"), d)).toBe("https://www.thirahome.fr/tarifs?offre=1");
    expect(renvoiVersAdresseDefinitive(page("gerimmo.app", "/"), d)).toBe("https://www.thirahome.fr/");
    expect(renvoiVersAdresseDefinitive(page("WWW.Gerimmo.App:443", "/connexion"), d)).toBe("https://www.thirahome.fr/connexion");
    expect(renvoiVersAdresseDefinitive(page("www.gerimmo.app", "/auth/confirm", "?token_hash=abc&type=recovery&next=%2Fespaces"), d))
      .toBe("https://www.thirahome.fr/auth/confirm?token_hash=abc&type=recovery&next=%2Fespaces");
    expect(renvoiVersAdresseDefinitive(page("www.gerimmo.app", "/journal", "", "HEAD"), d)).toBe("https://www.thirahome.fr/journal");
  });

  it("ne renvoie rien tant que la configuration n'est pas l'adresse définitive", () => {
    for (const configuree of [null, "https://www.gerimmo.app", "https://www.thirahome.fr/", "http://www.thirahome.fr", "https://thirahome.fr"]) {
      expect(renvoiVersAdresseDefinitive(page("www.gerimmo.app", "/tarifs"), configuree), String(configuree)).toBeNull();
    }
  });

  it("garde sur l'ancienne adresse les appels de serveurs et les envois", () => {
    const d = ORIGINE_DEFINITIVE_SITE;
    for (const chemin of ["/api", "/api/sante", "/api/stripe/webhook", "/api/zoho-sign/webhook", "/api/resend/suivi", "/api/resend/contact", "/api/cron/equipes"]) {
      expect(renvoiVersAdresseDefinitive(page("www.gerimmo.app", chemin), d), chemin).toBeNull();
    }
    for (const methode of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      expect(renvoiVersAdresseDefinitive(page("www.gerimmo.app", "/connexion", "", methode), d), methode).toBeNull();
    }
    // « /apiculture » n'est pas un appel de serveur.
    expect(renvoiVersAdresseDefinitive(page("www.gerimmo.app", "/apiculture"), d)).toBe("https://www.thirahome.fr/apiculture");
  });

  it("ne renvoie jamais la nouvelle adresse, l'adresse Vercel ni un autre hôte", () => {
    const d = ORIGINE_DEFINITIVE_SITE;
    for (const hote of ["www.thirahome.fr", "thirahome.fr", "gerimmo-v4-gerimmo.vercel.app", "gerimmo.app.evil.test", "evilgerimmo.app", "localhost:3000", "", null]) {
      expect(renvoiVersAdresseDefinitive({ hote, methode: "GET", chemin: "/", recherche: "" }, d), String(hote)).toBeNull();
    }
  });
});

describe("le proxy", () => {
  it("après la bascule : une page de l'ancienne adresse part en 307 vers la nouvelle, sans cache", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    const r = await proxy(new NextRequest("https://www.gerimmo.app/agence/123/biens?vue=liste", { headers: { host: "www.gerimmo.app" } }));
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("https://www.thirahome.fr/agence/123/biens?vue=liste");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(mocks.client).not.toHaveBeenCalled();
  });

  it("après la bascule : un webhook sur l'ancienne adresse est servi, sans renvoi", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    const r = await proxy(new NextRequest("https://www.gerimmo.app/api/stripe/webhook", { method: "POST", headers: { host: "www.gerimmo.app" } }));
    expect(r.headers.get("location")).toBeNull();
    expect(r.status).toBe(200);
  });

  it("après la bascule : la nouvelle adresse est servie normalement", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    const r = await proxy(new NextRequest("https://www.thirahome.fr/agence/123/biens", { headers: { host: "www.thirahome.fr" } }));
    expect(r.headers.get("location")).toContain("/connexion?suite=%2Fagence%2F123%2Fbiens");
    expect(r.headers.get("location")).not.toContain("gerimmo");
  });

  it("avant la bascule : l'ancienne adresse est servie normalement", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.gerimmo.app";
    const r = await proxy(new NextRequest("https://www.gerimmo.app/tarifs", { headers: { host: "www.gerimmo.app" } }));
    expect(r.headers.get("location")).toBeNull();
    expect(r.status).toBe(200);
  });
});
