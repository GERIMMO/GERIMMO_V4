/**
 * AUDIT DES GESTES (30/11/2026) — CONSOLE DE DIRECTION : la fermeture d'un compte, les trois gestes sans essai.
 *
 * Écran : /admin/donnees.
 *  - `simulerFermetureCompte` : sur une demande « Données personnelles », bouton « Afficher le bilan sans rien effacer » ;
 *  - `gelerFermetureCompte` : sur une fermeture programmée, bouton « Geler la fermeture » (motif) puis « Lever le gel » ;
 *  - `enregistrerNouveauBilan` : après un refus « Bilan changé », bouton « Enregistrer le nouveau bilan ».
 * (« Programmer » et « Annuler la fermeture » sont essayés dans tests/fermeture-compte-action.test.ts, avec des doublures.)
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même, sous le jeton d'un compte fictif, sur la base locale, puis RELIT LA
 * BASE. La fermeture fictive est programmée par la fonction réelle (`programmer_fermeture_compte`, appelée comme la
 * tâche interne) : aucune souscription, donc aucun geste Stripe. Rien n'est effacé pour de vrai, sauf dans l'essai du
 * gel où l'on demande à la base ce que ferait la tâche de nuit.
 *
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, banc, creerEspace, creerLocation, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";
import { appelsQuiEcrivent, creerSuperviseur, debuterConsole, ecrituresTentees, journalAudit, profilsRefuses, verifierGarde, type Profil } from "./audit-gestes-console-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { enregistrerNouveauBilan, gelerFermetureCompte, simulerFermetureCompte } from "@/app/actions/fermeture-compte";

const REFUS_GARDE = { erreur: "Réservé au compte de supervision permanent, avec second facteur." };

describe.skipIf(!urlBase)("console : fermeture d'un compte (bilan, gel, nouveau bilan), jouée pour de vrai", () => {
  let superviseur: string, org: string, titulaire: string, fermeture: string, profils: Profil[];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    superviseur = await creerSuperviseur();
    // Le compte à fermer : un bailleur seul gérant de son espace (un bien, un logement, un bail, un locataire).
    ({ org, gerant: titulaire } = await creerEspace("proprietaire_direct", "Espace fictif à fermer"));
    await creerLocation(org);
    fermeture = String((await lire<{ id: string }>("select (public.programmer_fermeture_compte($1, 'super_admin', null, null, $2)) ->> 'id' as id", [titulaire, superviseur]))[0].id);
    profils = await profilsRefuses(superviseur);
    seConnecter(superviseur);
    oublierAppels();
  });
  afterEach(annuler);

  const ligne = async (id = fermeture) => (await lire(
    "select statut, gel_motif, gel_pose_le is not null as gel_pose, derniere_erreur, simulee_le, jsonb_array_length(bilan_simulation -> 'organisations_effacees') as espaces from public.fermetures_comptes where id = $1", [id]))[0];
  const compteExiste = async () => (await lire<{ n: number }>("select count(*)::int as n from public.accounts where id = $1 and efface_le is null", [titulaire]))[0].n === 1;

  // ───────────────────────────────────────── Le bilan sans effacement ─────────────────────────────────────────
  describe("simulerFermetureCompte — « Afficher le bilan sans rien effacer »", () => {
    it("garde : refusé à tout compte qui n'est pas superviseur permanent en double vérification, sans lire le bilan", async () => {
      await verifierGarde(profils, () => simulerFermetureCompte(titulaire), (rendu, profil) => expect(rendu, profil.nom).toEqual(REFUS_GARDE));
      // Même le titulaire ne lit pas son propre bilan par ce geste.
      seConnecter(titulaire);
      banc.appels = [];
      expect(await simulerFermetureCompte(titulaire)).toEqual(REFUS_GARDE);
      expect(banc.appels).toEqual(["rpc:is_permanent_super_admin"]);
    });

    it("superviseur permanent : le bilan dit ce qui serait effacé, et rien n'est écrit ni effacé", async () => {
      const avant = await ecrituresTentees();
      const { erreur, bilan } = await simulerFermetureCompte(titulaire);
      expect(erreur).toBeUndefined();
      expect(bilan?.organisations_effacees).toHaveLength(1);
      expect(bilan?.organisations_effacees[0]).toMatchObject({ organisation: org, nom: "Espace fictif à fermer", biens: 1, lots: 1, baux: 1, personnes: 1, documents: 0, fichiers: 0, membres_invites: 1 });
      expect(bilan).toMatchObject({ adhesions_retirees: 0, dossiers_tiers: 0, artisan: null, archive_requise: [], super_admin: false, souscriptions_laissees: [] });
      expect(bilan?.abonnement?.vivante ?? false).toBe(false);
      expect(await ecrituresTentees()).toBe(avant);
      expect(appelsQuiEcrivent(["rpc:simuler_fermeture_compte"])).toEqual([]);
      expect(await compteExiste()).toBe(true);
      expect(await lire("select count(*)::int as n from public.biens where organization_id = $1", [org])).toEqual([{ n: 1 }]);
    });

    it("le bilan d'un compte de supervision le signale ; un compte inconnu est dit sans jargon", async () => {
      const collegue = await creerSuperviseur("collegue");
      expect((await simulerFermetureCompte(collegue)).bilan).toMatchObject({ super_admin: true, organisations_effacees: [] });
      expect(await simulerFermetureCompte("pas-un-identifiant")).toEqual({ erreur: "Compte inconnu." });
      expect(await simulerFermetureCompte(randomUUID())).toEqual({ erreur: "Compte inconnu" });
    });
  });

  // ───────────────────────────────────────── Geler / lever le gel ─────────────────────────────────────────
  describe("gelerFermetureCompte — « Geler la fermeture » et « Lever le gel »", () => {
    const geler = (motif: string | null, id = fermeture) => gelerFermetureCompte({}, formulaire({ fermeture_id: id, motif }));

    it("garde : refusé à tout compte qui n'est pas superviseur permanent en double vérification, le gel n'est ni posé ni levé", async () => {
      await verifierGarde(profils, () => geler("Litige en cours avec le titulaire"), (rendu, profil) => expect(rendu, profil.nom).toEqual(REFUS_GARDE));
      expect(await ligne()).toMatchObject({ statut: "programmee", gel_motif: null, gel_pose: false });
      // Et un gel posé par la supervision ne se lève pas depuis un autre compte.
      seConnecter(superviseur);
      expect((await geler("Litige en cours avec le titulaire")).succes).toBeTruthy();
      await verifierGarde(profils, () => geler(""), (rendu, profil) => expect(rendu, profil.nom).toEqual(REFUS_GARDE));
      expect(await ligne()).toMatchObject({ gel_motif: "Litige en cours avec le titulaire", gel_pose: true });
    });

    it("geler : le motif est enregistré, tracé au nom du superviseur, et la tâche de nuit n'efface plus rien", async () => {
      expect(await geler("  Créance contestée : attendre la décision  ")).toEqual({ succes: "Fermeture gelée : rien ne sera effacé tant que le gel est posé." });
      expect(await ligne()).toMatchObject({ statut: "programmee", gel_motif: "Créance contestée : attendre la décision", gel_pose: true });
      const trace = await journalAudit("fermeture_gelee");
      expect(trace).toEqual([{ account_id: superviseur, organization_id: null, details: { fermeture_id: fermeture } }]);
      expect(banc.revalidations).toEqual(["/admin/donnees"]);
      // La promesse du message, demandée à la base : la date d'effet passée, la tâche de nuit rend « gelée » et ne touche à rien.
      await lire("update public.fermetures_comptes set effacement_prevu_le = (now() at time zone 'Europe/Paris')::date - 1 where id = $1", [fermeture]);
      const nuit = await lire<{ r: { etat: string } }>("select public.executer_fermeture_compte($1) as r", [fermeture]);
      expect(nuit[0].r).toEqual({ etat: "gelee" });
      expect(await compteExiste()).toBe(true);
      expect((await ligne()).statut).toBe("programmee");
    });

    it("lever le gel : le motif disparaît, la levée est tracée ; un second clic ne casse rien", async () => {
      await geler("Litige en cours avec le titulaire");
      oublierAppels();
      const LEVE = { succes: "Gel levé : la fermeture s'exécutera à sa date." };
      expect(await geler("")).toEqual(LEVE);
      expect(await ligne()).toMatchObject({ statut: "programmee", gel_motif: null, gel_pose: false });
      expect(await journalAudit("fermeture_degelee")).toEqual([{ account_id: superviseur, organization_id: null, details: { fermeture_id: fermeture } }]);
      expect(banc.revalidations).toEqual(["/admin/donnees"]);
      expect(await geler("")).toEqual(LEVE);
      expect(await ligne()).toMatchObject({ gel_motif: null, gel_pose: false });
    });

    it("double envoi du gel : un seul gel, le motif du dernier envoi ; chaque envoi est tracé", async () => {
      expect((await geler("Litige en cours avec le titulaire")).succes).toMatch(/gelée/);
      expect((await geler("Litige en cours avec le titulaire")).succes).toMatch(/gelée/);
      expect(await ligne()).toMatchObject({ gel_motif: "Litige en cours avec le titulaire", gel_pose: true });
      expect(await journalAudit("fermeture_gelee")).toHaveLength(2);
    });

    it("motif trop court, fermeture inconnue ou déjà annulée : refus en clair, rien n'est gelé", async () => {
      expect(await geler("non")).toEqual({ erreur: "Motif de gel : 5 à 1000 caractères" });
      expect(await geler("x".repeat(1001))).toEqual({ erreur: "Motif de gel : 5 à 1000 caractères" });
      expect(await geler("Litige en cours", "pas-un-identifiant")).toEqual({ erreur: "Fermeture inconnue : rechargez la page." });
      expect(await geler("Litige en cours", randomUUID())).toEqual({ erreur: "Aucune fermeture programmée sous cet identifiant" });
      expect(await ligne()).toMatchObject({ gel_motif: null, gel_pose: false });
      await lire("update public.fermetures_comptes set statut = 'annulee', annulee_le = now(), annulation_motif = 'Annulée pour l''essai' where id = $1", [fermeture]);
      expect(await geler("Litige en cours")).toEqual({ erreur: "Aucune fermeture programmée sous cet identifiant" });
      expect(await journalAudit("fermeture_gelee")).toEqual([]);
      expect(banc.revalidations).toEqual([]);
    });
  });

  // ───────────────────────────────────────── Le nouveau bilan ─────────────────────────────────────────
  describe("enregistrerNouveauBilan — « Enregistrer le nouveau bilan »", () => {
    const enregistrer = (id = fermeture) => enregistrerNouveauBilan({}, formulaire({ fermeture_id: id }));

    /** Depuis la programmation, le titulaire est devenu seul administrateur d'une agence : le périmètre a grandi. */
    async function perimetreGrandi(): Promise<string> {
      const agence = String((await lire<{ id: string }>("insert into public.organizations(name, type, status) values ('Agence fictive reprise depuis', 'agence', 'active') returning id"))[0].id);
      await lire("insert into public.memberships(account_id, organization_id, role) values ($1, $2, 'admin_agence')", [titulaire, agence]);
      return agence;
    }

    it("garde : refusé à tout compte qui n'est pas superviseur permanent en double vérification, le bilan enregistré ne bouge pas", async () => {
      await perimetreGrandi();
      const avant = await ligne();
      await verifierGarde(profils, () => enregistrer(), (rendu, profil) => expect(rendu, profil.nom).toEqual(REFUS_GARDE));
      expect(await ligne()).toEqual(avant);
      expect(avant.espaces).toBe(1);
    });

    it("le périmètre a grandi : la tâche de nuit refuse (« Bilan changé »), le geste enregistre le périmètre réel et le dit", async () => {
      const agence = await perimetreGrandi();
      // La nuit de la date d'effet, la base compare et refuse : c'est ce refus qui fait apparaître le bouton.
      await lire("update public.fermetures_comptes set effacement_prevu_le = (now() at time zone 'Europe/Paris')::date - 1 where id = $1", [fermeture]);
      // La tâche de nuit n'efface qu'après la sauvegarde du jour : on la dit réussie, comme la tâche de sauvegarde le consigne.
      await lire("insert into public.tech_log(account_id, evenement, details) values (null, 'tache_sauvegarde', '{\"echecs\": \"0\"}')");
      const nuit = (await lire<{ r: { etat: string } }>("select public.executer_fermeture_compte($1) as r", [fermeture]))[0].r;
      expect(nuit.etat).toBe("bilan_change");
      expect((await ligne()).derniere_erreur).toMatch(/^Bilan changé depuis la programmation : un espace serait désormais effacé entièrement/);
      oublierAppels();

      expect(await enregistrer()).toEqual({ succes: "Nouveau bilan enregistré : 2 espaces effacés entièrement, aucun accès retiré. La fermeture s’exécutera la nuit suivante." });
      const apres = await ligne();
      expect(apres).toMatchObject({ statut: "programmee", espaces: 2 });
      const enregistres = await lire<{ organisation: string }>("select e ->> 'organisation' as organisation from public.fermetures_comptes f, jsonb_array_elements(f.bilan_simulation -> 'organisations_effacees') e where f.id = $1", [fermeture]);
      expect(enregistres.map((e) => e.organisation).sort()).toEqual([org, agence].sort());
      expect(banc.revalidations).toEqual(["/admin/donnees"]);
      // Rien n'est effacé par ce geste.
      expect(await compteExiste()).toBe(true);
      // Second clic : même message, même périmètre.
      expect((await enregistrer()).succes).toMatch(/^Nouveau bilan enregistré : 2 espaces/);
      expect((await ligne()).espaces).toBe(2);
    });

    it("fermeture inconnue, annulée ou identifiant illisible : refus en clair, aucun bilan écrit", async () => {
      expect(await enregistrer("pas-un-identifiant")).toEqual({ erreur: "Fermeture inconnue : rechargez la page." });
      expect(await enregistrer(randomUUID())).toEqual({ erreur: "Aucune fermeture programmée sous cet identifiant." });
      const simulee = (await ligne()).simulee_le;
      await lire("update public.fermetures_comptes set statut = 'annulee', annulee_le = now(), annulation_motif = 'Annulée pour l''essai' where id = $1", [fermeture]);
      expect(await enregistrer()).toEqual({ erreur: "Aucune fermeture programmée sous cet identifiant." });
      expect((await ligne()).simulee_le).toEqual(simulee);
      expect(banc.revalidations).toEqual([]);
    });
  });
});
