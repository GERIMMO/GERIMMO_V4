/**
 * Audit des gestes d'argent du propriétaire-bailleur (30/11/2026) : l'échéancier d'un complément de charges.
 *
 *  - `proposerEcheancierCharges` (fiche du bail, régularisation de charges : « Proposer un échéancier ») : prépare les
 *    mensualités, produit le PDF et le met à disposition des deux espaces ;
 *  - `agirEcheancierCharges` (même carte côté propriétaire : « Confirmer la réception » ; côté locataire : « Accepter »,
 *    « J'ai payé ») : l'accord du locataire, le paiement signalé, la réception confirmée (qui écrit au journal).
 *
 * Les actions sont jouées pour de vrai sur la base locale (voir tests/audit-gestes-argent-banc.test.ts). Le moteur
 * d'impression est remplacé (`rendrePdf` rend un PDF minimal portant l'empreinte du HTML assemblé). Nécessite
 * SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { URL_BASE, formulaire, ouvrirBanc, type Compte, type Espace } from "./audit-gestes-argent-banc.test";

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

import { agirEcheancierCharges, proposerEcheancierCharges } from "@/app/actions/echeanciers-charges";

type Ligne = { rang: number; date: string; du_cents: number; recu_cents: number; declare_le: string | null; recu_le: string | null };

describe.skipIf(!URL_BASE)("Gestes d'argent — échéancier d'un complément de charges", () => {
  const banc = ouvrirBanc(etat);
  let espace: Espace;
  let locataire: Compte;
  let bail: string;
  let regularisation: string;
  let premiere: string;
  let aujourdhui: string;
  beforeEach(() => { etat.html = []; });

  /**
   * Un bail entré il y a treize mois (450 € + 50 € de provisions), tous les termes réglés ; le propriétaire régularise
   * l'année passée avec `chargesReelles` : au-delà des provisions, le locataire doit un complément.
   */
  async function regularise(chargesReelles = 5000) {
    espace = await banc.creerEspace();
    locataire = await banc.ajouterMembre(espace.org, "locataire");
    const org = espace.org;
    const bien = (await banc.sql<{ id: string }>("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'Bien fictif','appartement','1 rue fictive','75001','Paris',true) returning id", [org]))[0].id;
    const lot = (await banc.sql<{ id: string }>("insert into public.lots(organization_id,bien_id,nom,etat) values($1,$2,'Appartement fictif','loue') returning id", [org, bien]))[0].id;
    const bailleur = (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,prenom) values($1,'BAILLEUR','Fictif') returning id", [org]))[0].id;
    await banc.sql("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2020-01-01')", [org, lot, bailleur]);
    const personne = (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,prenom,account_id) values($1,'LOCATAIRE','Awa',$2) returning id", [org, locataire.id]))[0].id;
    bail = (await banc.sql<{ id: string }>(`insert into public.baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,depot_garantie,jour_echeance,zone_tendue)
      values($1,$2,$3,'nu','actif',(date_trunc('month', public.aujourdhui_paris()) - interval '13 months')::date,450,50,450,1,true) returning id`, [org, lot, personne]))[0].id;
    await banc.sql("select public.generer_appels_loyer_interne($1)", [bail]);
    await banc.sql("insert into public.encaissements(organization_id,bail_id,montant,date_paiement,mode) select $1,$2,a.montant_du,a.date_echeance,'virement' from public.appels_loyer a where a.bail_id=$2", [org, bail]);
    const [jours] = await banc.sql<{ aujourdhui: string; premiere: string; annee: number }>(
      "select public.aujourdhui_paris()::text as aujourdhui, (public.aujourdhui_paris() + interval '1 month' + interval '1 day')::date::text as premiere, extract(year from public.aujourdhui_paris())::int - 1 as annee");
    aujourdhui = jours.aujourdhui;
    premiere = jours.premiere;
    await banc.agir(espace.compte);
    await banc.sqlSession("select public.regulariser_charges_avec_justificatif($1,$2,$3,null,$4::uuid::text||'/decompte-'||gen_random_uuid()||'.pdf','application/pdf',10,gen_random_uuid()::text)", [bail, jours.annee, chargesReelles, org]);
    regularisation = (await banc.sql<{ id: string }>("select id from public.regularisations_charges where bail_id=$1", [bail]))[0].id;
    etat.revalidations = [];
  }
  const plans = () => banc.sql<{ id: string; total: number; echeances: Ligne[]; document: string | null; publie: boolean; accepte_par: string | null }>(
    "select id, total_cents::int as total, echeances, document_id::text as document, publie_le is not null as publie, accepte_par::text from public.echeanciers_charges where regularisation_id=$1", [regularisation]);
  const complement = async () => Math.round(-(await banc.sql<{ ecart: number }>("select ecart::float8 as ecart from public.regularisations_charges where id=$1", [regularisation]))[0].ecart * 100);
  const proposition = (champs: Record<string, string | null> = {}) => formulaire({ verifie: "on", nombre: "3", premiere, ...champs });

  describe("proposerEcheancierCharges — proposer l'étalement au locataire", () => {
    it("trois mensualités qui totalisent le complément, un PDF rangé et publié, les trois espaces rafraîchis", async () => {
      await regularise();
      const du = await complement();
      expect(du).toBeGreaterThan(0);

      const retour = await proposerEcheancierCharges(espace.org, regularisation, {}, proposition());

      expect(retour).toEqual({ succes: "PDF disponible dans les deux espaces. L’échéancier attend l’accord du locataire." });
      const [plan] = await plans();
      expect(plan).toMatchObject({ total: du, publie: true, accepte_par: null });
      expect(plan.echeances.map((l) => l.rang)).toEqual([1, 2, 3]);
      expect(plan.echeances.reduce((s, l) => s + l.du_cents, 0)).toBe(du);
      expect(plan.echeances[0].date).toBe(premiere);
      expect(plan.echeances.every((l) => l.recu_cents === 0)).toBe(true);
      const [document] = await banc.sql<{ storage_path: string; mime_type: string }>("select storage_path, mime_type from public.documents where id=$1", [plan.document]);
      expect(document.mime_type).toBe("application/pdf");
      expect(banc.stockage.has(`documents/${document.storage_path}`)).toBe(true);
      // Le document assemblé nomme le locataire et le logement.
      expect(etat.html).toHaveLength(1);
      expect(etat.html[0]).toContain("Awa LOCATAIRE");
      expect(etat.html[0]).toContain("Appartement fictif");
      expect(etat.revalidations).toEqual([`/espace/${espace.org}`, `/agence/${espace.org}`, `/locataire/${espace.org}`]);
    });

    it("double envoi : un seul échéancier, un seul PDF ; le second envoi dit qu'il a déjà été transmis", async () => {
      await regularise();
      await proposerEcheancierCharges(espace.org, regularisation, {}, proposition());
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition({ nombre: "6" }))).toEqual({ succes: "Cet échéancier a déjà été transmis." });
      const tous = await plans();
      expect(tous).toHaveLength(1);
      expect(tous[0].echeances).toHaveLength(3);
      expect(etat.html).toHaveLength(1);
    });

    it("sans vérification cochée, mensualités hors bornes, première échéance trop proche : refusés, rien n'est publié", async () => {
      await regularise();
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition({ verifie: null }))).toEqual({ erreur: "Vérifiez le décompte et les règlements déjà reçus avant de proposer cet échéancier." });
      const bornes = { erreur: "Prévoyez 1 à 24 mensualités et au moins un mois avant la première échéance" };
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition({ nombre: "0" }))).toEqual(bornes);
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition({ nombre: "25" }))).toEqual(bornes);
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition({ premiere: aujourdhui }))).toEqual(bornes);
      expect((await plans()).filter((p) => p.publie)).toEqual([]);
      expect(banc.stockage.size).toBe(0);
    });

    it("trop-perçu (rien à réclamer) : refusé", async () => {
      await regularise(10);
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition())).toEqual({ erreur: "Aucun complément à réclamer : le solde est nul ou en faveur du locataire" });
      expect(await plans()).toEqual([]);
    });

    it("mauvais rôle (le locataire), visiteur, autre espace : refusé, aucun échéancier", async () => {
      await regularise();
      const voisin = await banc.creerEspace();
      await banc.agir(locataire);
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition())).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition())).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await proposerEcheancierCharges(espace.org, regularisation, {}, proposition())).toEqual({ erreur: "Accès refusé." });
      expect(await proposerEcheancierCharges(voisin.org, regularisation, {}, proposition())).toEqual({ erreur: "Ce décompte n’est pas accessible." });
      expect(await proposerEcheancierCharges(espace.org, "pas-un-identifiant", {}, proposition())).toEqual({ erreur: "Accès refusé." });
      expect(await plans()).toEqual([]);
    });
  });

  describe("agirEcheancierCharges — accord du locataire, paiement signalé, réception confirmée", () => {
    async function echeancierPublie() {
      await regularise();
      expect((await proposerEcheancierCharges(espace.org, regularisation, {}, proposition())).succes).toBeTruthy();
      etat.revalidations = [];
      return (await plans())[0];
    }
    const journal = () => banc.sql<{ sens: string; montant: number; date: string; libelle: string }>(
      "select sens, montant::float8 as montant, date_piece::text as date, libelle from public.ecritures where bail_id=$1 and categorie='regularisation_charges' and libelle like 'Régularisation de charges · échéance%' order by created_at", [bail]);
    const accepter = (plan: string) => agirEcheancierCharges(espace.org, plan, false, {}, formulaire({ action: "accepter", accord: "on" }));
    const confirmer = (plan: string, champs: Record<string, string | null> = {}) =>
      agirEcheancierCharges(espace.org, plan, true, {}, formulaire({ action: "confirmer", rang: "1", date: aujourdhui, ...champs }));

    it("le locataire accepte depuis son espace : l'accord est daté et porte son compte", async () => {
      const plan = await echeancierPublie();
      await banc.agir(locataire);
      expect(await agirEcheancierCharges(espace.org, plan.id, false, {}, formulaire({ action: "accepter" }))).toEqual({ erreur: "Consultez le PDF et confirmez votre accord sur les dates et montants." });
      expect((await plans())[0].accepte_par).toBeNull();
      expect(await accepter(plan.id)).toEqual({ succes: "Accord enregistré." });
      expect((await plans())[0].accepte_par).toBe(locataire.id);
      expect(etat.revalidations).toEqual([`/espace/${espace.org}`, `/agence/${espace.org}`, `/locataire/${espace.org}`]);
      // Un second accord ne change rien.
      expect(await accepter(plan.id)).toEqual({ succes: "Accord enregistré." });
    });

    it("le propriétaire ne peut ni accepter à la place du locataire, ni agir depuis l'espace locataire", async () => {
      const plan = await echeancierPublie();
      expect(await agirEcheancierCharges(espace.org, plan.id, true, {}, formulaire({ action: "accepter", accord: "on" }))).toEqual({ erreur: "Action indisponible depuis cet espace." });
      expect(await accepter(plan.id)).toEqual({ erreur: "Accès refusé." });
      // Le locataire, lui, ne confirme pas la réception à la place du propriétaire.
      await banc.agir(locataire);
      expect(await agirEcheancierCharges(espace.org, plan.id, false, {}, formulaire({ action: "confirmer", rang: "1", montant: "10", date: aujourdhui }))).toEqual({ erreur: "Action indisponible depuis cet espace." });
      expect(await confirmer(plan.id, { montant: "10" })).toEqual({ erreur: "Accès refusé." });
      expect((await plans())[0].accepte_par).toBeNull();
      expect(await journal()).toEqual([]);
    });

    it("avant l'accord du locataire, aucune réception ne se confirme", async () => {
      const plan = await echeancierPublie();
      expect(await confirmer(plan.id, { montant: "10" })).toEqual({ erreur: "L’échéancier attend l’accord du locataire" });
      expect(await journal()).toEqual([]);
    });

    it("le locataire signale son paiement, le propriétaire confirme la réception : une recette au journal, sans doublon au second envoi", async () => {
      const plan = await echeancierPublie();
      const du = plan.echeances[0].du_cents;
      await banc.agir(locataire);
      await accepter(plan.id);
      expect(await agirEcheancierCharges(espace.org, plan.id, false, {}, formulaire({ action: "declarer", rang: "1" }))).toEqual({ succes: "Paiement signalé au propriétaire. La réception reste à confirmer." });
      expect((await plans())[0].echeances[0].declare_le).not.toBeNull();
      expect(await journal()).toEqual([]);

      await banc.agir(espace.compte);
      const montant = (du / 100).toFixed(2).replace(".", ",");
      expect(await confirmer(plan.id, { montant })).toEqual({ succes: "Réception enregistrée." });
      expect((await plans())[0].echeances[0]).toMatchObject({ recu_cents: du, recu_le: aujourdhui });
      expect(await journal()).toEqual([{ sens: "recette", montant: du / 100, date: aujourdhui, libelle: `Régularisation de charges · échéance 1 · ${plan.id}` }]);
      expect(await confirmer(plan.id, { montant })).toEqual({ succes: "Réception enregistrée." });
      expect(await journal()).toHaveLength(1);
    });

    it("réception : montant absent, supérieur au dû, date à venir ou échéance inconnue : refusés, rien au journal", async () => {
      const plan = await echeancierPublie();
      const du = plan.echeances[0].du_cents;
      await banc.agir(locataire);
      await accepter(plan.id);
      await banc.agir(espace.compte);
      expect(await confirmer(plan.id, { montant: "" })).toEqual({ erreur: "Indiquez le montant total reçu pour cette échéance." });
      expect(await confirmer(plan.id, { montant: "douze" })).toEqual({ erreur: "Indiquez le montant total reçu pour cette échéance." });
      const verifier = { erreur: "Vérifiez le montant total reçu et sa date" };
      expect(await confirmer(plan.id, { montant: ((du + 1) / 100).toFixed(2).replace(".", ",") })).toEqual(verifier);
      expect(await confirmer(plan.id, { montant: "1", date: premiere })).toEqual(verifier);
      expect(await confirmer(plan.id, { montant: "1", rang: "9" })).toEqual({ erreur: "Échéance inconnue" });
      expect(await journal()).toEqual([]);
    });

    it("un autre locataire de l'espace, un voisin, un visiteur : l'échéancier leur est fermé", async () => {
      const plan = await echeancierPublie();
      const autre = await banc.ajouterMembre(espace.org, "locataire");
      const voisin = await banc.creerEspace();
      await banc.agir(autre);
      expect(await accepter(plan.id)).toEqual({ erreur: "Cet échéancier n’est pas accessible." });
      await banc.agir(voisin.compte);
      expect(await agirEcheancierCharges(voisin.org, plan.id, true, {}, formulaire({ action: "confirmer", rang: "1", montant: "1", date: aujourdhui }))).toEqual({ erreur: "Cet échéancier n’est pas accessible." });
      expect(await confirmer(plan.id, { montant: "1" })).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await accepter(plan.id)).toEqual({ erreur: "Accès refusé." });
      expect(await agirEcheancierCharges(espace.org, "pas-un-identifiant", true, {}, formulaire({ action: "confirmer" }))).toEqual({ erreur: "Accès refusé." });
      expect((await plans())[0].accepte_par).toBeNull();
    });
  });
});
