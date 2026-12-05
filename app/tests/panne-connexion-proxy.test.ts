/**
 * UNE PANNE N'EST PAS UNE DÉCONNEXION — audit des écrans du 05/12/2026, T-01 (n° 10 des points à décider, accord du
 * dirigeant le 05/12 : « Ok pour le plan »).
 *
 * Sur le banc, base puis service d'accès arrêtés, les trois rôles étaient renvoyés à la connexion avec « Connectez-vous
 * pour ouvrir la page demandée », sans un mot sur la panne : le contrôle de session ne lisait pas l'erreur de
 * `getUser()`. Un service muet (réseau coupé, 5xx, réponse illisible) donne maintenant une page « momentanément
 * indisponible » (503) qui garde la session ; une session absente ou refusée renvoie toujours à la connexion.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError, AuthUnknownError } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({ client: vi.fn(), signOut: vi.fn(), getUser: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.client }));
import { proxy } from "../src/proxy";

function preparer(erreur: unknown, cookiesRenouveles: { name: string; value: string }[] = []) {
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: erreur });
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.client.mockImplementation(
    (_url: unknown, _cle: unknown, options: { cookies: { setAll: (c: { name: string; value: string }[]) => void } }) => {
      if (cookiesRenouveles.length) options.cookies.setAll(cookiesRenouveles);
      return { auth: { getUser: mocks.getUser, signOut: mocks.signOut } };
    }
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GERIMMO_SESSION_SECRET", "secret-fictif-local");
});
afterEach(() => vi.unstubAllEnvs());

const PAGES_PRIVEES = ["/espaces", "/locataire/org-fictive", "/artisan", "/admin"];

describe("service de connexion muet : la page dit la panne et garde la session", () => {
  it.each([
    ["réseau coupé", new AuthRetryableFetchError("fetch failed", 0)],
    ["erreur 503 du service", new AuthRetryableFetchError("Service Unavailable", 503)],
    ["erreur 500 du service", new AuthRetryableFetchError("Internal Server Error", 500)],
    ["réponse illisible", new AuthUnknownError("Unexpected token <", new Error("json"))],
  ])("%s : 503 « momentanément indisponible », pas de renvoi à la connexion", async (_cas, erreur) => {
    preparer(erreur);
    for (const chemin of PAGES_PRIVEES) {
      const r = await proxy(new NextRequest(`https://gerimmo.test${chemin}`));
      expect(r.status).toBe(503);
      expect(r.headers.get("location")).toBeNull();
      expect(r.headers.get("retry-after")).toBe("30");
      expect(r.headers.get("content-type")).toContain("text/html");
      const page = await r.text();
      expect(page).toContain("Gerimmo est momentanément indisponible");
      expect(page).toContain("Votre session n’a pas été fermée et vos données sont conservées.");
      expect(page).toContain('<a href="">Réessayer</a>');
      expect(page).not.toContain("Connectez-vous");
    }
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("une action envoyée pendant la panne n'est pas redirigée vers la connexion", async () => {
    preparer(new AuthRetryableFetchError("fetch failed", 0));
    const r = await proxy(new NextRequest("https://gerimmo.test/espaces", { method: "POST" }));
    expect(r.status).toBe(503);
    expect(r.headers.get("location")).toBeNull();
  });

  it("les cookies de session renouvelés avant la panne sont gardés", async () => {
    preparer(new AuthRetryableFetchError("fetch failed", 0), [{ name: "session-renouvelee", value: "valeur-fictive" }]);
    const r = await proxy(new NextRequest("https://gerimmo.test/espaces"));
    expect(r.status).toBe(503);
    expect(r.cookies.get("session-renouvelee")?.value).toBe("valeur-fictive");
  });

  it("rien de l'adresse demandée n'est recopié dans la page", async () => {
    preparer(new AuthRetryableFetchError("fetch failed", 0));
    const r = await proxy(new NextRequest("https://gerimmo.test/espaces?x=%3Cscript%3Ealert(1)%3C%2Fscript%3E"));
    const page = await r.text();
    expect(page).not.toContain("<script");
    expect(page).not.toContain("alert(1)");
  });

  it("la page de connexion et le site public restent ouverts pendant la panne", async () => {
    preparer(new AuthRetryableFetchError("fetch failed", 0));
    for (const chemin of ["/connexion", "/", "/tarifs"]) {
      const r = await proxy(new NextRequest(`https://gerimmo.test${chemin}`));
      expect(r.status).toBe(200);
      expect(r.headers.get("location")).toBeNull();
    }
  });

  it("une adresse inconnue reste une page introuvable", async () => {
    preparer(new AuthRetryableFetchError("fetch failed", 0));
    const r = await proxy(new NextRequest("https://gerimmo.test/adresse-qui-n-existe-pas"));
    expect(r.status).toBe(404);
  });
});

describe("session absente ou refusée : la connexion, comme avant", () => {
  it.each([
    ["aucune session", new AuthSessionMissingError()],
    ["session refusée par le service (403)", new AuthApiError("Session from session_id claim in JWT does not exist", 403, "session_not_found")],
    ["jeton refusé (401)", new AuthApiError("invalid JWT", 401, "bad_jwt")],
  ])("%s : renvoi à la connexion avec la page demandée", async (_cas, erreur) => {
    preparer(erreur);
    const r = await proxy(new NextRequest("https://gerimmo.test/espaces"));
    expect(r.status).toBe(307);
    const cible = new URL(r.headers.get("location")!);
    expect(cible.pathname).toBe("/connexion");
    expect(cible.searchParams.get("suite")).toBe("/espaces");
  });
});
