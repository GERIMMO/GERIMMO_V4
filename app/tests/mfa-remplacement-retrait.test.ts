/**
 * SP-04 (audit Codex du 02/12/2026) — REMPLACER SON APPLICATION D'AUTHENTIFICATION : LE RETRAIT DE L'ANCIENNE SE
 * CONSTATE, IL NE S'ANNONCE PAS.
 *
 * Constat : après la vérification de la nouvelle application, `/compte` appelait `unenroll` sur l'ancienne sans lire
 * son résultat (le SDK rend `{ error }`, il ne lève pas) et affichait « L'ancienne ne donne plus de codes valables ».
 * Reproduit en navigateur : DELETE refusé, deux facteurs vérifiés à l'écran, message de réussite quand même.
 *
 * Attendu : la réussite n'est dite que si chaque retrait a été demandé ET qu'une relecture des facteurs (au serveur
 * d'authentification) n'y trouve plus l'ancienne ; sinon l'écran dit que l'ancienne reste active et propose de reprendre
 * son retrait, sans créer une troisième application.
 *
 * Le composant client n'a pas de banc d'interaction ici (pas de DOM) : la décision vit dans `lib/compte.ts`, testée
 * avec un SDK simulé, et le câblage de l'écran est relu dans sa source.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { anciennesApplications, applicationEnPlace, retirerAnciennesApplications, type FacteurTotp } from "@/lib/compte";

const ANCIEN = "facteur-ancien", NOUVEAU = "facteur-nouveau";
const facteur = (id: string, created_at: string): FacteurTotp => ({ id, status: "verified", friendly_name: `Application Gerimmo ${created_at.slice(0, 19)}`, created_at });
const ancien = facteur(ANCIEN, "2026-01-05T10:00:00Z"), nouveau = facteur(NOUVEAU, "2026-12-02T21:00:00Z");

/** Le SDK de Supabase, côté navigateur : `unenroll` rend une erreur dans sa réponse, `listFactors` relit le serveur. */
function sdk({ refus = false, relecture = "ok" as "ok" | "erreur" | "panne", restants }: { refus?: boolean; relecture?: "ok" | "erreur" | "panne"; restants?: FacteurTotp[] } = {}) {
  const facteurs = [ancien, nouveau];
  return {
    unenroll: vi.fn(async ({ factorId }: { factorId: string }) => {
      if (refus) return { data: null, error: { message: "Forbidden", status: 403 } };
      facteurs.splice(facteurs.findIndex((f) => f.id === factorId), 1);
      return { data: { id: factorId }, error: null };
    }),
    listFactors: vi.fn(async () => {
      if (relecture === "panne") throw new Error("réseau");
      if (relecture === "erreur") return { data: null, error: { message: "indisponible" } };
      return { data: { totp: restants ?? [...facteurs] }, error: null };
    }),
  };
}

describe("SP-04 : le retrait de l'ancienne application après le remplacement", () => {
  it("suppression refusée (le SDK rend { error }) : l'ancienne reste, rien n'annonce son retrait", async () => {
    const mfa = sdk({ refus: true });
    expect(await retirerAnciennesApplications(mfa, [ANCIEN])).toEqual({ statut: "restantes", restants: [ANCIEN] });
    expect(mfa.listFactors).toHaveBeenCalledTimes(1);
  });

  it("suppression réussie puis relecture sans l'ancienne : retrait confirmé", async () => {
    const mfa = sdk();
    expect(await retirerAnciennesApplications(mfa, [ANCIEN])).toEqual({ statut: "retirees" });
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: ANCIEN });
  });

  it("suppression annoncée réussie mais l'ancienne encore relue au serveur : pas de confirmation", async () => {
    expect(await retirerAnciennesApplications(sdk({ restants: [ancien, nouveau] }), [ANCIEN])).toEqual({ statut: "restantes", restants: [ANCIEN] });
  });

  it("relecture impossible (erreur ou panne) : ni réussite ni échec affirmés", async () => {
    expect(await retirerAnciennesApplications(sdk({ relecture: "erreur" }), [ANCIEN])).toEqual({ statut: "inconnue", restants: [ANCIEN] });
    expect(await retirerAnciennesApplications(sdk({ relecture: "panne" }), [ANCIEN])).toEqual({ statut: "inconnue", restants: [ANCIEN] });
  });

  it("une suppression qui lève (réseau coupé) ne fait pas échouer la relecture ; la reprise après un premier refus aboutit", async () => {
    const coupe = { unenroll: vi.fn(async () => { throw new Error("réseau"); }), listFactors: sdk().listFactors };
    expect(await retirerAnciennesApplications(coupe, [ANCIEN])).toEqual({ statut: "restantes", restants: [ANCIEN] });
    // Reprise : le facteur a pu disparaître entre-temps (404 au second essai) — la relecture fait foi.
    const deja = { unenroll: vi.fn(async () => ({ data: null, error: { message: "Factor not found", status: 404 } })), listFactors: async () => ({ data: { totp: [nouveau] }, error: null }) };
    expect(await retirerAnciennesApplications(deja, [ANCIEN])).toEqual({ statut: "retirees" });
  });

  it("plusieurs applications vérifiées : la plus récente est celle en place, les autres sont à retirer", () => {
    expect(applicationEnPlace([ancien, nouveau])?.id).toBe(NOUVEAU);
    expect(applicationEnPlace([nouveau, ancien])?.id).toBe(NOUVEAU);
    expect(anciennesApplications([nouveau, ancien]).map((f) => f.id)).toEqual([ANCIEN]);
    expect(anciennesApplications([nouveau])).toEqual([]);
    expect(applicationEnPlace([])).toBeUndefined();
  });
});

describe("SP-04 : l'écran Sécurité du compte suit le résultat réel", () => {
  const source = readFileSync(path.join(__dirname, "../src/app/compte/second-facteur.tsx"), "utf8");
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("aucun retrait de facteur dont le résultat est ignoré", () => {
    // Chaque `unenroll` est soit lu (`const { error } = await …`), soit confié à retirerAnciennesApplications.
    const appels = sansCommentaires.match(/[^\n]*\.unenroll\(/g) ?? [];
    expect(appels.length).toBeGreaterThan(0);
    expect(appels.filter((l) => !/const \{[^}]*error[^}]*\} = await client\.auth\.mfa\.unenroll\(/.test(l))).toEqual([]);
    expect(sansCommentaires).toContain("retirerAnciennesApplications(client.auth.mfa");
  });

  it("le message de remplacement réussi n'est écrit que sur un retrait constaté ; l'échec dit que l'ancienne reste active", () => {
    const succes = "Nouvelle application enregistrée. L’ancienne a été retirée : elle ne donne plus de codes valables.";
    expect(sansCommentaires.split(succes)).toHaveLength(2);
    const avant = sansCommentaires.slice(0, sansCommentaires.indexOf(succes));
    expect(avant.slice(avant.lastIndexOf("if ("))).toMatch(/statut === "retirees"/);
    expect(sansCommentaires).toContain("L’ancienne application n’a pas pu être retirée : elle donne toujours des codes valables.");
    expect(sansCommentaires).toContain("Retirer l’ancienne application");
  });
});
