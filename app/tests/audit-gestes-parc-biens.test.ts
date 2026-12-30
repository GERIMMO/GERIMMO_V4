/**
 * AUDIT DES GESTES (30/11/2026) — LE PARC : fiche du bien, retrait et remise au parc, détentions, pièces, équipements,
 * informations pratiques.
 *
 * Chaque essai appelle L'ACTION SERVEUR elle-même (celle que le bouton déclenche), avec un compte fictif connecté, sur la
 * base locale, puis RELIT LA BASE : le message de succès ne suffit pas. Le client Supabase est remplacé par celui du banc
 * (`audit-gestes-parc-banc.test.ts`) : mêmes appels, joués sous le rôle et le jeton du compte, donc sous les politiques
 * et les déclencheurs de la production. La garde `verifierGerant` n'est PAS simulée : elle lit l'adhésion en base.
 *
 * Les défauts constatés sont à part, dans `audit-gestes-defauts-parc.test.ts`.
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai : rien ne reste en base.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, banc, creer, creerEspace, creerLocation, creerLogement, debuter, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, seConnecter, urlBase, type Logement } from "./audit-gestes-parc-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));
const deduireZoneTendueBien = vi.hoisted(() => vi.fn());
vi.mock("@/lib/zone-tendue-commune", () => ({ deduireZoneTendueBien }));
vi.mock("@/lib/validation-adresse-bien", async (original) => ({
  ...(await original<typeof import("@/lib/validation-adresse-bien")>()), verifierAdresseBien: vi.fn().mockResolvedValue(null),
}));

import { ajouterEquipementCatalogue, ajouterPieceLot, cloreDetention, definirEquipementsLot, enregistrerInfosPratiques, modifierBien, rouvrirDetention, supprimerDetention, supprimerPieceLot } from "@/app/actions/parc";
import { retablirBien, retirerBien } from "@/app/actions/retrait-bien";

const REFUS = { erreur: "Accès refusé." };
const jourDeParis = async () => String((await lire<{ j: string }>("select to_char((now() at time zone 'Europe/Paris')::date, 'YYYY-MM-DD') j"))[0].j);
const journal = (org: string, action: string) => lire("select account_id, details from public.audit_log where organization_id=$1 and action=$2", [org, action]);

describe.skipIf(!urlBase)("gestes du parc joués pour de vrai (actions serveur sur la base locale)", () => {
  let org: string, gerant: string, autre: { org: string; gerant: string }, logement: Logement, chezLAutre: Logement;

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    ({ org, gerant } = await creerEspace("proprietaire_direct", "Parc fictif de l'audit"));
    autre = await creerEspace("proprietaire_direct", "Parc fictif voisin");
    logement = await creerLogement(org);
    chezLAutre = await creerLogement(autre.org, "disponible", "Logement du voisin");
    deduireZoneTendueBien.mockReset().mockResolvedValue(true);
    seConnecter(gerant);
  });
  afterEach(annuler);

  // ───────────────────────────────────────── La fiche du bien ─────────────────────────────────────────
  describe("modifierBien — « Enregistrer » sur la fiche du bien", () => {
    const saisie = (champs: Record<string, string | null> = {}) => formulaire({
      nom: "Résidence des Tilleuls", address_line1: "12 rue des Lilas", address_line2: "Bât. B", postal_code: "69003", city: "Lyon",
      annee_construction: "1975", copropriete: "on", zone_tendue: "oui", parties_communes: "Local vélos", acces_tic: "Fibre", ...champs,
    });
    const fiche = (bien = logement.bien) => lire("select nom, address_line1, address_line2, postal_code, city, annee_construction, copropriete, zone_tendue, parties_communes, acces_tic from public.biens where id=$1", [bien]);

    it("enregistre la fiche : message de succès, et chaque champ est relu en base", async () => {
      expect(await modifierBien(org, logement.bien, {}, saisie())).toMatchObject({ succes: "Bien mis à jour." });
      expect(await fiche()).toEqual([{
        nom: "Résidence des Tilleuls", address_line1: "12 rue des Lilas", address_line2: "Bât. B", postal_code: "69003", city: "Lyon",
        annee_construction: 1975, copropriete: true, zone_tendue: true, parties_communes: "Local vélos", acces_tic: "Fibre",
      }]);
      expect(banc.revalidations).toContain(`/agence/${org}/parc/${logement.bien}`);
      // Cases décochées et champs vidés : enregistrés comme tels. Une panne du référentiel ne remet pas en cause la zone du même bien.
      deduireZoneTendueBien.mockResolvedValue(null);
      expect(await modifierBien(org, logement.bien, {}, saisie({ copropriete: null, zone_tendue: "", address_line2: " ", parties_communes: "", acces_tic: "" }))).toMatchObject({ succes: "Bien mis à jour." });
      expect(await fiche()).toMatchObject([{ copropriete: false, zone_tendue: true, address_line2: null, parties_communes: null, acces_tic: null }]);
    });

    it("refuse une saisie incomplète ou invraisemblable avant toute écriture, et rend la saisie", async () => {
      const avant = await fiche();
      oublierAppels();
      for (const [champs, message] of [
        [{ nom: "  " }, "La référence du bien est obligatoire."],
        [{ city: "" }, "La ville du bien est obligatoire."],
        [{ annee_construction: "" }, "L’année de construction est obligatoire."],
        [{ annee_construction: "19,5" }, "L’année de construction est obligatoire."],
      ] as const) {
        const rendu = await modifierBien(org, logement.bien, {}, saisie(champs));
        expect(rendu.erreur, JSON.stringify(champs)).toBe(message);
        expect(rendu.valeurs?.address_line1).toBe("12 rue des Lilas");
      }
      expect((await modifierBien(org, logement.bien, {}, saisie({ postal_code: "6900" }))).erreur).toMatch(/code postal/i);
      expect((await modifierBien(org, logement.bien, {}, saisie({ annee_construction: "2099" }))).erreur).toMatch(/année de construction/i);
      expect(banc.appels.filter((a) => a.startsWith("update:"))).toEqual([]);
      expect(await fiche()).toEqual(avant);
    });

    it("lot loué : l'adresse ne se change plus (refus de la base, en clair), la référence oui", async () => {
      const loue = await creerLocation(org);
      const avant = await fiche(loue.bien);
      const refus = await modifierBien(org, loue.bien, {}, saisie());
      expect(refus.succes).toBeUndefined();
      expect(refus.erreur).toMatch(/adresse/i);
      expect(refus.erreur).not.toMatch(/Thira n’a pas pu terminer/);
      expect(await fiche(loue.bien)).toEqual(avant);
      const meme = { address_line1: String(avant[0].address_line1), address_line2: "", postal_code: String(avant[0].postal_code), city: String(avant[0].city) };
      expect(await modifierBien(org, loue.bien, {}, saisie({ ...meme, nom: "Nouvelle référence" }))).toMatchObject({ succes: "Bien mis à jour." });
      expect(await fiche(loue.bien)).toMatchObject([{ nom: "Nouvelle référence", address_line1: avant[0].address_line1 }]);
    });

    it("refuse le locataire, le visiteur et le gérant d'un autre espace ; le bien du voisin reste intact", async () => {
      const avant = await fiche();
      const locataire = await ajouterMembre(org, "locataire");
      for (const compte of [locataire, autre.gerant, null]) {
        seConnecter(compte);
        expect(await modifierBien(org, logement.bien, {}, saisie())).toEqual(REFUS);
      }
      expect(await fiche()).toEqual(avant);
      // Le gérant, avec SON espace et l'identifiant du bien du voisin : rien n'est écrit chez le voisin.
      seConnecter(gerant);
      const voisinAvant = await fiche(chezLAutre.bien);
      await modifierBien(org, chezLAutre.bien, {}, saisie());
      expect(await fiche(chezLAutre.bien)).toEqual(voisinAvant);
    });
  });

  // ───────────────────────────────────────── Retrait et remise au parc ─────────────────────────────────────────
  describe("retirerBien / retablirBien — « Confirmer le retrait », « Remettre ce bien au parc »", () => {
    const etat = async (l: Logement = logement) => ({
      ...(await lire("select archived_at is not null as retire, archived_by from public.biens where id=$1", [l.bien]))[0],
      lot: (await lire("select etat::text from public.lots where id=$1", [l.lot]))[0].etat,
    });

    it("retire le bien et ses lots libres, trace le geste, puis le remet au parc", async () => {
      expect(await retirerBien(org, logement.bien, {}, formulaire())).toEqual({ succes: "Bien retiré du parc : il n’est plus compté dans l’abonnement." });
      expect(await etat()).toEqual({ retire: true, archived_by: gerant, lot: "archive" });
      expect(await journal(org, "bien_retire")).toEqual([{ account_id: gerant, details: { bien_id: logement.bien, nom: "Logement fictif" } }]);
      expect(banc.revalidations).toEqual(expect.arrayContaining([`/agence/${org}/parc/${logement.bien}`, `/agence/${org}/parc`, `/agence/${org}/abonnement`]));

      const remis = await retablirBien(org, logement.bien, {}, formulaire());
      expect(remis.succes).toMatch(/^Bien remis au parc/);
      // Le message le dit : les lots restent archivés, à réactiver un à un.
      expect(await etat()).toEqual({ retire: false, archived_by: null, lot: "archive" });
      expect(await journal(org, "bien_retabli")).toHaveLength(1);
    });

    it("double envoi : un seul retrait, une seule trace ; une seule remise", async () => {
      await retirerBien(org, logement.bien, {}, formulaire());
      const date = (await lire("select archived_at from public.biens where id=$1", [logement.bien]))[0].archived_at;
      expect((await retirerBien(org, logement.bien, {}, formulaire())).succes).toMatch(/^Bien retiré du parc/);
      expect((await lire("select archived_at from public.biens where id=$1", [logement.bien]))[0].archived_at).toEqual(date);
      expect(await journal(org, "bien_retire")).toHaveLength(1);
      await retablirBien(org, logement.bien, {}, formulaire());
      await retablirBien(org, logement.bien, {}, formulaire());
      expect(await journal(org, "bien_retabli")).toHaveLength(1);
    });

    it("refuse le retrait d'un bien dont un lot est loué, en le disant", async () => {
      const loue = await creerLocation(org);
      const refus = await retirerBien(org, loue.bien, {}, formulaire());
      expect(refus.succes).toBeUndefined();
      expect(refus.erreur).toMatch(/bail|loué|location/i);
      expect(await etat(loue)).toEqual({ retire: false, archived_by: null, lot: "loue" });
      expect(await journal(org, "bien_retire")).toEqual([]);
    });

    it("refuse l'agent (réservé au responsable), le bien d'un autre espace, le locataire et le visiteur", async () => {
      const agence = await creerEspace("admin_agence", "Agence fictive du retrait");
      const bienAgence = await creerLogement(agence.org);
      seConnecter(await ajouterMembre(agence.org, "agent"));
      expect(await retirerBien(agence.org, bienAgence.bien, {}, formulaire())).toEqual({ erreur: "Retrait réservé au responsable du compte" });
      expect(await etat(bienAgence)).toMatchObject({ retire: false, lot: "disponible" });

      seConnecter(gerant);
      expect(await retirerBien(org, chezLAutre.bien, {}, formulaire())).toEqual({ erreur: "Bien introuvable" });
      expect(await retirerBien(autre.org, chezLAutre.bien, {}, formulaire())).toEqual(REFUS);
      seConnecter(await ajouterMembre(org, "locataire"));
      expect(await retirerBien(org, logement.bien, {}, formulaire())).toEqual(REFUS);
      seConnecter(null);
      expect(await retablirBien(org, logement.bien, {}, formulaire())).toEqual(REFUS);
      expect(await etat(chezLAutre)).toMatchObject({ retire: false, lot: "disponible" });
      expect(await etat()).toMatchObject({ retire: false, lot: "disponible" });
    });
  });

  // ───────────────────────────────────────── Détentions ─────────────────────────────────────────
  describe("cloreDetention / rouvrirDetention / supprimerDetention — « Mettre fin à la détention », « Rouvrir », « Supprimer (erreur de saisie) »", () => {
    const proprietaire = (o = org) => creer("insert into public.persons(organization_id,nom,prenom) values($1,'Durand','Paul') returning id", [o]);
    const detenir = async (l: Logement, quotePart = 100, debut = "current_date - 30", o = org) =>
      creer(`insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,$4,${debut}) returning id`, [o, l.lot, await proprietaire(o), quotePart]);
    const fin = async (detention: string) => (await lire<{ f: string | null }>("select to_char(date_fin,'YYYY-MM-DD') f from public.detentions where id=$1", [detention]))[0]?.f;

    it("met fin à la détention aujourd'hui (jour de Paris), puis la rouvre : date relue en base, réouverture tracée", async () => {
      const detention = await detenir(logement);
      expect(await cloreDetention(org, logement.bien, logement.lot, detention)).toEqual({ succes: "Détention close." });
      expect(await fin(detention)).toBe(await jourDeParis());
      expect(banc.revalidations).toContain(`/agence/${org}/parc/${logement.bien}/lots/${logement.lot}`);

      expect(await rouvrirDetention(org, logement.bien, logement.lot, detention)).toEqual({ succes: "Détention rouverte." });
      expect(await fin(detention)).toBeNull();
      expect(await journal(org, "detention_rouverte")).toEqual([{ account_id: gerant, details: { detention_id: detention, lot_id: logement.lot } }]);
    });

    it("double envoi de la clôture : la date de fin ne bouge pas", async () => {
      const detention = await detenir(logement);
      await cloreDetention(org, logement.bien, logement.lot, detention);
      await lire("update public.detentions set date_fin = current_date - 3 where id=$1 returning id", [detention]);
      const avant = await fin(detention);
      await cloreDetention(org, logement.bien, logement.lot, detention);
      expect(await fin(detention)).toBe(avant);
    });

    it("refuse de clore une détention qui n'a pas commencé, et de rouvrir au-delà de 100 %", async () => {
      const future = await detenir(logement, 40, "current_date + 10");
      expect((await cloreDetention(org, logement.bien, logement.lot, future)).erreur).toMatch(/n’a pas encore débuté/);
      expect(await fin(future)).toBeNull();

      // Sur un autre lot : une détention close aujourd'hui, remplacée dès demain ; la rouvrir ferait 120 %.
      // « Demain » se compte en jour de Paris, comme la clôture : `current_date` (UTC dans la CI) tombait le même jour
      // qu'elle entre minuit et 1 h à Paris, et la remplaçante faisait déjà 120 % (échec de la CI du 03/12, 23 h 13 UTC).
      const second = await creerLogement(org, "disponible", "Second logement fictif");
      const close = await detenir(second, 60);
      await cloreDetention(org, second.bien, second.lot, close);
      const remplacante = await detenir(second, 60, "public.aujourdhui_paris() + 1");
      expect(await rouvrirDetention(org, second.bien, second.lot, close)).toEqual({ erreur: "Réouverture impossible : la somme des quote-parts dépasserait 100 pourcents" });
      expect(await fin(close)).not.toBeNull();
      expect(await fin(remplacante)).toBeNull();
      expect(await journal(org, "detention_rouverte")).toEqual([]);
    });

    it("supprime une détention saisie par erreur (lot sans bail) et en garde la trace ; refuse sur un lot qui a un bail", async () => {
      const detention = await detenir(logement, 50);
      expect(await supprimerDetention(org, logement.bien, logement.lot, detention)).toEqual({ succes: "Détention corrigée (supprimée)." });
      expect(await lire("select id from public.detentions where id=$1", [detention])).toEqual([]);
      const trace = await journal(org, "detention_supprimee");
      expect(trace).toHaveLength(1);
      expect(trace[0]).toMatchObject({ account_id: gerant, details: { detention_id: detention, lot_id: logement.lot, quote_part: 50 } });
      // Double envoi : la seconde suppression ne trouve plus rien et n'ajoute aucune trace.
      expect(await supprimerDetention(org, logement.bien, logement.lot, detention)).toEqual({ erreur: "Détention introuvable" });
      expect(await journal(org, "detention_supprimee")).toHaveLength(1);

      const loue = await creerLocation(org);
      const historique = await detenir(loue);
      const refus = await supprimerDetention(org, loue.bien, loue.lot, historique);
      expect(refus.erreur).toMatch(/^Ce lot a un bail : la détention a une valeur historique/);
      expect(refus.erreur).not.toMatch(/RM-/);
      expect(await lire("select id from public.detentions where id=$1", [historique])).toHaveLength(1);
    });

    it("la détention d'un autre espace ne se clôt, ne se rouvre ni ne se supprime ; ni le locataire ni le visiteur n'agissent", async () => {
      const chezVoisin = await detenir(chezLAutre, 100, "current_date - 30", autre.org);
      await cloreDetention(org, logement.bien, logement.lot, chezVoisin);
      expect(await fin(chezVoisin)).toBeNull();
      expect(await supprimerDetention(org, logement.bien, logement.lot, chezVoisin)).toEqual({ erreur: "Accès refusé" });
      await lire("update public.detentions set date_fin = current_date where id=$1 returning id", [chezVoisin]);
      // Correction du 30/11 (P-2) : l'action relit la détention DANS son espace avant d'appeler la base ; celle d'un autre
      // espace y est introuvable (avant : « Accès refusé », rendu par la fonction de la base).
      expect(await rouvrirDetention(org, logement.bien, logement.lot, chezVoisin)).toEqual({ erreur: "Cette détention est introuvable dans cet espace. Rechargez la page." });
      expect(await fin(chezVoisin)).not.toBeNull();

      const mienne = await detenir(logement);
      for (const compte of [await ajouterMembre(org, "locataire"), null]) {
        seConnecter(compte);
        expect(await cloreDetention(org, logement.bien, logement.lot, mienne)).toEqual(REFUS);
        expect(await rouvrirDetention(org, logement.bien, logement.lot, mienne)).toEqual(REFUS);
        expect(await supprimerDetention(org, logement.bien, logement.lot, mienne)).toEqual(REFUS);
      }
      expect(await fin(mienne)).toBeNull();
    });
  });

  // ───────────────────────────────────────── Pièces du lot ─────────────────────────────────────────
  describe("ajouterPieceLot / supprimerPieceLot — « Ajouter » et « Retirer » une pièce du lot", () => {
    const pieces = (lot = logement.lot) => lire("select nom, ordre from public.lot_pieces where lot_id=$1 order by ordre", [lot]);

    it("ajoute les pièces à la suite, puis en retire une", async () => {
      expect(await ajouterPieceLot(org, logement.bien, logement.lot, {}, formulaire({ nom: "  Entrée " }))).toEqual({ succes: "Pièce « Entrée » ajoutée." });
      expect(await ajouterPieceLot(org, logement.bien, logement.lot, {}, formulaire({ nom: "Chambre" }))).toEqual({ succes: "Pièce « Chambre » ajoutée." });
      expect(await pieces()).toEqual([{ nom: "Entrée", ordre: 0 }, { nom: "Chambre", ordre: 1 }]);
      const [{ id }] = await lire<{ id: string }>("select id from public.lot_pieces where lot_id=$1 and nom='Entrée'", [logement.lot]);
      expect(await supprimerPieceLot(org, logement.bien, logement.lot, id)).toEqual({ succes: "Pièce retirée." });
      expect(await pieces()).toEqual([{ nom: "Chambre", ordre: 1 }]);
    });

    it("refuse un nom vide, le lot d'un autre espace, le locataire et le visiteur", async () => {
      expect((await ajouterPieceLot(org, logement.bien, logement.lot, {}, formulaire({ nom: " " }))).erreur).toBe("Le nom de la pièce est obligatoire.");
      // Avec son espace et le lot du voisin : la base refuse (le lot n'est pas de cet espace).
      const forge = await ajouterPieceLot(org, logement.bien, chezLAutre.lot, {}, formulaire({ nom: "Intruse" }));
      expect(forge.succes).toBeUndefined();
      expect(forge.erreur).toBeTruthy();
      expect(await pieces(chezLAutre.lot)).toEqual([]);

      const pieceVoisin = await creer("insert into public.lot_pieces(lot_id,organization_id,nom,ordre) values($1,$2,'Salon du voisin',0) returning id", [chezLAutre.lot, autre.org]);
      await supprimerPieceLot(org, logement.bien, logement.lot, pieceVoisin);
      expect(await pieces(chezLAutre.lot)).toEqual([{ nom: "Salon du voisin", ordre: 0 }]);

      for (const compte of [await ajouterMembre(org, "locataire"), null]) {
        seConnecter(compte);
        expect(await ajouterPieceLot(org, logement.bien, logement.lot, {}, formulaire({ nom: "Séjour" }))).toEqual(REFUS);
        expect(await supprimerPieceLot(org, logement.bien, logement.lot, randomUUID())).toEqual(REFUS);
      }
      expect(await pieces()).toEqual([]);
    });
  });

  // ───────────────────────────────────────── Équipements ─────────────────────────────────────────
  describe("ajouterEquipementCatalogue / definirEquipementsLot — catalogue des équipements, équipements du lot", () => {
    const catalogue = (o = org) => lire("select nom from public.equipements_catalogue where organization_id=$1 order by nom", [o]);
    const duLot = (lot = logement.lot) => lire("select c.nom from public.lot_equipements e join public.equipements_catalogue c on c.id=e.equipement_id where e.lot_id=$1 order by c.nom", [lot]);
    const equipement = (nom: string, o = org) => creer("insert into public.equipements_catalogue(organization_id,nom) values($1,$2) returning id", [o, nom]);

    it("ajoute un équipement au catalogue ; refuse le doublon et le nom vide", async () => {
      expect(await ajouterEquipementCatalogue(org, {}, formulaire({ nom: " Lave-linge " }))).toEqual({ succes: "Équipement ajouté au catalogue." });
      expect(await catalogue()).toEqual([{ nom: "Lave-linge" }]);
      expect((await ajouterEquipementCatalogue(org, {}, formulaire({ nom: "Lave-linge" }))).erreur).toBe("Cet équipement existe déjà.");
      expect((await ajouterEquipementCatalogue(org, {}, formulaire({ nom: "" }))).erreur).toBe("Le nom de l’équipement est obligatoire.");
      expect(await catalogue()).toEqual([{ nom: "Lave-linge" }]);
    });

    it("le catalogue d'une agence est réservé à son responsable : l'agent est refusé en clair", async () => {
      const agence = await creerEspace("admin_agence", "Agence fictive du catalogue");
      seConnecter(await ajouterMembre(agence.org, "agent"));
      expect((await ajouterEquipementCatalogue(agence.org, {}, formulaire({ nom: "Four" }))).erreur).toBe("Le catalogue est géré par l’admin de l’agence.");
      seConnecter(agence.gerant);
      expect(await ajouterEquipementCatalogue(agence.org, {}, formulaire({ nom: "Four" }))).toEqual({ succes: "Équipement ajouté au catalogue." });
      expect(await catalogue(agence.org)).toEqual([{ nom: "Four" }]);
      seConnecter(gerant);
      expect(await ajouterEquipementCatalogue(agence.org, {}, formulaire({ nom: "Intrus" }))).toEqual(REFUS);
      expect(await catalogue(agence.org)).toEqual([{ nom: "Four" }]);
    });

    it("remplace la liste des équipements du lot (cocher, décocher, tout retirer)", async () => {
      const [four, frigo, plaque] = [await equipement("Four"), await equipement("Réfrigérateur"), await equipement("Plaque")];
      expect(await definirEquipementsLot(org, logement.bien, logement.lot, {}, formulaire({ equipement_id: [four, frigo] }))).toEqual({ succes: "Équipements du lot enregistrés." });
      expect(await duLot()).toEqual([{ nom: "Four" }, { nom: "Réfrigérateur" }]);
      await definirEquipementsLot(org, logement.bien, logement.lot, {}, formulaire({ equipement_id: [plaque] }));
      expect(await duLot()).toEqual([{ nom: "Plaque" }]);
      // Double envoi de la même liste : aucune ligne en double.
      await definirEquipementsLot(org, logement.bien, logement.lot, {}, formulaire({ equipement_id: [plaque] }));
      expect(await duLot()).toEqual([{ nom: "Plaque" }]);
      expect(await definirEquipementsLot(org, logement.bien, logement.lot, {}, formulaire())).toEqual({ succes: "Équipements du lot enregistrés." });
      expect(await duLot()).toEqual([]);
    });

    it("refuse l'équipement d'un autre catalogue SANS vider le lot ; refuse le lot d'un autre espace", async () => {
      const four = await equipement("Four");
      const duVoisin = await equipement("Sauna", autre.org);
      await definirEquipementsLot(org, logement.bien, logement.lot, {}, formulaire({ equipement_id: [four] }));
      expect(await definirEquipementsLot(org, logement.bien, logement.lot, {}, formulaire({ equipement_id: [four, duVoisin] }))).toEqual({ erreur: "Équipement inconnu du catalogue de l'agence" });
      expect(await duLot()).toEqual([{ nom: "Four" }]);
      expect(await definirEquipementsLot(org, logement.bien, chezLAutre.lot, {}, formulaire({ equipement_id: [four] }))).toEqual({ erreur: "Accès refusé" });
      expect(await duLot(chezLAutre.lot)).toEqual([]);
      seConnecter(await ajouterMembre(org, "locataire"));
      expect(await definirEquipementsLot(org, logement.bien, logement.lot, {}, formulaire())).toEqual(REFUS);
      expect(await duLot()).toEqual([{ nom: "Four" }]);
    });
  });

  // ───────────────────────────────────────── Informations pratiques ─────────────────────────────────────────
  describe("enregistrerInfosPratiques — « Enregistrer » les informations pratiques du bien", () => {
    const infos = (bien = logement.bien) => lire("select organization_id, sortie_poubelles, local_poubelles, gardien, travaux, stationnement, autres from public.bien_infos_pratiques where bien_id=$1", [bien]);

    it("crée la fiche, puis la met à jour sans la dédoubler ; un champ vidé redevient vide", async () => {
      expect(await enregistrerInfosPratiques(org, logement.bien, {}, formulaire({ sortie_poubelles: " Mardi soir ", gardien: "M. Petit, loge au rez-de-chaussée" }))).toEqual({ succes: "Informations pratiques enregistrées." });
      expect(await infos()).toEqual([{ organization_id: org, sortie_poubelles: "Mardi soir", local_poubelles: null, gardien: "M. Petit, loge au rez-de-chaussée", travaux: null, stationnement: null, autres: null }]);
      expect(await enregistrerInfosPratiques(org, logement.bien, {}, formulaire({ sortie_poubelles: "Jeudi soir", gardien: "", stationnement: "Place 12" }))).toEqual({ succes: "Informations pratiques enregistrées." });
      expect(await infos()).toEqual([{ organization_id: org, sortie_poubelles: "Jeudi soir", local_poubelles: null, gardien: null, travaux: null, stationnement: "Place 12", autres: null }]);
      expect(banc.revalidations).toContain(`/agence/${org}/parc/${logement.bien}`);
    });

    it("refuse le locataire, le visiteur et le gérant d'un autre espace", async () => {
      for (const compte of [await ajouterMembre(org, "locataire"), autre.gerant, null]) {
        seConnecter(compte);
        expect(await enregistrerInfosPratiques(org, logement.bien, {}, formulaire({ gardien: "Intrus" }))).toEqual(REFUS);
      }
      expect(await infos()).toEqual([]);
    });

    // Correction du 30/11 (défaut P-1 de l'audit des gestes) : l'action refuse elle-même, en le disant, le bien qui n'est
    // pas de son espace. La base le refuse aussi (clé étrangère, tests/garde-fous-audit-gestes-base.test.ts) : sans cet
    // essai, retirer le contrôle de l'action passerait inaperçu, le refus de la base prenant le relais sous un message de panne.
    it("refuse le bien d'un autre espace en le disant, sans rien écrire ; la saisie est rendue", async () => {
      expect(await enregistrerInfosPratiques(org, chezLAutre.bien, {}, formulaire({ gardien: "Texte posé chez le voisin" })))
        .toEqual({ erreur: "Ce bien est introuvable dans cet espace. Rechargez la page.", valeurs: { gardien: "Texte posé chez le voisin" } });
      expect(await infos(chezLAutre.bien)).toEqual([]);
      expect(banc.revalidations).toEqual([]);
    });
  });
});
