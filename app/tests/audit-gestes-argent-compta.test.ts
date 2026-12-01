/**
 * Audit des gestes d'argent du propriétaire-bailleur (30/11/2026) : la comptabilité.
 *
 *  - `passerContreEcriture` (Comptabilité, livre : « Annuler l'écriture », motif, « Confirmer ») ;
 *  - `cloturerMois` (Comptabilité, vue « Clôture » : « Clôturer le mois ») ;
 *  - `genererRapport` (Comptabilité, mandats : « Générer le rapport ») ;
 *  - `envoyerRapport` (même écran : « Valider & envoyer le PDF », puis « Renvoyer le compte rendu »).
 *
 * Les actions sont jouées pour de vrai sur la base locale (voir tests/audit-gestes-argent-banc.test.ts). Deux services
 * extérieurs sont remplacés, et eux seuls : l'envoi d'e-mail (`@/lib/email`, aucun envoi réel) et le moteur d'impression
 * (`rendrePdf`, qui rend ici un PDF minimal portant l'empreinte du HTML assemblé : le contenu assemblé est vérifié, pas
 * sa mise en page). Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { URL_BASE, formulaire, ouvrirBanc, type BailFictif, type Espace } from "./audit-gestes-argent-banc.test";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidations: [] as string[], courriels: [] as Record<string, unknown>[], reponseCourriel: { id: "courriel-fictif" } as Record<string, unknown>, html: [] as string[] }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => etat.client }));
vi.mock("next/cache", () => ({ revalidatePath: (chemin: string) => { etat.revalidations.push(chemin); } }));
vi.mock("@/lib/email", () => ({ envoyerEmail: async (courriel: Record<string, unknown>) => { etat.courriels.push(courriel); return etat.reponseCourriel; } }));
vi.mock("@/lib/documents/rendu", async () => {
  const { refusDocumentIncomplet } = await import("@/lib/documents/completude");
  return {
    rendrePdf: async (doc: { html: string }) => {
      const refus = refusDocumentIncomplet(doc as never);
      if (refus) throw new Error(`Rendu PDF refusé : ${refus.manquants.join(" · ")}`);
      etat.html.push(doc.html);
      return new TextEncoder().encode(`%PDF-1.7\n${createHash("sha256").update(doc.html).digest("hex")}\n%%EOF\n`);
    },
  };
});

import { ajouterEcriture, cloturerMois, envoyerRapport, genererRapport, passerContreEcriture } from "@/app/actions/compta";
import { encaisserDepot } from "@/app/actions/depot";

describe.skipIf(!URL_BASE)("Gestes d'argent — comptabilité", () => {
  const banc = ouvrirBanc(etat);
  let espace: Espace;
  let b: BailFictif;
  beforeEach(() => { etat.courriels = []; etat.html = []; etat.reponseCourriel = { id: "courriel-fictif" }; });

  async function bailleur() {
    espace = await banc.creerEspace();
    b = await banc.creerBail(espace.org);
    await banc.agir(espace.compte);
  }
  /** Une dépense saisie à la main au livre (geste réel « Ajouter une écriture »), rattachée au logement. */
  async function depenseManuelle(montant = "120,50", imputation = "2026-11-10") {
    const retour = await ajouterEcriture(espace.org, {}, formulaire({ categorie: "Travaux", sens: "depense", montant, date_piece: imputation, date_imputation: imputation, libelle: "Plombier", lot_id: b.lot, cle_envoi: crypto.randomUUID() }));
    expect(retour).toEqual({ succes: "Écriture enregistrée." });
    etat.revalidations = [];
    return (await banc.sql<{ id: string }>("select id from public.ecritures where organization_id=$1 and libelle='Plombier' and contre_ecriture_de is null order by created_at desc limit 1", [espace.org]))[0].id;
  }
  const livre = () => banc.sql<{ sens: string; montant: number; origine: string | null; motif: string | null; libelle: string | null }>(
    "select sens, montant::float8 as montant, contre_ecriture_de::text as origine, motif, libelle from public.ecritures where organization_id=$1 order by created_at, contre_ecriture_de nulls first", [espace.org]);

  describe("passerContreEcriture — annuler une écriture du livre", () => {
    it("avec un motif : une écriture de sens opposé, du même montant, liée à l'origine ; le geste est tracé", async () => {
      await bailleur();
      const id = await depenseManuelle();

      const retour = await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "  Facture saisie deux fois " }));

      expect(retour).toEqual({ succes: "Contre-écriture passée." });
      expect(await livre()).toEqual([
        { sens: "depense", montant: 120.5, origine: null, motif: null, libelle: "Plombier" },
        { sens: "recette", montant: 120.5, origine: id, motif: "Facture saisie deux fois", libelle: "Contre-écriture : Facture saisie deux fois" },
      ]);
      const traces = await banc.sql<{ compte: string; annulee: string }>("select account_id::text as compte, details->>'ecriture_annulee' as annulee from public.audit_log where organization_id=$1 and action='contre_ecriture'", [espace.org]);
      expect(traces).toEqual([{ compte: espace.compte.id, annulee: id }]);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/comptabilite`, `/agence/${espace.org}/loyers`, `/agence/${espace.org}/comptabilite/fiscal`]);
    });

    it("sans motif : refusé, la saisie est rendue au formulaire, rien n'est écrit", async () => {
      await bailleur();
      const id = await depenseManuelle();
      expect(await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "   " }))).toEqual({ erreur: "Motif de contre-écriture obligatoire", valeurs: { motif: "   " } });
      expect(await livre()).toHaveLength(1);
    });

    it("double envoi : la seconde annulation n'écrit rien de plus", async () => {
      await bailleur();
      const id = await depenseManuelle();
      await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "Doublon" }));
      const second = await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "Doublon" }));
      // Le refus vient de l'index unique de la base ; son message est examiné dans tests/audit-gestes-defauts-argent.test.ts.
      expect(second.succes).toBeUndefined();
      expect(second.erreur).toBeTruthy();
      expect(await livre()).toHaveLength(2);
    });

    it("une annulation ne s'annule pas à son tour, une écriture née d'un geste de gestion non plus", async () => {
      await bailleur();
      const id = await depenseManuelle();
      await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "Erreur" }));
      const [{ id: annulation }] = await banc.sql<{ id: string }>("select id from public.ecritures where contre_ecriture_de=$1", [id]);
      expect((await passerContreEcriture(espace.org, annulation, {}, formulaire({ motif: "Finalement non" }))).erreur)
        .toBe("Cette ligne est déjà une annulation : elle ne s'annule pas à son tour. Ressaisissez l'écriture juste");
      // L'écriture du dépôt de garantie vient d'un encaissement : elle se retire depuis le bail.
      expect(await encaisserDepot(espace.org, b.bail, {}, formulaire({ montant: "780", date: "2026-01-05", moyen: "virement", cle_envoi: crypto.randomUUID() }))).toEqual({ succes: "Encaissement enregistré." });
      const [{ id: depot }] = await banc.sql<{ id: string }>("select id from public.ecritures where bail_id=$1 and categorie='depot_garantie'", [b.bail]);
      expect((await passerContreEcriture(espace.org, depot, {}, formulaire({ motif: "Essai" }))).erreur)
        .toBe("Cette écriture vient de l'encaissement du dépôt de garantie : retirez-le depuis le bail, qui annule l'écriture et le dépôt ensemble");
      expect(await livre()).toHaveLength(3);
    });

    it("mauvais rôle, visiteur, autre espace : refusé, le livre ne bouge pas", async () => {
      await bailleur();
      const id = await depenseManuelle();
      const voisin = await banc.creerEspace();
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "Essai" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "Essai" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "Essai" }))).toEqual({ erreur: "Accès refusé." });
      expect(await passerContreEcriture(voisin.org, id, {}, formulaire({ motif: "Essai" }))).toMatchObject({ erreur: "Accès refusé" });
      expect(await livre()).toHaveLength(1);
    });
  });

  describe("cloturerMois — clôturer un mois terminé", () => {
    const clotures = () => banc.sql<{ mois: string }>("select mois::text as mois from public.clotures_comptables where organization_id=$1 order by mois", [espace.org]);

    it("mois révolu : la clôture est enregistrée, et le mois refuse ensuite toute nouvelle écriture", async () => {
      await bailleur();
      const retour = await cloturerMois(espace.org, {}, formulaire({ mois: "2026-10" }));
      expect(retour).toEqual({ succes: "Mois clôturé." });
      expect(await clotures()).toEqual([{ mois: "2026-10-01" }]);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/comptabilite`, `/agence/${espace.org}/loyers`]);
      // Effet réel de la clôture : une écriture imputée sur octobre est refusée par la base.
      const tardive = await ajouterEcriture(espace.org, {}, formulaire({ categorie: "Travaux", sens: "depense", montant: "50", date_piece: "2026-10-12", date_imputation: "2026-10-12", lot_id: b.lot, cle_envoi: crypto.randomUUID() }));
      expect(tardive.succes).toBeUndefined();
      expect(tardive.erreur).toMatch(/clôturé/i);
      expect(await livre()).toEqual([]);
    });

    it("double envoi : une seule clôture, le second envoi répond de même", async () => {
      await bailleur();
      await cloturerMois(espace.org, {}, formulaire({ mois: "2026-10" }));
      expect(await cloturerMois(espace.org, {}, formulaire({ mois: "2026-10" }))).toEqual({ succes: "Mois clôturé." });
      expect(await clotures()).toHaveLength(1);
    });

    it("mois absent, mois en cours ou à venir : refusé avec une explication, rien n'est clôturé", async () => {
      await bailleur();
      expect(await cloturerMois(espace.org, {}, formulaire({ mois: " " }))).toEqual({ erreur: "Mois obligatoire.", valeurs: { mois: " " } });
      const [{ courant, prochain }] = await banc.sql<{ courant: string; prochain: string }>(
        "select to_char(public.aujourdhui_paris(),'YYYY-MM') as courant, to_char(public.aujourdhui_paris() + interval '1 month','YYYY-MM') as prochain");
      for (const mois of [courant, prochain]) {
        const refus = await cloturerMois(espace.org, {}, formulaire({ mois }));
        expect(refus.succes, mois).toBeUndefined();
        expect(refus.erreur, mois).toMatch(/^Mois non révolu : la clôture fige un mois terminé\./);
        expect(refus.valeurs).toEqual({ mois });
      }
      expect(await clotures()).toEqual([]);
    });

    it("réservé au responsable : un agent d'agence, un locataire, un visiteur et un voisin sont refusés", async () => {
      const agence = await banc.creerEspace("agence");
      espace = agence;
      await banc.agir(await banc.ajouterMembre(agence.org, "agent"));
      expect(await cloturerMois(agence.org, {}, formulaire({ mois: "2026-10" }))).toEqual({ erreur: "Seul l'admin d'agence peut clôturer", valeurs: { mois: "2026-10" } });
      await banc.agir(await banc.ajouterMembre(agence.org, "locataire"));
      expect(await cloturerMois(agence.org, {}, formulaire({ mois: "2026-10" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await cloturerMois(agence.org, {}, formulaire({ mois: "2026-10" }))).toEqual({ erreur: "Accès refusé." });
      const voisin = await banc.creerEspace();
      await banc.agir(voisin.compte);
      expect(await cloturerMois(agence.org, {}, formulaire({ mois: "2026-10" }))).toEqual({ erreur: "Accès refusé." });
      expect(await clotures()).toEqual([]);
      // Le responsable de l'agence, lui, clôture.
      await banc.agir(agence.compte);
      expect(await cloturerMois(agence.org, {}, formulaire({ mois: "2026-10" }))).toEqual({ succes: "Mois clôturé." });
      expect(await clotures()).toEqual([{ mois: "2026-10-01" }]);
    });
  });

  describe("genererRapport et envoyerRapport — le compte rendu mensuel d'un mandat (agence)", () => {
    let mandat: string;
    let mandant: string;

    /** Une agence, un propriétaire mandant, un mandat actif sur un logement, et une dépense de 120,50 € en octobre. */
    async function agenceAvecMandat(emailMandant: string | null = "mandant@example.com") {
      espace = await banc.creerEspace("agence");
      await banc.sql("update public.organizations set address_line1='10 rue de l’Agence', postal_code='75001', city='Paris' where id=$1", [espace.org]);
      b = await banc.creerBail(espace.org);
      mandant = (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,prenom,email,address_line1,postal_code,city,qualite) values($1,'MANDANT','Fictif',$2,'20 rue du Mandant','69003','Lyon','Personne physique') returning id", [espace.org, emailMandant]))[0].id;
      mandat = (await banc.sql<{ id: string }>("insert into public.mandats(organization_id,person_id,etat,date_debut) values($1,$2,'actif','2026-01-01') returning id", [espace.org, mandant]))[0].id;
      await banc.sql("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2026-01-01')", [espace.org, b.lot, mandant]);
      await banc.sql("insert into public.mandat_lignes(organization_id,mandat_id,lot_id,date_debut) values($1,$2,$3,'2026-01-01')", [espace.org, mandat, b.lot]);
      await banc.agir(espace.compte);
      await depenseManuelle("120,50", "2026-10-12");
    }
    const rapports = () => banc.sql<{ id: string; statut: string; net: number; commentaire: string | null; mois: string }>(
      "select id, statut, net::float8 as net, commentaire, mois::text as mois from public.rapports_gestion where mandat_id=$1", [mandat]);
    async function rapportAValider() {
      expect(await cloturerMois(espace.org, {}, formulaire({ mois: "2026-10" }))).toEqual({ succes: "Mois clôturé." });
      expect(await genererRapport(espace.org, mandat, {}, formulaire({ mois: "2026-10" }))).toEqual({ succes: "Rapport généré (à valider)." });
      etat.revalidations = [];
      return (await rapports())[0].id;
    }

    it("genererRapport : mois non clôturé refusé ; après clôture le rapport est créé avec le net du mois ; un second envoi ne le double pas", async () => {
      await agenceAvecMandat();
      expect(await genererRapport(espace.org, mandat, {}, formulaire({ mois: "" }))).toEqual({ erreur: "Choisissez le mois.", valeurs: { mois: "" } });
      expect(await genererRapport(espace.org, mandat, {}, formulaire({ mois: "2026-10" }))).toEqual({ erreur: "Mois non clôturé : clôturez la comptabilité avant de générer le rapport", valeurs: { mois: "2026-10" } });
      expect(await rapports()).toEqual([]);

      const id = await rapportAValider();
      expect(await rapports()).toEqual([{ id, statut: "a_valider", net: -120.5, commentaire: null, mois: "2026-10-01" }]);
      expect(await genererRapport(espace.org, mandat, {}, formulaire({ mois: "2026-10" }))).toEqual({ succes: "Rapport généré (à valider)." });
      expect(await rapports()).toHaveLength(1);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/comptabilite`, `/agence/${espace.org}/loyers`, `/agence/${espace.org}/mandats`]);
    });

    it("genererRapport : mauvais rôle, visiteur et autre agence refusés", async () => {
      await agenceAvecMandat();
      expect(await cloturerMois(espace.org, {}, formulaire({ mois: "2026-10" }))).toEqual({ succes: "Mois clôturé." });
      const voisine = await banc.creerEspace("agence");
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await genererRapport(espace.org, mandat, {}, formulaire({ mois: "2026-10" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await genererRapport(espace.org, mandat, {}, formulaire({ mois: "2026-10" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisine.compte);
      expect(await genererRapport(voisine.org, mandat, {}, formulaire({ mois: "2026-10" }))).toMatchObject({ erreur: "Accès refusé" });
      expect(await rapports()).toEqual([]);
    });

    it("envoyerRapport : le rapport est figé, le PDF archivé et rattaché, l'e-mail part une fois avec le PDF, l'alerte de versement s'ouvre", async () => {
      await agenceAvecMandat();
      const id = await rapportAValider();

      const retour = await envoyerRapport(espace.org, id, {}, formulaire({ commentaire: "Rien à signaler" }));

      expect(retour.erreur).toBeUndefined();
      expect(retour.succes).toBe("Compte rendu complet joint à l’e-mail, accepté par le service d’envoi. La réception n’est pas encore confirmée.");
      expect(await rapports()).toEqual([{ id, statut: "envoye", net: -120.5, commentaire: "Rien à signaler", mois: "2026-10-01" }]);
      const documents = await banc.sql<{ id: string; storage_path: string; type: string; liens: string[] }>(
        "select d.id, d.storage_path, d.type, (select array_agg(l.entite || chr(58) || l.entite_id order by l.entite::text) from public.document_liens l where l.document_id=d.id) as liens from public.documents d where d.organization_id=$1 and d.type='rapport_gestion'", [espace.org]);
      expect(documents).toHaveLength(1);
      expect(retour.documentId).toBe(documents[0].id);
      expect(documents[0].liens).toEqual([`mandat:${mandat}`, `organisation:${espace.org}`, `personne:${mandant}`]);
      expect(banc.stockage.has(`documents/${documents[0].storage_path}`)).toBe(true);
      // Le contenu assemblé parle bien de ce mandant et de ce mois.
      expect(etat.html).toHaveLength(1);
      expect(etat.html[0]).toContain("MANDANT");
      expect(etat.html[0]).toMatch(/octobre 2026/i);
      expect(etat.html[0]).toContain("Plombier");
      expect(etat.courriels).toHaveLength(1);
      expect(etat.courriels[0]).toMatchObject({ to: "mandant@example.com", subject: "Votre compte rendu de gestion — 2026-10" });
      const [piece] = etat.courriels[0].piecesJointes as { nom: string; contenuBase64: string }[];
      expect(Buffer.from(piece.contenuBase64, "base64")).toEqual(Buffer.from(banc.stockage.get(`documents/${documents[0].storage_path}`)!));
      const alertes = await banc.sql<{ type: string; net: number }>("select type, (details->>'net')::float8 as net from public.alerts where details->>'rapport_id'=$1", [id]);
      expect(alertes).toEqual([{ type: "versement_proprietaire", net: -120.5 }]);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/comptabilite`, `/agence/${espace.org}/loyers`, `/agence/${espace.org}/mandats`, `/agence/${espace.org}/documents`]);
    });

    it("envoyerRapport : un renvoi réutilise la même copie (mêmes octets, même clé d'envoi), sans second document ni seconde alerte", async () => {
      await agenceAvecMandat();
      const id = await rapportAValider();
      const premier = await envoyerRapport(espace.org, id, {}, formulaire({ commentaire: "Premier" }));
      const second = await envoyerRapport(espace.org, id, {}, formulaire({ commentaire: "Ne remplace pas le commentaire figé" }));
      expect(second.erreur).toBeUndefined();
      expect(second.documentId).toBe(premier.documentId);
      expect(etat.courriels).toHaveLength(2);
      expect(etat.courriels[1].cleIdempotence).toBe(etat.courriels[0].cleIdempotence);
      expect(etat.courriels[1].piecesJointes).toEqual(etat.courriels[0].piecesJointes);
      expect(etat.html).toHaveLength(1);
      expect((await rapports())[0]).toMatchObject({ statut: "envoye", commentaire: "Premier" });
      expect(await banc.sql("select id from public.documents where organization_id=$1 and type='rapport_gestion'", [espace.org])).toHaveLength(1);
      expect(await banc.sql("select id from public.alerts where details->>'rapport_id'=$1", [id])).toHaveLength(1);
    });

    it("envoyerRapport : service d'e-mail en échec, le rapport reste figé et le message dit que l'envoi peut être repris", async () => {
      await agenceAvecMandat();
      const id = await rapportAValider();
      etat.reponseCourriel = { erreur: "Transport fictif indisponible." };
      const retour = await envoyerRapport(espace.org, id, {}, formulaire({ commentaire: "Essai" }));
      expect(retour.succes).toBeUndefined();
      expect(retour.erreur).toBe("Rapport validé et PDF conservé. L’e-mail n’a pas été confirmé : Transport fictif indisponible. Vous pouvez réessayer l’envoi.");
      expect(retour.valeurs).toEqual({ commentaire: "Essai" });
      expect((await rapports())[0].statut).toBe("envoye");
      const traces = await banc.sql<{ resultat: string }>("select details->>'resultat' as resultat from public.tech_log where details->>'rapport_id'=$1", [id]);
      expect(traces).toEqual([{ resultat: "echec" }]);
    });

    it("envoyerRapport : mandant sans adresse e-mail, refusé AVANT de figer le rapport ; aucun e-mail", async () => {
      await agenceAvecMandat(null);
      const id = await rapportAValider();
      expect(await envoyerRapport(espace.org, id, {}, formulaire({}))).toEqual({ erreur: "Renseignez une adresse e-mail valide sur la fiche du propriétaire avant l’envoi.", valeurs: {} });
      expect((await rapports())[0].statut).toBe("a_valider");
      expect(etat.courriels).toEqual([]);
    });

    it("envoyerRapport : mauvais rôle, visiteur et autre agence refusés, rien n'est figé ni envoyé", async () => {
      await agenceAvecMandat();
      const id = await rapportAValider();
      const voisine = await banc.creerEspace("agence");
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await envoyerRapport(espace.org, id, {}, formulaire({}))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await envoyerRapport(espace.org, id, {}, formulaire({}))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisine.compte);
      expect(await envoyerRapport(voisine.org, id, {}, formulaire({}))).toEqual({ erreur: "Rapport introuvable ou inaccessible.", valeurs: {} });
      expect((await rapports())[0].statut).toBe("a_valider");
      expect(etat.courriels).toEqual([]);
    });
  });
});
