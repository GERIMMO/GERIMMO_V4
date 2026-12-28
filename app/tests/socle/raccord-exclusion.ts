import type { Pool } from "pg";
import { expect, vi } from "vitest";
import { chromium } from "@playwright/test";
import { revalidatePath } from "next/cache";
import * as serveur from "@/lib/supabase/server";
import { deciderExclusionArtisan } from "@/app/actions/exclusion-artisan";
import { adresseDuBanc } from "@/socle/interventions/banc";
import type { DecisionExclusion } from "@/domaines/08-artisans/exclusion";
import { ecranDomaine } from "./navigateur";
import { entreprise } from "./banc-artisans";
import { logement } from "./banc-intervention";
import { supervisionExclusions } from "./exclusions-artisans";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// Seuls le transport Supabase, la session et l'actualisation Next sont simulés.
// La fiche est relue avec le droit de supervision, la commande passe par
// l'action du serveur et les deux fonctions réelles de la base jetable.
export async function verifierFicheExclusion(pool: Pool) {
  const { agir, sa, historique } = await supervisionExclusions(pool);
  const { artisanId, compte } = await entreprise(pool);
  const voisin = await logement(pool);
  const afficher = await ecranDomaine("08-artisans","banc-exclusion.tsx","/banc/fiche");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  let auteur = sa;
  let appels = 0;
  async function rpc(nom: string, p: Record<string,unknown>) {
    if (nom === "is_super_admin") {
      const [droit] = await agir(auteur,"select public.is_super_admin() as autorise",[]);
      return { data: droit.autorise, error: null };
    }
    if (nom !== "decider_exclusion_artisan") throw new Error("Appel inattendu");
    await agir(auteur,`select public.decider_exclusion_artisan(
      p_artisan=>$1,p_exclure=>$2,p_motif=>$3,p_precedente=>$4)`,
    [p.p_artisan,p.p_exclure,p.p_motif,p.p_precedente]);
    appels++;
    return { data: null, error: appels === 1 ? { message: "Réponse perdue" } : null };
  }
  const client = vi.spyOn(serveur,"createClient");
  try {
    client.mockResolvedValue({ rpc } as unknown as Awaited<ReturnType<typeof serveur.createClient>>);
    // Le pool SQL garde sa connexion d'origine. Le banc applicatif simulé
    // n'accepte qu'une adresse locale sans le mot de passe de la CI.
    const base = new URL(process.env.SOCLE_TEST_DB!.replace(/^postgres:/,"postgresql:"));
    base.password = "";
    vi.stubEnv("SOCLE_TEST_DB",base.href);
    vi.stubEnv("SUPALOCAL_DB",base.href);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL","http://localhost:3000");
    vi.stubEnv("GERIMMO_PARCOURS_LOCAL","1");
    expect(adresseDuBanc()).not.toBeNull();
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    await page.exposeFunction("ficheEntreprise",async () => {
      const [fiche] = await agir(auteur,
        "select raison_sociale,blacklist_globale_le from public.artisans where id=$1",[artisanId]);
      const [derniere] = await historique(artisanId,auteur);
      return { artisanId, entreprise: fiche.raison_sociale, exclu: !!fiche.blacklist_globale_le,
        precedente: derniere?.id ?? null };
    });
    const decisions: DecisionExclusion[] = [];
    await page.exposeFunction("transmettre",(decision: DecisionExclusion) => {
      decisions.push(decision);
      return deciderExclusionArtisan(decision);
    });
    await afficher(page);
    const motif = "Pièces fictives à vérifier";
    await page.getByLabel("Motif de l’exclusion").fill(motif);
    await page.getByRole("checkbox").check();
    await page.getByRole("button",{ name: "Écarter du réseau" }).click();
    await page.getByRole("button",{ name: "Renvoyer la même décision" }).click();
    await page.getByText("Exclusion enregistrée.",{ exact: false }).waitFor();
    expect(decisions).toEqual([decisions[0],decisions[0]]);
    const lignes = await historique(artisanId,compte);
    expect(lignes).toEqual([{ id: expect.any(String), decision: "blacklist_globale", motif, decide_par: sa }]);
    expect(await historique(artisanId,voisin.bailleur)).toEqual([]);
    auteur = voisin.bailleur;
    expect(await deciderExclusionArtisan({ ...decisions[0], exclure: false, precedente: lignes[0].id })).toBe("refusee");
    expect(appels).toBe(2);

    auteur = sa;
    await page.reload();
    await page.getByLabel("Motif de la levée").fill("Dossier fictif complété");
    await page.getByRole("checkbox").check();
    await page.getByRole("button",{ name: "Lever l’exclusion du réseau" }).click();
    await page.getByText(/Exclusion levée/).waitFor();
    await page.reload();
    await page.getByLabel("Motif de l’exclusion").waitFor();
    expect(await historique(artisanId)).toEqual([
      { id: expect.any(String), decision: "levee_blacklist", motif: "Dossier fictif complété", decide_par: sa }, ...lignes,
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/admin/clients/artisans/" + artisanId);
    expect(revalidatePath).toHaveBeenCalledWith("/admin/couverture");
  } finally {
    client.mockRestore();
    vi.unstubAllEnvs();
    await navigateur.close();
  }
}
