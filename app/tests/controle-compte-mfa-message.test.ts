/**
 * SP-11 (audit Codex du 02/12/2026) — RÉINITIALISER LE SECOND FACTEUR D'UN COMPTE : LE MESSAGE DIT CE QUI SE PASSE.
 *
 * Constat : la console annonçait « le compte devra en enregistrer un nouveau à sa prochaine connexion ». Rien ne
 * l'impose : le geste est refusé sur un compte de supervision (seul rôle pour lequel le proxy exige un second
 * facteur), aucun drapeau de réenrôlement n'est posé, et la double authentification reste facultative pour les autres
 * comptes. Après le geste, le compte se connecte avec son seul mot de passe.
 *
 * Choix : aligner les textes (confirmation et réussite) sur l'effet réel, et dire à la supervision d'inviter le
 * titulaire à la réactiver. Imposer la réactivation demanderait un drapeau en base (migration), une garde dans le proxy
 * et un parcours de reprise pour un compte qui n'a plus d'application : une décision produit, pas une correction de texte.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ createClient: vi.fn(), service: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: mocks.service }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/lien-mot-de-passe", () => ({ envoyerLienMotDePasse: vi.fn() }));

import { controlerCompte } from "@/app/actions/controle-supervision";
import { doitVerifierSecondFacteur } from "@/lib/mfa";

const COMPTE = "11111111-1111-4111-8111-111111111111";
const MOI = "22222222-2222-4222-8222-222222222222";
const form = (v: Record<string, string>) => {
  const f = new FormData();
  for (const [k, x] of Object.entries(v)) f.set(k, x);
  return f;
};

function banc() {
  const rpc = vi.fn(async (fn: string) => ({ data: fn === "dossier_compte_supervision" ? [{ est_super_admin: false }] : true, error: null }));
  mocks.createClient.mockResolvedValue({ rpc, auth: { getUser: vi.fn(async () => ({ data: { user: { id: MOI } } })) } });
  const deleteFactor = vi.fn(async () => ({ error: null }));
  const listFactors = vi.fn(async () => ({ data: { factors: [{ id: "f1" }, { id: "f2" }] }, error: null }));
  mocks.service.mockReturnValue({ auth: { admin: { mfa: { listFactors, deleteFactor } } } });
  return { deleteFactor };
}

beforeEach(() => vi.resetAllMocks());

describe("SP-11 : réinitialisation du second facteur par la supervision", () => {
  it("pour un compte ordinaire, aucune garde n'impose un second facteur à la connexion (seule la supervision l'exige)", () => {
    for (const role of ["admin_agence", "agent", "proprietaire_direct", "locataire", "artisan"]) {
      expect(doitVerifierSecondFacteur([role], "aal1"), role).toBe(false);
    }
    expect(doitVerifierSecondFacteur(["super_admin"], "aal1")).toBe(true);
  });

  it("le message de réussite dit l'effet réel : facteurs supprimés, connexion par mot de passe seul, titulaire à inviter", async () => {
    const { deleteFactor } = banc();
    const r = await controlerCompte(COMPTE, {}, form({ geste: "reinitialiser_mfa", confirmation: "oui", motif: "Téléphone perdu, identité vérifiée" }));
    expect(deleteFactor).toHaveBeenCalledTimes(2);
    expect(r.erreur).toBeUndefined();
    expect(r.succes).toBe(
      "Double authentification désactivée : les applications d’authentification de ce compte sont supprimées. Il se connecte désormais avec son seul mot de passe ; invitez son titulaire à la réactiver depuis « Sécurité du compte »."
    );
    expect(r.succes).not.toMatch(/devra|prochaine connexion|obligatoire/);
  });

  it("la confirmation demandée sur la fiche du compte ne promet pas non plus une réactivation imposée", () => {
    const page = readFileSync(path.join(__dirname, "../src/app/admin/comptes/[accountId]/page.tsx"), "utf8");
    const geste = page.slice(page.indexOf('geste="reinitialiser_mfa"'), page.indexOf("/>", page.indexOf('geste="reinitialiser_mfa"')));
    expect(geste).not.toMatch(/il devra en enregistrer un nouveau/);
    expect(geste).toContain("il se connectera avec son seul mot de passe jusqu’à ce que son titulaire réactive la double authentification");
  });
});
