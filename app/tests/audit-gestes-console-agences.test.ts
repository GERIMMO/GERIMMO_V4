/**
 * AUDIT DES GESTES (30/11/2026) — AGENCES (palier 2) : le titulaire d'un mandat, un lot retiré d'un mandat, l'accès d'un
 * collaborateur.
 *
 *  - `changerTitulaireMandat` : fiche d'un propriétaire mandant (/agence/[orgId]/personnes/[personId]), carte du mandat,
 *    liste « Confié à » (envoyée dès qu'on choisit) ;
 *  - `supprimerLigneMandat` : même carte, mandat en brouillon, lien « Retirer » d'un lot ;
 *  - `modifierCollaborateur` : /agence/[orgId]/administration, « Gérer l'accès de … », bouton « Appliquer ».
 * Aucun parcours navigateur ne joue ces trois gestes. La fonction `gerer_collaborateur_agence` était déjà essayée seule
 * (tests/agent-ajoute-un-bien.test.ts, tests/audit-securite-2026-09-27.test.ts).
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même, sous le jeton d'un compte fictif, sur la base locale, puis RELIT LA
 * BASE. La garde `verifierGerant` n'est PAS simulée : elle lit l'adhésion en base.
 *
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, banc, creer, creerCompte, creerEspace, creerLogement, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";
import { creerSuperviseur, debuterConsole, ecrituresTentees } from "./audit-gestes-console-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { changerTitulaireMandat, supprimerLigneMandat } from "@/app/actions/mandats";
import { modifierCollaborateur } from "@/app/actions/organisation";

const REFUS = { erreur: "Accès refusé." };

describe.skipIf(!urlBase)("agences : titulaire d'un mandat, lot retiré, accès d'un collaborateur, joués pour de vrai", () => {
  let org: string, admin: string, agent: string, autreAgent: string, mandant: string, mandat: string, ligne: string, lot: string;
  let voisine: { org: string; gerant: string };
  /** Comptes qui n'ont aucun droit de gérance sur l'agence : chacun doit être refusé sans rien écrire. */
  let etrangers: { nom: string; compte: string | null }[];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    ({ org, gerant: admin } = await creerEspace("admin_agence", "Agence fictive de l'audit"));
    agent = await ajouterMembre(org, "agent");
    autreAgent = await ajouterMembre(org, "agent", "second-agent");
    voisine = await creerEspace("admin_agence", "Agence fictive voisine");
    ({ lot } = await creerLogement(org));
    mandant = await creer("insert into public.persons(organization_id, nom, prenom, email) values ($1, 'Mandant', 'Fictif', $2) returning id", [org, `mandant-${randomUUID()}@exemple.invalid`]);
    await lire("insert into public.detentions(organization_id, lot_id, person_id, quote_part, date_debut) values ($1, $2, $3, 100, current_date - 30)", [org, lot, mandant]);
    mandat = await creer("insert into public.mandats(organization_id, person_id, etat, date_debut) values ($1, $2, 'brouillon', current_date) returning id", [org, mandant]);
    ligne = await creer("insert into public.mandat_lignes(organization_id, mandat_id, lot_id) values ($1, $2, $3) returning id", [org, mandat, lot]);
    etrangers = [
      { nom: "visiteur sans session", compte: null },
      { nom: "responsable d'une autre agence", compte: voisine.gerant },
      { nom: "locataire de l'agence", compte: await ajouterMembre(org, "locataire") },
      { nom: "compte sans aucun espace", compte: await creerCompte("sans-espace") },
    ];
    seConnecter(admin);
    oublierAppels();
  });
  afterEach(annuler);

  const titulaire = async (id = mandat) => (await lire<{ agent_account_id: string | null }>("select agent_account_id from public.mandats where id = $1", [id]))[0].agent_account_id;
  const lignes = async (id = mandat) => (await lire<{ n: number }>("select count(*)::int as n from public.mandat_lignes where mandat_id = $1", [id]))[0].n;
  const adhesion = async (compte: string) => (await lire<{ role: string; status: string }>("select role::text as role, status::text as status from public.memberships where organization_id = $1 and account_id = $2", [org, compte]))[0];
  /** Joue `geste` sous chaque compte étranger : refus attendu, aucune ligne écrite. */
  async function refusesSansEcrire(geste: () => Promise<unknown>) {
    for (const e of etrangers) {
      seConnecter(e.compte);
      const avant = await ecrituresTentees();
      expect(await geste(), e.nom).toEqual(REFUS);
      expect(await ecrituresTentees(), e.nom).toBe(avant);
    }
  }

  // ───────────────────────────────────────── Le titulaire du mandat ─────────────────────────────────────────
  describe("changerTitulaireMandat — liste « Confié à »", () => {
    const confier = (compte: string | null, id = mandat, espace = org) => changerTitulaireMandat(espace, mandant, id, {}, formulaire({ agent_account_id: compte ?? "" }));

    it("garde : sans droit de gérance sur l'agence, refus et rien n'est écrit ; le superviseur, en lecture seule, est refusé lui aussi", async () => {
      await refusesSansEcrire(() => confier(agent));
      expect(await titulaire()).toBeNull();
      const superviseur = await creerSuperviseur();
      seConnecter(superviseur, "aal2");
      expect(await confier(agent)).toEqual(REFUS);
      expect(await titulaire()).toBeNull();
    });

    it("le responsable confie le mandat à un agent, puis le rend à l'administrateur seul ; un second envoi ne change rien", async () => {
      expect(await confier(agent)).toEqual({ succes: "Mandat confié." });
      expect(await titulaire()).toBe(agent);
      expect(banc.revalidations).toEqual([`/agence/${org}/personnes/${mandant}`, `/agence/${org}`, `/agence/${org}/parc`]);
      expect(await confier(agent)).toEqual({ succes: "Mandat confié." });
      expect(await titulaire()).toBe(agent);
      expect(await confier(null)).toEqual({ succes: "Mandat suivi par l'administrateur : aucun agent ne le voit." });
      expect(await titulaire()).toBeNull();
    });

    it("un compte qui n'est pas de l'agence ne peut pas devenir titulaire : refus de la base en clair", async () => {
      expect(await confier(voisine.gerant)).toEqual({ erreur: "Un mandat se confie à un agent ou à l'admin de l'agence : ce compte n'en fait pas partie" });
      const locataire = etrangers.find((e) => e.nom === "locataire de l'agence")!.compte!;
      expect((await confier(locataire)).erreur).toMatch(/ce compte n'en fait pas partie/);
      expect(await titulaire()).toBeNull();
      expect(banc.revalidations).toEqual([]);
    });

    it("un agent ne choisit pas le titulaire d'un mandat qu'il voit : la base le réserve au responsable", async () => {
      expect((await confier(agent)).succes).toBeTruthy(); // le responsable lui confie d'abord le mandat
      seConnecter(agent);
      const rendu = await confier(autreAgent);
      expect(rendu.succes).toBeUndefined();
      expect(rendu.erreur).toMatch(/administrateur de l'agence|responsable de l'agence/);
      expect(await titulaire()).toBe(agent);
    });

    it("le mandat d'une autre agence, visé depuis la sienne, n'est pas modifié", async () => {
      const personneVoisine = await creer("insert into public.persons(organization_id, nom) values ($1, 'Mandant voisin') returning id", [voisine.org]);
      const mandatVoisin = await creer("insert into public.mandats(organization_id, person_id, etat) values ($1, $2, 'brouillon') returning id", [voisine.org, personneVoisine]);
      await confier(admin, mandatVoisin);
      expect(await titulaire(mandatVoisin)).toBeNull();
    });
  });

  // ───────────────────────────────────────── Un lot retiré du mandat ─────────────────────────────────────────
  describe("supprimerLigneMandat — lien « Retirer » d'un lot", () => {
    const retirer = (idLigne = ligne, idMandat = mandat, espace = org) => supprimerLigneMandat(espace, mandant, idMandat, idLigne);

    it("garde : sans droit de gérance sur l'agence, refus et rien n'est écrit", async () => {
      await refusesSansEcrire(() => retirer());
      expect(await lignes()).toBe(1);
      const superviseur = await creerSuperviseur();
      seConnecter(superviseur, "aal2");
      expect(await retirer()).toEqual(REFUS);
      expect(await lignes()).toBe(1);
    });

    it("mandat en brouillon : le lot est retiré, la fiche du mandant est rafraîchie ; un second clic ne casse rien", async () => {
      expect(await retirer()).toEqual({ succes: "Lot retiré du mandat." });
      expect(await lignes()).toBe(0);
      expect(banc.revalidations).toEqual([`/agence/${org}/personnes/${mandant}`]);
      // Le lot lui-même et sa détention restent : seul le lien avec le mandat disparaît.
      expect(await lire("select count(*)::int as n from public.lots where id = $1", [lot])).toEqual([{ n: 1 }]);
      expect(await lire("select count(*)::int as n from public.detentions where lot_id = $1", [lot])).toEqual([{ n: 1 }]);
      expect(await retirer()).toEqual({ succes: "Lot retiré du mandat." });
      expect(await lignes()).toBe(0);
    });

    it("mandat déjà envoyé à la signature ou signé : les lots sont figés, le refus le dit et rien n'est retiré", async () => {
      for (const etat of ["a_signer", "actif"]) {
        await lire("update public.mandats set etat = $2 where id = $1", [mandat, etat]);
        expect(await retirer(), etat).toEqual({ erreur: "Seul un mandat en brouillon se recompose." });
        expect(await lignes(), etat).toBe(1);
      }
      expect(await retirer(ligne, randomUUID())).toEqual({ erreur: "Mandat introuvable." });
    });

    it("la ligne d'un autre mandat, ou le mandat d'une autre agence : rien n'est retiré", async () => {
      const autre = await creerLogement(org, "disponible", "Second logement fictif");
      await lire("insert into public.detentions(organization_id, lot_id, person_id, quote_part) values ($1, $2, $3, 100)", [org, autre.lot, mandant]);
      const second = await creer("insert into public.mandats(organization_id, person_id, etat) values ($1, $2, 'brouillon') returning id", [org, mandant]);
      const ligneDuSecond = await creer("insert into public.mandat_lignes(organization_id, mandat_id, lot_id) values ($1, $2, $3) returning id", [org, second, autre.lot]);
      // La ligne du second mandat, présentée sous le premier : elle reste.
      await retirer(ligneDuSecond, mandat);
      expect(await lignes(second)).toBe(1);
      // Depuis l'agence voisine : son responsable n'atteint pas ce mandat.
      seConnecter(voisine.gerant);
      expect(await retirer(ligne, mandat, voisine.org)).toEqual({ erreur: "Mandat introuvable." });
      expect(await lignes()).toBe(1);
    });
  });

  // ───────────────────────────────────────── L'accès d'un collaborateur ─────────────────────────────────────────
  describe("modifierCollaborateur — « Gérer l'accès de … », bouton « Appliquer »", () => {
    const appliquer = (cible: string, champs: Record<string, string | null>, espace = org) => modifierCollaborateur(espace, cible, {}, formulaire({ confirme: "oui", ...champs }));

    it("garde : seul un responsable de l'agence, et jamais sur lui-même ; un agent, une autre agence, le superviseur sont refusés sans rien écrire", async () => {
      await refusesSansEcrire(() => appliquer(agent, { operation: "admin_agence" }));
      for (const [nom, compte, cible] of [["agent sur un collègue", agent, autreAgent], ["agent sur lui-même", agent, agent], ["responsable sur lui-même", admin, admin]] as const) {
        seConnecter(compte);
        const avant = await ecrituresTentees();
        expect(await appliquer(cible, { operation: "admin_agence" }), nom).toEqual(REFUS);
        expect(await ecrituresTentees(), nom).toBe(avant);
      }
      const superviseur = await creerSuperviseur();
      seConnecter(superviseur, "aal2");
      expect(await appliquer(agent, { operation: "admin_agence" })).toEqual(REFUS);
      expect(await adhesion(agent)).toEqual({ role: "agent", status: "active" });
      expect(await adhesion(admin)).toEqual({ role: "admin_agence", status: "active" });
    });

    it("donner puis limiter les droits de responsable : le rôle change, l'accès reste actif, le changement est au journal", async () => {
      expect(await appliquer(agent, { operation: "admin_agence" })).toEqual({ succes: "Rôle mis à jour." });
      expect(await adhesion(agent)).toEqual({ role: "admin_agence", status: "active" });
      expect(banc.revalidations).toEqual([`/agence/${org}/administration`]);
      expect(await appliquer(agent, { operation: "agent" })).toEqual({ succes: "Rôle mis à jour." });
      expect(await adhesion(agent)).toEqual({ role: "agent", status: "active" });
      const traces = await lire<{ n: number }>("select count(*)::int as n from public.audit_log where organization_id = $1 and account_id = $2 and details::text like '%' || $3 || '%'", [org, admin, agent]);
      expect(traces[0].n).toBeGreaterThanOrEqual(2);
    });

    it("retirer l'accès : l'adhésion est désactivée, ses mandats en cours passent au repreneur, chaque réattribution est tracée", async () => {
      expect((await changerTitulaireMandat(org, mandant, mandat, {}, formulaire({ agent_account_id: agent }))).succes).toBeTruthy();
      oublierAppels();
      expect(await appliquer(agent, { operation: "retirer", repreneur: autreAgent })).toEqual({ succes: "Accès retiré et mandats en cours réattribués." });
      expect(await adhesion(agent)).toEqual({ role: "agent", status: "inactive" });
      expect(await titulaire()).toBe(autreAgent);
      expect(await lire("select account_id, details from public.audit_log where organization_id = $1 and action = 'mandat_reattribue'", [org])).toEqual([
        { account_id: admin, details: { mandat_id: mandat, ancien: agent, nouveau: autreAgent } },
      ]);
      // Second clic : l'accès n'existe plus, le refus le dit.
      expect(await appliquer(agent, { operation: "retirer", repreneur: autreAgent })).toEqual({ erreur: "Ce collaborateur n’a plus d’accès actif." });
      // Le collaborateur retiré n'a plus la main sur l'agence.
      seConnecter(agent);
      expect(await changerTitulaireMandat(org, mandant, mandat, {}, formulaire({ agent_account_id: agent }))).toEqual(REFUS);
    });

    it("sans confirmation, sans repreneur valable, opération inconnue : refus en clair, aucun accès modifié", async () => {
      expect(await appliquer(agent, { operation: "retirer", repreneur: autreAgent, confirme: null })).toEqual({ erreur: "Confirmez la modification de cet accès." });
      expect(await appliquer(agent, { operation: "retirer", repreneur: agent })).toEqual({ erreur: "Choisissez un responsable de reprise." });
      expect(await appliquer(agent, { operation: "retirer", repreneur: voisine.gerant })).toEqual({ erreur: "Le repreneur doit faire partie de cette équipe." });
      expect(await appliquer(agent, { operation: "super_admin" })).toEqual({ erreur: "Modification de rôle non autorisée." });
      expect(await appliquer(agent, { operation: "proprietaire_direct" })).toEqual({ erreur: "Modification de rôle non autorisée." });
      expect(await appliquer(voisine.gerant, { operation: "agent" })).toEqual({ erreur: "Ce collaborateur n’a plus d’accès actif." });
      expect(await adhesion(agent)).toEqual({ role: "agent", status: "active" });
      expect(await adhesion(autreAgent)).toEqual({ role: "agent", status: "active" });
      expect(banc.revalidations).toEqual([]);
    });

    it("le responsable d'une agence ne touche pas à l'équipe d'une autre", async () => {
      seConnecter(voisine.gerant);
      expect(await appliquer(agent, { operation: "admin_agence" })).toEqual(REFUS);
      expect(await appliquer(agent, { operation: "admin_agence" }, voisine.org)).toEqual({ erreur: "Ce collaborateur n’a plus d’accès actif." });
      expect(await adhesion(agent)).toEqual({ role: "agent", status: "active" });
    });
  });
});
