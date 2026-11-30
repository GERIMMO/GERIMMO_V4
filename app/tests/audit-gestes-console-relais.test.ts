/**
 * AUDIT DES GESTES (30/11/2026) — CONSOLE DE DIRECTION : le relais en l'absence du dirigeant et le pilotage des dossiers.
 *
 * Écran /admin/relais :
 *  - `creerDelegation` : « Désigner un remplaçant », bouton « Ouvrir le relais de suivi » ;
 *  - `revoquerDelegation` : « Relais désignés », bouton « Retirer l'accès » ;
 *  - `enregistrerContinuite` : « Délai d'absence et consignes », bouton « Enregistrer le plan ».
 * Écran /admin/autonomie :
 *  - `actualiserDossiers` : bouton « Actualiser les prochaines étapes ».
 * Les parcours navigateur e2e/import-patrimoine.spec.ts (relais ouvert puis retiré) et e2e/equipes.spec.ts (plan
 * enregistré) cliquent déjà les trois premiers boutons sur le chemin heureux ; le quatrième n'est cliqué nulle part.
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même, sous le jeton d'un compte fictif, sur la base locale, puis RELIT LA
 * BASE. Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 *
 * `actualiserDossiers` parcourt les dossiers de TOUTE la base sous un verrou consultatif (`actualiser_orchestration`) :
 * l'essai attend que le verrou soit libre et le rend aussitôt (retour à un point de sauvegarde), pour ne pas gêner un
 * autre fichier lancé en même temps. Lancé seul ou en série (la CI), il n'attend rien.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, banc, clientDeSession, creer, creerCompte, creerEspace, creerLocation, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";
import { adresseDe, creerSuperviseur, debuterConsole, ecrituresTentees, journalAudit, profilsRefuses, verifierGarde, type Profil } from "./audit-gestes-console-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));
// Lectures GitHub et Vercel des autres gestes du même fichier d'actions : jamais appelées ici, jamais de réseau.
vi.mock("@/lib/suivi-corrections", () => ({ verifierCorrection: async () => { throw new Error("réseau interdit dans cet essai"); } }));
vi.mock("@/lib/suivi-publication", () => ({ verifierPublication: async () => { throw new Error("réseau interdit dans cet essai"); } }));

import { actualiserDossiers, creerDelegation, revoquerDelegation } from "@/app/actions/autonomie";
import { enregistrerContinuite } from "@/app/actions/equipes";

describe.skipIf(!urlBase)("console : relais du dirigeant et pilotage des dossiers, joués pour de vrai", () => {
  let superviseur: string, remplacant: string, adresseRemplacant: string, profils: Profil[];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    superviseur = await creerSuperviseur();
    remplacant = await creerCompte("remplacant");
    adresseRemplacant = await adresseDe(remplacant);
    profils = await profilsRefuses(superviseur);
    seConnecter(superviseur);
    oublierAppels();
  });
  afterEach(annuler);

  const relais = (compte = remplacant) => lire("select id, pouvoirs, motif, active, revoquee_le is not null as revoque, cree_par, round(extract(epoch from (termine_le - commence_le)) / 86400)::int as jours from public.supervision_delegations where account_id = $1 order by cree_le, id", [compte]);
  /** Ce que le relais ouvre réellement : le droit de lecture de la supervision, demandé à la base sous le jeton du remplaçant. */
  async function remplacantPeutLire(): Promise<boolean> {
    const avant = { ...banc.session };
    seConnecter(remplacant, "aal2");
    const r = await clientDeSession().rpc("has_supervision_power", { p_pouvoir: "lecture" });
    banc.session = avant;
    return r.data === true;
  }

  // ───────────────────────────────────────── Ouvrir un relais ─────────────────────────────────────────
  describe("creerDelegation — « Ouvrir le relais de suivi »", () => {
    const ouvrir = (champs: Record<string, string | null> = {}) => creerDelegation({}, formulaire({ email: adresseRemplacant, jours: "7", motif: "Congés du dirigeant", ...champs }));

    it("garde : seul le superviseur permanent en double vérification ouvre un relais ; les autres n'écrivent rien", async () => {
      await verifierGarde(profils, () => ouvrir(), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: "Cette décision demande votre compte de supervision et sa double vérification." }));
      expect(await relais()).toEqual([]);
      expect(await remplacantPeutLire()).toBe(false);
      expect(await journalAudit("relais_supervision_cree")).toHaveLength(1); // celui du profil « superviseur temporaire », ouvert par le banc
    });

    it("superviseur permanent : le relais est ouvert pour la durée dite, en lecture seule, tracé, et le remplaçant y accède", async () => {
      expect(await remplacantPeutLire()).toBe(false);
      expect(await ouvrir({ email: `  ${adresseRemplacant.toUpperCase()}  `, motif: "  Congés du dirigeant  " })).toEqual({ succes: "Le relais de suivi est ouvert. Il expire automatiquement à la date affichée." });
      const [ouvert] = await relais();
      expect(ouvert).toMatchObject({ pouvoirs: ["lecture"], motif: "Congés du dirigeant", active: true, revoque: false, cree_par: superviseur, jours: 7 });
      const trace = (await journalAudit("relais_supervision_cree")).filter((l) => l.details.compte === remplacant);
      expect(trace).toEqual([{ account_id: superviseur, organization_id: null, details: { delegation: ouvert.id, compte: remplacant, jours: 7 } }]);
      expect(banc.revalidations).toEqual(["/admin/autonomie", "/admin/relais"]);
      expect(await remplacantPeutLire()).toBe(true);
      // Le relais ne fait pas du remplaçant un superviseur permanent.
      seConnecter(remplacant, "aal2");
      expect((await clientDeSession().rpc("is_permanent_super_admin")).data).toBe(false);
    });

    it("saisie invalide : refusée avant tout appel d'écriture, par un seul message", async () => {
      const avant = await ecrituresTentees();
      const attendu = { erreur: "Indiquez l’adresse d’un compte existant, une durée de 1 à 90 jours et un motif." };
      const invalides: Record<string, string | null>[] = [{ email: "pas-une-adresse" }, { jours: "0" }, { jours: "91" }, { jours: "7,5" }, { jours: "" }, { motif: "abc" }, { motif: null }];
      for (const champs of invalides) {
        expect(await ouvrir(champs), JSON.stringify(champs)).toEqual(attendu);
      }
      expect(banc.appels).toEqual(Array(7).fill("rpc:is_permanent_super_admin"));
      expect(await ecrituresTentees()).toBe(avant);
    });

    it("compte inconnu, ou soi-même : refus de la base en clair, aucun relais", async () => {
      expect(await ouvrir({ email: `inconnu-${randomUUID()}@exemple.invalid` })).toEqual({ erreur: "Ce compte doit d’abord être créé et vérifié dans Gerimmo" });
      expect(await ouvrir({ email: await adresseDe(superviseur) })).toEqual({ erreur: "Choisissez un autre compte pour assurer le relais" });
      expect(await relais()).toEqual([]);
      expect(await relais(superviseur)).toEqual([]);
      expect(banc.revalidations).toEqual([]);
    });
  });

  // ───────────────────────────────────────── Retirer un relais ─────────────────────────────────────────
  describe("revoquerDelegation — « Retirer l'accès »", () => {
    async function relaisOuvert(): Promise<string> {
      expect((await creerDelegation({}, formulaire({ email: adresseRemplacant, jours: "7", motif: "Congés du dirigeant" }))).succes).toBeTruthy();
      oublierAppels();
      return String((await relais())[0].id);
    }

    it("garde : seul le superviseur permanent en double vérification retire un relais ; le remplaçant ne se retire ni ne se prolonge", async () => {
      const id = await relaisOuvert();
      await verifierGarde(profils, () => revoquerDelegation(id), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: "Accès réservé à la supervision." }));
      seConnecter(remplacant, "aal2");
      expect(await revoquerDelegation(id)).toEqual({ erreur: "Accès réservé à la supervision." });
      expect(await relais()).toMatchObject([{ id, active: true, revoque: false }]);
      expect(await journalAudit("relais_supervision_revoque")).toEqual([]);
    });

    it("superviseur permanent : l'accès est retiré tout de suite, la révocation est tracée", async () => {
      const id = await relaisOuvert();
      expect(await remplacantPeutLire()).toBe(true);
      expect(await revoquerDelegation(id)).toEqual({ succes: "L’accès du relais est révoqué." });
      expect(await relais()).toMatchObject([{ id, active: false, revoque: true }]);
      expect(await remplacantPeutLire()).toBe(false);
      expect(await journalAudit("relais_supervision_revoque")).toEqual([{ account_id: superviseur, organization_id: null, details: { delegation: id } }]);
      expect(banc.revalidations).toEqual(["/admin/autonomie", "/admin/relais"]);
    });

    it("double envoi, ou relais inconnu : le second clic dit que le relais a déjà pris fin, sans seconde trace", async () => {
      const id = await relaisOuvert();
      await revoquerDelegation(id);
      oublierAppels();
      expect(await revoquerDelegation(id)).toEqual({ erreur: "Ce relais a déjà pris fin ou n’existe plus" });
      expect(await revoquerDelegation(randomUUID())).toEqual({ erreur: "Ce relais a déjà pris fin ou n’existe plus" });
      expect(await journalAudit("relais_supervision_revoque")).toHaveLength(1);
      expect(banc.revalidations).toEqual([]);
    });
  });

  // ───────────────────────────────────────── Le plan de continuité ─────────────────────────────────────────
  describe("enregistrerContinuite — « Enregistrer le plan »", () => {
    const enregistrer = (champs: Record<string, string | null> = {}) => enregistrerContinuite({}, formulaire({ email: "", jours: "10", consignes: "Continuer les traitements autorisés.", ...champs }));
    const plan = async () => (await lire("select delai_jours, responsable, consignes, modifie_par from public.continuity_plan"))[0];

    it("garde : seul le superviseur permanent en double vérification modifie le plan ; il reste tel quel sinon", async () => {
      const avant = await plan();
      await verifierGarde(profils, () => enregistrer(), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: "Reconnectez-vous avec votre compte de supervision." }));
      expect(await plan()).toEqual(avant);
      expect(await journalAudit("plan_continuite_enregistre")).toEqual([]);
    });

    it("sans remplaçant : délai et consignes enregistrés, tracés sans le texte des consignes", async () => {
      expect(await enregistrer()).toEqual({ succes: "Le plan de continuité est enregistré." });
      expect(await plan()).toEqual({ delai_jours: 10, responsable: null, consignes: "Continuer les traitements autorisés.", modifie_par: superviseur });
      expect(await journalAudit("plan_continuite_enregistre")).toEqual([{ account_id: superviseur, organization_id: null, details: { remplacant_designe: false, delai_jours: 10 } }]);
      expect(banc.revalidations).toEqual(["/admin/relais", "/admin/autonomie", "/admin/equipes"]);
    });

    it("avec un autre superviseur permanent : il devient le remplaçant désigné ; un second envoi garde un seul plan", async () => {
      const collegue = await creerSuperviseur("collegue");
      const adresse = await adresseDe(collegue);
      expect((await enregistrer({ email: `  ${adresse.toUpperCase()} `, jours: "3" })).succes).toBeTruthy();
      expect((await enregistrer({ email: adresse, jours: "3" })).succes).toBeTruthy();
      expect(await plan()).toMatchObject({ delai_jours: 3, responsable: collegue, modifie_par: superviseur });
      expect(await lire("select count(*)::int as n from public.continuity_plan")).toEqual([{ n: 1 }]);
      expect(await journalAudit("plan_continuite_enregistre")).toHaveLength(2);
    });

    it("remplaçant qui n'est pas superviseur permanent, ou soi-même : refusé, le plan ne bouge pas", async () => {
      const avant = await plan();
      const attendu = { erreur: "Vérifiez que le remplaçant est un autre superviseur permanent déjà habilité." };
      expect(await enregistrer({ email: adresseRemplacant })).toEqual(attendu);
      expect(await enregistrer({ email: await adresseDe(superviseur) })).toEqual(attendu);
      expect(await enregistrer({ email: `inconnu-${randomUUID()}@exemple.invalid` })).toEqual(attendu);
      expect(await plan()).toEqual(avant);
      expect(banc.revalidations).toEqual([]);
    });

    it("délai hors bornes ou consignes trop longues : refusé avant tout appel d'écriture", async () => {
      const avant = await ecrituresTentees();
      const attendu = { erreur: "Indiquez un délai de 1 à 90 jours et des consignes courtes." };
      const invalides: Record<string, string>[] = [{ jours: "0" }, { jours: "91" }, { jours: "2,5" }, { jours: "" }, { consignes: "x".repeat(3001) }];
      for (const champs of invalides) {
        expect(await enregistrer(champs), Object.keys(champs).join()).toEqual(attendu);
      }
      expect(banc.appels).toEqual(Array(5).fill("rpc:is_permanent_super_admin"));
      expect(await ecrituresTentees()).toBe(avant);
    });
  });

  // ───────────────────────────────────────── Les prochaines étapes des dossiers ─────────────────────────────────────────
  describe("actualiserDossiers — « Actualiser les prochaines étapes »", () => {
    const CLE_ORCHESTRATION = 72192212;
    /** Un autre fichier lancé en même temps peut tenir le verrou le temps de sa transaction : on attend qu'il le rende. */
    async function attendreLeVerrou(): Promise<void> {
      for (let essai = 0; essai < 100; essai++) {
        await lire("savepoint verrou_orchestration");
        const [{ libre }] = await lire<{ libre: boolean }>("select pg_try_advisory_xact_lock($1) as libre", [CLE_ORCHESTRATION]);
        await lire("rollback to savepoint verrou_orchestration"); // rend le verrou s'il vient d'être pris
        if (libre) return;
        await new Promise((suite) => setTimeout(suite, 100));
      }
      throw new Error("le verrou de l'orchestration n'a pas été rendu en dix secondes");
    }
    /** Joue `travail` puis annule ses écritures et rend le verrou : rien ne reste tenu jusqu'à la fin de l'essai. */
    async function sousPointDeSauvegarde<T>(travail: () => Promise<T>): Promise<T> {
      await attendreLeVerrou();
      await lire("savepoint orchestration");
      try { return await travail(); } finally { await lire("rollback to savepoint orchestration"); }
    }
    const dossiers = (org: string) => lire("select dossier_type, dossier_id, etape, mode, etat from public.orchestration_cases where organization_id = $1 order by dossier_type", [org]);

    it("garde : seul le superviseur permanent en double vérification actualise ; rien n'est recalculé sinon", async () => {
      await verifierGarde(profils, () => actualiserDossiers(), (rendu, profil) => expect(rendu, profil.nom).toEqual({ erreur: "Reconnectez-vous avec votre compte de supervision." }));
    });

    it("superviseur permanent : le bail et son loyer impayé deviennent des dossiers à suivre ; un second clic n'en crée pas d'autres", async () => {
      const { org } = await creerEspace("proprietaire_direct", "Espace fictif avec un impayé");
      const location = await creerLocation(org);
      await creer("insert into public.appels_loyer(organization_id, bail_id, periode, date_echeance, loyer_hc, charges, montant_du) values ($1, $2, (date_trunc('month', current_date) - interval '2 months')::date, current_date - 40, 700, 50, 750) returning id", [org, location.bail]);
      expect(await dossiers(org)).toEqual([]);
      const vu = await sousPointDeSauvegarde(async () => {
        const premier = await actualiserDossiers();
        const apresUn = await dossiers(org);
        const second = await actualiserDossiers();
        return { premier, apresUn, second, apresDeux: await dossiers(org), ecrans: [...banc.revalidations] };
      });
      expect(vu.premier).toEqual({ succes: "Les prochaines étapes sont à jour." });
      // Le bail en cours est suivi par Gerimmo ; son loyer en retard de quarante jours demande une décision humaine.
      expect(vu.apresUn).toEqual([
        { dossier_type: "bail", dossier_id: location.bail, etape: "actif", mode: "automatique", etat: "en_attente" },
        { dossier_type: "loyer", dossier_id: location.bail, etape: "impaye", mode: "humaine", etat: "a_faire" },
      ]);
      expect(vu.second).toEqual({ succes: "Les prochaines étapes sont à jour." });
      expect(vu.apresDeux).toEqual(vu.apresUn);
      expect(vu.ecrans).toEqual(["/admin/autonomie", "/admin/autonomie"]);
    });
  });
});
