/**
 * AUDIT DES GESTES (30/11/2026) — CONSOLE DE DIRECTION : les améliorations préparées par l'atelier.
 *
 * Écran /admin/autonomie, rubrique « Améliorations » (et le point du matin, /admin/brief, pour la décision) :
 *  - `actualiserCorrection` : bouton « Vérifier l'avancement » ;
 *  - `deciderAmelioration` : boutons « Autoriser cette version » et « Refuser ».
 * Aucun parcours navigateur ne clique ces boutons. La fonction `decider_developpement` et la garde de la table étaient
 * déjà essayées seules (tests/developpement-pilotage.test.ts) ; ici, c'est le geste entier.
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même, sous le jeton d'un compte fictif, sur la base locale, puis RELIT LA
 * BASE. Les deux lectures extérieures (GitHub et Vercel : `verifierCorrection`, `verifierPublication`) sont remplacées
 * par des doublures dont l'essai fixe la réponse : aucun réseau. Ce que ces lectures vérifient chez les fournisseurs
 * n'est donc PAS essayé ici (voir tests/suivi-corrections.test.ts et tests/suivi-publication.test.ts s'ils existent).
 *
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, banc, creer, fermerBanc, lire, oublierAppels, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";
import { creerSuperviseur, debuterConsole, journalAudit, profilsRefuses, verifierGarde, type Profil } from "./audit-gestes-console-banc.test";

const suivi = vi.hoisted(() => ({ correction: vi.fn(), publication: vi.fn() }));
vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));
vi.mock("@/lib/suivi-corrections", () => ({ verifierCorrection: suivi.correction }));
vi.mock("@/lib/suivi-publication", () => ({ verifierPublication: suivi.publication }));

import { actualiserCorrection, deciderAmelioration } from "@/app/actions/autonomie";

const SHA = "a".repeat(40);
const AUTRE_SHA = "b".repeat(40);
const REFUS_GARDE = { erreur: "Accès réservé à la supervision." };
/** Le compte rendu que l'atelier range avec une version contrôlée (proposition GitHub n° 12, préparation n° 34). */
const rapportAtelier = (revision = SHA) => ({ revision, resultat: "reussi", message: "Les contrôles sont réussis. Ouvrez la démonstration avant de donner votre accord.", proposition: 12, preparation: 34, tests: 56, demonstration: "https://gerimmo-fictif.vercel.app" });

describe.skipIf(!urlBase)("console : améliorations de l'atelier (avancement, accord, publication), jouées pour de vrai", () => {
  let superviseur: string, profils: Profil[];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    suivi.correction.mockReset();
    suivi.publication.mockReset();
    superviseur = await creerSuperviseur();
    profils = await profilsRefuses(superviseur);
    seConnecter(superviseur);
    oublierAppels();
  });
  afterEach(annuler);

  const proposition = (statut: string, revision: string | null = SHA, rapport: object = { resultat: "reussi", revision: SHA }) => creer(
    "insert into public.development_proposals(source, titre, probleme, revision, rapport_controles, statut) values ('supervision', 'Amélioration fictive de l''audit', 'Problème fictif', $1, $2, $3) returning id",
    [revision, JSON.stringify(rapport), statut]);
  const etat = async (id: string) => (await lire("select statut, revision, branche, rapport_controles, autorisee_par, autorisee_le is not null as autorisee, preuve_publication, publiee_le is not null as publiee from public.development_proposals where id = $1", [id]))[0];

  // ───────────────────────────────────────── Autoriser ou refuser ─────────────────────────────────────────
  describe("deciderAmelioration — « Autoriser cette version » et « Refuser »", () => {
    it("garde : seul le superviseur permanent en double vérification décide ; la proposition ne bouge pas et rien n'est vérifié dehors", async () => {
      const id = await proposition("autorisation", SHA, rapportAtelier());
      const avant = await etat(id);
      await verifierGarde(profils, () => deciderAmelioration(id, SHA, true), (rendu, profil) => expect(rendu, profil.nom).toEqual(REFUS_GARDE));
      await verifierGarde(profils, () => deciderAmelioration(id, SHA, false), (rendu, profil) => expect(rendu, profil.nom).toEqual(REFUS_GARDE));
      expect(await etat(id)).toEqual(avant);
      expect(suivi.correction).not.toHaveBeenCalled();
      expect(await journalAudit("developpement_decide")).toEqual([]);
    });

    it("autoriser une version de l'atelier : les contrôles sont relus chez le fournisseur, puis l'accord est enregistré au nom du superviseur et tracé", async () => {
      const id = await proposition("autorisation", SHA, rapportAtelier());
      suivi.correction.mockResolvedValue({ branche: `gerimmo/proposition-${id}`, revision: SHA, statut: "autorisation", rapport: rapportAtelier() });
      expect(await deciderAmelioration(id, SHA, true)).toEqual({ succes: "Cette version contrôlée est autorisée à la publication." });
      expect(suivi.correction).toHaveBeenCalledExactlyOnceWith(id);
      expect(await etat(id)).toMatchObject({ statut: "preproduction", revision: SHA, autorisee_par: superviseur, autorisee: true, publiee: false });
      expect(await journalAudit("developpement_decide")).toEqual([{ account_id: superviseur, organization_id: null, details: { proposition: id, revision: SHA, accepte: true } }]);
      expect(banc.revalidations).toEqual(["/admin/autonomie"]);
    });

    it("les contrôles ou la démonstration ont changé depuis l'affichage : l'accord est refusé, rien n'est enregistré", async () => {
      const id = await proposition("autorisation", SHA, rapportAtelier());
      const attendu = { erreur: "Les contrôles ou la démonstration ont changé. Actualisez le suivi avant de décider." };
      suivi.correction.mockResolvedValue({ branche: "b", revision: SHA, statut: "autorisation", rapport: { ...rapportAtelier(), tests: 57 } });
      expect(await deciderAmelioration(id, SHA, true)).toEqual(attendu);
      suivi.correction.mockResolvedValue({ branche: "b", revision: AUTRE_SHA, statut: "autorisation", rapport: rapportAtelier(AUTRE_SHA) });
      expect(await deciderAmelioration(id, SHA, true)).toEqual(attendu);
      suivi.correction.mockResolvedValue({ branche: "b", revision: SHA, statut: "en_test", rapport: { ...rapportAtelier(), resultat: "en_cours" } });
      expect(await deciderAmelioration(id, SHA, true)).toEqual(attendu);
      suivi.correction.mockRejectedValue(new Error("La préparation n’est pas terminée ou son origine ne peut pas être confirmée."));
      expect(await deciderAmelioration(id, SHA, true)).toEqual({ erreur: "La préparation n’est pas terminée ou son origine ne peut pas être confirmée." });
      expect(await etat(id)).toMatchObject({ statut: "autorisation", autorisee: false, autorisee_par: null });
      expect(await journalAudit("developpement_decide")).toEqual([]);
      expect(banc.revalidations).toEqual([]);
    });

    it("refuser : la proposition est annulée et tracée, sans aucune lecture extérieure ; un second clic dit qu'il n'y a plus rien à décider", async () => {
      const id = await proposition("autorisation", SHA, rapportAtelier());
      expect(await deciderAmelioration(id, SHA, false)).toEqual({ succes: "La publication est refusée." });
      expect(suivi.correction).not.toHaveBeenCalled();
      expect(await etat(id)).toMatchObject({ statut: "annulee", autorisee: false, autorisee_par: null });
      expect(await journalAudit("developpement_decide")).toEqual([{ account_id: superviseur, organization_id: null, details: { proposition: id, revision: SHA, accepte: false } }]);
      expect(await deciderAmelioration(id, SHA, false)).toEqual({ erreur: "Cette version n’attend plus de décision" });
      expect(await journalAudit("developpement_decide")).toHaveLength(1);
    });

    it("double envoi de l'accord : un seul accord, le second clic est refusé en clair", async () => {
      const id = await proposition("autorisation"); // ancienne proposition, sans preuve d'atelier : la base seule garde la décision
      expect((await deciderAmelioration(id, SHA, true)).succes).toBeTruthy();
      expect(suivi.correction).not.toHaveBeenCalled();
      expect(await deciderAmelioration(id, SHA, true)).toEqual({ erreur: "Cette version n’attend plus de décision" });
      expect(await etat(id)).toMatchObject({ statut: "preproduction", autorisee_par: superviseur });
      expect(await journalAudit("developpement_decide")).toHaveLength(1);
    });

    it("version changée, contrôles non réussis, proposition inconnue : refus en clair, aucune décision", async () => {
      const id = await proposition("autorisation");
      expect(await deciderAmelioration(id, AUTRE_SHA, true)).toEqual({ erreur: "Cette version a changé : actualisez la page avant de décider" });
      expect(await deciderAmelioration(id, AUTRE_SHA, false)).toEqual({ erreur: "Cette version a changé : actualisez la page avant de décider" });
      const enCours = await proposition("autorisation", SHA, { resultat: "en_cours", revision: SHA });
      expect(await deciderAmelioration(enCours, SHA, true)).toEqual({ erreur: "Les contrôles doivent réussir avant votre accord" });
      expect(await deciderAmelioration(randomUUID(), SHA, true)).toEqual({ erreur: "La proposition ne peut pas être vérifiée." });
      expect(await deciderAmelioration(randomUUID(), SHA, false)).toEqual({ erreur: "Cette version n’attend plus de décision" });
      expect(await etat(id)).toMatchObject({ statut: "autorisation", autorisee: false });
      expect(await etat(enCours)).toMatchObject({ statut: "autorisation", autorisee: false });
      expect(await journalAudit("developpement_decide")).toEqual([]);
    });
  });

  // ───────────────────────────────────────── Vérifier l'avancement ─────────────────────────────────────────
  describe("actualiserCorrection — « Vérifier l'avancement »", () => {
    it("garde : seul le superviseur permanent en double vérification actualise ; aucune lecture extérieure, aucune écriture", async () => {
      const id = await proposition("en_developpement", null, {});
      const avant = await etat(id);
      await verifierGarde(profils, () => actualiserCorrection(id), (rendu, profil) => expect(rendu, profil.nom).toEqual(REFUS_GARDE));
      expect(await etat(id)).toEqual(avant);
      expect(suivi.correction).not.toHaveBeenCalled();
      expect(suivi.publication).not.toHaveBeenCalled();
    });

    it("la préparation a produit une version contrôlée : branche, révision et compte rendu sont enregistrés, l'accord est demandé", async () => {
      const id = await proposition("en_developpement", null, {});
      suivi.correction.mockResolvedValue({ branche: `gerimmo/proposition-${id}`, revision: SHA, statut: "autorisation", rapport: rapportAtelier() });
      expect(await actualiserCorrection(id)).toEqual({ succes: "Les contrôles sont réussis. Ouvrez la démonstration avant de donner votre accord." });
      expect(await etat(id)).toMatchObject({ statut: "autorisation", revision: SHA, branche: `gerimmo/proposition-${id}`, rapport_controles: rapportAtelier(), autorisee: false });
      expect(banc.revalidations).toEqual(["/admin/autonomie"]);
      // Second clic, rien n'a changé dehors : même message, aucune réécriture.
      oublierAppels();
      expect(await actualiserCorrection(id)).toEqual({ succes: "Les contrôles sont réussis. Ouvrez la démonstration avant de donner votre accord." });
      expect(banc.appels.filter((a) => a.startsWith("update:"))).toEqual([]);
    });

    it("les contrôles tournent encore, ou échouent : la proposition reste en test, avec le message du compte rendu", async () => {
      const id = await proposition("en_developpement", null, {});
      const enCours = { ...rapportAtelier(), resultat: "en_cours", message: "Les contrôles doivent se terminer avec succès.", demonstration: null };
      suivi.correction.mockResolvedValue({ branche: "gerimmo/b", revision: SHA, statut: "en_test", rapport: enCours });
      expect(await actualiserCorrection(id)).toEqual({ succes: "Les contrôles doivent se terminer avec succès." });
      expect(await etat(id)).toMatchObject({ statut: "en_test", revision: SHA, rapport_controles: enCours });
      suivi.correction.mockRejectedValue(new Error("La préparation n’a pas encore produit de version. Consultez son avancement dans l’atelier."));
      expect(await actualiserCorrection(id)).toEqual({ erreur: "La préparation n’a pas encore produit de version. Consultez son avancement dans l’atelier." });
      expect(await etat(id)).toMatchObject({ statut: "en_test", revision: SHA });
    });

    it("l'atelier a poussé une autre version depuis l'affichage : elle remplace l'ancienne, et l'accord préparé pour l'ancienne est refusé", async () => {
      const id = await proposition("autorisation", SHA, rapportAtelier());
      suivi.correction.mockResolvedValue({ branche: "gerimmo/b", revision: AUTRE_SHA, statut: "autorisation", rapport: rapportAtelier(AUTRE_SHA) });
      expect((await actualiserCorrection(id)).succes).toMatch(/Ouvrez la démonstration avant de donner votre accord/);
      expect(await etat(id)).toMatchObject({ statut: "autorisation", revision: AUTRE_SHA, rapport_controles: rapportAtelier(AUTRE_SHA), autorisee: false });
      // L'écran resté ouvert propose encore « Autoriser cette version » pour l'ancienne révision.
      expect(await deciderAmelioration(id, SHA, true)).toEqual({ erreur: "Les contrôles ou la démonstration ont changé. Actualisez le suivi avant de décider." });
      expect(await deciderAmelioration(id, SHA, false)).toEqual({ erreur: "Cette version a changé : actualisez la page avant de décider" });
      expect(await etat(id)).toMatchObject({ statut: "autorisation", revision: AUTRE_SHA, autorisee: false, autorisee_par: null });
      expect(await journalAudit("developpement_decide")).toEqual([]);
    });

    it("version autorisée puis mise en service : la publication est constatée, sa preuve est conservée ; un second clic ne réécrit rien", async () => {
      const id = await proposition("autorisation", SHA, rapportAtelier());
      suivi.correction.mockResolvedValue({ branche: "gerimmo/b", revision: SHA, statut: "autorisation", rapport: rapportAtelier() });
      expect((await deciderAmelioration(id, SHA, true)).succes).toBeTruthy();
      oublierAppels();
      const preuve = { proposition: 12, revision: SHA, fusion: "c".repeat(40), deploiement: "dpl_fictif123", controle_le: "2026-11-30T10:00:00.000Z" };
      suivi.publication.mockResolvedValue(preuve);
      expect(await actualiserCorrection(id)).toEqual({ succes: "Publication constatée sur Vercel pour la version autorisée. Sa preuve est conservée." });
      expect(suivi.publication).toHaveBeenCalledExactlyOnceWith(SHA, 12);
      expect(await etat(id)).toMatchObject({ statut: "publiee", revision: SHA, autorisee_par: superviseur, preuve_publication: preuve, publiee: true });
      expect(banc.revalidations).toEqual(["/admin/autonomie", "/admin/brief"]);
      expect(await actualiserCorrection(id)).toEqual({ erreur: "Cette proposition est terminée. Son historique est conservé." });
      expect(suivi.publication).toHaveBeenCalledTimes(1);
    });

    it("version autorisée mais pas encore en service, ou sans proposition GitHub liée : rien n'est déclaré publié", async () => {
      const id = await proposition("autorisation", SHA, rapportAtelier());
      suivi.correction.mockResolvedValue({ branche: "gerimmo/b", revision: SHA, statut: "autorisation", rapport: rapportAtelier() });
      await deciderAmelioration(id, SHA, true);
      suivi.publication.mockRejectedValue(new Error("La version n’est pas encore intégrée à la branche de publication."));
      expect(await actualiserCorrection(id)).toEqual({ erreur: "La version n’est pas encore intégrée à la branche de publication." });
      expect(await etat(id)).toMatchObject({ statut: "preproduction", publiee: false, preuve_publication: {} });
      const ancienne = await proposition("autorisation"); // sans numéro de proposition GitHub
      await deciderAmelioration(ancienne, SHA, true);
      suivi.publication.mockClear();
      expect(await actualiserCorrection(ancienne)).toEqual({ erreur: "Aucune proposition GitHub n’est liée à cette version. Sa publication ne peut pas être attestée automatiquement." });
      expect(suivi.publication).not.toHaveBeenCalled();
      expect(await etat(ancienne)).toMatchObject({ statut: "preproduction", publiee: false });
    });

    it("proposition inconnue, annulée ou identifiant illisible : refus en clair, aucune lecture extérieure", async () => {
      const annulee = await proposition("annulee");
      expect(await actualiserCorrection(annulee)).toEqual({ erreur: "Cette proposition est terminée. Son historique est conservé." });
      expect(await actualiserCorrection(randomUUID())).toEqual({ erreur: "Cette proposition est introuvable." });
      expect(await actualiserCorrection("pas-un-identifiant")).toEqual({ erreur: "Cette proposition est introuvable." });
      expect(suivi.correction).not.toHaveBeenCalled();
      expect(suivi.publication).not.toHaveBeenCalled();
    });
  });
});
