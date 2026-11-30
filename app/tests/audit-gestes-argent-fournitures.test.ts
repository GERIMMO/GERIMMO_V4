/**
 * Audit des gestes d'argent du propriétaire-bailleur (30/11/2026) : les dépenses et factures de fourniture (eau,
 * énergie, entretien…) et leur partage avec les locataires.
 *
 *  - `ajouterDepenseSimple` (fiche du bien, « Ajouter une dépense », bouton « Enregistrer la dépense ») ;
 *  - `preparerRepartitionFourniture`, `validerRepartitionFourniture`, `rouvrirRepartitionFourniture` (suivi d'une
 *    facture : « Calculer la répartition », « Valider la répartition », « Corriger ») ;
 *  - `demanderIndexFacture` (même écran : « Demander le relevé au locataire ») ;
 *  - `preparerPartFacture`, `envoyerPartFacture`, `lirePartsFacture` (décompte par locataire : « Préparer le PDF »,
 *    « Partager avec le locataire », et la relecture du suivi à l'ouverture) ;
 *  - `reglerFactureAutomatique` (suivi automatique d'une facture : « Activer » / « Mettre en pause ») ;
 *  - `reglerAvisDecompte` et `notifierDecompte` (régularisation annuelle : avis automatique, « Prévenir le locataire »).
 *
 * Les actions sont jouées pour de vrai sur la base locale (voir tests/audit-gestes-argent-banc.test.ts). Le moteur
 * d'impression est remplacé (`rendrePdf` rend un PDF minimal portant l'empreinte du HTML assemblé). Nécessite
 * SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { URL_BASE, formulaire, ouvrirBanc, pdfFictif, type Compte, type Espace } from "./audit-gestes-argent-banc.test";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidations: [] as string[], html: [] as string[] }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => etat.client }));
vi.mock("next/cache", () => ({ revalidatePath: (chemin: string) => { etat.revalidations.push(chemin); } }));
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

import { ajouterDepenseSimple } from "@/app/actions/depense-simple";
import { envoyerPartFacture, lirePartsFacture, preparerPartFacture } from "@/app/actions/decompte-facture";
import { reglerFactureAutomatique } from "@/app/actions/facture-automatique";
import { emettreRegularisationFournitures, notifierDecompte, preparerRegularisationFournitures, reglerAvisDecompte } from "@/app/actions/regularisation-fournitures";
import { demanderIndexFacture, preparerRepartitionFourniture, rouvrirRepartitionFourniture, validerRepartitionFourniture } from "@/app/actions/repartition-fourniture";

type LigneRepartition = { lot_id: string; bail_id: string | null; recuperable: boolean; montant_cents: number };
type Repartition = { id: string; statut: string; empreinte: string; lignes: LigneRepartition[]; total_recuperable_cents: number; total_proprietaire_cents: number };

describe.skipIf(!URL_BASE)("Gestes d'argent — dépenses et factures de fourniture", () => {
  const banc = ouvrirBanc(etat);
  let espace: Espace;
  let locataire: Compte;
  let bien: string;
  let lotA: string;
  let lotB: string;
  let bail: string;
  let facture: string;
  beforeEach(() => { etat.html = []; });

  /**
   * Une maison de deux logements à parts égales. Le studio A est loué meublé depuis le 1er septembre 2026 (charges en
   * provisions, 10 € appelés), le studio B est vide. Une facture d'eau de septembre : 100,01 € dont 1,01 € de frais.
   */
  async function maison() {
    espace = await banc.creerEspace();
    const org = espace.org;
    locataire = await banc.ajouterMembre(org, "locataire");
    const un = async (sql: string, params: unknown[]) => (await banc.sql<{ id: string }>(sql, params))[0].id;
    bien = await un("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'Maison fictive','maison','1 rue fictive','69001','Lyon') returning id", [org]);
    const lot = (nom: string) => un("insert into public.lots(organization_id,bien_id,nom,etat,surface_m2,pieces,meuble) values($1,$2,$3,'disponible',25,1,true) returning id", [org, bien, nom]);
    lotA = await lot("Studio A");
    lotB = await lot("Studio B");
    const bailleur = await un("insert into public.persons(organization_id,nom,prenom) values($1,'BAILLEUR','Fictif') returning id", [org]);
    for (const l of [lotA, lotB]) await banc.sql("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2020-01-01')", [org, l, bailleur]);
    const cle = await un("insert into public.cles_repartition(organization_id,bien_id,date_effet) values($1,$2,'2026-01-01') returning id", [org, bien]);
    await banc.sql("insert into public.cle_repartition_lignes(cle_id,lot_id,pourcentage) values($1,$2,50),($1,$3,50)", [cle, lotA, lotB]);
    const personne = await un("insert into public.persons(organization_id,nom,prenom,account_id) values($1,'LOCATAIRE','Awa',$2) returning id", [org, locataire.id]);
    bail = await un("insert into public.baux(organization_id,lot_id,type,locataire_principal,date_debut,loyer_hc,charges,depot_garantie,charges_mode) values($1,$2,'meuble',$3,'2026-09-01',500,10,500,'provision') returning id", [org, lotA, personne]);
    await banc.sql("update public.baux set etat='actif' where id=$1", [bail]);
    await banc.sql("update public.baux set loyers_suivis_depuis=null where id=$1", [bail]);
    await banc.sql("insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) values($1,$2,'2026-09-01','2026-09-05',500,10,510)", [org, bail]);
    const document = await un("insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte) values($1::uuid,'justificatif','Facture eau',$1::uuid::text||'/'||gen_random_uuid()||'.pdf','application/pdf',123,encode(sha256(gen_random_uuid()::text::bytea),'hex')) returning id", [org]);
    const contrat = await un("insert into public.contrats_fourniture(organization_id,bien_id,fournisseur,categorie) values($1,$2,'Eau fictive','eau') returning id", [org, bien]);
    facture = await un("insert into public.factures_fourniture(organization_id,contrat_id,document_id,reference,periode_debut,periode_fin,total_cents,frais_gestion_cents) values($1,$2,$3,'FACTURE-AUDIT','2026-09-01','2026-09-30',10001,101) returning id", [org, contrat, document]);
    await banc.agir(espace.compte);
  }
  const repartitions = () => banc.sql<{ id: string; statut: string; empreinte: string; validee_par: string | null }>("select id, statut, empreinte, validee_par::text from public.repartitions_fourniture where facture_id=$1", [facture]);
  async function repartitionPreparee(): Promise<Repartition> {
    const retour = await preparerRepartitionFourniture(espace.org, facture, {}, formulaire({ mode: "cle", recuperable: "on" }));
    expect(retour.erreur).toBeUndefined();
    etat.revalidations = [];
    return retour.repartition as unknown as Repartition;
  }
  async function repartitionValidee(): Promise<Repartition> {
    const r = await repartitionPreparee();
    expect(await validerRepartitionFourniture(espace.org, r.id, {}, formulaire({ confirme: "on", empreinte: r.empreinte }))).toEqual({ succes: "Répartition validée et conservée avec la facture." });
    etat.revalidations = [];
    return r;
  }

  // ───────────────────────── Répartition d'une facture ─────────────────────────
  describe("preparerRepartitionFourniture, validerRepartitionFourniture, rouvrirRepartitionFourniture", () => {
    it("préparer : la moitié louée revient au locataire, la moitié vide et les frais restent au propriétaire ; rien n'est encore validé", async () => {
      await maison();
      const r = await repartitionPreparee();
      expect(r.statut).toBe("brouillon");
      expect(r.total_recuperable_cents + r.total_proprietaire_cents).toBe(10001);
      expect(r.total_recuperable_cents).toBe(4950);
      expect(r.lignes.filter((l) => l.recuperable)).toMatchObject([{ lot_id: lotA, bail_id: bail, montant_cents: 4950 }]);
      expect(await repartitions()).toEqual([{ id: r.id, statut: "brouillon", empreinte: r.empreinte, validee_par: null }]);
      // Recalculer ne crée pas une seconde répartition.
      const encore = await repartitionPreparee();
      expect(encore.id).toBe(r.id);
      expect(await repartitions()).toHaveLength(1);
    });

    it("préparer : clé inconnue, bien sans clé de répartition, facture d'un autre espace, mauvais rôle : refusés", async () => {
      await maison();
      expect(await preparerRepartitionFourniture(espace.org, facture, {}, formulaire({ mode: "au-hasard" }))).toEqual({ erreur: "Choisissez une clé de répartition." });
      expect(await preparerRepartitionFourniture(espace.org, "pas-un-identifiant", {}, formulaire({ mode: "cle" }))).toEqual({ erreur: "Accès refusé." });
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await preparerRepartitionFourniture(espace.org, facture, {}, formulaire({ mode: "cle" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await preparerRepartitionFourniture(voisin.org, facture, {}, formulaire({ mode: "cle" }))).toEqual({ erreur: "La facture n’est pas accessible." });
      await banc.agir(espace.compte);
      await banc.sql("delete from public.cle_repartition_lignes where cle_id in (select id from public.cles_repartition where bien_id=$1)", [bien]);
      await banc.sql("delete from public.cles_repartition where bien_id=$1", [bien]);
      expect(await preparerRepartitionFourniture(espace.org, facture, {}, formulaire({ mode: "cle" }))).toEqual({ erreur: "Enregistrez la clé applicable à cette période dans la fiche du bâtiment." });
      expect(await repartitions()).toEqual([]);
    });

    it("valider : la répartition est figée au nom de la personne connectée ; sans confirmation ou avec une empreinte périmée, refus", async () => {
      await maison();
      const r = await repartitionPreparee();
      expect(await validerRepartitionFourniture(espace.org, r.id, {}, formulaire({ empreinte: r.empreinte }))).toEqual({ erreur: "Vérifiez le décompte puis confirmez la répartition." });
      expect(await validerRepartitionFourniture(espace.org, r.id, {}, formulaire({ confirme: "on", empreinte: "abc" }))).toEqual({ erreur: "Rechargez le décompte avant de le confirmer." });
      const perimee = await validerRepartitionFourniture(espace.org, r.id, {}, formulaire({ confirme: "on", empreinte: "0".repeat(64) }));
      expect(perimee.succes).toBeUndefined();
      expect(perimee.erreur).toMatch(/changé|recharg/i);
      expect((await repartitions())[0].statut).toBe("brouillon");

      expect(await validerRepartitionFourniture(espace.org, r.id, {}, formulaire({ confirme: "on", empreinte: r.empreinte }))).toEqual({ succes: "Répartition validée et conservée avec la facture." });
      expect(await repartitions()).toEqual([{ id: r.id, statut: "validee", empreinte: r.empreinte, validee_par: espace.compte.id }]);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}`, `/espace/${espace.org}`]);
      // Double envoi : la validation déjà faite répond de même, sans rien changer.
      expect(await validerRepartitionFourniture(espace.org, r.id, {}, formulaire({ confirme: "on", empreinte: r.empreinte }))).toEqual({ succes: "Répartition validée et conservée avec la facture." });
      expect(await repartitions()).toHaveLength(1);
    });

    it("valider et rouvrir : mauvais rôle, visiteur, autre espace refusés", async () => {
      await maison();
      const r = await repartitionPreparee();
      const voisin = await banc.creerEspace();
      const valider = (org: string) => validerRepartitionFourniture(org, r.id, {}, formulaire({ confirme: "on", empreinte: r.empreinte }));
      await banc.agir(locataire);
      expect(await valider(espace.org)).toEqual({ erreur: "Accès refusé." });
      expect(await rouvrirRepartitionFourniture(espace.org, r.id)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await valider(espace.org)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await valider(espace.org)).toEqual({ erreur: "Accès refusé." });
      expect((await valider(voisin.org)).succes).toBeUndefined();
      expect(await rouvrirRepartitionFourniture(voisin.org, r.id)).toEqual({ erreur: "Accès refusé" });
      expect((await repartitions())[0].statut).toBe("brouillon");
    });

    it("rouvrir : une répartition validée revient en brouillon, le geste est tracé ; une fois le PDF d'un locataire préparé, elle ne se rouvre plus", async () => {
      await maison();
      const r = await repartitionValidee();
      expect(await rouvrirRepartitionFourniture(espace.org, r.id)).toEqual({ succes: "Répartition rouverte. Corrigez puis recalculez avant validation." });
      expect(await repartitions()).toEqual([{ id: r.id, statut: "brouillon", empreinte: r.empreinte, validee_par: null }]);
      expect(await banc.sql("select 1 from public.audit_log where organization_id=$1 and action='repartition_fourniture_rouverte'", [espace.org])).toHaveLength(1);
      expect(etat.revalidations).toEqual([`/espace/${espace.org}`]);
      // Double envoi : déjà en brouillon, même réponse, pas de seconde trace.
      expect(await rouvrirRepartitionFourniture(espace.org, r.id)).toEqual({ succes: "Répartition rouverte. Corrigez puis recalculez avant validation." });
      expect(await banc.sql("select 1 from public.audit_log where organization_id=$1 and action='repartition_fourniture_rouverte'", [espace.org])).toHaveLength(1);

      await validerRepartitionFourniture(espace.org, r.id, {}, formulaire({ confirme: "on", empreinte: r.empreinte }));
      expect((await preparerPartFacture(espace.org, r.id, bail)).documentId).toBeTruthy();
      expect(await rouvrirRepartitionFourniture(espace.org, r.id)).toEqual({ erreur: "Un PDF a déjà été préparé pour cette répartition. Sa correction nécessite une version rectificative ; les documents existants sont conservés." });
      expect((await repartitions())[0].statut).toBe("validee");
    });
  });

  // ───────────────────────── Décompte par locataire ─────────────────────────
  describe("preparerPartFacture, envoyerPartFacture, lirePartsFacture", () => {
    const suivis = (repartition: string) => banc.sql<{ bail: string; document: string; envoye: boolean }>(
      "select bail_id::text as bail, document_id::text as document, envoye_le is not null as envoye from public.documents_repartition_fourniture where repartition_id=$1", [repartition]);
    const visibleDuLocataire = async (document: string) => {
      await banc.agir(locataire);
      const lignes = await banc.sqlSession("select document_id from public.mes_pieces_locataire($1) where document_id=$2", [espace.org, document]);
      await banc.agir(espace.compte);
      return lignes.length === 1;
    };

    it("préparer : un PDF de 49,50 € pour le bail, rangé une seule fois ; le locataire ne le voit pas tant qu'il n'est pas partagé", async () => {
      await maison();
      const r = await repartitionValidee();
      const retour = await preparerPartFacture(espace.org, r.id, bail);
      expect(retour.erreur).toBeUndefined();
      expect(retour.montant).toBe(49.5);
      expect(await suivis(r.id)).toEqual([{ bail, document: retour.documentId, envoye: false }]);
      const [document] = await banc.sql<{ storage_path: string }>("select storage_path from public.documents where id=$1", [retour.documentId]);
      expect(banc.stockage.has(`documents/${document.storage_path}`)).toBe(true);
      expect(etat.html).toHaveLength(1);
      expect(etat.html[0]).toContain("Awa LOCATAIRE");
      expect(etat.html[0]).toContain("FACTURE-AUDIT");
      expect(etat.revalidations).toEqual([`/espace/${espace.org}`]);
      expect(await visibleDuLocataire(retour.documentId!)).toBe(false);
      // Double envoi : le même document est rendu, sans second PDF.
      expect(await preparerPartFacture(espace.org, r.id, bail)).toEqual({ documentId: retour.documentId, envoyeLe: null, montant: 49.5 });
      expect(await suivis(r.id)).toHaveLength(1);
      expect(etat.html).toHaveLength(1);
    });

    it("préparer : répartition non validée, bail sans part, mauvais rôle, autre espace : refusés, aucun PDF", async () => {
      await maison();
      const r = await repartitionPreparee();
      expect(await preparerPartFacture(espace.org, r.id, bail)).toEqual({ erreur: "Validez la répartition pour ce bail avant de préparer son PDF." });
      expect(await preparerPartFacture(espace.org, r.id, "pas-un-identifiant")).toEqual({ erreur: "Accès refusé." });
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await preparerPartFacture(espace.org, r.id, bail)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await preparerPartFacture(voisin.org, r.id, bail)).toEqual({ erreur: "Le suivi de cette facture est indisponible." });
      expect(await suivis(r.id)).toEqual([]);
      expect(banc.stockage.size).toBe(0);
    });

    it("envoyer : le PDF devient visible du locataire, l'envoi est daté ; un second envoi rend la même date", async () => {
      await maison();
      const r = await repartitionValidee();
      // Rien à partager tant que le PDF n'est pas préparé.
      expect(await envoyerPartFacture(espace.org, r.id, bail)).toEqual({ erreur: "Accès refusé" });
      const { documentId } = await preparerPartFacture(espace.org, r.id, bail);
      etat.revalidations = [];

      const retour = await envoyerPartFacture(espace.org, r.id, bail);
      expect(retour.erreur).toBeUndefined();
      expect(typeof retour.envoyeLe).toBe("string");
      expect(Number.isFinite(Date.parse(retour.envoyeLe!))).toBe(true);
      expect(await suivis(r.id)).toEqual([{ bail, document: documentId, envoye: true }]);
      expect(etat.revalidations).toEqual([`/locataire/${espace.org}`, `/espace/${espace.org}`]);
      expect(await visibleDuLocataire(documentId!)).toBe(true);
      expect(await envoyerPartFacture(espace.org, r.id, bail)).toEqual({ envoyeLe: retour.envoyeLe });
      // Partager une facture n'écrit rien au journal et ne crée aucune régularisation.
      expect(await banc.sql("select 1 from public.ecritures where organization_id=$1", [espace.org])).toEqual([]);
      expect(await banc.sql("select 1 from public.regularisations_charges where bail_id=$1", [bail])).toEqual([]);
    });

    it("envoyer : mauvais rôle, visiteur, autre espace : refusés, le PDF reste invisible du locataire", async () => {
      await maison();
      const r = await repartitionValidee();
      const { documentId } = await preparerPartFacture(espace.org, r.id, bail);
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await envoyerPartFacture(espace.org, r.id, bail)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await envoyerPartFacture(espace.org, r.id, bail)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await envoyerPartFacture(voisin.org, r.id, bail)).toEqual({ erreur: "Accès refusé" });
      await banc.agir(espace.compte);
      expect(await suivis(r.id)).toEqual([{ bail, document: documentId, envoye: false }]);
      expect(await visibleDuLocataire(documentId!)).toBe(false);
    });

    it("lire : le suivi rend, par bail, le PDF préparé et sa date de partage ; un voisin ne lit rien", async () => {
      await maison();
      const r = await repartitionValidee();
      expect(await lirePartsFacture(espace.org, r.id)).toEqual({ parts: {} });
      const { documentId } = await preparerPartFacture(espace.org, r.id, bail);
      expect(await lirePartsFacture(espace.org, r.id)).toEqual({ parts: { [bail]: { documentId, envoyeLe: null } } });
      const { envoyeLe } = await envoyerPartFacture(espace.org, r.id, bail);
      const lu = await lirePartsFacture(espace.org, r.id);
      expect(lu.parts?.[bail].documentId).toBe(documentId);
      expect(Date.parse(lu.parts![bail].envoyeLe!)).toBe(Date.parse(envoyeLe!));
      expect(await lirePartsFacture(espace.org, "pas-un-identifiant")).toEqual({ erreur: "Accès refusé." });
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await lirePartsFacture(espace.org, r.id)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await lirePartsFacture(espace.org, r.id)).toEqual({ erreur: "Accès refusé." });
      expect(await lirePartsFacture(voisin.org, r.id)).toEqual({ parts: {} });
    });
  });

  // ───────────────────────── Relevé demandé au locataire ─────────────────────────
  describe("demanderIndexFacture — demander au locataire l'index de fin de facture", () => {
    let compteur: string;
    async function maisonAvecCompteur() {
      await maison();
      compteur = (await banc.sql<{ id: string }>("insert into public.compteurs_consommation(organization_id,bien_id,lot_id,type,unite,libelle,index_initial,date_index_initial,prochaine_demande) values($1,$2,$3,'eau_froide','m3','Eau froide',100,'2026-09-01','2027-01-01') returning id", [espace.org, bien, lotA]))[0].id;
    }
    const demandes = () => banc.sql<{ echeance: string; statut: string }>("select d.echeance::text as echeance, d.statut::text as statut from public.factures_demandes_releves f join public.demandes_releves d on d.id=f.demande_id where f.facture_id=$1", [facture]);

    it("la demande est déposée chez le locataire du logement pour la date de fin de la facture ; un second envoi ne la double pas", async () => {
      await maisonAvecCompteur();
      const retour = await demanderIndexFacture(espace.org, facture, compteur, "2026-09-30");
      expect(retour).toEqual({ succes: "Demande déposée dans l’espace du locataire. Les index seront repris dès réception ; des rappels sont prévus à J+3, J+7 et J+14." });
      expect(await demandes()).toEqual([{ echeance: "2026-09-30", statut: "attendue" }]);
      expect(etat.revalidations).toEqual([`/locataire/${espace.org}`, `/espace/${espace.org}`]);
      expect(await demanderIndexFacture(espace.org, facture, compteur, "2026-09-30")).toEqual(retour);
      expect(await demandes()).toHaveLength(1);
      // Le locataire voit la demande et peut y répondre.
      await banc.agir(locataire);
      const vues = await banc.sqlSession<{ peut_repondre: boolean }>("select peut_repondre from public.mes_releves_consommation($1) where compteur_id=$2", [espace.org, compteur]);
      expect(vues).toEqual([{ peut_repondre: true }]);
    });

    it("date hors de la facture, compteur d'un autre bien, identifiant invalide, mauvais rôle, autre espace : refusés, aucune demande", async () => {
      await maisonAvecCompteur();
      const periode = { erreur: "Vérifiez le compteur et la période de la facture" };
      expect(await demanderIndexFacture(espace.org, facture, compteur, "2026-09-15")).toEqual(periode);
      expect(await demanderIndexFacture(espace.org, facture, compteur, "2026-09-01")).toEqual({ erreur: "Pour un index historique, saisissez le relevé justifié depuis la fiche du compteur" });
      expect(await demanderIndexFacture(espace.org, facture, "pas-un-identifiant", "2026-09-30")).toEqual({ erreur: "Accès refusé." });
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await demanderIndexFacture(espace.org, facture, compteur, "2026-09-30")).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await demanderIndexFacture(voisin.org, facture, compteur, "2026-09-30")).toEqual({ erreur: "Accès refusé" });
      expect(await demandes()).toEqual([]);
    });
  });

  // ───────────────────────── Suivi automatique d'une facture ─────────────────────────
  describe("reglerFactureAutomatique — confier le suivi d'une facture à Gerimmo, ou le mettre en pause", () => {
    const suivi = () => banc.sql<{ actif: boolean; par: string; etat: string }>("select actif, autorise_par::text as par, etat from public.factures_automatiques where id=$1", [facture]);

    it("activer puis mettre en pause : le réglage est enregistré au nom de la personne connectée", async () => {
      await maison();
      expect(await reglerFactureAutomatique(espace.org, facture, true)).toEqual({ succes: true });
      expect(await suivi()).toEqual([{ actif: true, par: espace.compte.id, etat: "a_traiter" }]);
      expect(etat.revalidations).toEqual([`/espace/${espace.org}`]);
      expect(await reglerFactureAutomatique(espace.org, facture, true)).toEqual({ succes: true });
      expect(await suivi()).toHaveLength(1);
      expect(await reglerFactureAutomatique(espace.org, facture, false)).toEqual({ succes: true });
      expect(await suivi()).toMatchObject([{ actif: false }]);
    });

    it("identifiant invalide, mauvais rôle, visiteur, autre espace : refusés, aucun suivi créé", async () => {
      await maison();
      expect(await reglerFactureAutomatique(espace.org, "pas-un-identifiant", true)).toEqual({ erreur: "Accès refusé." });
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await reglerFactureAutomatique(espace.org, facture, true)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await reglerFactureAutomatique(espace.org, facture, true)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await reglerFactureAutomatique(espace.org, facture, true)).toEqual({ erreur: "Accès refusé." });
      expect(await reglerFactureAutomatique(voisin.org, facture, true)).toEqual({ erreur: "Facture indisponible." });
      expect(await suivi()).toEqual([]);
    });
  });

  // ───────────────────────── Régularisation annuelle : avis au locataire ─────────────────────────
  describe("reglerAvisDecompte et notifierDecompte — prévenir le locataire du décompte annuel", () => {
    const reglage = () => banc.sql<{ automatique: boolean }>("select automatique from public.reglages_avis_decompte where bail_id=$1", [bail]);
    /** La facture est répartie et validée, puis le décompte annuel 2026 est préparé et enregistré (gestes réels). */
    async function decompteEnregistre() {
      await repartitionValidee();
      const prepare = await preparerRegularisationFournitures(espace.org, bail, {}, formulaire({ annee: "2026" }));
      expect(prepare.erreur).toBeUndefined();
      const brouillon = prepare.brouillon!;
      const emis = await emettreRegularisationFournitures(espace.org, bail, brouillon.id, {}, formulaire({ empreinte: brouillon.empreinte, complet: "on", exercice_en_cours: "on" }));
      expect(emis.erreur).toBeUndefined();
      etat.revalidations = [];
      return { brouillon: brouillon.id, avisLe: emis.avisLe ?? null };
    }
    const avis = async (id: string) => (await banc.sql<{ le: string | null }>("select avis_le::text as le from public.brouillons_regularisation_fourniture where id=$1", [id]))[0].le;
    const avisDuLocataire = async () => {
      await banc.agir(locataire);
      const lignes = await banc.sqlSession("select * from public.mes_avis_decompte($1)", [espace.org]);
      await banc.agir(espace.compte);
      return lignes.length;
    };

    it("régler : l'avis automatique s'active et se désactive pour ce bail, sans doublon", async () => {
      await maison();
      expect(await reglerAvisDecompte(espace.org, bail, true)).toEqual({ automatique: true });
      expect(await reglage()).toEqual([{ automatique: true }]);
      expect(await reglerAvisDecompte(espace.org, bail, true)).toEqual({ automatique: true });
      expect(await reglerAvisDecompte(espace.org, bail, false)).toEqual({ automatique: false });
      expect(await reglage()).toEqual([{ automatique: false }]);
    });

    it("régler : valeur qui n'est pas oui/non, identifiant invalide, mauvais rôle, autre espace : refusés, aucun réglage", async () => {
      await maison();
      expect(await reglerAvisDecompte(espace.org, bail, "oui" as unknown as boolean)).toEqual({ erreur: "Accès refusé." });
      expect(await reglerAvisDecompte(espace.org, "pas-un-identifiant", true)).toEqual({ erreur: "Accès refusé." });
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await reglerAvisDecompte(espace.org, bail, true)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await reglerAvisDecompte(espace.org, bail, true)).toEqual({ erreur: "Accès refusé." });
      expect(await reglerAvisDecompte(voisin.org, bail, true)).toEqual({ erreur: "Accès refusé" });
      expect(await reglage()).toEqual([]);
    });

    it("notifier : sans avis automatique, le locataire n'est prévenu qu'au geste ; l'avis est daté une fois pour toutes", async () => {
      await maison();
      const { brouillon, avisLe } = await decompteEnregistre();
      expect(avisLe).toBeNull();
      expect(await avisDuLocataire()).toBe(0);

      const retour = await notifierDecompte(espace.org, brouillon);
      expect(retour.erreur).toBeUndefined();
      expect(Number.isFinite(Date.parse(retour.avisLe!))).toBe(true);
      expect(await avis(brouillon)).not.toBeNull();
      expect(etat.revalidations).toEqual([`/locataire/${espace.org}`, `/espace/${espace.org}`]);
      expect(await avisDuLocataire()).toBe(1);
      // Double envoi : même date, toujours un seul avis.
      expect(await notifierDecompte(espace.org, brouillon)).toEqual({ avisLe: retour.avisLe });
      expect(await avisDuLocataire()).toBe(1);
    });

    it("notifier : avec l'avis automatique réglé, le locataire est prévenu dès l'enregistrement du décompte", async () => {
      await maison();
      expect(await reglerAvisDecompte(espace.org, bail, true)).toEqual({ automatique: true });
      const { brouillon, avisLe } = await decompteEnregistre();
      expect(avisLe).not.toBeNull();
      expect(await avisDuLocataire()).toBe(1);
      const retour = await notifierDecompte(espace.org, brouillon);
      expect(Date.parse(retour.avisLe!)).toBe(Date.parse(avisLe!));
    });

    it("notifier : décompte pas encore enregistré, identifiant invalide, mauvais rôle, autre espace : refusés, aucun avis", async () => {
      await maison();
      await repartitionValidee();
      const prepare = await preparerRegularisationFournitures(espace.org, bail, {}, formulaire({ annee: "2026" }));
      const brouillon = prepare.brouillon!.id;
      expect(await notifierDecompte(espace.org, brouillon)).toEqual({ erreur: "Décompte validé inaccessible" });
      expect(await notifierDecompte(espace.org, "pas-un-identifiant")).toEqual({ erreur: "Accès refusé." });
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await notifierDecompte(espace.org, brouillon)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await notifierDecompte(espace.org, brouillon)).toEqual({ erreur: "Accès refusé." });
      expect(await notifierDecompte(voisin.org, brouillon)).toEqual({ erreur: "Décompte validé inaccessible" });
      expect(await avis(brouillon)).toBeNull();
    });
  });

  // ───────────────────────── Dépense saisie en une fois ─────────────────────────
  describe("ajouterDepenseSimple — enregistrer une dépense et son justificatif en une seule saisie", () => {
    const depense = (champs: Record<string, string | File | null> = {}) => formulaire({
      fournisseur: "Plomberie fictive", categorie: "entretien", periode_debut: "2026-10-01", periode_fin: "2026-10-31", total: "120,50",
      document: pdfFictif("Facture plombier octobre", "facture-plombier-octobre.pdf"), ...champs,
    });
    const contrats = () => banc.sql<{ id: string; fournisseur: string; categorie: string; lot: string | null }>(
      "select id, fournisseur, categorie, lot_id::text as lot from public.contrats_fourniture where organization_id=$1 and fournisseur='Plomberie fictive'", [espace.org]);
    const factures = () => banc.sql<{ id: string; reference: string; total: number; document: string; contrat: string }>(
      "select f.id, f.reference, f.total_cents::int as total, f.document_id::text as document, f.contrat_id::text as contrat from public.factures_fourniture f join public.contrats_fourniture c on c.id=f.contrat_id where c.organization_id=$1 and c.fournisseur='Plomberie fictive' order by f.created_at", [espace.org]);

    it("le fournisseur, la facture et son justificatif sont créés ; la référence est reprise du nom du fichier ; le PDF est classé dans les logements", async () => {
      await maison();
      const retour = await ajouterDepenseSimple(espace.org, bien, {}, depense());
      expect(retour.erreur).toBeUndefined();
      expect(retour.succes).toBe("Facture enregistrée. Vérifiez maintenant sa répartition.");
      const [contrat] = await contrats();
      expect(contrat).toMatchObject({ fournisseur: "Plomberie fictive", categorie: "entretien", lot: null });
      const [f] = await factures();
      expect(f).toMatchObject({ id: retour.factureId, reference: "facture-plombier-octobre", total: 12050, contrat: contrat.id });
      const [document] = await banc.sql<{ type: string; titre: string; storage_path: string; liens: string[] }>(
        "select d.type, d.titre, d.storage_path, (select array_agg(l.entite::text || chr(58) || l.entite_id order by l.entite::text, l.entite_id) from public.document_liens l where l.document_id=d.id) as liens from public.documents d where d.id=$1", [f.document]);
      expect(document).toMatchObject({ type: "justificatif", titre: "Facture facture-plombier-octobre" });
      expect(banc.stockage.has(`documents/${document.storage_path}`)).toBe(true);
      expect(document.liens).toEqual([`lot:${lotA}`, `lot:${lotB}`, `organisation:${espace.org}`].sort());
    });

    it("une seconde dépense du même fournisseur réutilise sa fiche ; une dépense d'un seul logement a sa propre fiche", async () => {
      await maison();
      await ajouterDepenseSimple(espace.org, bien, {}, depense());
      const seconde = await ajouterDepenseSimple(espace.org, bien, {}, depense({ reference: "Novembre", periode_debut: "2026-11-01", periode_fin: "2026-11-30", total: "80", document: pdfFictif("Facture plombier novembre") }));
      expect(seconde.succes).toBe("Facture enregistrée. Vérifiez maintenant sa répartition.");
      expect(await contrats()).toHaveLength(1);
      expect((await factures()).map((f) => [f.reference, f.total])).toEqual([["facture-plombier-octobre", 12050], ["Novembre", 8000]]);
      const duLot = await ajouterDepenseSimple(espace.org, bien, {}, depense({ lot_id: lotA, reference: "Studio A", document: pdfFictif("Facture du studio A") }));
      expect(duLot.succes).toBeTruthy();
      expect((await contrats()).map((c) => c.lot).sort()).toEqual([lotA, null].sort());
    });

    it("double envoi de la même dépense : pas de seconde facture ni de second fournisseur", async () => {
      await maison();
      await ajouterDepenseSimple(espace.org, bien, {}, depense());
      const second = await ajouterDepenseSimple(espace.org, bien, {}, depense());
      expect(second.succes).toBeUndefined();
      expect(second.erreur).toBeTruthy();
      expect(await factures()).toHaveLength(1);
      expect(await contrats()).toHaveLength(1);
    });

    it("sans justificatif, dates incohérentes, montant illisible, fournisseur absent : refusés avant toute création", async () => {
      await maison();
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense({ document: null }))).toEqual({ erreur: "Joignez le justificatif de la dépense." });
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense({ periode_fin: "2026-09-30" }))).toEqual({ erreur: "Vérifiez la référence et la période de la facture." });
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense({ periode_debut: "31/10/2026" }))).toEqual({ erreur: "Vérifiez les dates indiquées." });
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense({ total: null }))).toEqual({ erreur: "Indiquez le montant de la facture." });
      expect((await ajouterDepenseSimple(espace.org, bien, {}, depense({ total: "cent vingt" }))).erreur).toBeTruthy();
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense({ fournisseur: " " }))).toEqual({ erreur: "Indiquez le fournisseur et le type de contrat." });
      expect(await contrats()).toEqual([]);
      expect(await factures()).toEqual([]);
      expect(banc.stockage.size).toBe(0);
    });

    it("logement d'un autre bien, bien d'un autre espace, mauvais rôle, visiteur : refusés, rien n'est créé", async () => {
      await maison();
      const ailleurs = await banc.creerBail(espace.org);
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense({ lot_id: ailleurs.lot }))).toEqual({ erreur: "Ce logement n’appartient pas à ce bien." });
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense({ lot_id: "pas-un-identifiant" }))).toEqual({ erreur: "Vérifiez le logement concerné." });
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense())).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense())).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await ajouterDepenseSimple(espace.org, bien, {}, depense())).toEqual({ erreur: "Accès refusé." });
      expect(await ajouterDepenseSimple(voisin.org, bien, {}, depense())).toEqual({ erreur: "Ce bien n’est pas accessible." });
      await banc.agir(espace.compte);
      expect(await contrats()).toEqual([]);
      expect(await factures()).toEqual([]);
      expect(banc.stockage.size).toBe(0);
    });
  });
});
