import { afterEach, describe, expect, it, vi } from "vitest";
import { creneauxPromotions } from "@/lib/promotions/calendrier";
import { composerPromotion, compterMotsPromotion, erreurTextePromotion, lienPromotion, lireAttributionPromotion, THEMES, themeDisponible, tropSimilaire } from "@/lib/promotions/contenu";
import { publierPhotoFacebook, RefusPhotoFacebook } from "@/lib/facebook";
import { informationsAConfirmer } from "@/lib/revalidation-inscription";

const reglages = { jour_1: 3, jour_2: 7, heure_1: "18:30", heure_2: "18:00" };
const id = "44444444-4444-4444-a444-444444444444";
const enLigne = () => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("GERIMMO_MODE", "commercial");
  vi.stubEnv("GERIMMO_PREPRODUCTION_VALIDEE", "");
  vi.stubEnv("GERIMMO_PILOTE_LIMITE", "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.thirahome.fr");
  vi.stubEnv("META_FACEBOOK_PAGE_ID", "123");
  vi.stubEnv("META_FACEBOOK_PAGE_ACCESS_TOKEN", "test-token");
};
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("créneaux promotionnels et sujets", () => {
  it("donne huit prochaines promotions, distinctes des articles et à l’heure de Paris", () => {
    const creneaux = creneauxPromotions(reglages, [2, 5], new Date("2026-12-15T12:00:00Z"));
    expect(creneaux).toHaveLength(8);
    expect(creneaux[0]).toEqual({ jour: "2026-12-16", programmee_le: "2026-12-16T17:30:00.000Z" });
    expect(creneaux[1]).toEqual({ jour: "2026-12-20", programmee_le: "2026-12-20T17:00:00.000Z" });
    expect(creneauxPromotions(reglages, [3, 5], new Date("2026-12-15T12:00:00Z"))).toHaveLength(4);
    expect(creneauxPromotions(reglages, [2, 5], new Date("2026-03-28T07:00:00Z"), 3)[0].programmee_le).toBe("2026-03-29T16:00:00.000Z");
  });

  it("compose huit contenus et variantes distincts, sans service de génération", () => {
    const creneaux = creneauxPromotions(reglages, [2, 5], new Date("2026-12-15T12:00:00Z"));
    const historique: { theme: string; texte: string }[] = [];
    for (const { jour } of creneaux) {
      const post = composerPromotion(jour, historique, { gratuit: true, signature: false });
      expect(post).not.toBeNull();
      expect(post!.theme).not.toBe("signature");
      for (const texte of [post!.texte, post!.texte_groupe]) {
        expect(compterMotsPromotion(texte)).toBeGreaterThanOrEqual(50);
        expect(compterMotsPromotion(texte)).toBeLessThanOrEqual(100);
        expect(erreurTextePromotion(texte, true)).toBeNull();
      }
      expect(historique.every(a => a.theme !== post!.theme && !tropSimilaire(a.texte, post!.texte))).toBe(true);
      historique.unshift(post!);
    }
  });

  it("retire les promesses obsolètes et respecte les capacités effectives", () => {
    const caps = { gratuit: false, signature: false };
    expect(themeDisponible(THEMES.find(t => t.id === "lancement")!, caps, "2026-12-15")).toBe(false);
    expect(themeDisponible(THEMES.find(t => t.id === "signature")!, caps, "2026-12-15")).toBe(false);
    expect(themeDisponible(THEMES.find(t => t.id === "nouveaute")!, caps, "2026-12-09")).toBe(false);
    const publication = composerPromotion("2026-12-15", [], caps);
    expect(publication?.gratuit).toBe(false);
    expect(erreurTextePromotion(publication!.texte + " Gratuit à vie.", true)).toBeTruthy();
    expect(erreurTextePromotion(publication!.texte + " Prix pendant un essai de deux mois.", true)).toBeTruthy();
  });

  it("attribue les inscriptions du premier profil aux deux UTM distincts", () => {
    for (const audience of ["page", "groupe"] as const) {
      const lien = new URL(lienPromotion(id, audience));
      expect(lien.origin).toBe("https://www.thirahome.fr");
      expect(lien.pathname).toBe("/inscription");
      const marqueur = lien.searchParams.get("utm_content");
      expect(lireAttributionPromotion(marqueur)).toEqual({ audience, id });
      expect(informationsAConfirmer({ espace: "proprietaire_direct", promotion_facebook: marqueur }).promotion_facebook).toBe(marqueur);
      expect(informationsAConfirmer({ espace: "artisan", promotion_facebook: marqueur }).promotion_facebook).toBeUndefined();
    }
    expect(lireAttributionPromotion("groupe_non-uuid")).toBeNull();
  });
});

describe("transport Facebook avec réponses fictives", () => {
  const message = "Annonce fictive";
  const octets = new Uint8Array([255, 216, 255]);
  it("n’ouvre aucune connexion depuis un aperçu ou un poste local", async () => {
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    vi.stubEnv("VERCEL_ENV", "preview");
    const reserver = vi.fn();
    await expect(publierPhotoFacebook(message, octets, reserver)).rejects.toBeInstanceOf(RefusPhotoFacebook);
    expect(transport).not.toHaveBeenCalled();
    expect(reserver).not.toHaveBeenCalled();
  });

  it("réserve avant le seul POST photo et attend une preuve de Page", async () => {
    enLigne();
    const appels: string[] = [];
    const transport = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method !== "POST") return Response.json({ data: [] });
      appels.push("POST");
      expect(init.body).toBeInstanceOf(FormData);
      expect((init.body as FormData).get("caption")).toBe(message);
      expect((init.body as FormData).get("published")).toBe("true");
      return Response.json({ id: "987", post_id: "123_987" });
    });
    vi.stubGlobal("fetch", transport);
    await expect(publierPhotoFacebook(message, octets, async () => { appels.push("réservation"); })).resolves.toBe("123_987");
    expect(appels).toEqual(["réservation", "POST"]);
  });

  it("différencie un refus explicite d’une confirmation perdue", async () => {
    enLigne();
    const meta = vi.fn(async (_url: string, init?: RequestInit) => init?.method === "POST"
      ? Response.json({ error: { code: 4 } }, { status: 429 }) : Response.json({ data: [] }));
    vi.stubGlobal("fetch", meta);
    await expect(publierPhotoFacebook(message, octets, async () => {})).rejects.toMatchObject({ transitoire: true });
    meta.mockImplementation(async (_url, init) => init?.method === "POST" ? Response.json({ id: "987" }) : Response.json({ data: [] }));
    await expect(publierPhotoFacebook(message, octets, async () => {})).rejects.not.toBeInstanceOf(RefusPhotoFacebook);
  });
});
