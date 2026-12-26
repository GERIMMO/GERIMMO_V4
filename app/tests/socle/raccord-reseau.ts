import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { expect, vi } from "vitest";
import * as serveur from "@/lib/supabase/server";
import PageInscriptionArtisan from "@/app/artisan/inscription/page";
import { ReglageVisibilite } from "@/app/artisan/entreprise/reglages-entreprise";
import { inscrireMonEntreprise } from "@/app/actions/artisan";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

export async function verifierChoixReseau() {
  const page = async () => renderToStaticMarkup(await PageInscriptionArtisan({
    searchParams: Promise.resolve({}), params: Promise.resolve({}),
  }));
  const formulaire = new FormData();
  for (const [cle,valeur] of Object.entries({
    raison_sociale: "Démo fictive", siret: "00000000000000", telephone: "0600000000",
    metiers: "plomberie", codes_postaux: "75011", diffusion_profil: "publique",
  })) formulaire.set(cle,valeur);
  const creer = vi.spyOn(serveur,"createClient");
  const envoyer = vi.fn().mockResolvedValue({ error: null });
  const auth = { getUser: async () => ({ data: { user: { id: "artisan-fictif" } } }) };
  const rpc = (nom: string,p: unknown) => nom === "mon_artisan" ? { data: [] } : envoyer(nom,p);
  try {
    creer.mockResolvedValue({ auth, rpc } as unknown as Awaited<ReturnType<typeof serveur.createClient>>);
    const base = new URL(process.env.SOCLE_TEST_DB!.replace(/^postgres:/,"postgresql:"));
    base.password = "";
    vi.stubEnv("SOCLE_TEST_DB",base.href);
    vi.stubEnv("SUPALOCAL_DB",base.href);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL","http://localhost:3000");
    vi.stubEnv("GERIMMO_PARCOURS_LOCAL","1");
    expect(await page()).toContain('name="accord_publication"');
    expect((await inscrireMonEntreprise({},formulaire)).erreur).toMatch(/choisissez/);
    expect(envoyer).not.toHaveBeenCalled();
    formulaire.set("accord_publication","oui");
    envoyer.mockResolvedValueOnce({ error: { message: "Réponse perdue" } });
    expect((await inscrireMonEntreprise({},formulaire)).erreur).toBeTruthy();
    await expect(inscrireMonEntreprise({},formulaire)).rejects.toThrow("NEXT_REDIRECT");
    expect(envoyer.mock.calls[0]).toEqual(envoyer.mock.calls[1]);
    expect(envoyer).toHaveBeenLastCalledWith("inscrire_entreprise_reseau_essai",
      expect.objectContaining({ p_diffusion: "publique", p_accord: true }));
    const reglage = renderToStaticMarkup(createElement(ReglageVisibilite,{
      visibilite: "privee", siretVerifie: false, enAttente: true,
    }));
    expect(reglage).toContain("Retirer mon accord");
    expect(reglage).toContain('value="privee"');
    formulaire.delete("accord_publication");
    formulaire.set("diffusion_profil","privee");
    await expect(inscrireMonEntreprise({},formulaire)).rejects.toThrow("NEXT_REDIRECT");
    expect(envoyer).toHaveBeenLastCalledWith("inscrire_entreprise_reseau_essai",
      expect.objectContaining({ p_diffusion: "privee", p_accord: false }));

    // Un navigateur ne doit jamais pouvoir activer l'essai sur Vercel.
    vi.stubEnv("VERCEL","1");
    expect(await page()).not.toContain('name="accord_publication"');
    formulaire.set("diffusion_profil","publique");
    formulaire.set("accord_publication","oui");
    await expect(inscrireMonEntreprise({},formulaire)).rejects.toThrow("NEXT_REDIRECT");
    expect(envoyer.mock.lastCall?.[0]).toBe("inscrire_mon_entreprise_artisan");
    expect(envoyer.mock.lastCall?.[1]).not.toHaveProperty("p_accord");
    expect(envoyer.mock.lastCall?.[1]).not.toHaveProperty("p_diffusion");
  } finally { creer.mockRestore(); vi.unstubAllEnvs(); }
}
