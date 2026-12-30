/**
 * AUDIT DES GESTES (30/11/2026) — INCIDENTS ET ALERTES : validation de la facture d'un artisan, discussion d'une
 * intervention, bilan de contact d'un dossier clos, création, transmission et clôture d'une alerte.
 *
 * Chaque essai appelle l'action serveur elle-même, avec un compte fictif connecté, sur la base locale, puis relit la
 * base. Banc : `audit-gestes-parc-banc.test.ts`. Les défauts constatés sont dans `audit-gestes-defauts-parc.test.ts`.
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai. Aucun e-mail : pas de clé de service.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, banc, creer, creerArtisan, creerDossier, creerEspace, creerLocation, creerLogement, debuter, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, seConnecter, terminerEtFacturer, urlBase, type Artisan, type Dossier, type Location } from "./audit-gestes-parc-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { creerAlerte, escaladerAlerte, fermerAlerte } from "@/app/actions/alertes";
import { enregistrerBilanContact } from "@/app/actions/autonomie";
import { agirEchangeIntervention } from "@/app/actions/echanges-intervention";
import { validerFactureArtisan } from "@/app/actions/incidents";

const REFUS = { erreur: "Accès refusé." };

describe.skipIf(!urlBase)("gestes des incidents et des alertes joués pour de vrai (actions serveur sur la base locale)", () => {
  let org: string, gerant: string, location: Location, artisan: Artisan, voisin: { org: string; gerant: string };

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    ({ org, gerant } = await creerEspace("proprietaire_direct", "Espace fictif des incidents"));
    location = await creerLocation(org);
    artisan = await creerArtisan();
    voisin = await creerEspace("proprietaire_direct", "Espace fictif voisin");
    seConnecter(gerant);
  });
  afterEach(annuler);

  it("rattache un rappel au bien ou au lot de l'espace et refuse les cibles d'un autre espace", async () => {
    const autre = await creerLogement(voisin.org);
    const archive = await creerLogement(org, "archive");
    const saisir = (titre: string, rattachement: string) =>
      creerAlerte(org, {}, formulaire({ titre, rattachement, assignee: gerant, echeance: "2026-12-30" }));
    expect(await saisir("Rappel bien", `bien:${location.bien}`)).toEqual({ succes: "Alerte créée." });
    expect(await saisir("Rappel lot", `lot:${location.lot}`)).toEqual({ succes: "Alerte créée." });
    for (const cible of [`bien:${autre.bien}`, `lot:${autre.lot}`, `lot:${archive.lot}`]) {
      expect(await saisir("Rappel refusé", cible)).toMatchObject({
        erreurRattachement: "Ce bien ou ce lot n’est pas disponible dans votre espace.",
      });
    }
    expect(await saisir("Rappel refusé", `lot:${location.lot}:bien:${location.bien}`)).toMatchObject({
      erreurRattachement: "Choisissez un bien ou un lot de votre espace.",
    });
    expect(await lire("select titre, details from alerts where type='manuelle' and organization_id=$1 order by titre", [org])).toEqual([
      { titre: "Rappel bien", details: { rattachement_rappel: { type: "bien", id: location.bien } } },
      { titre: "Rappel lot", details: { rattachement_rappel: { type: "lot", id: location.lot } } },
    ]);
  });

  // ───────────────────────────────────────── Facture d'artisan ─────────────────────────────────────────
  describe("validerFactureArtisan — « Valider cette facture »", () => {
    let dossier: Dossier, facture: string;
    const ligne = async (id = facture) => (await lire("select validee_le is not null as validee, validee_par, decision_motif, imputation_validee from public.intervention_factures where id=$1", [id]))[0];
    const alerte = async () => (await lire("select statut::text, closed_action from public.alerts where organization_id=$1 and type='facture_artisan_a_valider' and details->>'facture_id'=$2", [org, facture]))[0];
    const evenements = () => lire("select acteur_account_id, details->>'motif' as motif from public.incident_evenements where incident_id=$1 and type='facture_validee'", [dossier.incident]);
    const journal = () => lire("select details->>'facture_id' as facture from public.audit_log where organization_id=$1 and action='facture_validee'", [org]);

    beforeEach(async () => {
      dossier = await creerDossier(org, location, artisan, "en_cours");
      facture = await terminerEtFacturer(dossier);
    });

    it("valide la facture : décision, auteur, motif et imputation relus en base ; fil du dossier, journal, alerte fermée", async () => {
      expect(await alerte()).toMatchObject({ statut: "ouverte" });
      expect(await validerFactureArtisan(org, facture, {}, formulaire({ motif: "  Pièce et montant vérifiés  " }))).toEqual({ succes: "Facture validée. Aucun paiement bancaire n’a été effectué." });
      expect(await ligne()).toEqual({ validee: true, validee_par: gerant, decision_motif: "Pièce et montant vérifiés", imputation_validee: "proprietaire" });
      expect(await evenements()).toEqual([{ acteur_account_id: gerant, motif: "Pièce et montant vérifiés" }]);
      expect(await journal()).toEqual([{ facture }]);
      expect(await alerte()).toEqual({ statut: "fermee", closed_action: "Facture contrôlée et validée" });
      expect(banc.revalidations.length).toBeGreaterThan(0);
    });

    it("double envoi : une seule validation, une seule ligne au fil et au journal, le premier motif est gardé", async () => {
      await validerFactureArtisan(org, facture, {}, formulaire({ motif: "Premier contrôle" }));
      expect(await validerFactureArtisan(org, facture, {}, formulaire({ motif: "Second clic" }))).toEqual({ succes: "Facture validée. Aucun paiement bancaire n’a été effectué." });
      expect(await ligne()).toMatchObject({ decision_motif: "Premier contrôle" });
      expect(await evenements()).toHaveLength(1);
      expect(await journal()).toHaveLength(1);
    });

    it("refuse sans résultat de contrôle, tant que la prise en charge n'est pas décidée, et après un refus de la facture", async () => {
      expect(await validerFactureArtisan(org, facture, {}, formulaire({ motif: "   " }))).toEqual({ erreur: "Indiquez le résultat de votre contrôle de la facture" });
      await lire("update public.incidents set imputation_contestation='Le locataire conteste la prise en charge' where id=$1 returning id", [dossier.incident]);
      expect(await validerFactureArtisan(org, facture, {}, formulaire({ motif: "Contrôlée" }))).toEqual({ erreur: "Décidez d’abord qui prend la dépense en charge et traitez la contestation éventuelle" });
      await lire("update public.incidents set imputation_contestation=null where id=$1 returning id", [dossier.incident]);
      await lire("update public.intervention_factures set refusee_le=now(), refusee_par=$2, refus_motif='Montant à revoir' where id=$1 returning id", [facture, gerant]);
      expect(await validerFactureArtisan(org, facture, {}, formulaire({ motif: "Contrôlée" }))).toEqual({ erreur: "Cette facture a été refusée : l’artisan doit en déposer une nouvelle" });
      expect(await ligne()).toMatchObject({ validee: false, validee_par: null });
      expect(await evenements()).toEqual([]);
    });

    it("refuse le gérant d'un autre espace, le locataire, l'artisan et le visiteur : la facture reste à contrôler", async () => {
      seConnecter(voisin.gerant);
      expect(await validerFactureArtisan(voisin.org, facture, {}, formulaire({ motif: "Contrôlée" }))).toEqual({ erreur: "Accès refusé" });
      expect(await validerFactureArtisan(org, facture, {}, formulaire({ motif: "Contrôlée" }))).toEqual(REFUS);
      for (const compte of [location.compteLocataire, artisan.compte, null]) {
        seConnecter(compte);
        expect(await validerFactureArtisan(org, facture, {}, formulaire({ motif: "Contrôlée" }))).toEqual(REFUS);
      }
      expect(await ligne()).toMatchObject({ validee: false });
      expect(await alerte()).toMatchObject({ statut: "ouverte" });
    });
  });

  // ───────────────────────────────────────── Discussion d'une intervention ─────────────────────────────────────────
  describe("agirEchangeIntervention — « Envoyer dans la discussion », fermer, rouvrir", () => {
    let dossier: Dossier;
    // Tous les messages d'un essai portent l'heure de sa transaction : l'ordre de lecture est celui des rôles.
    const messages = () => lire("select auteur_id, auteur_role, texte from public.intervention_messages where intervention_id=$1 order by auteur_role, texte", [dossier.intervention]);
    const fermee = async () => (await lire<{ f: boolean }>("select fermee_le is not null f from public.intervention_echanges_etat where intervention_id=$1", [dossier.intervention]))[0]?.f ?? false;
    const envoi = (texte: string, commande: string = randomUUID()) => formulaire({ action: "envoyer", texte, commande });

    beforeEach(async () => { dossier = await creerDossier(org, location, artisan, "en_cours"); });

    it("le gestionnaire, l'artisan et le locataire écrivent chacun sous son rôle ; les messages sont relus en base", async () => {
      expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("  Pouvez-vous passer jeudi ?  "))).toEqual({ succes: "Message ajouté à la discussion." });
      seConnecter(artisan.compte);
      expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("Jeudi 9 h, c'est noté."))).toEqual({ succes: "Message ajouté à la discussion." });
      seConnecter(location.compteLocataire);
      expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("Je serai présente."))).toEqual({ succes: "Message ajouté à la discussion." });
      expect(await messages()).toEqual([
        { auteur_id: artisan.compte, auteur_role: "artisan", texte: "Jeudi 9 h, c'est noté." },
        { auteur_id: gerant, auteur_role: "gerant", texte: "Pouvez-vous passer jeudi ?" },
        { auteur_id: location.compteLocataire, auteur_role: "locataire", texte: "Je serai présente." },
      ]);
      expect(banc.revalidations).toEqual(expect.arrayContaining(["/espace", "/agence", "/locataire", "/artisan"]));
    });

    it("double envoi (même commande) : un seul message ; la même commande ne porte pas un autre texte", async () => {
      const commande = randomUUID();
      expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("Bonjour", commande))).toEqual({ succes: "Message ajouté à la discussion." });
      expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("Bonjour", commande))).toEqual({ succes: "Message ajouté à la discussion." });
      expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("Autre texte", commande))).toEqual({ erreur: "Cette commande a déjà été utilisée." });
      expect(await messages()).toHaveLength(1);
    });

    it("le gestionnaire ferme puis rouvre la discussion ; fermée, plus personne n'écrit ; l'artisan ne ferme pas", async () => {
      expect(await agirEchangeIntervention(dossier.intervention, {}, formulaire({ action: "fermer" }))).toEqual({ succes: "Discussion fermée. L’historique est conservé." });
      expect(await fermee()).toBe(true);
      expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("Trop tard"))).toEqual({ erreur: "Cette discussion est fermée." });
      seConnecter(artisan.compte);
      expect(await agirEchangeIntervention(dossier.intervention, {}, formulaire({ action: "rouvrir" }))).toEqual({ erreur: "Seul le gestionnaire peut fermer ou rouvrir cette discussion." });
      expect(await fermee()).toBe(true);
      seConnecter(gerant);
      expect(await agirEchangeIntervention(dossier.intervention, {}, formulaire({ action: "rouvrir" }))).toEqual({ succes: "Discussion rouverte." });
      expect(await fermee()).toBe(false);
      expect(await messages()).toEqual([]);
      expect(await lire("select details from public.audit_log where organization_id=$1 and action='discussion_intervention' order by details->>'fermee' desc", [org])).toEqual([
        { details: { intervention_id: dossier.intervention, fermee: true } },
        { details: { intervention_id: dossier.intervention, fermee: false } },
      ]);
    });

    it("refuse une saisie invalide avant tout appel à la base, puis un message vide", async () => {
      oublierAppels();
      expect(await agirEchangeIntervention("pas-un-identifiant", {}, envoi("Bonjour"))).toEqual({ erreur: "Cette discussion n’est pas accessible." });
      expect(await agirEchangeIntervention(dossier.intervention, {}, formulaire({ action: "supprimer" }))).toEqual({ erreur: "Action inconnue." });
      expect(await agirEchangeIntervention(dossier.intervention, {}, formulaire({ action: "envoyer", texte: "Bonjour" }))).toEqual({ erreur: "Réessayez l’envoi du message." });
      expect(banc.appels).toEqual([]);
      expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("   "))).toEqual({ erreur: "Écrivez un message de 1 à 4 000 caractères." });
      expect(await messages()).toEqual([]);
    });

    it("refuse le gérant d'un autre espace, un autre artisan, un autre locataire et le visiteur", async () => {
      const autreLocation = await creerLocation(org);
      for (const compte of [voisin.gerant, (await creerArtisan("Autre artisan fictif")).compte, autreLocation.compteLocataire]) {
        seConnecter(compte);
        expect(await agirEchangeIntervention(dossier.intervention, {}, envoi("Intrus"))).toEqual({ erreur: "Cette discussion n’est pas accessible." });
      }
      // Sans session, la base ne laisse pas même appeler la fonction : refus, sans détail technique à l'écran.
      seConnecter(null);
      const visiteur = await agirEchangeIntervention(dossier.intervention, {}, envoi("Intrus"));
      expect(visiteur.succes).toBeUndefined();
      expect(visiteur.erreur).toMatch(/^Thira n’a pas pu terminer cette action/);
      seConnecter(voisin.gerant);
      expect((await agirEchangeIntervention(dossier.intervention, {}, formulaire({ action: "fermer" }))).erreur).toBe("Seul le gestionnaire peut fermer ou rouvrir cette discussion.");
      expect(await messages()).toEqual([]);
      expect(await fermee()).toBe(false);
    });
  });

  // ───────────────────────────────────────── Bilan de contact ─────────────────────────────────────────
  describe("enregistrerBilanContact — « bilan du dossier » après clôture d'un incident", () => {
    let dossier: Dossier;
    const bilan = () => lire("select appel_necessaire, note, cree_par from public.dossier_contacts where incident_id=$1", [dossier.incident]);
    const clore = () => lire("update public.incidents set etat='clos', clos_le=now(), cloture_motif='resolu' where id=$1 returning id", [dossier.incident]);

    beforeEach(async () => { dossier = await creerDossier(org, location, artisan, "en_cours"); });

    it("enregistre le bilan d'un dossier clos, puis le corrige sans le dédoubler", async () => {
      await clore();
      expect(await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ appel: "oui", note: "  Un appel au locataire pour fixer le rendez-vous.  " }))).toEqual({ succes: "Le bilan est enregistré et les indicateurs sont mis à jour." });
      expect(await bilan()).toEqual([{ appel_necessaire: true, note: "Un appel au locataire pour fixer le rendez-vous.", cree_par: gerant }]);
      expect(banc.revalidations).toContain(`/agence/${org}/incidents`);
      expect(await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ appel: "non", note: "Tout s'est réglé par écrit." }))).toEqual({ succes: "Le bilan est enregistré et les indicateurs sont mis à jour." });
      expect(await bilan()).toEqual([{ appel_necessaire: false, note: "Tout s'est réglé par écrit.", cree_par: gerant }]);
    });

    it("refuse une saisie incomplète avant tout appel à la base, et un dossier qui n'est pas clos", async () => {
      await clore();
      oublierAppels();
      expect(await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ note: "Note suffisante" }))).toEqual({ erreur: "Précisez si un appel a été nécessaire." });
      expect(await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ appel: "peut-être", note: "Note suffisante" }))).toEqual({ erreur: "Précisez si un appel a été nécessaire." });
      expect(await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ appel: "oui", note: "bof" }))).toEqual({ erreur: "Résumez le déroulement en quelques mots." });
      expect(await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ appel: "oui", note: "x".repeat(1001) }))).toEqual({ erreur: "Résumez le déroulement en quelques mots." });
      expect(banc.appels).toEqual([]);
      await lire("update public.incidents set etat='en_cours', clos_le=null, cloture_motif=null where id=$1 returning id", [dossier.incident]);
      expect(await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ appel: "oui", note: "Note suffisante" }))).toEqual({ erreur: "Dossier clos inaccessible" });
      expect(await bilan()).toEqual([]);
    });

    it("refuse le gérant d'un autre espace, le locataire, l'artisan et le visiteur", async () => {
      await clore();
      for (const compte of [voisin.gerant, location.compteLocataire, artisan.compte]) {
        seConnecter(compte);
        expect(await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ appel: "oui", note: "Note suffisante" }))).toEqual({ erreur: "Dossier clos inaccessible" });
      }
      seConnecter(null);
      expect((await enregistrerBilanContact(org, dossier.incident, {}, formulaire({ appel: "oui", note: "Note suffisante" }))).succes).toBeUndefined();
      expect(await bilan()).toEqual([]);
    });
  });

  // ───────────────────────────────────────── Alertes ─────────────────────────────────────────
  describe("creerAlerte / escaladerAlerte / fermerAlerte — « Créer l'alerte », « Confier », « Marquer traitée »", () => {
    let agence: { org: string; gerant: string }, agent: string, collegue: string;
    // Toutes les lignes d'un essai portent l'heure de sa transaction : l'ordre de lecture est celui des titres.
    const alertes = (o = agence.org) => lire("select id, titre, type, criticite::text, to_char(echeance,'YYYY-MM-DD') echeance, assignee_account_id, assigned_all, statut::text, closed_by, closed_action, escalades from public.alerts where organization_id=$1 order by titre", [o]);
    const poser = (champs: Record<string, unknown> = {}, o = agence.org) => {
      const v = { titre: "Alerte fictive", criticite: "normale", assignee: null as string | null, tous: true, ...champs };
      return creer("insert into public.alerts(organization_id,type,titre,criticite,assignee_account_id,assigned_all) values($1,'manuelle',$2,$3,$4,$5) returning id", [o, v.titre, v.criticite, v.assignee, v.tous]);
    };

    beforeEach(async () => {
      agence = await creerEspace("admin_agence", "Agence fictive des alertes");
      agent = await ajouterMembre(agence.org, "agent");
      collegue = await ajouterMembre(agence.org, "agent", "collegue");
      seConnecter(agence.gerant);
    });

    it("crée une alerte confiée à un membre, ou à toute l'agence : la ligne est relue en base", async () => {
      expect(await creerAlerte(agence.org, {}, formulaire({ titre: "  Rappeler le syndic  ", criticite: "critique", echeance: "2026-12-15", assignee: agent }))).toEqual({ succes: "Alerte créée." });
      expect(await creerAlerte(agence.org, {}, formulaire({ titre: "Vérifier les extincteurs", assignee: "tous" }))).toEqual({ succes: "Alerte créée." });
      expect(await alertes()).toMatchObject([
        { titre: "Rappeler le syndic", type: "manuelle", criticite: "critique", echeance: "2026-12-15", assignee_account_id: agent, assigned_all: false, statut: "ouverte" },
        { titre: "Vérifier les extincteurs", type: "manuelle", criticite: "normale", echeance: null, assignee_account_id: null, assigned_all: true, statut: "ouverte" },
      ]);
      expect(banc.revalidations).toContain(`/agence/${agence.org}/alertes`);
    });

    it("refuse une alerte sans titre, sans destinataire, de criticité inconnue ; l'agent ne confie pas à toute l'agence", async () => {
      oublierAppels();
      expect((await creerAlerte(agence.org, {}, formulaire({ titre: " ", assignee: agent }))).erreur).toBe("Le titre est obligatoire.");
      expect((await creerAlerte(agence.org, {}, formulaire({ titre: "Sans destinataire" }))).erreur).toBe("Choisir à qui l’alerte est assignée.");
      expect((await creerAlerte(agence.org, {}, formulaire({ titre: "Criticité", criticite: "apocalyptique", assignee: agent }))).erreur).toBe("Criticité invalide.");
      seConnecter(agent);
      expect((await creerAlerte(agence.org, {}, formulaire({ titre: "Pour tous", assignee: "tous" }))).erreur).toBe("Seul le responsable de l’agence peut assigner à tout le monde.");
      expect(banc.appels.filter((a) => a === "insert:alerts")).toEqual([]);
      for (const compte of [gerant, null]) {
        seConnecter(compte);
        expect(await creerAlerte(agence.org, {}, formulaire({ titre: "Intruse", assignee: agent }))).toEqual(REFUS);
      }
      expect(await alertes()).toEqual([]);
    });

    it("le responsable confie l'alerte d'un agent à un collègue, avec un mot : elle se déplace, l'historique garde la transmission", async () => {
      const alerte = await poser({ assignee: agent, tous: false });
      expect(await escaladerAlerte(agence.org, alerte, {}, formulaire({ vers: collegue, message: "  Il part en congé demain.  " }))).toEqual({ succes: "Alerte confiée." });
      const [ligne] = await alertes();
      expect(ligne).toMatchObject({ assignee_account_id: collegue, assigned_all: false, statut: "ouverte" });
      expect(ligne.escalades).toMatchObject([{ de: agent, vers: collegue, par: agence.gerant, message: "Il part en congé demain." }]);
      // Il peut aussi la rendre à toute l'agence.
      expect(await escaladerAlerte(agence.org, alerte, {}, formulaire({ vers: "tous", message: "À qui est disponible." }))).toEqual({ succes: "Alerte confiée." });
      expect((await alertes())[0]).toMatchObject({ assignee_account_id: null, assigned_all: true });
      expect((await alertes())[0].escalades).toMatchObject([{ vers: collegue }, { de: collegue, vers: "tous", par: agence.gerant }]);
      // Un agent prend pour lui une alerte confiée à toute l'agence (la transmission d'un agent à un collègue : voir les défauts).
      seConnecter(agent);
      expect(await escaladerAlerte(agence.org, alerte, {}, formulaire({ vers: agent, message: "Je m'en occupe." }))).toEqual({ succes: "Alerte confiée." });
      expect((await alertes())[0]).toMatchObject({ assignee_account_id: agent, assigned_all: false });
      expect(banc.revalidations).toEqual(expect.arrayContaining([`/agence/${agence.org}/alertes`, `/agence/${agence.org}`]));
    });

    it("refuse de confier sans destinataire, sans message, une alerte informative, close, ou d'un autre espace", async () => {
      const normale = await poser({ assignee: agent, tous: false });
      const informative = await poser({ criticite: "informative" });
      const chezVoisin = await poser({}, voisin.org);
      expect((await escaladerAlerte(agence.org, normale, {}, formulaire({ message: "Sans destinataire" }))).erreur).toBe("Choisir à qui confier l’alerte.");
      expect((await escaladerAlerte(agence.org, normale, {}, formulaire({ vers: collegue, message: " " }))).erreur).toBe("Le message au destinataire est obligatoire.");
      expect((await escaladerAlerte(agence.org, informative, {}, formulaire({ vers: collegue, message: "Pour info" }))).erreur).toBe("Cette alerte ne peut pas être confiée.");
      expect((await escaladerAlerte(agence.org, chezVoisin, {}, formulaire({ vers: collegue, message: "Intrusion" }))).erreur).toBe("Cette alerte ne peut pas être confiée.");
      seConnecter(agent);
      expect((await escaladerAlerte(agence.org, normale, {}, formulaire({ vers: "tous", message: "Pour tous" }))).erreur).toBe("Seul le responsable de l’agence peut assigner à tout le monde.");
      // L'alerte confiée à un autre agent n'est pas visible du collègue (politique de la base) : il ne peut ni la prendre ni la clore.
      seConnecter(collegue);
      expect((await escaladerAlerte(agence.org, normale, {}, formulaire({ vers: collegue, message: "Je la prends" }))).erreur).toBe("Cette alerte ne peut pas être confiée.");
      seConnecter(agence.gerant);
      await fermerAlerte(agence.org, normale, {}, formulaire({ action_effectuee: "Réglé" }));
      expect((await escaladerAlerte(agence.org, normale, {}, formulaire({ vers: collegue, message: "Trop tard" }))).erreur).toBe("Cette alerte ne peut pas être confiée.");
      expect((await alertes()).map((a) => (a.escalades as unknown[]).length)).toEqual([0, 0]);
      expect((await alertes(voisin.org))[0]).toMatchObject({ assigned_all: true, escalades: [] });
    });

    it("marque l'alerte traitée : état, auteur et ce qui a été fait sont relus en base ; le second clic est refusé", async () => {
      const alerte = await poser({ assignee: agent, tous: false });
      seConnecter(agent);
      expect((await fermerAlerte(agence.org, alerte, {}, formulaire({ action_effectuee: "  " }))).erreur).toBe("Dire ce qui a été fait est obligatoire.");
      expect(await fermerAlerte(agence.org, alerte, {}, formulaire({ action_effectuee: "  Syndic rappelé, intervention le 12.  " }))).toEqual({ succes: "Alerte traitée." });
      expect((await alertes())[0]).toMatchObject({ statut: "fermee", closed_by: agent, closed_action: "Syndic rappelé, intervention le 12." });
      expect((await fermerAlerte(agence.org, alerte, {}, formulaire({ action_effectuee: "Second clic" }))).erreur).toBe("Cette alerte n’est plus ouverte.");
      expect((await alertes())[0]).toMatchObject({ closed_action: "Syndic rappelé, intervention le 12." });
    });

    it("refuse de traiter l'alerte confiée à un autre, celle d'un autre espace, et tout compte hors gestion", async () => {
      const alerte = await poser({ assignee: agent, tous: false });
      const chezVoisin = await poser({}, voisin.org);
      seConnecter(collegue);
      expect((await fermerAlerte(agence.org, alerte, {}, formulaire({ action_effectuee: "Je la ferme" }))).erreur).toBe("Cette alerte n’est plus ouverte.");
      seConnecter(agence.gerant);
      expect((await fermerAlerte(agence.org, chezVoisin, {}, formulaire({ action_effectuee: "Intrusion" }))).erreur).toBe("Cette alerte n’est plus ouverte.");
      for (const compte of [gerant, voisin.gerant, null]) {
        seConnecter(compte);
        expect(await fermerAlerte(agence.org, alerte, {}, formulaire({ action_effectuee: "Intrusion" }))).toEqual(REFUS);
        expect(await escaladerAlerte(agence.org, alerte, {}, formulaire({ vers: collegue, message: "Intrusion" }))).toEqual(REFUS);
      }
      expect((await alertes())[0]).toMatchObject({ statut: "ouverte", assignee_account_id: agent });
      expect((await alertes(voisin.org))[0]).toMatchObject({ statut: "ouverte" });
    });
  });
});
