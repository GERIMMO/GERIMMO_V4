/**
 * AUDIT DES GESTES (30/11/2026) — LES COMPTES : ouvrir son espace de propriétaire, se reconnecter pour son archive.
 *
 *  - `ouvrirEspaceProprietaire` : /espaces, pour un compte connecté sans aucun espace, carte « Je gère mes propres
 *    biens », bouton « Ouvrir mon espace » (nom, qualité, adresse, case des conditions générales) ;
 *  - `seReconnecterPourArchive` : /compte/donnees, section « Archive complète », bouton « Se reconnecter avec mon mot
 *    de passe », proposé quand l'identité doit être confirmée avant de préparer ou de télécharger l'archive.
 * Aucun parcours navigateur ne clique ces deux boutons (le bouton « Ouvrir mon espace » des parcours est celui de la
 * page d'inscription, une autre action). Les fonctions `initialiser_espace_proprietaire` et `accepter_cgu` étaient déjà
 * essayées seules (tests/sprint9a-proprietaire-direct.test.ts, tests/acceptation-conditions-base.test.ts).
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même, sous le jeton d'un compte fictif, sur la base locale, puis RELIT LA
 * BASE. Le service d'authentification est simulé par le banc : `updateUser` range les métadonnées dans `auth.users`
 * (là où la base les relit), `signOut` ferme la session du banc. Aucun e-mail, aucun cookie réel.
 *
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, banc, clientDeSession, creer, creerCompte, creerEspace, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, redirectionDe, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";
import { adresseDe, creerSuperviseur, debuterConsole, ecrituresTentees, journalAudit, observe, renduOuRedirection } from "./audit-gestes-console-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("next/headers", async () => (await import("./audit-gestes-console-banc.test")).simulacreEntetes());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { ouvrirEspaceProprietaire } from "@/app/actions/auth";
import { seReconnecterPourArchive } from "@/app/actions/archive-identite";
import { CONDITIONS_VERSION } from "@/lib/editeur";
import { ACTIVITY_COOKIE } from "@/lib/session-policy";

describe.skipIf(!urlBase)("comptes : ouvrir son espace de propriétaire et se reconnecter pour son archive, joués pour de vrai", () => {
  let compte: string;

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuterConsole();
    compte = await creerCompte("nouveau-bailleur");
    seConnecter(compte, "aal1");
    oublierAppels();
  });
  afterEach(annuler);

  // ───────────────────────────────────────── Ouvrir son espace ─────────────────────────────────────────
  describe("ouvrirEspaceProprietaire — « Ouvrir mon espace »", () => {
    const saisie = (champs: Record<string, string | null> = {}) => formulaire({
      prenom: "Claire", nom: "Fictive", qualite: "Personne physique", raison_sociale: "", adresse: "12 rue des Lilas", code_postal: "69003", ville: "Lyon", cgu: "on", ...champs,
    });
    const ouvrir = (champs: Record<string, string | null> = {}) => renduOuRedirection(ouvrirEspaceProprietaire({}, saisie(champs)));
    const espaces = (de = compte) => lire("select o.id, o.name, o.type::text as type, o.status::text as status, o.address_line1, o.postal_code, o.city, o.email_contact, o.essai_fin::text as essai_fin, m.role::text as role from public.memberships m join public.organizations o on o.id = m.organization_id where m.account_id = $1 order by o.created_at", [de]);
    const acceptations = (de = compte) => lire("select version, source, document from public.acceptations_cgu where account_id = $1 order by acceptee_le, id", [de]);
    const metadonnees = async (de = compte) => (await lire<{ m: Record<string, unknown> }>("select raw_user_meta_data as m from auth.users where id = $1", [de]))[0].m;

    it("compte sans espace : l'espace, l'adhésion, la fiche du bailleur et la preuve d'acceptation sont créés, puis redirection vers l'espace", async () => {
      const rendu = await ouvrir({ nom: "  Fictive  ", adresse: " 12 rue des Lilas " });
      const [espace] = await espaces();
      expect(rendu).toEqual({ redirection: `/espace/${espace.id}` });
      const dansDeuxMois = String((await lire<{ j: string }>("select public.essai_ordinaire_fin()::text as j"))[0].j);
      expect(espace).toMatchObject({ name: "Parc de Claire Fictive", type: "proprietaire_direct", status: "essai", address_line1: "12 rue des Lilas", postal_code: "69003", city: "Lyon", email_contact: await adresseDe(compte), essai_fin: dansDeuxMois, role: "proprietaire_direct" });
      expect(await lire("select nom, prenom, qualite, account_id, address_line1, city from public.persons where organization_id = $1", [espace.id])).toEqual([
        { nom: "Fictive", prenom: "Claire", qualite: "Personne physique", account_id: compte, address_line1: "12 rue des Lilas", city: "Lyon" },
      ]);
      expect(await acceptations()).toEqual([{ version: CONDITIONS_VERSION, source: "espace_proprietaire", document: "conditions_clients" }]);
      expect(await journalAudit("inscription_proprietaire")).toMatchObject([{ account_id: compte, organization_id: espace.id, details: { essai_fin: dansDeuxMois } }]);
      // Le bailleur gère réellement cet espace : il y lit sa fiche sous son propre jeton.
      const lu = await clientDeSession().from("organizations").select("id").eq("id", String(espace.id));
      expect(lu.data).toEqual([{ id: espace.id }]);
    });

    it("société (SCI) : l'espace porte la raison sociale, la société est le bailleur et son représentant a sa propre fiche", async () => {
      const rendu = await ouvrir({ qualite: "SCI", raison_sociale: "SCI des Tilleuls fictive" });
      const [espace] = await espaces();
      expect(rendu).toEqual({ redirection: `/espace/${espace.id}` });
      expect(espace.name).toBe("SCI des Tilleuls fictive");
      expect(await lire("select nom, prenom, qualite, account_id is not null as avec_compte from public.persons where organization_id = $1 order by qualite desc", [espace.id])).toEqual([
        { nom: "SCI des Tilleuls fictive", prenom: null, qualite: "SCI", avec_compte: true },
        { nom: "Fictive", prenom: "Claire", qualite: "Personne physique", avec_compte: false },
      ]);
    });

    it("saisie incomplète : refusée avant toute écriture, la saisie est rendue pour ne pas être retapée", async () => {
      const avant = await ecrituresTentees();
      for (const [champs, message] of [
        [{ nom: "   " }, "Le nom est obligatoire."],
        [{ adresse: "" }, "Renseignez l’adresse postale pour vos courriers."],
        [{ code_postal: "" }, "Renseignez le code postal pour vos courriers."],
        [{ ville: " " }, "Renseignez la ville pour vos courriers."],
        [{ cgu: null }, "Acceptez les conditions générales d’utilisation et de vente pour continuer."],
        [{ qualite: "SCI", raison_sociale: "x".repeat(101) }, "Le nom de la société est limité à 100 caractères."],
      ] as const) {
        const rendu = await ouvrir(champs);
        expect(rendu, JSON.stringify(champs)).toMatchObject({ rendu: { erreur: message, valeurs: { prenom: "Claire" } } });
      }
      expect(await ouvrir({ qualite: "SCI", raison_sociale: "" })).toMatchObject({ rendu: { erreur: expect.stringMatching(/société/i) } });
      expect(await ouvrir({ qualite: "SCI", raison_sociale: "SCI fictive", prenom: "" })).toMatchObject({ rendu: { erreur: expect.stringMatching(/prénom/i) } });
      expect(await ouvrir({ nom: "x".repeat(101) })).toMatchObject({ rendu: { erreur: expect.stringMatching(/caractères au plus/) } });
      expect(banc.appels).toEqual([]);
      expect(await ecrituresTentees()).toBe(avant);
      expect(await espaces()).toEqual([]);
      expect(await acceptations()).toEqual([]);
      expect(await metadonnees()).toEqual({});
    });

    it("double envoi : un seul espace, le second clic ramène au même espace", async () => {
      const premier = await ouvrir();
      const second = await ouvrir({ nom: "Autre", ville: "Paris" });
      expect(second).toEqual(premier);
      const tous = await espaces();
      expect(tous).toHaveLength(1);
      expect(tous[0]).toMatchObject({ name: "Parc de Claire Fictive", city: "Lyon" });
      expect(await lire("select count(*)::int as n from public.persons where organization_id = $1", [tous[0].id])).toEqual([{ n: 1 }]);
      expect(await journalAudit("inscription_proprietaire")).toHaveLength(1);
      // Chaque envoi laisse sa preuve d'acceptation (registre en ajout seul) : deux lignes pour la même version.
      expect(await acceptations()).toHaveLength(2);
    });

    it("l'espace n'est ouvert que pour le compte connecté : un locataire d'un autre bailleur obtient le sien, sans toucher à celui qu'il habite", async () => {
      const bailleur = await creerEspace("proprietaire_direct", "Espace fictif d'un autre bailleur");
      await lire("insert into public.memberships(account_id, organization_id, role) values ($1, $2, 'locataire')", [compte, bailleur.org]);
      const rendu = await ouvrir();
      const tous = await espaces();
      expect(tous.map((e) => e.role).sort()).toEqual(["locataire", "proprietaire_direct"]);
      const sien = tous.find((e) => e.role === "proprietaire_direct")!;
      expect(rendu).toEqual({ redirection: `/espace/${sien.id}` });
      expect(sien.id).not.toBe(bailleur.org);
      expect(await espaces(bailleur.gerant)).toMatchObject([{ id: bailleur.org, name: "Espace fictif d'un autre bailleur" }]);
    });

    it("adresse d'un propriétaire mandant d'une agence : refus métier dit tel quel, aucun espace ouvert", async () => {
      const agence = await creerEspace("admin_agence", "Agence fictive du mandant");
      const mandant = await creer("insert into public.persons(organization_id, nom, email) values ($1, 'Mandant fictif', $2) returning id", [agence.org, await adresseDe(compte)]);
      await lire("insert into public.mandats(organization_id, person_id, etat) values ($1, $2, 'actif')", [agence.org, mandant]);
      const rendu = await ouvrir();
      expect(rendu).toMatchObject({ rendu: { erreur: expect.stringMatching(/propriétaire mandant.*exclusivité/), valeurs: { nom: "Fictive" } } });
      expect(await espaces()).toEqual([]);
      expect(await journalAudit("inscription_proprietaire")).toEqual([]);
    });

    it("un superviseur permanent en double vérification ne s'ouvre pas d'espace de gérance : refus de la base, aucun espace", async () => {
      const superviseur = await creerSuperviseur();
      seConnecter(superviseur, "aal2");
      const rendu = await ouvrir();
      expect(rendu).toMatchObject({ rendu: { erreur: "La supervision ne peut pas se donner un rôle de gérance pour contourner la lecture seule" } });
      expect(await lire("select count(*)::int as n from public.memberships where account_id = $1 and organization_id is not null", [superviseur])).toEqual([{ n: 0 }]);
      expect(await lire("select count(*)::int as n from public.organizations where name = 'Parc de Claire Fictive'")).toEqual([{ n: 0 }]);
    });

    it("visiteur sans session : refusé, rien n'est créé", async () => {
      seConnecter(null);
      const avant = await ecrituresTentees();
      const rendu = await ouvrir();
      expect(rendu).toMatchObject({ rendu: { erreur: expect.any(String), valeurs: { nom: "Fictive" } } });
      expect(await ecrituresTentees()).toBe(avant);
      expect(banc.appels).toEqual([]);
    });
  });

  // ───────────────────────────────────────── Se reconnecter pour l'archive ─────────────────────────────────────────
  describe("seReconnecterPourArchive — « Se reconnecter avec mon mot de passe »", () => {
    const RETOUR = "/connexion?suite=%2Fcompte%2Fdonnees%23archive";

    it("ferme la session du compte, retire le cookie d'activité et ouvre la connexion avec le retour vers « Archive complète »", async () => {
      const avant = await ecrituresTentees();
      expect(await redirectionDe(seReconnecterPourArchive())).toBe(RETOUR);
      expect(observe.deconnexions).toEqual([compte]);
      expect(observe.cookiesRetires).toEqual([ACTIVITY_COOKIE]);
      expect(decodeURIComponent(RETOUR.split("suite=")[1])).toBe("/compte/donnees#archive");
      // Aucune donnée n'est lue ni écrite par ce geste.
      expect(banc.appels).toEqual([]);
      expect(await ecrituresTentees()).toBe(avant);
    });

    it("double envoi, ou session déjà fermée : même destination, rien d'autre ne se passe", async () => {
      await redirectionDe(seReconnecterPourArchive());
      expect(await redirectionDe(seReconnecterPourArchive())).toBe(RETOUR);
      expect(observe.deconnexions).toEqual([compte, null]);
      expect(banc.appels).toEqual([]);
    });

    it("chaque compte ne ferme que sa propre session : celle d'un autre compte n'est pas concernée", async () => {
      const autre = await creerCompte("autre-compte");
      seConnecter(autre, "aal1");
      await redirectionDe(seReconnecterPourArchive());
      expect(observe.deconnexions).toEqual([autre]);
    });
  });
});
