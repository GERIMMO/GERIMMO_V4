/**
 * AUDIT DES GESTES (30/11/2026) — LES ARTISANS, des deux côtés :
 *  - le carnet d'artisans du gestionnaire (métiers et zone d'une fiche sans compte, désactivation, liste noire) ;
 *  - le portail de l'artisan (métiers et zone, visibilité, acceptation d'une mission, avenant, photo de chantier).
 *
 * Chaque essai appelle l'action serveur elle-même, avec un compte fictif connecté, sur la base locale, puis relit la
 * base. Banc : `audit-gestes-parc-banc.test.ts`. Le stockage est simulé (ligne de `storage.objects` écrite sous
 * l'identité de l'artisan, politiques du seau comprises ; octets en mémoire). Aucun e-mail : sans clé de service, la
 * notification est seulement journalisée. Les défauts constatés sont dans `audit-gestes-defauts-parc.test.ts`.
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, banc, creer, creerArtisan, creerDossier, creerEspace, creerLocation, debuter, fermerBanc, fichier, formulaire, lire, octetsJpeg, octetsPng, oublierAppels, ouvrirBanc, redirectionDe, seConnecter, SIRET_FICTIF, urlBase, type Artisan, type Dossier } from "./audit-gestes-parc-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { accepterMaMission, definirMaVisibilite, demanderMonAvenant, deposerPhotoChantier, mettreAJourMetiersZones } from "@/app/actions/artisan";
import { blacklisterArtisanLocal, definirMetiersEtZones, definirStatutLocalArtisan, leverBlacklistArtisanLocal } from "@/app/agence/[orgId]/artisans/actions";

const REFUS = { erreur: "Accès refusé." };
const REFUS_ARTISAN = { erreur: "Accès refusé — reconnectez-vous, puis réessayez." };
const metiersDe = async (artisan: string) => (await lire<{ m: string }>("select metier::text m from public.artisan_metiers where artisan_id=$1 order by 1", [artisan])).map((l) => l.m);
const zonesDe = async (artisan: string) => (await lire<{ z: string }>("select code_postal z from public.artisan_zones where artisan_id=$1 order by 1", [artisan])).map((l) => l.z);

describe.skipIf(!urlBase)("gestes du carnet d'artisans joués pour de vrai (actions serveur sur la base locale)", () => {
  let agence: { org: string; gerant: string }, agent: string, sansCompte: string, avecCompte: Artisan;
  const rattacher = (artisan: string, org = agence.org) => creer("insert into public.artisan_agences(organization_id,artisan_id) values($1,$2) returning id", [org, artisan]);
  const relation = async (artisan: string, org = agence.org) =>
    (await lire("select statut::text, blacklist_le is not null as liste_noire, blacklist_motif, blacklist_par, creee_par_liste_noire from public.artisan_agences where organization_id=$1 and artisan_id=$2", [org, artisan]))[0];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    agence = await creerEspace("admin_agence", "Agence fictive du carnet");
    agent = await ajouterMembre(agence.org, "agent");
    sansCompte = await creer("insert into public.artisans(raison_sociale,siret,telephone,statut_plateforme,siret_etat) values('Serrurerie sans compte',$1,'0622222222','valide','verifie') returning id", [SIRET_FICTIF()]);
    avecCompte = await creerArtisan("Plomberie avec compte");
    await rattacher(sansCompte);
    await rattacher(avecCompte.artisan);
    seConnecter(agence.gerant);
  });
  afterEach(annuler);

  describe("definirMetiersEtZones — « Enregistrer » les métiers et la zone d'une fiche du carnet", () => {
    it("enregistre métiers et zone d'un artisan sans compte, puis les remplace (décocher retire)", async () => {
      expect(await definirMetiersEtZones(agence.org, sansCompte, {}, formulaire({ metiers: ["serrurerie", "menuiserie"], codes_postaux: "75011, 91 ; 2a" }))).toEqual({ succes: "Métiers et zone d'intervention enregistrés." });
      expect(await metiersDe(sansCompte)).toEqual(["menuiserie", "serrurerie"]);
      expect(await zonesDe(sansCompte)).toEqual(["2A", "75011", "91"]);
      // L'agent aussi tient le carnet ; un métier inconnu est écarté, pas enregistré.
      seConnecter(agent);
      expect(await definirMetiersEtZones(agence.org, sansCompte, {}, formulaire({ metiers: ["serrurerie", "astrologie"], codes_postaux: "75012" }))).toEqual({ succes: "Métiers et zone d'intervention enregistrés." });
      expect(await metiersDe(sansCompte)).toEqual(["serrurerie"]);
      expect(await zonesDe(sansCompte)).toEqual(["75012"]);
      expect(banc.revalidations).toContain(`/agence/${agence.org}/artisans`);
    });

    it("refuse sans métier ou avec une zone illisible, avant tout appel à la base", async () => {
      oublierAppels();
      expect((await definirMetiersEtZones(agence.org, sansCompte, {}, formulaire({ metiers: ["astrologie"], codes_postaux: "75011" }))).erreur).toMatch(/^Cochez au moins un métier/);
      expect((await definirMetiersEtZones(agence.org, sansCompte, {}, formulaire({ metiers: ["serrurerie"], codes_postaux: "7501" }))).erreur).toBe("« 7501 » n'est ni un code postal à cinq chiffres ni un département (91, 2A, 974…).");
      expect(banc.appels.filter((a) => a.startsWith("rpc:artisan_"))).toEqual([]);
      expect(await metiersDe(sansCompte)).toEqual([]);
    });

    it("la fiche d'un artisan qui a son compte lui appartient ; hors carnet, autre espace, locataire, visiteur : refusés", async () => {
      const saisie = () => formulaire({ metiers: ["plomberie"], codes_postaux: "75011" });
      expect(await definirMetiersEtZones(agence.org, avecCompte.artisan, {}, saisie())).toMatchObject({ erreur: "Les métiers et la zone de cet artisan lui appartiennent : il les met à jour depuis son espace Gerimmo." });
      const horsCarnet = await creer("insert into public.artisans(raison_sociale,siret,telephone,statut_plateforme,siret_etat) values('Hors carnet',$1,'0633333333','valide','verifie') returning id", [SIRET_FICTIF()]);
      expect(await definirMetiersEtZones(agence.org, horsCarnet, {}, saisie())).toMatchObject({ erreur: "Accès refusé" });
      const autre = await creerEspace("admin_agence", "Agence fictive voisine");
      seConnecter(autre.gerant);
      expect(await definirMetiersEtZones(autre.org, sansCompte, {}, saisie())).toMatchObject({ erreur: "Accès refusé" });
      expect(await definirMetiersEtZones(agence.org, sansCompte, {}, saisie())).toEqual(REFUS);
      for (const compte of [await ajouterMembre(agence.org, "locataire"), null]) {
        seConnecter(compte);
        expect(await definirMetiersEtZones(agence.org, sansCompte, {}, saisie())).toEqual(REFUS);
      }
      expect([await metiersDe(sansCompte), await metiersDe(avecCompte.artisan), await metiersDe(horsCarnet)]).toEqual([[], [], []]);
    });
  });

  describe("definirStatutLocalArtisan — « Désactiver dans mon carnet », « Réactiver »", () => {
    it("désactive puis réactive l'artisan dans le carnet", async () => {
      expect(await definirStatutLocalArtisan(agence.org, sansCompte, false, {}, formulaire())).toEqual({ succes: "Artisan désactivé dans votre carnet — il ne vous sera plus proposé." });
      expect(await relation(sansCompte)).toMatchObject({ statut: "desactive", liste_noire: false });
      // Double envoi : même état, même réponse.
      expect((await definirStatutLocalArtisan(agence.org, sansCompte, false, {}, formulaire())).succes).toBeDefined();
      expect(await definirStatutLocalArtisan(agence.org, sansCompte, true, {}, formulaire())).toEqual({ succes: "Artisan réactivé dans votre carnet." });
      expect(await relation(sansCompte)).toMatchObject({ statut: "actif", liste_noire: false });
    });

    it("réservé au responsable ; refuse l'artisan hors carnet, un autre espace, le locataire et le visiteur", async () => {
      seConnecter(agent);
      expect(await definirStatutLocalArtisan(agence.org, sansCompte, false, {}, formulaire())).toEqual({ erreur: "Accès refusé — la désactivation d'un artisan est du ressort du responsable de l'agence" });
      seConnecter(agence.gerant);
      const horsCarnet = (await creerArtisan("Hors carnet")).artisan;
      expect(await definirStatutLocalArtisan(agence.org, horsCarnet, false, {}, formulaire())).toEqual({ erreur: "Cet artisan n'est pas rattaché à votre agence" });
      const autre = await creerEspace("admin_agence", "Agence fictive voisine");
      seConnecter(autre.gerant);
      expect(await definirStatutLocalArtisan(agence.org, sansCompte, false, {}, formulaire())).toEqual(REFUS);
      expect(await definirStatutLocalArtisan(autre.org, sansCompte, false, {}, formulaire())).toEqual({ erreur: "Cet artisan n'est pas rattaché à votre agence" });
      for (const compte of [await ajouterMembre(agence.org, "locataire"), null]) {
        seConnecter(compte);
        expect(await definirStatutLocalArtisan(agence.org, sansCompte, false, {}, formulaire())).toEqual(REFUS);
      }
      expect(await relation(sansCompte)).toMatchObject({ statut: "actif" });
    });
  });

  describe("blacklisterArtisanLocal / leverBlacklistArtisanLocal — « Inscrire sur ma liste noire », « Lever la liste noire »", () => {
    it("inscrit sur la liste noire avec un motif : relation, auteur et motif relus ; devis et demandes en attente annulés ; puis la lève", async () => {
      const location = await creerLocation(agence.org);
      const dossier = await creerDossier(agence.org, location, avecCompte, "proposee");
      // Le dossier porte une mission proposée (pas « en cours ») ; on y ajoute une demande et un devis encore en attente.
      const enAttente = await creer("insert into public.incident_sollicitations(organization_id,consultation_id,incident_id,artisan_id,statut) values($1,$2,$3,$4,'devis_depose') returning id", [agence.org, dossier.consultation, dossier.incident, sansCompte]);
      const devis = await creer("insert into public.incident_devis(organization_id,sollicitation_id,incident_id,artisan_id,montant_ttc_cents,description,valide_jusqu_au,statut) values($1,$2,$3,$4,50000,'Devis en attente',current_date+30,'depose') returning id", [agence.org, enAttente, dossier.incident, sansCompte]);

      expect((await blacklisterArtisanLocal(agence.org, sansCompte, {}, formulaire({ motif: "  Chantier abandonné le 12/03.  " }))).succes).toMatch(/^Artisan inscrit sur votre liste noire\./);
      expect(await relation(sansCompte)).toEqual({ statut: "desactive", liste_noire: true, blacklist_motif: "Chantier abandonné le 12/03.", blacklist_par: agence.gerant, creee_par_liste_noire: false });
      expect(await lire("select statut::text from public.incident_devis where id=$1", [devis])).toEqual([{ statut: "annule" }]);
      expect(await lire("select statut::text from public.incident_sollicitations where id=$1", [enAttente])).toEqual([{ statut: "annulee" }]);
      expect(banc.revalidations).toEqual(expect.arrayContaining([`/agence/${agence.org}/artisans`, `/agence/${agence.org}/incidents`]));
      // Double envoi : toujours une seule relation, toujours sur la liste noire.
      await blacklisterArtisanLocal(agence.org, sansCompte, {}, formulaire({ motif: "Chantier abandonné le 12/03." }));
      expect(await lire("select count(*)::int n from public.artisan_agences where organization_id=$1 and artisan_id=$2", [agence.org, sansCompte])).toEqual([{ n: 1 }]);

      expect((await leverBlacklistArtisanLocal(agence.org, sansCompte, {}, formulaire())).succes).toMatch(/^Liste noire levée\./);
      expect(await relation(sansCompte)).toEqual({ statut: "actif", liste_noire: false, blacklist_motif: null, blacklist_par: null, creee_par_liste_noire: false });
    });

    it("un artisan connu seulement par une demande entre au carnet PAR la liste noire, et en sort à la levée", async () => {
      const location = await creerLocation(agence.org);
      const jamaisRattache = await creerArtisan("Jamais rattaché");
      const dossier = await creerDossier(agence.org, location, avecCompte, "proposee");
      await creer("insert into public.incident_sollicitations(organization_id,consultation_id,incident_id,artisan_id,statut) values($1,$2,$3,$4,'declinee') returning id", [agence.org, dossier.consultation, dossier.incident, jamaisRattache.artisan]);
      expect((await blacklisterArtisanLocal(agence.org, jamaisRattache.artisan, {}, formulaire({ motif: "Propos déplacés au téléphone." }))).succes).toBeDefined();
      expect(await relation(jamaisRattache.artisan)).toMatchObject({ statut: "desactive", liste_noire: true, creee_par_liste_noire: true });
      expect((await definirStatutLocalArtisan(agence.org, jamaisRattache.artisan, true, {}, formulaire())).erreur).toMatch(/n’est entré dans votre carnet que par votre liste noire/);
      expect((await leverBlacklistArtisanLocal(agence.org, jamaisRattache.artisan, {}, formulaire())).succes).toMatch(/^Liste noire levée\./);
      expect(await relation(jamaisRattache.artisan)).toBeUndefined();
      // Double envoi de la levée : il n'y a plus rien à lever, l'action le dit.
      expect(await leverBlacklistArtisanLocal(agence.org, jamaisRattache.artisan, {}, formulaire())).toEqual({ erreur: "Cet artisan n'est pas rattaché à votre agence" });
    });

    it("refuse sans motif, pendant une intervention en cours, sans relation préalable, et à l'agent", async () => {
      expect((await blacklisterArtisanLocal(agence.org, sansCompte, {}, formulaire({ motif: "  " }))).erreur).toMatch(/^Le motif est obligatoire/);
      const location = await creerLocation(agence.org);
      await creerDossier(agence.org, location, avecCompte, "en_cours");
      const enCours = await blacklisterArtisanLocal(agence.org, avecCompte.artisan, {}, formulaire({ motif: "Retards répétés." }));
      expect(enCours.erreur).toBe("Cet artisan a 1 intervention(s) en cours — une intervention en cours n'est jamais interrompue");
      const inconnu = (await creerArtisan("Inconnu de l'agence")).artisan;
      expect((await blacklisterArtisanLocal(agence.org, inconnu, {}, formulaire({ motif: "À l'aveugle." }))).erreur).toMatch(/n’est pas en relation avec votre organisation/);
      seConnecter(agent);
      expect((await blacklisterArtisanLocal(agence.org, sansCompte, {}, formulaire({ motif: "Motif d'agent." }))).erreur).toMatch(/^Accès refusé — la mise en liste noire est du ressort du responsable/);
      expect(await leverBlacklistArtisanLocal(agence.org, sansCompte, {}, formulaire())).toEqual({ erreur: "Accès refusé" });
      for (const compte of [await ajouterMembre(agence.org, "locataire"), null]) {
        seConnecter(compte);
        expect(await blacklisterArtisanLocal(agence.org, sansCompte, {}, formulaire({ motif: "Intrusion." }))).toEqual(REFUS);
        expect(await leverBlacklistArtisanLocal(agence.org, sansCompte, {}, formulaire())).toEqual(REFUS);
      }
      expect(await relation(sansCompte)).toMatchObject({ statut: "actif", liste_noire: false });
      expect(await relation(avecCompte.artisan)).toMatchObject({ statut: "actif", liste_noire: false });
      expect(await relation(inconnu)).toBeUndefined();
    });
  });
});

describe.skipIf(!urlBase)("gestes du portail de l'artisan joués pour de vrai (actions serveur sur la base locale)", () => {
  let org: string, gerant: string, artisan: Artisan, intrus: Artisan, dossier: Dossier;
  const mission = async (id = dossier.intervention) => (await lire("select statut::text, acceptee_le is not null as acceptee from public.incident_interventions where id=$1", [id]))[0];

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    ({ org, gerant } = await creerEspace("proprietaire_direct", "Espace fictif client de l'artisan"));
    artisan = await creerArtisan();
    intrus = await creerArtisan("Autre artisan fictif");
    seConnecter(artisan.compte);
  });
  afterEach(annuler);

  describe("mettreAJourMetiersZones / definirMaVisibilite — « Mon entreprise »", () => {
    it("l'artisan enregistre ses métiers et sa zone, puis les remplace", async () => {
      expect((await mettreAJourMetiersZones({}, formulaire({ metiers: ["plomberie", "chauffage"], codes_postaux: "69003 69" }))).succes).toMatch(/^Métiers et zone d'intervention enregistrés\./);
      expect([await metiersDe(artisan.artisan), await zonesDe(artisan.artisan)]).toEqual([["chauffage", "plomberie"], ["69", "69003"]]);
      expect((await mettreAJourMetiersZones({}, formulaire({ metiers: ["plomberie"], codes_postaux: "" }))).succes).toBeDefined();
      expect([await metiersDe(artisan.artisan), await zonesDe(artisan.artisan)]).toEqual([["plomberie"], []]);
      expect(await metiersDe(intrus.artisan)).toEqual([]);
      expect(banc.revalidations).toContain("/artisan/entreprise");
    });

    it("refuse sans métier, avec une zone illisible, et tout compte sans fiche d'artisan", async () => {
      expect((await mettreAJourMetiersZones({}, formulaire({ codes_postaux: "69003" }))).erreur).toBe("Choisissez au moins un métier.");
      expect((await mettreAJourMetiersZones({}, formulaire({ metiers: ["plomberie"], codes_postaux: "Lyon" }))).erreur).toMatch(/^« LYON » n'est ni un code postal/);
      for (const compte of [gerant, null]) {
        seConnecter(compte);
        expect(await mettreAJourMetiersZones({}, formulaire({ metiers: ["plomberie"], codes_postaux: "69003" }))).toEqual(REFUS_ARTISAN);
        expect(await definirMaVisibilite({}, formulaire({ visibilite: "publique" }))).toEqual(REFUS_ARTISAN);
      }
      expect(await metiersDe(artisan.artisan)).toEqual([]);
    });

    it("rend son profil public, puis privé ; refuse un choix inconnu et la publication sans SIRET vérifié", async () => {
      const visibilite = async (a = artisan.artisan) => (await lire<{ v: string }>("select visibilite::text v from public.artisans where id=$1", [a]))[0].v;
      expect(await visibilite()).toBe("privee");
      expect((await definirMaVisibilite({}, formulaire({ visibilite: "publique" }))).succes).toMatch(/^Votre profil est public/);
      expect(await visibilite()).toBe("publique");
      expect((await definirMaVisibilite({}, formulaire({ visibilite: "privee" }))).succes).toMatch(/^Votre profil est privé/);
      expect(await visibilite()).toBe("privee");
      expect(await definirMaVisibilite({}, formulaire({ visibilite: "secrete" }))).toEqual({ erreur: "Choix de visibilité inconnu." });
      await lire("update public.artisans set siret_etat='non_verifie' where id=$1 returning id", [artisan.artisan]);
      // Le message porte encore une référence interne : voir audit-gestes-defauts-parc.test.ts (défaut P-4).
      expect((await definirMaVisibilite({}, formulaire({ visibilite: "publique" }))).erreur).toMatch(/^Un profil ne se publie qu'avec un SIRET vérifié/);
      expect(await visibilite()).toBe("privee");
      expect(await visibilite(intrus.artisan)).toBe("privee");
    });
  });

  describe("accepterMaMission — « Accepter la mission »", () => {
    beforeEach(async () => { dossier = await creerDossier(org, await creerLocation(org), artisan, "proposee"); });

    it("accepte la mission : état et date relus, dossier « en cours », fil du dossier, puis conduit aux créneaux", async () => {
      expect(await redirectionDe(accepterMaMission(dossier.intervention))).toBe(`/artisan/missions/${dossier.intervention}/creneaux`);
      expect(await mission()).toEqual({ statut: "acceptee", acceptee: true });
      expect(await lire("select etat::text from public.incidents where id=$1", [dossier.incident])).toEqual([{ etat: "en_cours" }]);
      expect(await lire("select acteur_account_id from public.incident_evenements where incident_id=$1 and type='mission_acceptee'", [dossier.incident])).toEqual([{ acteur_account_id: artisan.compte }]);
      expect(banc.revalidations).toEqual(expect.arrayContaining(["/artisan", "/artisan/agenda", `/artisan/missions/${dossier.intervention}`]));
      // Sans clé de service, l'e-mail au gestionnaire n'est pas tenté : l'absence est journalisée, rien ne part.
      expect(banc.appels).toContain("rpc:log_tech");
    });

    it("double envoi : la seconde acceptation est refusée en clair, une seule ligne au fil du dossier", async () => {
      await redirectionDe(accepterMaMission(dossier.intervention));
      expect(await accepterMaMission(dossier.intervention)).toEqual({ erreur: "Cette mission n'est plus à accepter (état : acceptee)" });
      expect(await lire("select 1 from public.incident_evenements where incident_id=$1 and type='mission_acceptee'", [dossier.incident])).toHaveLength(1);
    });

    it("refuse un autre artisan, le gestionnaire et le visiteur : la mission reste proposée", async () => {
      seConnecter(intrus.compte);
      expect(await accepterMaMission(dossier.intervention)).toEqual({ erreur: "Accès refusé" });
      for (const compte of [gerant, null]) {
        seConnecter(compte);
        expect(await accepterMaMission(dossier.intervention)).toEqual(REFUS_ARTISAN);
      }
      expect(await mission()).toEqual({ statut: "proposee", acceptee: false });
    });
  });

  describe("demanderMonAvenant — « Demander un avenant » au devis pendant la mission", () => {
    const lignes = (prixHtCents: number) => JSON.stringify([{ libelle: "Remplacement du siphon et du joint", quantite: 1, prix_unitaire_ht_cents: prixHtCents, tva_bps: 2000 }]);
    const avenants = () => lire("select montant_initial_cents::int initial, nouveau_montant_cents::int nouveau, motif, statut::text, demande_par from public.devis_avenants where intervention_id=$1", [dossier.intervention]);
    beforeEach(async () => { dossier = await creerDossier(org, await creerLocation(org), artisan, "en_cours"); });

    it("envoie l'avenant : montants, motif et auteur relus en base ; le gestionnaire reçoit une alerte critique", async () => {
      expect(await demanderMonAvenant(dossier.intervention, {}, formulaire({ lignes_devis: lignes(100000), motif_avenant: "  Le siphon est fendu, il faut le remplacer aussi.  " })))
        .toEqual({ succes: "Avenant envoyé. Attendez son acceptation avant de terminer l’intervention avec ce montant." });
      expect(await avenants()).toEqual([{ initial: 100000, nouveau: 120000, motif: "Le siphon est fendu, il faut le remplacer aussi.", statut: "a_decider", demande_par: artisan.compte }]);
      expect(await lire("select criticite::text, statut::text, (details->>'nouveau_montant_cents')::int nouveau from public.alerts where organization_id=$1 and type='avenant_devis_a_decider'", [org]))
        .toEqual([{ criticite: "critique", statut: "ouverte", nouveau: 120000 }]);
      // Double envoi : un seul avenant en attente, une seule alerte.
      expect((await demanderMonAvenant(dossier.intervention, {}, formulaire({ lignes_devis: lignes(100000), motif_avenant: "Le siphon est fendu, il faut le remplacer aussi." }))).erreur).toBe("Une demande est déjà en attente de décision");
      expect(await avenants()).toHaveLength(1);
      expect(await lire("select 1 from public.alerts where organization_id=$1 and type='avenant_devis_a_decider'", [org])).toHaveLength(1);
    });

    it("refuse un total qui ne dépasse pas le devis, un motif trop court, un détail illisible ; rien n'est écrit", async () => {
      const motif = "Le siphon est fendu, il faut le remplacer aussi.";
      expect((await demanderMonAvenant(dossier.intervention, {}, formulaire({ lignes_devis: lignes(50000), motif_avenant: motif }))).erreur).toBe("Le nouveau total doit dépasser le dernier montant autorisé");
      expect((await demanderMonAvenant(dossier.intervention, {}, formulaire({ lignes_devis: lignes(100000), motif_avenant: "Trop cher" }))).erreur).toBe("Expliquez précisément la raison du dépassement.");
      expect((await demanderMonAvenant(dossier.intervention, {}, formulaire({ lignes_devis: "[{", motif_avenant: motif }))).erreur).toBe("Le détail du devis est incomplet.");
      expect((await demanderMonAvenant(dossier.intervention, {}, formulaire({ motif_avenant: motif }))).erreur).toBeTruthy();
      expect(await avenants()).toEqual([]);
    });

    it("refuse un autre artisan, le gestionnaire, le visiteur, et une mission pas encore acceptée", async () => {
      const saisie = () => formulaire({ lignes_devis: lignes(100000), motif_avenant: "Le siphon est fendu, il faut le remplacer aussi." });
      seConnecter(intrus.compte);
      expect(await demanderMonAvenant(dossier.intervention, {}, saisie())).toMatchObject({ erreur: "Accès refusé" });
      for (const compte of [gerant, null]) {
        seConnecter(compte);
        expect(await demanderMonAvenant(dossier.intervention, {}, saisie())).toEqual(REFUS_ARTISAN);
      }
      seConnecter(artisan.compte);
      const proposee = await creerDossier(org, await creerLocation(org), artisan, "proposee");
      expect(await demanderMonAvenant(proposee.intervention, {}, saisie())).toMatchObject({ erreur: "Cette mission ne peut plus recevoir d’avenant" });
      expect(await avenants()).toEqual([]);
      expect(await lire("select 1 from public.devis_avenants where organization_id=$1", [org])).toEqual([]);
    });
  });

  describe("deposerPhotoChantier — « Envoyer la photo » du chantier", () => {
    const photos = (id = dossier.intervention) => lire(
      "select p.moment::text, p.created_by, d.type::text, d.mime_type, d.taille_octets::int taille, d.storage_path from public.intervention_photos p join public.documents d on d.id=p.document_id where p.intervention_id=$1 order by d.mime_type",
      [id]
    );
    beforeEach(async () => { dossier = await creerDossier(org, await creerLocation(org), artisan, "en_cours"); });

    it("dépose la photo : fichier au stockage dans le dossier de l'espace client, pièce, photo et fil du dossier relus", async () => {
      const jpeg = octetsJpeg(1);
      expect(await deposerPhotoChantier(dossier.intervention, {}, formulaire({ moment: "apres", photo: fichier(jpeg, "apres.jpg", "image/jpeg") }))).toEqual({ succes: "Photo envoyée.", avertissement: undefined });
      const [photo] = await photos();
      expect(photo).toMatchObject({ moment: "apres", created_by: artisan.compte, type: "photo_incident", mime_type: "image/jpeg", taille: jpeg.length });
      expect(String(photo.storage_path)).toMatch(new RegExp(`^${org}/[0-9a-f-]{36}\\.jpg$`));
      expect(await lire("select owner from storage.objects where bucket_id='documents' and name=$1", [photo.storage_path])).toEqual([{ owner: artisan.compte }]);
      expect(banc.fichiers.get(`documents/${photo.storage_path}`)).toEqual(jpeg);
      expect(await lire("select details->>'moment' as moment from public.incident_evenements where incident_id=$1 and type='photo'", [dossier.incident])).toEqual([{ moment: "apres" }]);
      expect(banc.revalidations).toContain(`/artisan/missions/${dossier.intervention}/compte-rendu`);
    });

    it("plusieurs photos d'un coup ; un fichier qui n'est pas une image est écarté avec son nom, les autres partent", async () => {
      const rendu = await deposerPhotoChantier(dossier.intervention, {}, formulaire({
        moment: "avant",
        photo: [fichier(octetsJpeg(2), "avant-1.jpg", "image/jpeg"), fichier(octetsPng(3), "avant-2.png", "image/png"), fichier(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]), "facture.jpg", "image/jpeg")],
      }));
      expect(rendu.succes).toBe("2 photos envoyées.");
      expect(rendu.avertissement).toBe("Non envoyées : « facture.jpg » : Envoyez une photo (JPEG ou PNG)..");
      expect((await photos()).map((p) => `${p.moment}:${p.mime_type}`)).toEqual(["avant:image/jpeg", "avant:image/png"]);
    });

    it("double envoi de la même photo : une seule photo au dossier, le second envoi le dit", async () => {
      const envoi = () => deposerPhotoChantier(dossier.intervention, {}, formulaire({ moment: "apres", photo: fichier(octetsJpeg(4), "apres.jpg", "image/jpeg") }));
      expect((await envoi()).succes).toBe("Photo envoyée.");
      expect(await envoi()).toEqual({ erreur: "« apres.jpg » : Cette photo a déjà été déposée" });
      expect(await photos()).toHaveLength(1);
    });

    it("refuse un moment inconnu, l'absence de fichier, la mission d'un autre, une mission pas encore acceptée, le gestionnaire et le visiteur", async () => {
      const photo = () => fichier(octetsJpeg(5), "apres.jpg", "image/jpeg");
      expect(await deposerPhotoChantier(dossier.intervention, {}, formulaire({ moment: "jamais", photo: photo() }))).toEqual({ erreur: "Moment de la photo inconnu." });
      expect(await deposerPhotoChantier(dossier.intervention, {}, formulaire({ moment: "apres" }))).toEqual({ erreur: "Aucune photo sélectionnée." });
      seConnecter(intrus.compte);
      expect(await deposerPhotoChantier(dossier.intervention, {}, formulaire({ moment: "apres", photo: photo() }))).toEqual({ erreur: "Cette mission ne vous est pas confiée." });
      for (const compte of [gerant, null]) {
        seConnecter(compte);
        expect(await deposerPhotoChantier(dossier.intervention, {}, formulaire({ moment: "apres", photo: photo() }))).toEqual(REFUS_ARTISAN);
      }
      // Jusqu'ici, aucun fichier n'est monté au stockage : ces refus tombent avant l'envoi.
      expect(await lire("select 1 from storage.objects where owner = any($1::uuid[])", [[artisan.compte, intrus.compte, gerant]])).toEqual([]);
      // Mission proposée, pas encore acceptée : la base refuse la photo (le fichier, lui, est déjà monté — limite décrite
      // dans l'action : seul ce qui se vérifie d'avance est refusé avant la montée).
      seConnecter(artisan.compte);
      const proposee = await creerDossier(org, await creerLocation(org), artisan, "proposee");
      expect(await deposerPhotoChantier(proposee.intervention, {}, formulaire({ moment: "avant", photo: photo() }))).toEqual({ erreur: "« apres.jpg » : Cette mission n'accepte plus de photo (état : proposee)" });
      expect([await photos(), await photos(proposee.intervention)]).toEqual([[], []]);
      expect(await lire("select 1 from public.documents where organization_id=$1", [org])).toEqual([]);
    });
  });
});
