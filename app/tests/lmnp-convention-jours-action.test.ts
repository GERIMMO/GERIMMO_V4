/**
 * LMNP au réel — enregistrer le décompte des jours : l'action du propriétaire (30/11/2026). La base est simulée (ses règles
 * ont leurs propres tests : tests/lmnp-convention-jours-base.test.ts) ; ici, ce que l'action lit, refuse et transmet.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({ role: "proprietaire_direct" as string | null, connecte: true, appels: [] as { fonction: string; args: unknown }[], erreur: null as string | null, revalidations: [] as string[], enPlace: [] as { convention: string; version: number; cree_le: string }[], lectureEnPanne: false }));
vi.mock("@/lib/ged-acces", () => ({
  verifierGerant: async () => ({
    supabase: {
      rpc: async (fonction: string, args: unknown) => { banc.appels.push({ fonction, args }); return banc.erreur ? { data: null, error: { message: banc.erreur } } : { data: "version", error: null }; },
      // Lecture du décompte en place (dernière version) : la chaîne de filtres est rendue telle quelle.
      from: () => { const r: Record<string, unknown> = {}; for (const m of ["select", "eq", "order"]) r[m] = () => r; r.limit = async () => banc.lectureEnPanne ? { data: null, error: { message: "panne" } } : { data: banc.enPlace.slice(-1), error: null }; return r; },
    },
    user: banc.connecte ? { id: "compte-1" } : null, role: banc.role,
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: (chemin: string) => { banc.revalidations.push(chemin); } }));

import { enregistrerConventionJoursLmnp } from "../src/app/actions/lmnp";

const PERSONNE = "11111111-1111-4111-8111-111111111111";
const formulaire = (jours: string | null) => { const f = new FormData(); if (jours !== null) f.set("jours", jours); return f; };
const enregistrer = (jours: string | null, personne = PERSONNE) => enregistrerConventionJoursLmnp("org", personne, {}, formulaire(jours));

beforeEach(() => { banc.role = "proprietaire_direct"; banc.connecte = true; banc.appels = []; banc.erreur = null; banc.revalidations = []; banc.enPlace = []; banc.lectureEnPanne = false; });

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

  it("même décompte renvoyé : la base est appelée (elle n'écrit rien), et le message dit « inchangé » au lieu d'« enregistré »", async () => {
    banc.enPlace = [{ convention: "annee_360", version: 2, cree_le: "2026-11-30T09:30:00Z" }];
    expect(await enregistrer("360")).toEqual({ succes: "Décompte inchangé : année de 360 jours, déjà enregistré." });
    expect(await enregistrer("exacts")).toEqual({ succes: "Décompte des jours enregistré : jours exacts. Le calcul et l’export le suivent." });
    expect(banc.appels).toHaveLength(2);
    // Rien d'enregistré encore (défaut de 360 jours seulement appliqué) : choisir 360 jours l'enregistre vraiment.
    banc.enPlace = [];
    expect(await enregistrer("360")).toEqual({ succes: "Décompte des jours enregistré : année de 360 jours. Le calcul et l’export le suivent." });
    // Lecture préalable en panne : l'enregistrement se fait quand même, avec le message ordinaire.
    banc.lectureEnPanne = true;
    expect(await enregistrer("exacts")).toEqual({ succes: "Décompte des jours enregistré : jours exacts. Le calcul et l’export le suivent." });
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
    // Messages techniques de la base, dont le droit retiré par le retour arrière joué avant la remise du code (relecture du 30/11).
    for (const technique of ['new row violates row-level security policy for table "lmnp_conventions_jours"', "permission denied for function enregistrer_convention_jours_lmnp", "canceling statement due to statement timeout"]) {
      banc.erreur = technique;
      expect((await enregistrer("360")).erreur, technique).toBe("Gerimmo n’a pas pu terminer cette action. Réessayez dans un instant ; si le problème continue, signalez-le depuis Aide et retours.");
    }
    expect(banc.revalidations).toEqual([]);
  });
});
