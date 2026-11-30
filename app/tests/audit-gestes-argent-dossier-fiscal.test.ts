/**
 * Audit des gestes d'argent du propriétaire-bailleur (30/11/2026) : l'attestation d'assurance et la situation fiscale.
 *
 *  - `validerAttestation` (fiche d'une personne, dossier : « Valider l'attestation ») : l'attestation d'assurance
 *    déposée par le locataire est marquée vérifiée, l'alerte « à vérifier » se ferme ;
 *  - `enregistrerProfilFiscal` (Comptabilité, récapitulatif fiscal : « Enregistrer la situation fiscale ») : le régime
 *    d'imposition du propriétaire pour une année, conservé version après version.
 *
 * Les actions sont jouées pour de vrai sur la base locale (voir tests/audit-gestes-argent-banc.test.ts).
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { describe, expect, it, vi } from "vitest";
import { URL_BASE, formulaire, ouvrirBanc, type BailFictif, type Espace } from "./audit-gestes-argent-banc.test";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidations: [] as string[] }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => etat.client }));
vi.mock("next/cache", () => ({ revalidatePath: (chemin: string) => { etat.revalidations.push(chemin); } }));

import { validerAttestation } from "@/app/actions/dossier";
import { enregistrerProfilFiscal } from "@/app/actions/profil-fiscal";

describe.skipIf(!URL_BASE)("Gestes d'argent — attestation d'assurance et situation fiscale", () => {
  const banc = ouvrirBanc(etat);
  let espace: Espace;
  let b: BailFictif;

  describe("validerAttestation — valider l'attestation d'assurance du locataire", () => {
    /** Une attestation d'assurance rangée au dossier du locataire, et son alerte « à vérifier » ouverte. */
    async function attestationAVerifier(type = "attestation_assurance") {
      espace = await banc.creerEspace();
      b = await banc.creerBail(espace.org);
      const document = (await banc.sql<{ id: string }>(
        "insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte) values($1::uuid,$2,'Attestation 2026',$1::uuid::text||'/'||gen_random_uuid()||'.pdf','application/pdf',1000,encode(sha256(gen_random_uuid()::text::bytea),'hex')) returning id", [espace.org, type]))[0].id;
      await banc.sql("insert into public.document_liens(organization_id,document_id,entite,entite_id) values($1,$2,'personne',$3)", [espace.org, document, b.locataire]);
      await banc.sql("insert into public.alerts(organization_id,type,criticite,titre,details) values($1,'attestation_a_verifier','normale','Attestation d’assurance à vérifier',jsonb_build_object('document_id',$2::text,'person_id',$3::text))", [espace.org, document, b.locataire]);
      await banc.agir(espace.compte);
      return document;
    }
    const lire = async (document: string) => (await banc.sql<{ verifie: boolean; par: string | null }>("select verifie_le is not null as verifie, verifie_par::text as par from public.documents where id=$1", [document]))[0];
    const alertes = (document: string) => banc.sql<{ statut: string; action: string | null }>("select statut::text as statut, closed_action as action from public.alerts where type='attestation_a_verifier' and details->>'document_id'=$1", [document]);

    it("l'attestation est marquée vérifiée par la personne connectée, l'alerte se ferme, la fiche est rafraîchie", async () => {
      const document = await attestationAVerifier();
      const retour = await validerAttestation(espace.org, b.locataire, document);
      expect(retour).toEqual({ succes: "Attestation validée — le locataire le voit dans son espace." });
      expect(await lire(document)).toEqual({ verifie: true, par: espace.compte.id });
      expect(await alertes(document)).toEqual([{ statut: "fermee", action: "Attestation vérifiée et validée" }]);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/personnes/${b.locataire}`]);
    });

    it("double envoi : le second dit que l'attestation est déjà validée", async () => {
      const document = await attestationAVerifier();
      await validerAttestation(espace.org, b.locataire, document);
      expect(await validerAttestation(espace.org, b.locataire, document)).toEqual({ erreur: "Cette attestation est déjà validée" });
    });

    it("une pièce qui n'est pas une attestation, ou une version remplacée, ne se valide pas", async () => {
      const autre = await attestationAVerifier("justificatif");
      expect(await validerAttestation(espace.org, b.locataire, autre)).toEqual({ erreur: "Attestation introuvable" });
      expect(await lire(autre)).toEqual({ verifie: false, par: null });
      const ancienne = await attestationAVerifier();
      await banc.sql("insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte,remplace_id) values($1::uuid,'attestation_assurance','Attestation 2027',$1::uuid::text||'/'||gen_random_uuid()||'.pdf','application/pdf',1000,encode(sha256(gen_random_uuid()::text::bytea),'hex'),$2)", [espace.org, ancienne]);
      expect(await validerAttestation(espace.org, b.locataire, ancienne)).toEqual({ erreur: "Une version plus récente a été déposée — validez la dernière" });
      expect(await lire(ancienne)).toEqual({ verifie: false, par: null });
    });

    it("mauvais rôle (un locataire de l'espace), visiteur, autre espace : refusé, l'attestation reste à vérifier", async () => {
      const document = await attestationAVerifier();
      const voisin = await banc.creerEspace();
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await validerAttestation(espace.org, b.locataire, document)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await validerAttestation(espace.org, b.locataire, document)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await validerAttestation(espace.org, b.locataire, document)).toEqual({ erreur: "Accès refusé." });
      expect(await validerAttestation(voisin.org, b.locataire, document)).toEqual({ erreur: "Attestation introuvable" });
      expect(await lire(document)).toEqual({ verifie: false, par: null });
      expect(await alertes(document)).toEqual([{ statut: "ouverte", action: null }]);
    });
  });

  describe("enregistrerProfilFiscal — la situation fiscale du propriétaire pour une année", () => {
    let proprietaire: string;

    /** Un propriétaire (personne physique, ou société) qui détient le logement depuis 2025. */
    async function detenteur(qualite = "Personne physique", type: "proprietaire_direct" | "agence" = "proprietaire_direct") {
      espace = await banc.creerEspace(type);
      b = await banc.creerBail(espace.org);
      proprietaire = (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,prenom,qualite) values($1,'DETENTEUR','Fictif',$2) returning id", [espace.org, qualite]))[0].id;
      await banc.sql("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2025-01-01')", [espace.org, b.lot, proprietaire]);
      await banc.agir(espace.compte);
    }
    const profils = () => banc.sql<{ version: number; imposition: string; nue: string; meublee: string; justification: string; auteur: string }>(
      "select version, imposition, location_nue as nue, location_meublee as meublee, justification, auteur::text from public.fiscal_profils_detenteurs where person_id=$1 and annee=2026 order by version", [proprietaire]);
    const saisie = (champs: Record<string, string | null> = {}) => formulaire({ confirme: "oui", imposition: "ir", location_nue: "reel", location_meublee: "non_concerne", justification: "  Déclaration 2025 vérifiée ", ...champs });
    const SUCCES = { succes: "Situation fiscale enregistrée pour cette année. Les versions précédentes sont conservées." };

    it("enregistre le régime du propriétaire pour l'année, au nom de la personne connectée, et rafraîchit les écrans fiscaux", async () => {
      await detenteur();
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie())).toEqual(SUCCES);
      expect(await profils()).toEqual([{ version: 1, imposition: "ir", nue: "reel", meublee: "non_concerne", justification: "Déclaration 2025 vérifiée", auteur: espace.compte.id }]);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/comptabilite/fiscal`, `/agence/${espace.org}/loyers`, `/espace/${espace.org}/comptabilite/fiscal`, `/espace/${espace.org}/loyers`]);
    });

    it("double envoi identique : une seule version ; une correction ajoute une version sans effacer la première", async () => {
      await detenteur();
      await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie());
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie())).toEqual(SUCCES);
      expect(await profils()).toHaveLength(1);
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie({ location_nue: "micro" }))).toEqual(SUCCES);
      expect((await profils()).map((p) => [p.version, p.nue])).toEqual([[1, "reel"], [2, "micro"]]);
    });

    it("sans confirmation, année invalide, justification absente, régime impossible : refusés, rien n'est enregistré", async () => {
      await detenteur();
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie({ confirme: null }))).toEqual({ erreur: "Confirmez la situation fiscale pour cette année." });
      for (const annee of [1969, 2201, 2026.5, Number.NaN]) expect(await enregistrerProfilFiscal(espace.org, proprietaire, annee, {}, saisie()), String(annee)).toEqual({ erreur: "Année invalide." });
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie({ justification: " a " }))).toEqual({ erreur: "Indiquez la référence de votre vérification" });
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie({ imposition: "is" }))).toEqual({ erreur: "L’impôt sur les sociétés concerne la société propriétaire" });
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie({ imposition: "forfait" }))).toEqual({ erreur: "Régime fiscal invalide" });
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2024, {}, saisie())).toEqual({ erreur: "Aucune détention enregistrée pour ce propriétaire cette année" });
      expect(await profils()).toEqual([]);
      expect(etat.revalidations).toEqual([]);
    });

    it("une société ne choisit pas le régime micro ; à l'impôt sur les sociétés, ses locations sont « non concernées »", async () => {
      await detenteur("SCI");
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie({ imposition: "is", location_nue: "micro" }))).toEqual({ erreur: "Le régime micro ne se choisit pas pour cette société" });
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie({ imposition: "is", location_nue: "reel" }))).toEqual(SUCCES);
      expect(await profils()).toMatchObject([{ version: 1, imposition: "is", nue: "non_concerne", meublee: "non_concerne" }]);
    });

    it("réservé au propriétaire direct : gestionnaire d'agence, locataire, visiteur et voisin sont refusés", async () => {
      await detenteur();
      const voisin = await banc.creerEspace();
      const refus = { erreur: "Accès refusé." };
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie())).toEqual(refus);
      await banc.agir(null);
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie())).toEqual(refus);
      await banc.agir(voisin.compte);
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie())).toEqual(refus);
      // En nommant son propre espace avec la fiche d'autrui : la fiche n'est pas de son espace.
      expect(await enregistrerProfilFiscal(voisin.org, proprietaire, 2026, {}, saisie())).toEqual({ erreur: "Propriétaire introuvable dans cet espace." });
      expect(await profils()).toEqual([]);
      await detenteur("Personne physique", "agence");
      expect(await enregistrerProfilFiscal(espace.org, proprietaire, 2026, {}, saisie())).toEqual(refus);
      expect(await profils()).toEqual([]);
    });
  });
});
