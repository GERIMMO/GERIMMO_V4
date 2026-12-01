/**
 * AUDIT DES GESTES (30/11/2026) — LA FENÊTRE DU LOT et LE LOCATAIRE :
 *  - les volets que la fenêtre du lot va chercher à l'ouverture (documents, comptabilité, relances, historique),
 *    l'échéancier du locataire, et l'envoi du rapport de gestion au propriétaire depuis le lot ;
 *  - le relevé de compteur transmis par le locataire, photo comprise.
 *
 * Chaque essai appelle l'action serveur elle-même, avec un compte fictif connecté, sur la base locale, puis relit la
 * base. Banc : `audit-gestes-parc-banc.test.ts`. Deux services extérieurs sont simulés, comme dans
 * tests/rapports-mensuels.test.ts : le rendu PDF (Chromium) rend un PDF fictif, et l'envoi d'e-mail est remplacé par une
 * boîte en mémoire (AUCUN envoi réel). Tout le reste est réel : fonctions de la base, assemblage du document, dépôt du
 * PDF (stockage simulé par le banc), garde `verifierGerant`.
 * Les défauts constatés sont dans `audit-gestes-defauts-parc.test.ts`.
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, banc, creer, creerEspace, creerLocation, debuter, fermerBanc, fichier, formulaire, lire, octetsJpeg, oublierAppels, ouvrirBanc, seConnecter, urlBase, type Location } from "./audit-gestes-parc-banc.test";

type Courriel = { to: string; subject: string; piecesJointes?: { nom: string; contenuBase64: string }[]; cleIdempotence?: string };
const boite = vi.hoisted(() => ({ messages: [] as Courriel[], refuser: false }));
const PDF_FICTIF = "%PDF-1.7\nCompte rendu fictif de l'audit des gestes\n%%EOF";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));
vi.mock("@/lib/email", () => ({
  envoyerEmail: async (message: Courriel) => {
    if (boite.refuser) return { erreur: "Service d'envoi fictif indisponible." };
    boite.messages.push(message);
    return { id: `courriel-fictif-${boite.messages.length}` };
  },
}));
vi.mock("@/lib/documents/rendu", () => ({ rendrePdf: async () => new TextEncoder().encode(PDF_FICTIF) }));

import { transmettreReleve } from "@/app/actions/consommations";
import { chargerComptabiliteDuLot, chargerDocumentsDuLot, chargerEcheancierLocataire, chargerHistoriqueDuLot, chargerRelancesDuLot, envoyerRapportDuLot } from "@/app/actions/fiche-lot";

describe.skipIf(!urlBase)("gestes de la fenêtre du lot joués pour de vrai (actions serveur sur la base locale)", () => {
  let agence: { org: string; gerant: string }, location: Location, mandat: string, mandant: string, voisine: { org: string; gerant: string };

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    boite.messages = [];
    boite.refuser = false;
    agence = await creerEspace("admin_agence", "Agence fictive de la fenêtre du lot");
    voisine = await creerEspace("admin_agence", "Agence fictive voisine");
    // Les coordonnées de l'agence : l'en-tête du compte rendu les exige (voir l'essai « coordonnées incomplètes »).
    await lire("update public.organizations set address_line1='5 place Fictive', postal_code='49000', city='Angers', email_contact='agence@exemple.invalid', telephone='0241000000' where id=$1 returning id", [agence.org]);
    location = await creerLocation(agence.org);
    // Le lot est détenu par le mandant et confié à un mandat actif (mêmes lignes que tests/fenetre-lot.test.ts).
    mandant = await creer("insert into public.persons(organization_id,nom,prenom,email) values($1,'Bailleur','Claire','claire.bailleur@exemple.invalid') returning id", [agence.org]);
    await lire("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,current_date-400) returning id", [agence.org, location.lot, mandant]);
    mandat = await creer("insert into public.mandats(organization_id,person_id,etat,date_debut,date_rapport) values($1,$2,'brouillon',current_date-90,10) returning id", [agence.org, mandant]);
    await lire("insert into public.mandat_lignes(organization_id,mandat_id,lot_id,taux_honoraires,date_debut) values($1,$2,$3,7,current_date-90) returning id", [agence.org, mandat, location.lot]);
    await lire("update public.mandats set etat='actif' where id=$1 returning id", [mandat]);
    // Un terme échu impayé (mois précédent) et une dépense de travaux sur le lot, imputée au mois précédent.
    await lire(
      "insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) values($1,$2,date_trunc('month',current_date-interval '1 month')::date,date_trunc('month',current_date-interval '1 month')::date+4,700,50,750) returning id",
      [agence.org, location.bail]
    );
    await lire(
      "insert into public.ecritures(organization_id,lot_id,categorie,sens,montant,date_piece,date_imputation,libelle) values($1,$2,'travaux','depense',120,date_trunc('month',current_date-interval '1 month')::date+9,date_trunc('month',current_date-interval '1 month')::date+9,'Robinetterie') returning id",
      [agence.org, location.lot]
    );
    seConnecter(agence.gerant);
  });
  afterEach(annuler);

  describe("chargerComptabiliteDuLot / chargerDocumentsDuLot / chargerRelancesDuLot / chargerHistoriqueDuLot — les volets de la fenêtre", () => {
    it("comptabilité : les écritures du lot, le rapport du mandat et les termes du bail arrivent ensemble", async () => {
      const { donnees, erreur } = await chargerComptabiliteDuLot(location.lot, location.bail);
      expect(erreur).toBeUndefined();
      expect(donnees?.ecritures).toMatchObject([{ libelle: "Robinetterie", categorie: "travaux", montant_signe: -120, systeme: false, contre_passee: false }]);
      expect(donnees?.rapport).toMatchObject({ mandat_id: mandat, mandant: "Claire Bailleur", mandant_email: "claire.bailleur@exemple.invalid", lots_du_mandat: 1, rapport_id: null });
      expect(donnees?.termes).toMatchObject([{ montant_du: 750, montant_couvert: 0 }]);
      // Sans bail (lot libre) : pas de terme, le reste est rendu.
      const sansBail = await chargerComptabiliteDuLot(location.lot, null);
      expect(sansBail.donnees?.termes).toEqual([]);
      expect(sansBail.donnees?.ecritures).toHaveLength(1);
    });

    it("documents : la pièce rattachée au lot remonte avec son rattachement ; relances : les niveaux du produit ; historique : les faits du lot", async () => {
      const piece = await creer("insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte) values($1,'diagnostic','DPE fictif',$1::uuid::text||'/dpe-fictif.pdf','application/pdf',1234,repeat('d',64)) returning id", [agence.org]);
      await lire("insert into public.document_liens(document_id,organization_id,entite,entite_id) values($1,$2,'lot',$3) returning document_id", [piece, agence.org, location.lot]);
      const documents = await chargerDocumentsDuLot(location.lot);
      expect(documents.erreur).toBeUndefined();
      expect(documents.donnees).toMatchObject([{ document_id: piece, titre: "DPE fictif", type: "diagnostic", taille_octets: 1234 }]);

      const relances = await chargerRelancesDuLot(location.lot);
      expect(relances.erreur).toBeUndefined();
      expect(relances.donnees?.length).toBeGreaterThanOrEqual(3);
      expect(relances.donnees?.every((r) => r.envoye_le === null)).toBe(true);

      const historique = await chargerHistoriqueDuLot(location.lot);
      expect(historique.erreur).toBeUndefined();
      expect(historique.donnees?.length).toBeGreaterThan(0);
      expect(historique.donnees?.some((e) => e.montant === 750)).toBe(true);
    });

    it("le gérant d'une autre agence, le locataire d'un autre logement et le visiteur ne lisent rien de ce lot", async () => {
      const autreLocation = await creerLocation(agence.org);
      for (const compte of [voisine.gerant, autreLocation.compteLocataire, null]) {
        seConnecter(compte);
        const [compta, documents, relances, historique] = [await chargerComptabiliteDuLot(location.lot, location.bail), await chargerDocumentsDuLot(location.lot), await chargerRelancesDuLot(location.lot), await chargerHistoriqueDuLot(location.lot)];
        expect(compta.donnees?.ecritures ?? []).toEqual([]);
        expect(compta.donnees?.rapport ?? null).toBeNull();
        expect(compta.donnees?.termes ?? []).toEqual([]);
        expect(documents.donnees ?? []).toEqual([]);
        expect(relances.donnees ?? []).toEqual([]);
        expect(historique.donnees ?? []).toEqual([]);
      }
      // Le locataire du lot, lui, ne lit ni la comptabilité de l'agence ni le rapport du propriétaire.
      seConnecter(location.compteLocataire);
      const compta = await chargerComptabiliteDuLot(location.lot, null);
      expect(compta.donnees?.ecritures ?? []).toEqual([]);
      expect(compta.donnees?.rapport ?? null).toBeNull();
    });
  });

  describe("chargerEcheancierLocataire — le volet « Mes loyers » du locataire", () => {
    it("le locataire lit son échéancier, au centime ; ni le gérant, ni un autre locataire, ni une autre agence n'en lisent un", async () => {
      seConnecter(location.compteLocataire);
      const mien = await chargerEcheancierLocataire(agence.org);
      expect(mien.erreur).toBeUndefined();
      expect(mien.donnees).toMatchObject([{ montant_du: 750, montant_couvert: 0, quittance_id: null }]);
      expect((await chargerEcheancierLocataire(voisine.org)).donnees ?? []).toEqual([]);
      const sansTerme = await creerLocation(agence.org);
      for (const compte of [agence.gerant, sansTerme.compteLocataire, voisine.gerant]) {
        seConnecter(compte);
        expect((await chargerEcheancierLocataire(agence.org)).donnees ?? []).toEqual([]);
      }
      seConnecter(null);
      expect((await chargerEcheancierLocataire(agence.org)).donnees ?? []).toEqual([]);
    });
  });

  describe("envoyerRapportDuLot — « Envoyer le rapport » au propriétaire, depuis le lot", () => {
    const cloturerLeMoisPrecedent = () => lire("insert into public.clotures_comptables(organization_id,mois) values($1,date_trunc('month',current_date-interval '1 month')::date) returning id", [agence.org]);
    const rapports = () => lire("select id, statut::text, net, commentaire, envoye_le is not null as fige from public.rapports_gestion where mandat_id=$1", [mandat]);
    const archives = () => lire("select id, titre, mime_type, storage_path from public.documents where organization_id=$1 and type='rapport_gestion'", [agence.org]);

    it("génère le rapport du mois clos, le fige, archive son PDF, le rattache au mandat et au propriétaire, et l'adresse au propriétaire", async () => {
      await cloturerLeMoisPrecedent();
      const rendu = await envoyerRapportDuLot(location.lot, {}, formulaire({ commentaire: "  Travaux de robinetterie ce mois-ci.  " }));
      expect(rendu.erreur).toBeUndefined();
      expect(rendu.succes).toMatch(/^Compte rendu complet joint à l’e-mail, accepté par le service d’envoi\./);

      const [rapport] = await rapports();
      expect(rapport).toMatchObject({ statut: "envoye", net: -120, commentaire: "Travaux de robinetterie ce mois-ci.", fige: true });
      const [archive] = await archives();
      expect(archive).toMatchObject({ id: rendu.documentId, titre: `Compte rendu mensuel · ${rapport.id}`, mime_type: "application/pdf" });
      expect(new TextDecoder().decode(banc.fichiers.get(`documents/${archive.storage_path}`))).toBe(PDF_FICTIF);
      expect((await lire("select entite::text, entite_id from public.document_liens where document_id=$1 and entite in ('mandat','personne') order by 1", [archive.id])))
        .toEqual([{ entite: "mandat", entite_id: mandat }, { entite: "personne", entite_id: mandant }]);
      // Le versement au propriétaire devient une alerte à échéance.
      expect(await lire("select details->>'rapport_id' as rapport from public.alerts where organization_id=$1 and type='versement_proprietaire'", [agence.org])).toEqual([{ rapport: rapport.id }]);
      // Un seul message, pour le propriétaire du mandat, PDF joint : rien n'est réellement parti (boîte en mémoire).
      expect(boite.messages).toHaveLength(1);
      expect(boite.messages[0]).toMatchObject({ to: "claire.bailleur@exemple.invalid" });
      expect(Buffer.from(boite.messages[0].piecesJointes![0].contenuBase64, "base64").toString()).toBe(PDF_FICTIF);
      expect(banc.revalidations).toEqual(expect.arrayContaining([`/agence/${agence.org}/comptabilite`, `/agence/${agence.org}/mandats`, `/agence/${agence.org}/documents`]));
    });

    it("double envoi : un seul rapport, une seule archive, une seule alerte de versement ; le même PDF est réadressé avec la même clé", async () => {
      await cloturerLeMoisPrecedent();
      const premier = await envoyerRapportDuLot(location.lot, {}, formulaire());
      const second = await envoyerRapportDuLot(location.lot, {}, formulaire());
      expect(second.succes).toBeDefined();
      expect(second.documentId).toBe(premier.documentId);
      expect(await rapports()).toHaveLength(1);
      expect(await archives()).toHaveLength(1);
      expect(await lire("select 1 from public.alerts where organization_id=$1 and type='versement_proprietaire'", [agence.org])).toHaveLength(1);
      expect(boite.messages).toHaveLength(2);
      expect(boite.messages[0].cleIdempotence).toBeTruthy();
      expect(boite.messages[1].cleIdempotence).toBe(boite.messages[0].cleIdempotence);
    });

    it("e-mail non confirmé par le service : le rapport reste figé et archivé, l'action le dit et l'envoi se reprend sans rien refaire", async () => {
      await cloturerLeMoisPrecedent();
      boite.refuser = true;
      const echec = await envoyerRapportDuLot(location.lot, {}, formulaire());
      expect(echec.succes).toBeUndefined();
      expect(echec.erreur).toMatch(/^Rapport validé et PDF conservé\. L’e-mail n’a pas été confirmé/);
      expect(await rapports()).toMatchObject([{ statut: "envoye" }]);
      boite.refuser = false;
      const reprise = await envoyerRapportDuLot(location.lot, {}, formulaire());
      expect(reprise.succes).toBeDefined();
      expect(reprise.documentId).toBe(echec.documentId);
      expect(await archives()).toHaveLength(1);
      expect(boite.messages).toHaveLength(1);
    });

    it("coordonnées de l'agence incomplètes : le rapport est figé mais rien ne part, le message dit quoi compléter ; la reprise aboutit", async () => {
      await cloturerLeMoisPrecedent();
      await lire("update public.organizations set address_line1=null, postal_code=null, city=null, email_contact=null where id=$1 returning id", [agence.org]);
      const incomplet = await envoyerRapportDuLot(location.lot, {}, formulaire());
      expect(incomplet.succes).toBeUndefined();
      expect(incomplet.erreur).toMatch(/^Rapport validé, PDF non préparé : .*Complétez le dossier puis réessayez\.$/);
      // Constat : le rapport est déjà figé (et l'alerte de versement posée) alors que le propriétaire n'a rien reçu.
      expect(await rapports()).toMatchObject([{ statut: "envoye", fige: true }]);
      expect(await archives()).toEqual([]);
      expect(boite.messages).toEqual([]);
      await lire("update public.organizations set address_line1='5 place Fictive', postal_code='49000', city='Angers', email_contact='agence@exemple.invalid' where id=$1 returning id", [agence.org]);
      expect((await envoyerRapportDuLot(location.lot, {}, formulaire())).succes).toBeDefined();
      expect(await rapports()).toHaveLength(1);
      expect(await archives()).toHaveLength(1);
      expect(boite.messages).toHaveLength(1);
    });

    it("refuse tant que le mois n'est pas clôturé, sans adresse du propriétaire, et sur un lot hors mandat : aucun envoi", async () => {
      expect(await envoyerRapportDuLot(location.lot, {}, formulaire())).toEqual({ erreur: "Mois non clôturé : clôturez la comptabilité avant de générer le rapport" });
      expect(await rapports()).toEqual([]);
      await cloturerLeMoisPrecedent();
      await lire("update public.persons set email=null where id=$1 returning id", [mandant]);
      expect((await envoyerRapportDuLot(location.lot, {}, formulaire())).erreur).toBe("Renseignez une adresse e-mail valide sur la fiche du propriétaire avant l’envoi.");
      expect(await rapports()).toMatchObject([{ statut: "a_valider", fige: false }]);
      const horsMandat = await creerLocation(agence.org);
      expect((await envoyerRapportDuLot(horsMandat.lot, {}, formulaire())).erreur).toMatch(/^Ce lot n’est couvert par aucun mandat actif/);
      expect(boite.messages).toEqual([]);
      expect(await archives()).toEqual([]);
    });

    it("refuse le gérant d'une autre agence, le locataire et le visiteur : ni rapport, ni archive, ni envoi", async () => {
      await cloturerLeMoisPrecedent();
      for (const compte of [voisine.gerant, location.compteLocataire, null]) {
        seConnecter(compte);
        const rendu = await envoyerRapportDuLot(location.lot, {}, formulaire());
        expect(rendu.succes).toBeUndefined();
        expect(rendu.erreur).toBeTruthy();
      }
      expect(await rapports()).toEqual([]);
      expect(await archives()).toEqual([]);
      expect(boite.messages).toEqual([]);
    });
  });
});

describe.skipIf(!urlBase)("relevé de compteur transmis par le locataire, joué pour de vrai (action serveur sur la base locale)", () => {
  let org: string, gerant: string, location: Location, compteur: string, demande: string;
  const releves = () => lire("select to_char(date_releve,'YYYY-MM-DD') date_releve, index_releve, photo_document_id from public.releves_consommation where compteur_id=$1", [compteur]);
  const statut = async (id = demande) => (await lire<{ statut: string }>("select statut from public.demandes_releves where id=$1", [id]))[0].statut;
  const hier = async () => (await lire<{ j: string }>("select to_char((now() at time zone 'Europe/Paris')::date - 1, 'YYYY-MM-DD') j"))[0].j;
  const demain = async () => (await lire<{ j: string }>("select to_char((now() at time zone 'Europe/Paris')::date + 1, 'YYYY-MM-DD') j"))[0].j;

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    ({ org, gerant } = await creerEspace("proprietaire_direct", "Espace fictif des relevés"));
    location = await creerLocation(org);
    compteur = await creer(
      "insert into public.compteurs_consommation(organization_id,bien_id,lot_id,type,unite,libelle,index_initial,date_index_initial,prochaine_demande,bail_referent,personne_referente) values($1,$2,$3,'eau_froide','m3','Eau froide',100,current_date-60,current_date-1,$4,$5) returning id",
      [org, location.bien, location.lot, location.bail, location.locataire]
    );
    demande = await creer("insert into public.demandes_releves(organization_id,compteur_id,bail_id,personne_id,echeance) values($1,$2,$3,$4,current_date-1) returning id", [org, compteur, location.bail, location.locataire]);
    seConnecter(location.compteLocataire);
  });
  afterEach(annuler);

  describe("transmettreReleve — « Transmettre le relevé »", () => {
    it("transmet l'index (virgule française comprise) : relevé relu en base, demande « reçue », message au nom du bailleur", async () => {
      const date = await hier();
      expect(await transmettreReleve(org, demande, {}, formulaire({ index: " 112,125 ", date }))).toEqual({ succes: "Relevé transmis à votre bailleur." });
      expect(await releves()).toEqual([{ date_releve: date, index_releve: 112.125, photo_document_id: null }]);
      expect(await statut()).toBe("recu");
      expect(banc.revalidations).toEqual(expect.arrayContaining([`/locataire/${org}`, `/espace/${org}`]));
    });

    it("avec une photo du compteur : le fichier monte au stockage sous l'identité du locataire, la pièce est rattachée au relevé", async () => {
      const date = await hier();
      const jpeg = octetsJpeg(7);
      expect(await transmettreReleve(org, demande, {}, formulaire({ index: "118", date, photo: fichier(jpeg, "compteur.jpg", "image/jpeg") }))).toEqual({ succes: "Relevé transmis à votre bailleur." });
      const [releve] = await releves();
      expect(releve).toMatchObject({ index_releve: 118 });
      const [piece] = await lire("select type::text, titre, mime_type, taille_octets::int taille, storage_path, deposited_by from public.documents where id=$1", [releve.photo_document_id]);
      expect(piece).toMatchObject({ type: "autre", titre: "Photo de relevé de compteur", mime_type: "image/jpeg", taille: jpeg.length, deposited_by: location.compteLocataire });
      expect(String(piece.storage_path)).toMatch(new RegExp(`^${org}/releves/[0-9a-f-]{36}\\.jpg$`));
      expect(banc.fichiers.get(`documents/${piece.storage_path}`)).toEqual(jpeg);
    });

    it("double envoi du même relevé : un seul relevé ; un index différent après coup est refusé en clair", async () => {
      const date = await hier();
      await transmettreReleve(org, demande, {}, formulaire({ index: "112", date }));
      expect(await transmettreReleve(org, demande, {}, formulaire({ index: "112", date }))).toEqual({ succes: "Relevé transmis à votre bailleur." });
      expect((await transmettreReleve(org, demande, {}, formulaire({ index: "113", date }))).erreur).toBe("Un relevé est déjà enregistré. Contactez le propriétaire pour corriger une erreur.");
      expect(await releves()).toMatchObject([{ index_releve: 112 }]);
    });

    it("refuse un index illisible, inférieur au précédent, une date future ou impossible ; rien n'est enregistré", async () => {
      const date = await hier();
      oublierAppels();
      expect((await transmettreReleve(org, demande, {}, formulaire({ index: "cent douze", date }))).erreur).toBe("Saisissez un index positif avec trois décimales au maximum.");
      expect((await transmettreReleve(org, demande, {}, formulaire({ index: "112,1234", date }))).erreur).toBe("Saisissez un index positif avec trois décimales au maximum.");
      expect((await transmettreReleve(org, demande, {}, formulaire({ index: "112", date: "2026-02-30" }))).erreur).toBe("Vérifiez les dates indiquées.");
      expect((await transmettreReleve(org, demande, {}, formulaire({ index: "112", date: await demain() }))).erreur).toBe("Un relevé ne peut pas être daté dans le futur.");
      expect(banc.appels.filter((a) => a.includes("releve"))).toEqual([]);
      expect((await transmettreReleve(org, demande, {}, formulaire({ index: "99", date }))).erreur).toBe("Index inférieur au précédent : vérifiez le compteur ou signalez son remplacement");
      expect((await transmettreReleve(org, demande, {}, formulaire({ index: "112", date, photo: fichier(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), "compteur.jpg", "image/jpeg") }))).erreur).toBe("Choisissez une photo JPEG ou PNG.");
      expect(await releves()).toEqual([]);
      expect(await statut()).toBe("attendue");
    });

    it("refuse un autre locataire de l'espace, le gestionnaire, un identifiant forgé et le visiteur", async () => {
      const date = await hier();
      const voisin = await creerLocation(org);
      seConnecter(voisin.compteLocataire);
      const intrus = await transmettreReleve(org, demande, {}, formulaire({ index: "112", date }));
      expect(intrus.succes).toBeUndefined();
      expect(intrus.erreur).toBeTruthy();
      for (const compte of [gerant, await ajouterMembre(org, "agent"), null]) {
        seConnecter(compte);
        expect(await transmettreReleve(org, demande, {}, formulaire({ index: "112", date }))).toEqual({ erreur: "Accès refusé." });
      }
      seConnecter(location.compteLocataire);
      expect(await transmettreReleve(org, "pas-un-identifiant", {}, formulaire({ index: "112", date }))).toEqual({ erreur: "Accès refusé." });
      expect(await releves()).toEqual([]);
      expect(await statut()).toBe("attendue");
    });
  });
});
