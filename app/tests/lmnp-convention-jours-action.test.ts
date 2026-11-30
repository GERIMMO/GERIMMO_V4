/**
 * LMNP au réel — enregistrer le décompte des jours : l'action du propriétaire (30/11/2026). La base est simulée (ses règles
 * ont leurs propres tests : tests/lmnp-convention-jours-base.test.ts) ; ici, ce que l'action lit, refuse et transmet.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({ role: "proprietaire_direct" as string | null, connecte: true, appels: [] as { fonction: string; args: unknown }[], erreur: null as string | null, revalidations: [] as string[] }));
vi.mock("@/lib/ged-acces", () => ({
  verifierGerant: async () => ({
    supabase: { rpc: async (fonction: string, args: unknown) => { banc.appels.push({ fonction, args }); return banc.erreur ? { data: null, error: { message: banc.erreur } } : { data: "version", error: null }; } },
    user: banc.connecte ? { id: "compte-1" } : null, role: banc.role,
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: (chemin: string) => { banc.revalidations.push(chemin); } }));

import { enregistrerConventionJoursLmnp } from "../src/app/actions/lmnp";

const PERSONNE = "11111111-1111-4111-8111-111111111111";
const formulaire = (jours: string | null) => { const f = new FormData(); if (jours !== null) f.set("jours", jours); return f; };
const enregistrer = (jours: string | null, personne = PERSONNE) => enregistrerConventionJoursLmnp("org", personne, {}, formulaire(jours));

beforeEach(() => { banc.role = "proprietaire_direct"; banc.connecte = true; banc.appels = []; banc.erreur = null; banc.revalidations = []; });

describe("LMNP : enregistrer le décompte des jours", () => {
  it("année de 360 jours ou jours exacts : la base reçoit la convention du détenteur, l'écran est rafraîchi", async () => {
    expect(await enregistrer("360")).toEqual({ succes: "Décompte des jours enregistré : année de 360 jours. Le calcul et l’export le suivent." });
    expect(await enregistrer("exacts")).toEqual({ succes: "Décompte des jours enregistré : jours exacts. Le calcul et l’export le suivent." });
    expect(banc.appels).toEqual([
      { fonction: "enregistrer_convention_jours_lmnp", args: { p_personne: PERSONNE, p_convention: "annee_360" } },
      { fonction: "enregistrer_convention_jours_lmnp", args: { p_personne: PERSONNE, p_convention: "jours_exacts" } },
    ]);
    expect(banc.revalidations).toEqual(["/agence/org/comptabilite/lmnp", "/agence/org/comptabilite/lmnp"]);
  });

  it("valeur absente ou inconnue : refusée avant tout appel à la base", async () => {
    for (const faux of [null, "", "annee_360", "jours_exacts", "365", "360;", "3 60"]) {
      expect(await enregistrer(faux), String(faux)).toEqual({ erreur: "Choisissez le décompte des jours : année de 360 jours ou jours exacts." });
    }
    expect(await enregistrer("360", "pas-un-identifiant")).toEqual({ erreur: "Formulaire incomplet : rechargez la page." });
    expect(banc.appels).toEqual([]);
    expect(banc.revalidations).toEqual([]);
  });

  it("réservé au propriétaire direct connecté", async () => {
    for (const role of ["admin_agence", "agent", "locataire", null]) {
      banc.role = role;
      expect(await enregistrer("360")).toEqual({ erreur: "Accès refusé." });
    }
    banc.role = "proprietaire_direct"; banc.connecte = false;
    expect(await enregistrer("360")).toEqual({ erreur: "Accès refusé." });
    expect(banc.appels).toEqual([]);
  });

  it("refus de la base : message rendu sans jargon, rien n'est rafraîchi", async () => {
    banc.erreur = "Abonnement suspendu : cet espace n'enregistre plus de modification (RM-9.1.2)";
    expect(await enregistrer("360")).toEqual({ erreur: "Abonnement suspendu : cet espace n'enregistre plus de modification" });
    banc.erreur = 'new row violates row-level security policy for table "lmnp_conventions_jours"';
    expect((await enregistrer("360")).erreur).toMatch(/Gerimmo n’a pas pu terminer cette action/);
    expect(banc.revalidations).toEqual([]);
  });
});
