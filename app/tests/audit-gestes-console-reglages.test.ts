/**
 * AUDIT DES GESTES (30/11/2026) — CONSOLE DE DIRECTION : cinq réglages et décisions du dirigeant.
 *
 *  - `reglerBudgetSignatures` : /admin/sante, « Budget des signatures », bouton « Enregistrer le plafond » ;
 *  - `enregistrerConsigne` : /admin/consignes, « Créer une consigne » (ou une nouvelle version), bouton « Préparer la consigne » ;
 *  - `deciderVeille` : /admin/veille, boutons « Valider et informer les utilisateurs » et « Écarter ou retirer » ;
 *  - `rechercherEspacesProspect` : /admin/territoire, fiche d'un prospect, champ « Rechercher un espace client » et bouton « Rechercher » ;
 *  - `verifierConnexionMarque` : /admin/marque-blanche, boutons « Vérifier le site » et « Vérifier l'adresse d'envoi ».
 * Les parcours navigateur e2e/supervision-consignes.spec.ts et e2e/finalisation.spec.ts cliquent déjà la consigne et la
 * veille sur leur chemin heureux ; les trois autres boutons ne sont cliqués nulle part.
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même, sous le jeton d'un compte fictif, sur la base locale, puis RELIT LA
 * BASE. Pour la marque, la lecture chez le fournisseur (Vercel, Resend) est une doublure dont l'essai fixe la réponse, et
 * la clé de service est jouée sous le rôle `service_role` de la base locale : aucun réseau, aucune clé.
 *
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, banc, clientDeSession, creer, creerEspace, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";
import { creerSuperviseur, debuterConsole, ecrituresTentees, journalAudit, observe, profilsRefuses, verifierGarde, type Profil } from "./audit-gestes-console-banc.test";

const dehors = vi.hoisted(() => ({ site: vi.fn(), expediteur: vi.fn(), cleDeService: true }));
vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("@/lib/supabase/service", async () => {
  const { clientDeServiceSimule } = await import("./audit-gestes-console-banc.test");
  return { clientDeService: () => (dehors.cleDeService ? clientDeServiceSimule() : null) };
});
vi.mock("@/lib/verification-marque", () => ({ verifierSiteMarque: dehors.site, verifierExpediteurMarque: dehors.expediteur }));

import { reglerBudgetSignatures } from "@/app/actions/budget-signatures";
import { enregistrerConsigne } from "@/app/actions/consignes-vacances";
import { deciderVeille } from "@/app/actions/veille";
import { rechercherEspacesProspect } from "@/app/actions/prospects-supervision";
import { verifierConnexionMarque } from "@/app/actions/verification-marque";
import { champParis } from "@/lib/dates-supervision";

describe.skipIf(!urlBase)("console : réglages et décisions du dirigeant, joués pour de vrai", () => {
  let superviseur: string, profils: Profil[];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    dehors.site.mockReset();
    dehors.expediteur.mockReset();
    dehors.cleDeService = true;
    superviseur = await creerSuperviseur();
    profils = await profilsRefuses(superviseur);
    seConnecter(superviseur);
    oublierAppels();
  });
  afterEach(annuler);

  // ───────────────────────────────────────── Le plafond des signatures ─────────────────────────────────────────
  describe("reglerBudgetSignatures — « Enregistrer le plafond »", () => {
    const budget = async () => (await lire<{ plafond: number; revision: number }>("select plafond_demi_credits as plafond, revision from public.signature_budget"))[0];
    const regler = (credits: string | null, revision: number | string | null) => reglerBudgetSignatures({}, formulaire({ credits, revision: revision === null ? null : String(revision) }));

    it("garde : seul le superviseur permanent en double vérification change le plafond ; il reste tel quel sinon", async () => {
      const avant = await budget();
      // L'action ne répète pas la garde : elle exige une session, puis la fonction SQL refuse (« Accès refusé »).
      await verifierGarde(profils, () => regler("500", avant.revision), (rendu, profil) => expect(rendu, profil.nom).toEqual({
        erreur: profil.compte ? "Accès refusé" : "Connectez-vous à votre compte de supervision.",
      }), ["rpc:regler_budget_signature"]);
      expect(await budget()).toEqual(avant);
      expect(await journalAudit("signature_budget_modifie")).toEqual([]);
    });

    it("superviseur permanent : le plafond est enregistré en demi-crédits, la révision avance, le changement est tracé", async () => {
      const avant = await budget();
      expect(await regler("120,5", avant.revision)).toEqual({ succes: "Plafond enregistré. Les nouveaux envois le respecteront. Aucun crédit n’a été acheté." });
      expect(await budget()).toEqual({ plafond: 241, revision: avant.revision + 1 });
      expect(await journalAudit("signature_budget_modifie")).toEqual([{ account_id: superviseur, organization_id: null, details: { plafond_demi_credits: 241, revision: avant.revision + 1 } }]);
      expect(banc.revalidations).toEqual(["/admin/sante"]);
      // Zéro est un plafond valide : il bloque les nouveaux envois payants.
      expect((await regler("0", avant.revision + 1)).succes).toBeTruthy();
      expect(await budget()).toEqual({ plafond: 0, revision: avant.revision + 2 });
    });

    it("double envoi, ou écran périmé : le second enregistrement est refusé, le plafond n'est écrit qu'une fois", async () => {
      const avant = await budget();
      expect((await regler("300", avant.revision)).succes).toBeTruthy();
      expect(await regler("300", avant.revision)).toEqual({ erreur: "Le réglage a changé. Rechargez la page." });
      expect(await regler("900", avant.revision)).toEqual({ erreur: "Le réglage a changé. Rechargez la page." });
      expect(await budget()).toEqual({ plafond: 600, revision: avant.revision + 1 });
      expect(await journalAudit("signature_budget_modifie")).toHaveLength(1);
    });

    it("plafond illisible, négatif, au quart de crédit ou démesuré : refusé avant tout appel à la base", async () => {
      const avant = await ecrituresTentees();
      const attendu = { erreur: "Choisissez un plafond en crédits entiers ou demi-crédits." };
      for (const [credits, revision] of [["12,25", 1], ["-5", 1], ["beaucoup", 1], ["", 1], ["1000001", 1], ["1 000", 1], ["500", 0], ["500", "1,5"], ["500", null]] as const) {
        expect(await regler(credits, revision), `${credits} / ${revision}`).toEqual(attendu);
      }
      expect(banc.appels).toEqual([]);
      expect(await ecrituresTentees()).toBe(avant);
    });
  });

  // ───────────────────────────────────────── Une consigne du dirigeant ─────────────────────────────────────────
  describe("enregistrerConsigne — « Préparer la consigne »", () => {
    const dans = (heures: number) => champParis(new Date(Date.now() + heures * 3_600_000).toISOString());
    const saisie = (champs: Record<string, string | string[] | null> = {}) => formulaire({
      id: "", version: "0", titre: "Surveiller les quittances", texte: "Observer uniquement la mission de quittances pendant mon absence.", mission: "quittances",
      debut: dans(-1), fin: dans(48), responsable: superviseur, budget_total: "2", budget_mensuel: "2", types: ["lecture_missions"], ...champs,
    });
    const versions = () => lire("select v.consigne_id, v.numero, v.titre, v.mission, v.responsable, v.auteur, v.budget_total, c.version_courante, (select array_agg(t.type || ':' || t.etat order by t.type) from public.supervision_consignes_taches t where t.version_id = v.id) as taches from public.supervision_consignes_versions v join public.supervision_consignes c on c.id = v.consigne_id where v.auteur = $1 order by v.consigne_id, v.numero", [superviseur]);

    it("garde : seul le superviseur permanent en double vérification prépare une consigne ; rien n'est écrit sinon", async () => {
      await verifierGarde(profils, () => enregistrerConsigne({}, saisie()), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: "Cette action demande un superviseur permanent et la double vérification." }));
      expect(await versions()).toEqual([]);
      expect(await lire("select count(*)::int as n from public.supervision_consignes")).toEqual([{ n: 0 }]);
    });

    it("superviseur permanent : la consigne est créée en version 1 avec ses lectures proposées, en attente d'activation, et l'opération est consignée", async () => {
      expect(await enregistrerConsigne({}, saisie({ titre: "  Surveiller les quittances  ", types: ["lecture_missions", "lecture_passages"] }))).toEqual({ succes: "Enregistré. Le suivi ci-dessous est à jour." });
      const [v] = await versions();
      expect(v).toMatchObject({ numero: 1, titre: "Surveiller les quittances", mission: "quittances", responsable: superviseur, auteur: superviseur, budget_total: 2, version_courante: 1, taches: ["lecture_missions:proposee", "lecture_passages:proposee"] });
      expect(await lire("select action, auteur, details from public.supervision_operations where objet = $1", [v.consigne_id])).toEqual([{ action: "consigne_version", auteur: superviseur, details: { version: 1, taches: 2 } }]);
      // Rien n'est activé par ce geste : aucun accord n'existe pour cette version.
      expect(await lire("select count(*)::int as n from public.supervision_consignes_accords")).toEqual([{ n: 0 }]);
      expect(banc.revalidations).toEqual(["/admin/consignes", "/admin/relais", "/admin/brief"]);
    });

    it("nouvelle version : elle remplace la précédente, dont les lectures proposées sont annulées ; un second envoi de la même version est refusé", async () => {
      await enregistrerConsigne({}, saisie());
      const consigne = String((await versions())[0].consigne_id);
      const suite = saisie({ id: consigne, version: "1", titre: "Surveiller les quittances et les passages", types: ["lecture_passages"] });
      expect((await enregistrerConsigne({}, suite)).succes).toBeTruthy();
      expect(await versions()).toMatchObject([
        { numero: 1, version_courante: 2, taches: ["lecture_missions:annulee"] },
        { numero: 2, titre: "Surveiller les quittances et les passages", version_courante: 2, taches: ["lecture_passages:proposee"] },
      ]);
      expect(await enregistrerConsigne({}, suite)).toEqual({ erreur: "La consigne a changé : rechargez sa dernière version" });
      expect(await versions()).toHaveLength(2);
    });

    it("dates illisibles, incohérentes ou passées, responsable non habilité, lecture inconnue : refus en clair, rien n'est créé", async () => {
      const dates = { erreur: "Indiquez des dates valides à l’heure de Paris. Une heure répétée ou inexistante au changement d’heure doit être précisée autrement." };
      expect(await enregistrerConsigne({}, saisie({ debut: "" }))).toEqual(dates);
      expect(await enregistrerConsigne({}, saisie({ fin: "2026-13-45T25:00" }))).toEqual(dates);
      // 29 mars 2026, 2 h 30 : cette heure n'existe pas à Paris (passage à l'heure d'été).
      expect(await enregistrerConsigne({}, saisie({ debut: "2026-03-29T02:30" }))).toEqual(dates);
      expect(await enregistrerConsigne({}, saisie({ fin: dans(-2) }))).toEqual({ erreur: "Dates de validité incohérentes ou terminées" });
      expect(await enregistrerConsigne({}, saisie({ debut: dans(-72), fin: dans(-48) }))).toEqual({ erreur: "Dates de validité incohérentes ou terminées" });
      const etranger = profils.find((p) => p.nom === "propriétaire-bailleur")!.compte!;
      expect(await enregistrerConsigne({}, saisie({ responsable: etranger }))).toEqual({ erreur: "Le responsable doit déjà être habilité" });
      expect(await enregistrerConsigne({}, saisie({ types: ["paiement"] }))).toEqual({ erreur: "Seules les tâches de lecture connues sont autorisées" });
      expect(await versions()).toEqual([]);
      expect(await lire("select count(*)::int as n from public.supervision_consignes")).toEqual([{ n: 0 }]);
      expect(banc.revalidations).toEqual([]);
    });
  });

  // ───────────────────────────────────────── La veille réglementaire ─────────────────────────────────────────
  describe("deciderVeille — « Valider et informer les utilisateurs » et « Écarter ou retirer »", () => {
    const RESUME = "Le plafond de révision des loyers change au prochain trimestre.";
    const ACTION = "Vérifier les baux concernés avant la prochaine révision.";
    const information = () => creer(
      "insert into public.regulatory_watch(source_url, titre, source_nom) values ('https://www.service-public.gouv.fr/audit/' || gen_random_uuid(), 'Encadrement fictif des loyers', 'Service Public') returning id");
    const saisie = (champs: Record<string, string | string[] | null> = {}) => formulaire({ decision: "publier", etat_attendu: "a_examiner", resume: RESUME, action: ACTION, publics: ["bailleur", "agence"], application: "2027-01-01", ...champs });
    const etat = async (id: string) => (await lire("select statut, resume, action_conseillee, publics, application_le::text as application_le, date_a_confirmer, valide_par from public.regulatory_watch where id = $1", [id]))[0];
    const diffusee = async (id: string) => (await lire<{ n: number }>("select count(*)::int as n from public.regulatory_watch_diffusion where id = $1", [id]))[0].n === 1;

    it("garde : seul le superviseur permanent en double vérification diffuse ou écarte ; l'information reste à examiner sinon", async () => {
      const id = await information();
      const avant = await etat(id);
      await verifierGarde(profils, () => deciderVeille(id, {}, saisie()), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: "Accès réservé à la supervision." }));
      await verifierGarde(profils, () => deciderVeille(id, {}, saisie({ decision: "ecarter" })), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: "Accès réservé à la supervision." }));
      expect(await etat(id)).toEqual(avant);
      expect(await diffusee(id)).toBe(false);
    });

    it("valider : l'information est publiée avec son résumé, ses publics et sa date, visible des utilisateurs concernés, et tracée", async () => {
      const id = await information();
      expect(await deciderVeille(id, {}, saisie({ resume: `  ${RESUME}  ` }))).toEqual({ succes: "L’information validée est disponible pour les utilisateurs concernés." });
      expect(await etat(id)).toEqual({ statut: "publie", resume: RESUME, action_conseillee: ACTION, publics: ["bailleur", "agence"], application_le: "2027-01-01", date_a_confirmer: false, valide_par: superviseur });
      expect(await journalAudit("veille_diffusee")).toEqual([{ account_id: superviseur, organization_id: null, details: { veille: id, avant: "a_examiner" } }]);
      expect(banc.revalidations).toEqual(["/admin/brief", "/admin/veille", "/veille"]);
      // Un bailleur la lit ; un locataire, qui n'est pas dans les publics, non.
      const bailleur = profils.find((p) => p.nom === "propriétaire-bailleur")!.compte!;
      const locataire = profils.find((p) => p.nom === "locataire")!.compte!;
      seConnecter(bailleur);
      expect((await clientDeSession().from("regulatory_watch_diffusion").select("id").eq("id", id)).data).toEqual([{ id }]);
      seConnecter(locataire);
      expect((await clientDeSession().from("regulatory_watch_diffusion").select("id").eq("id", id)).data).toEqual([]);
    });

    it("double envoi de la validation : le second clic est refusé (l'état a changé), une seule diffusion tracée", async () => {
      const id = await information();
      expect((await deciderVeille(id, {}, saisie())).succes).toBeTruthy();
      expect(await deciderVeille(id, {}, saisie())).toEqual({ erreur: "Cette information a changé d’état depuis son affichage : rechargez la page avant de décider." });
      expect(await journalAudit("veille_diffusee")).toHaveLength(1);
    });

    it("écarter ou retirer : l'information publiée quitte la diffusion, le retrait est tracé ; sans date, la date reste à confirmer", async () => {
      const id = await information();
      await deciderVeille(id, {}, saisie());
      expect(await diffusee(id)).toBe(true);
      oublierAppels();
      expect(await deciderVeille(id, {}, saisie({ decision: "ecarter", etat_attendu: "publie", resume: "", action: "", publics: null, application: null }))).toEqual({ succes: "L’information est retirée de la diffusion." });
      expect(await etat(id)).toMatchObject({ statut: "ecarte", resume: RESUME, application_le: null, date_a_confirmer: true, valide_par: superviseur });
      expect(await diffusee(id)).toBe(false);
      expect(await journalAudit("veille_ecartee")).toEqual([{ account_id: superviseur, organization_id: null, details: { veille: id, avant: "publie" } }]);
    });

    it("décision absente, résumé trop court, aucun public, information inconnue : refus, rien n'est diffusé", async () => {
      const id = await information();
      const incomplet = { erreur: "Vérifiez le résumé, l’action conseillée, les publics et la date." };
      expect(await deciderVeille(id, {}, saisie({ decision: null }))).toEqual({ erreur: "Choisissez une décision." });
      expect(await deciderVeille(id, {}, saisie({ decision: "supprimer" }))).toEqual({ erreur: "Choisissez une décision." });
      expect(await deciderVeille(id, {}, saisie({ resume: "Trop court" }))).toEqual(incomplet);
      expect(await deciderVeille(id, {}, saisie({ publics: null }))).toEqual(incomplet);
      expect(await deciderVeille(id, {}, saisie({ publics: ["tout le monde"] }))).toEqual(incomplet);
      expect(await deciderVeille(randomUUID(), {}, saisie())).toEqual(incomplet);
      expect(await etat(id)).toMatchObject({ statut: "a_examiner", resume: null, valide_par: null });
      expect(await diffusee(id)).toBe(false);
      expect(banc.revalidations).toEqual([]);
    });
  });

  // ───────────────────────────────────────── La recherche d'un espace client ─────────────────────────────────────────
  describe("rechercherEspacesProspect — « Rechercher » un espace client à rattacher à un prospect", () => {
    it("garde : hors superviseur permanent en double vérification, la recherche rend une liste vide sans même lire les espaces", async () => {
      await creerEspace("proprietaire_direct", "Quetzal fictif immobilier");
      await verifierGarde(profils, () => rechercherEspacesProspect("Quetzal"), (rendu, profil) => expect(rendu, profil.nom).toEqual([]));
      // Un administrateur d'agence ne retrouve pas même son propre espace par ce geste.
      const agence = profils.find((p) => p.nom === "administrateur d'agence")!;
      seConnecter(agence.compte);
      banc.appels = [];
      expect(await rechercherEspacesProspect("Agence fictive refusée")).toEqual([]);
      expect(banc.appels).toEqual(["rpc:is_permanent_super_admin"]);
    });

    it("superviseur permanent : trouve les espaces par un morceau du nom, sans casse, triés, avec leur seul identifiant et leur nom", async () => {
      const b = await creerEspace("proprietaire_direct", "Quetzal fictif Bordeaux");
      const a = await creerEspace("admin_agence", "Agence du quetzal fictif");
      await creerEspace("proprietaire_direct", "Colibri fictif");
      expect(await rechercherEspacesProspect("  QUETZAL fictif ")).toEqual([{ id: a.org, name: "Agence du quetzal fictif" }, { id: b.org, name: "Quetzal fictif Bordeaux" }]);
      expect(await rechercherEspacesProspect("q")).toEqual([]);
      expect(await rechercherEspacesProspect("   ")).toEqual([]);
      expect(await rechercherEspacesProspect(`introuvable-${randomUUID()}`)).toEqual([]);
    });

    it("les caractères de motif (%, _, guillemet, antislash) sont cherchés tels quels, jamais interprétés ; vingt-cinq résultats au plus", async () => {
      const pourcent = await creerEspace("proprietaire_direct", "Quetzal 100% fictif");
      await creerEspace("proprietaire_direct", "Quetzal 1000 fictif");
      const guillemet = await creerEspace("proprietaire_direct", 'Quetzal "du parc" fictif');
      const souligne = await creerEspace("proprietaire_direct", "Quetzal_fictif\\sud");
      await creerEspace("proprietaire_direct", "QuetzalXfictif sud");
      expect(await rechercherEspacesProspect("100%")).toEqual([{ id: pourcent.org, name: "Quetzal 100% fictif" }]);
      expect(await rechercherEspacesProspect('"du parc"')).toEqual([{ id: guillemet.org, name: 'Quetzal "du parc" fictif' }]);
      expect(await rechercherEspacesProspect("quetzal_fictif")).toEqual([{ id: souligne.org, name: "Quetzal_fictif\\sud" }]);
      expect(await rechercherEspacesProspect("fictif\\sud")).toEqual([{ id: souligne.org, name: "Quetzal_fictif\\sud" }]);
      for (let i = 0; i < 27; i++) await creerEspace("proprietaire_direct", `Toucan fictif ${String(i).padStart(2, "0")}`);
      const page = await rechercherEspacesProspect("toucan fictif");
      expect(page).toHaveLength(25);
      expect(page[0].name).toBe("Toucan fictif 00");
      expect(page[24].name).toBe("Toucan fictif 24");
    });
  });

  // ───────────────────────────────────────── La marque d'une agence ─────────────────────────────────────────
  describe("verifierConnexionMarque — « Vérifier le site » et « Vérifier l'adresse d'envoi »", () => {
    let agence: string;
    const verifier = (type: string | null, organisation: string | null = agence) => verifierConnexionMarque({}, formulaire({ organisation, type }));
    const marque = async () => (await lire("select domaine_personnalise, domaine_personnalise_verifie_le is not null as site_verifie, email_expediteur, email_expediteur_verifie_le is not null as envoi_verifie from public.organizations where id = $1", [agence]))[0];

    beforeEach(async () => {
      ({ org: agence } = await creerEspace("admin_agence", "Agence fictive en marque blanche"));
      await lire("update public.organizations set domaine_personnalise = 'location.agence-fictive.example.com', email_expediteur = 'contact@agence-fictive.example.com' where id = $1", [agence]);
    });

    it("garde : seul le superviseur permanent en double vérification vérifie une marque ; ni fournisseur interrogé ni écriture sinon", async () => {
      dehors.site.mockResolvedValue(true);
      await verifierGarde(profils, () => verifier("site"), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: "Cette vérification est réservée à la supervision." }));
      expect(dehors.site).not.toHaveBeenCalled();
      expect(observe.appelsDeService).toEqual([]);
      expect(await marque()).toMatchObject({ site_verifie: false, envoi_verifie: false });
    });

    it("site confirmé par le fournisseur : la connexion est activée pour l'agence, et la vérification est tracée à son nom", async () => {
      dehors.site.mockResolvedValue(true);
      expect(await verifier("site")).toEqual({ succes: "La connexion est confirmée par le fournisseur et activée pour cette agence." });
      expect(dehors.site).toHaveBeenCalledExactlyOnceWith("location.agence-fictive.example.com");
      expect(await marque()).toMatchObject({ site_verifie: true, envoi_verifie: false });
      expect(await journalAudit("marque_verifiee")).toEqual([{ account_id: superviseur, organization_id: agence, details: { connexion: "site", confirmee: true } }]);
      expect(observe.appelsDeService).toEqual(["update:organizations"]);
      expect(banc.revalidations).toEqual(["/admin/marque-blanche", `/agence/${agence}/profil`]);
    });

    it("adresse d'envoi non confirmée : la connexion déjà activée est retirée, le message le dit, la vérification est tracée", async () => {
      dehors.expediteur.mockResolvedValue(true);
      expect((await verifier("email")).succes).toBeTruthy();
      expect(await marque()).toMatchObject({ envoi_verifie: true });
      dehors.expediteur.mockResolvedValue(false);
      expect(await verifier("email")).toEqual({ erreur: "Le fournisseur ne confirme pas encore cette connexion. Les coordonnées Thira restent utilisées." });
      expect(await marque()).toMatchObject({ envoi_verifie: false, site_verifie: false });
      expect((await journalAudit("marque_verifiee")).map((l) => l.details)).toEqual([{ connexion: "email", confirmee: true }, { connexion: "email", confirmee: false }]);
    });

    it("le profil de l'agence change pendant la vérification : le résultat n'est pas enregistré sur la nouvelle adresse", async () => {
      dehors.site.mockImplementation(async () => {
        // L'agence remplace son nom de site pendant que le fournisseur répond.
        await lire("update public.organizations set domaine_personnalise = 'autre.agence-fictive.example.com' where id = $1", [agence]);
        return true;
      });
      expect(await verifier("site")).toEqual({ erreur: "La connexion a changé ou le résultat n’a pas pu être enregistré. Relancez la vérification." });
      expect(await marque()).toMatchObject({ domaine_personnalise: "autre.agence-fictive.example.com", site_verifie: false });
      expect(banc.revalidations).toEqual([]);
    });

    it("connexion non renseignée, saisie invalide, fournisseur ou clé de service indisponibles : refus en clair, rien n'est activé", async () => {
      expect(await verifier("fax")).toEqual({ erreur: "Choisissez une connexion valide." });
      expect(await verifier("site", "pas-un-identifiant")).toEqual({ erreur: "Choisissez une connexion valide." });
      const { org: sansMarque } = await creerEspace("admin_agence", "Agence fictive sans marque");
      expect(await verifier("site", sansMarque)).toEqual({ erreur: "Renseignez cette connexion dans le profil de l’agence avant de la vérifier." });
      expect(await verifier("site", randomUUID())).toEqual({ erreur: "Renseignez cette connexion dans le profil de l’agence avant de la vérifier." });
      dehors.site.mockRejectedValue(new Error("La connexion de vérification des sites doit être configurée."));
      expect(await verifier("site")).toEqual({ erreur: "La connexion de vérification des sites doit être configurée." });
      dehors.site.mockRejectedValue(new Error("fetch failed"));
      expect(await verifier("site")).toEqual({ erreur: "La connexion n’a pas pu être vérifiée. Consultez les réglages du fournisseur." });
      dehors.cleDeService = false;
      dehors.site.mockClear();
      expect(await verifier("site")).toEqual({ erreur: "Le service de vérification est indisponible." });
      expect(dehors.site).not.toHaveBeenCalled();
      expect(await marque()).toMatchObject({ site_verifie: false, envoi_verifie: false });
      expect(await journalAudit("marque_verifiee")).toEqual([]);
      expect(observe.appelsDeService).toEqual([]);
    });
  });
});
