/**
 * Audit des gestes d'argent du propriétaire-bailleur (30/11/2026) : le bail et ses loyers.
 *
 *  - `rattacherVersementCaf` (fiche du bail, paiements : « Rattacher ce versement à un mois », « Confirmer le mois ») ;
 *  - `activerBailPapierExistant` (fiche du bail, carte « Bail signé » : « Activer la location ») ;
 *  - `envoyerBailSigne` (même carte, aperçu du bail signé : « Envoyer au locataire ») ;
 *  - `deposerReglementCopropriete` (fiche du bail : dépôt du règlement de copropriété) ;
 *  - `designerRepresentantBail` et `completerPrenomRepresentantBail` (fiche du bail en brouillon, représentant d'une
 *    société bailleresse : « Enregistrer le pouvoir », « Retirer », « Enregistrer le prénom »).
 *
 * Les actions sont jouées pour de vrai sur la base locale (voir tests/audit-gestes-argent-banc.test.ts). L'envoi
 * d'e-mail est remplacé (`@/lib/email`) : aucun envoi réel. Nécessite SUPABASE_DB_URL. Transaction annulée à la fin
 * de chaque essai.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { URL_BASE, empreinteDe, formulaire, ouvrirBanc, pdfFictif, type BailFictif, type Espace } from "./audit-gestes-argent-banc.test";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidations: [] as string[], courriels: [] as Record<string, unknown>[], reponseCourriel: { id: "courriel-fictif" } as Record<string, unknown> }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => etat.client }));
vi.mock("next/cache", () => ({ revalidatePath: (chemin: string) => { etat.revalidations.push(chemin); } }));
vi.mock("@/lib/email", () => ({ envoyerEmail: async (courriel: Record<string, unknown>) => { etat.courriels.push(courriel); return etat.reponseCourriel; } }));

import { activerBailPapierExistant, deposerReglementCopropriete, envoyerBailSigne } from "@/app/actions/baux";
import { rattacherVersementCaf } from "@/app/actions/loyers";
import { completerPrenomRepresentantBail, designerRepresentantBail } from "@/app/actions/personnes-bail";

describe.skipIf(!URL_BASE)("Gestes d'argent — bail et loyers", () => {
  const banc = ouvrirBanc(etat);
  let espace: Espace;
  let b: BailFictif;
  beforeAll(() => { vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://gerimmo.exemple.invalid"); });
  afterAll(() => { vi.unstubAllEnvs(); });
  beforeEach(() => { etat.courriels = []; etat.reponseCourriel = { id: "courriel-fictif" }; });

  /** Une fiche de document PDF posée directement en base (hors RLS), sans octets : pour les gestes qui lisent la fiche. */
  async function fiche(org: string, type: string, titre: string) {
    return (await banc.sql<{ id: string }>(
      "insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte) values($1::uuid,$2,$3,$1::uuid::text||'/'||gen_random_uuid()||'.pdf','application/pdf',1000,encode(sha256(gen_random_uuid()::text::bytea),'hex')) returning id", [org, type, titre]))[0].id;
  }

  // ───────────────────────── Aide au logement ─────────────────────────
  describe("rattacherVersementCaf — rattacher une aide au logement ancienne à son mois", () => {
    /** Octobre et novembre appelés (840 €), et une aide de 210 € enregistrée avant que le mois soit demandé (mois vide). */
    async function aideSansMois(mode = "caf") {
      espace = await banc.creerEspace();
      b = await banc.creerBail(espace.org);
      await banc.sql("insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) select $1,$2,d::date,(d+interval '4 days')::date,780,60,840 from generate_series('2026-10-01'::date,'2026-11-01'::date,interval '1 month') d", [espace.org, b.bail]);
      const id = await banc.horsRls(async (db) => {
        // Un versement d'avant la migration du mois d'aide : il n'existe plus de chemin d'écran pour en créer un.
        await db.query("set local session_replication_role = 'replica'");
        const { rows } = await db.query("insert into public.encaissements(organization_id,bail_id,montant,date_paiement,mode) values($1,$2,210,'2026-11-05',$3) returning id", [espace.org, b.bail, mode]);
        await db.query("set local session_replication_role = 'origin'");
        return rows[0].id as string;
      });
      await banc.agir(espace.compte);
      return id;
    }
    const versement = async (id: string) => (await banc.sql<{ mois: string | null; date: string; montant: number }>(
      "select mois_caf::text as mois, date_paiement::text as date, montant::float8 as montant from public.encaissements where id=$1", [id]))[0];
    const traces = (id: string) => banc.sql<{ mois: string }>("select details->>'mois' as mois from public.audit_log where action='mois_aide_logement_rattache' and details->>'encaissement_id'=$1", [id]);

    it("mois choisi : le mois est enregistré, la date et le montant du versement ne changent pas, le geste est tracé", async () => {
      const id = await aideSansMois();
      const retour = await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-10-01" }));
      expect(retour).toEqual({ succes: "Mois rattaché. La date et le montant du versement restent inchangés." });
      expect(await versement(id)).toEqual({ mois: "2026-10-01", date: "2026-11-05", montant: 210 });
      expect(await traces(id)).toEqual([{ mois: "2026-10-01" }]);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/baux/${b.bail}`, `/espace/${espace.org}/baux/${b.bail}`, `/locataire/${espace.org}/loyers`]);
    });

    it("double envoi du même mois : même réponse, une seule trace ; un autre mois ensuite est refusé (choix définitif)", async () => {
      const id = await aideSansMois();
      await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-10-01" }));
      expect(await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-10-01" }))).toEqual({ succes: "Mois rattaché. La date et le montant du versement restent inchangés." });
      expect(await traces(id)).toHaveLength(1);
      expect(await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-11-01" }))).toEqual({ erreur: "Le mois de ce versement est déjà renseigné." });
      expect(await versement(id)).toMatchObject({ mois: "2026-10-01" });
    });

    it("mois absent, mal formé ou hors des échéances du bail : refusé, le versement reste sans mois", async () => {
      const id = await aideSansMois();
      for (const mois of [null, "", "2026-10", "2026-10-15", "2026-13-01", "octobre"]) {
        expect(await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: mois })), String(mois)).toEqual({ erreur: "Choisissez un mois couvert." });
      }
      expect(await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-09-01" }))).toEqual({ erreur: "Le mois concerné doit correspondre à une échéance due de ce bail." });
      expect(await versement(id)).toMatchObject({ mois: null });
      expect(etat.revalidations).toEqual([]);
    });

    it("un règlement qui n'est pas une aide ne se rattache pas", async () => {
      const id = await aideSansMois("virement");
      expect(await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-10-01" }))).toEqual({ erreur: "Versement d’aide au logement introuvable." });
      expect(await versement(id)).toMatchObject({ mois: null });
    });

    it("mauvais rôle, visiteur, autre espace : accès refusé, le versement reste sans mois", async () => {
      const id = await aideSansMois();
      const voisin = await banc.creerEspace();
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-10-01" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-10-01" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await rattacherVersementCaf(espace.org, b.bail, id, formulaire({ mois_caf: "2026-10-01" }))).toEqual({ erreur: "Accès refusé." });
      expect(await rattacherVersementCaf(voisin.org, b.bail, id, formulaire({ mois_caf: "2026-10-01" }))).toEqual({ erreur: "Accès refusé." });
      expect(await versement(id)).toMatchObject({ mois: null });
    });
  });

  // ───────────────────────── Bail signé sur papier ─────────────────────────
  describe("activerBailPapierExistant — activer une location dont le bail signé est déjà déposé", () => {
    /** Un brouillon complet (logement détenu à 100 %, entrée passée) qui porte déjà son PDF signé sans être actif. */
    async function brouillonAvecPdf() {
      espace = await banc.creerEspace();
      b = await banc.creerBail(espace.org, { etat: "brouillon" });
      const bailleur = (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,prenom) values($1,'BAILLEUR','Fictif') returning id", [espace.org]))[0].id;
      await banc.sql("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2020-01-01')", [espace.org, b.lot, bailleur]);
      await banc.sql("update public.lots set surface_m2=45 where id=$1", [b.lot]);
      const document = await fiche(espace.org, "bail", "Bail signé");
      await banc.sql("update public.baux set document_signe=$2, date_debut='2024-11-01' where id=$1", [b.bail, document]);
      await banc.agir(espace.compte);
      return document;
    }
    const bail = async () => (await banc.sql<{ etat: string; lot: string }>("select b.etat::text as etat, l.etat::text as lot from public.baux b join public.lots l on l.id=b.lot_id where b.id=$1", [b.bail]))[0];

    it("le bail devient actif, le logement passe à « loué », les écrans du bail sont rafraîchis", async () => {
      await brouillonAvecPdf();
      expect(await bail()).toEqual({ etat: "brouillon", lot: "disponible" });
      const retour = await activerBailPapierExistant(espace.org, b.bail);
      expect(retour).toEqual({ succes: "Le bail est actif." });
      expect(await bail()).toEqual({ etat: "actif", lot: "loue" });
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/baux/${b.bail}`, `/espace/${espace.org}/baux/${b.bail}`]);
    });

    it("double envoi : le second trouve un bail déjà actif et demande de recharger, sans rien changer", async () => {
      await brouillonAvecPdf();
      await activerBailPapierExistant(espace.org, b.bail);
      expect(await activerBailPapierExistant(espace.org, b.bail)).toEqual({ erreur: "Rechargez la fiche pour vérifier le bail signé." });
      expect(await bail()).toEqual({ etat: "actif", lot: "loue" });
    });

    it("brouillon sans PDF signé, ou logement incomplet (surface manquante) : refusé, le bail reste en brouillon", async () => {
      const document = await brouillonAvecPdf();
      await banc.sql("update public.lots set surface_m2=null where id=$1", [b.lot]);
      expect(await activerBailPapierExistant(espace.org, b.bail)).toEqual({ erreur: "Mise en location bloquée : Surface manquante" });
      expect(await bail()).toEqual({ etat: "brouillon", lot: "disponible" });
      await banc.sql("update public.baux set document_signe=null where id=$1", [b.bail]);
      expect(await activerBailPapierExistant(espace.org, b.bail)).toEqual({ erreur: "Rechargez la fiche pour vérifier le bail signé." });
      expect(await bail()).toEqual({ etat: "brouillon", lot: "disponible" });
      // La base refuse d'ailleurs qu'un brouillon porte autre chose qu'un PDF de bail.
      const autre = await fiche(espace.org, "autre", "Pièce quelconque");
      await expect(banc.sql("update public.baux set document_signe=$2 where id=$1", [b.bail, autre])).rejects.toThrow(/PDF du bail inaccessible/);
      expect(document).toBeTruthy();
    });

    it("mauvais rôle, visiteur, autre espace : refusé, le bail reste en brouillon", async () => {
      await brouillonAvecPdf();
      const voisin = await banc.creerEspace();
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await activerBailPapierExistant(espace.org, b.bail)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await activerBailPapierExistant(espace.org, b.bail)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await activerBailPapierExistant(espace.org, b.bail)).toEqual({ erreur: "Accès refusé." });
      expect(await activerBailPapierExistant(voisin.org, b.bail)).toEqual({ erreur: "Rechargez la fiche pour vérifier le bail signé." });
      expect(await bail()).toEqual({ etat: "brouillon", lot: "disponible" });
    });
  });

  describe("envoyerBailSigne — prévenir le locataire que son bail signé est disponible", () => {
    async function bailSigne(options: { etat?: "actif" | "brouillon"; emailLocataire?: string | null } = {}) {
      espace = await banc.creerEspace();
      b = await banc.creerBail(espace.org, { etat: options.etat ?? "actif", nom: "Studio <Lilas>", emailLocataire: options.emailLocataire === undefined ? "locataire@example.com" : options.emailLocataire });
      const document = await fiche(espace.org, "bail", "Bail signé");
      await banc.sql("update public.baux set document_signe=$2 where id=$1", [b.bail, document]);
      await banc.agir(espace.compte);
      return document;
    }
    const envoyeLe = async () => (await banc.sql<{ le: string | null }>("select signe_envoye_le::text as le from public.baux where id=$1", [b.bail]))[0].le;

    it("un e-mail part au locataire avec le lien de son espace, et l'envoi est mémorisé sur le bail", async () => {
      const document = await bailSigne();
      const retour = await envoyerBailSigne(espace.org, b.bail);
      expect(retour).toEqual({ succes: "Bail envoyé à locataire@example.com." });
      expect(etat.courriels).toHaveLength(1);
      expect(etat.courriels[0]).toMatchObject({
        to: "locataire@example.com", subject: "Votre bail signé est disponible",
        cleIdempotence: `bail-signe/${b.bail}/${document}`,
        contexteMetier: { type: "bail_signe", acteur: espace.compte.id, id: b.bail, document },
      });
      const html = String(etat.courriels[0].html);
      expect(html).toContain(`https://gerimmo.exemple.invalid/locataire/${espace.org}/documents`);
      // Le nom du logement est échappé dans l'e-mail.
      expect(html).toContain("Studio &lt;Lilas&gt;");
      expect(html).not.toContain("<Lilas>");
      expect(await envoyeLe()).not.toBeNull();
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/baux/${b.bail}`]);
    });

    it("renvoi : même clé d'envoi (le service ne double pas), la première date d'envoi est conservée", async () => {
      await bailSigne();
      await envoyerBailSigne(espace.org, b.bail);
      const premiere = await envoyeLe();
      expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ succes: "Bail envoyé à locataire@example.com." });
      expect(etat.courriels).toHaveLength(2);
      expect(etat.courriels[1].cleIdempotence).toBe(etat.courriels[0].cleIdempotence);
      expect(await envoyeLe()).toBe(premiere);
    });

    it("service d'e-mail en échec : le message le dit, rien n'est mémorisé", async () => {
      await bailSigne();
      etat.reponseCourriel = { erreur: "Transport fictif indisponible." };
      expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ erreur: "Transport fictif indisponible. Le bail reste disponible dans « Mes documents » du locataire." });
      expect(await envoyeLe()).toBeNull();
    });

    it("locataire sans e-mail, bail en brouillon, bail sans PDF, site non configuré : refusés sans envoi", async () => {
      await bailSigne({ emailLocataire: null });
      expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ erreur: "Le locataire n’a pas d’e-mail renseigné." });
      await bailSigne({ etat: "brouillon" });
      expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ erreur: "Le bail n’est pas actif." });
      await bailSigne();
      await banc.sql("update public.baux set document_signe=null where id=$1", [b.bail]);
      expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ erreur: "Aucun bail signé déposé." });
      await bailSigne();
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
      try {
        expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ erreur: "L’adresse publique du site n’est pas configurée (NEXT_PUBLIC_SITE_URL) : l’e-mail, qui doit porter un lien, n’a pas été envoyé." });
      } finally { vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://gerimmo.exemple.invalid"); }
      expect(etat.courriels).toEqual([]);
    });

    it("mauvais rôle, visiteur, autre espace : refusé, aucun e-mail", async () => {
      await bailSigne();
      const voisin = await banc.creerEspace();
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await envoyerBailSigne(espace.org, b.bail)).toEqual({ erreur: "Accès refusé." });
      expect(await envoyerBailSigne(voisin.org, b.bail)).toEqual({ erreur: "Aucun bail signé déposé." });
      expect(etat.courriels).toEqual([]);
      expect(await envoyeLe()).toBeNull();
    });
  });

  describe("deposerReglementCopropriete — joindre le règlement de copropriété au bail", () => {
    async function brouillon() {
      espace = await banc.creerEspace();
      b = await banc.creerBail(espace.org, { etat: "brouillon" });
      await banc.agir(espace.compte);
    }
    const reglement = async (bail = b.bail) => (await banc.sql<{ id: string | null }>("select reglement_copropriete as id from public.baux where id=$1", [bail]))[0].id;
    const documents = (org = espace.org) => banc.sql<{ id: string; titre: string; storage_path: string; empreinte: string; deposited_by: string }>(
      "select id, titre, storage_path, empreinte, deposited_by::text from public.documents where organization_id=$1 and type='reglement_copropriete'", [org]);

    it("PDF complet : le fichier est rangé dans les documents de l'espace et rattaché au bail", async () => {
      await brouillon();
      const pdf = pdfFictif("Règlement de copropriété fictif", "reglement.pdf");
      const retour = await deposerReglementCopropriete(espace.org, b.bail, {}, formulaire({ fichier: pdf }));
      expect(retour).toEqual({ succes: "Règlement de copropriété déposé." });
      const [document] = await documents();
      expect(document).toMatchObject({ titre: "Règlement de copropriété", empreinte: await empreinteDe(pdf), deposited_by: espace.compte.id });
      expect(document.storage_path.startsWith(`${espace.org}/`)).toBe(true);
      expect(banc.stockage.has(`documents/${document.storage_path}`)).toBe(true);
      expect(await reglement()).toBe(document.id);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/baux/${b.bail}`, `/espace/${espace.org}/baux/${b.bail}`]);
    });

    it("le même règlement déposé sur un second bail est réutilisé, sans copie", async () => {
      await brouillon();
      await deposerReglementCopropriete(espace.org, b.bail, {}, formulaire({ fichier: pdfFictif("Règlement commun") }));
      const second = await banc.creerBail(espace.org, { etat: "brouillon" });
      const retour = await deposerReglementCopropriete(espace.org, second.bail, {}, formulaire({ fichier: pdfFictif("Règlement commun") }));
      expect(retour).toEqual({ succes: "Règlement de copropriété déposé. Le règlement déjà enregistré a été réutilisé, sans copie supplémentaire." });
      expect(await documents()).toHaveLength(1);
      expect(await reglement(second.bail)).toBe(await reglement());
    });

    it("sans fichier, image, ou PDF coupé : refusé, rien n'est rangé ni rattaché", async () => {
      await brouillon();
      expect(await deposerReglementCopropriete(espace.org, b.bail, {}, formulaire({}))).toEqual({ erreur: "Choisissez le PDF." });
      const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])], "page1.png", { type: "image/png" });
      expect(await deposerReglementCopropriete(espace.org, b.bail, {}, formulaire({ fichier: png }))).toEqual({ erreur: "Règlement de copropriété se dépose en PDF complet — une image d’une page ne vaut pas le document." });
      const coupe = new File(["%PDF-1.7\ncoupé en route"], "reglement.pdf", { type: "application/pdf" });
      expect((await deposerReglementCopropriete(espace.org, b.bail, {}, formulaire({ fichier: coupe }))).erreur).toMatch(/^Ce PDF est incomplet/);
      expect(await documents()).toEqual([]);
      expect(await reglement()).toBeNull();
      expect(banc.stockage.size).toBe(0);
    });

    it("mauvais rôle, visiteur, autre espace : refusé, rien n'est rangé ni rattaché", async () => {
      await brouillon();
      const voisin = await banc.creerEspace();
      const pdf = () => formulaire({ fichier: pdfFictif("Règlement refusé") });
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await deposerReglementCopropriete(espace.org, b.bail, {}, pdf())).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await deposerReglementCopropriete(espace.org, b.bail, {}, pdf())).toEqual({ erreur: "Accès refusé." });
      await banc.agir(voisin.compte);
      expect(await deposerReglementCopropriete(espace.org, b.bail, {}, pdf())).toEqual({ erreur: "Accès refusé." });
      // En nommant SON espace avec le bail d'autrui : le bail d'autrui n'est pas touché et rien n'entre dans ses documents.
      // (Le message rendu dans ce cas est examiné dans tests/audit-gestes-defauts-argent.test.ts.)
      await deposerReglementCopropriete(voisin.org, b.bail, {}, pdf());
      expect(await documents()).toEqual([]);
      expect(await reglement()).toBeNull();
    });
  });

  // ───────────────────────── Représentant d'une société bailleresse ─────────────────────────
  describe("designerRepresentantBail et completerPrenomRepresentantBail — qui signe pour la société", () => {
    let societe: string;
    let representant: string;
    let justificatif: string;

    /** Une SCI détient le logement ; son gérant a une fiche ; le pouvoir (PDF) est rangé au dossier de la société. */
    async function sci(type: "proprietaire_direct" | "agence" = "proprietaire_direct") {
      espace = await banc.creerEspace(type);
      b = await banc.creerBail(espace.org, { etat: "brouillon" });
      societe = (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,qualite) values($1,'SCI FICTIVE','SCI') returning id", [espace.org]))[0].id;
      representant = (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,prenom,qualite) values($1,'GERANT','Camille','Personne physique') returning id", [espace.org]))[0].id;
      await banc.sql("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2020-01-01')", [espace.org, b.lot, societe]);
      justificatif = await fiche(espace.org, "justificatif", "Pouvoir du gérant");
      await banc.sql("insert into public.document_liens(organization_id,document_id,entite,entite_id) values($1,$2,'personne',$3)", [espace.org, justificatif, societe]);
      await banc.agir(espace.compte);
    }
    const pouvoirs = () => banc.sql<{ personne: string; justificatif: string; par: string; fin: string | null }>(
      "select personne_id::text as personne, justificatif_id::text as justificatif, confirme_par::text as par, fin_validite::text as fin from public.representations_bail where bail_id=$1 and societe_id=$2", [b.bail, societe]);
    const pouvoir = (champs: Record<string, string | null> = {}) => formulaire({ verifie: "on", personne: representant, justificatif, ...champs });

    it("designer : le pouvoir est enregistré pour ce bail, avec la personne, le justificatif et qui l'a confirmé", async () => {
      await sci();
      const retour = await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir());
      expect(retour).toEqual({ succes: "Pouvoir enregistré pour ce bail." });
      expect(await pouvoirs()).toEqual([{ personne: representant, justificatif, par: espace.compte.id, fin: null }]);
      const traces = await banc.sql<{ r: string }>("select details->>'representant' as r from public.audit_log where organization_id=$1 and action='representation_bail'", [espace.org]);
      expect(traces).toEqual([{ r: representant }]);
      expect(etat.revalidations).toContain(`/espace/${espace.org}/baux/${b.bail}`);
    });

    it("designer : double envoi sans doublon, puis « Retirer » enlève le pouvoir", async () => {
      await sci();
      await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir());
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir())).toEqual({ succes: "Pouvoir enregistré pour ce bail." });
      expect(await pouvoirs()).toHaveLength(1);
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, formulaire({ operation: "retirer" }))).toEqual({ succes: "Pouvoir retiré." });
      expect(await pouvoirs()).toEqual([]);
    });

    it("designer : saisie incomplète, locataire désigné, justificatif d'une autre fiche, bail déjà actif : refusés, aucun pouvoir", async () => {
      await sci();
      const incomplet = { erreur: "Choisissez la personne et son justificatif, puis confirmez la vérification." };
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir({ verifie: null }))).toEqual(incomplet);
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir({ personne: null }))).toEqual(incomplet);
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir({ justificatif: null }))).toEqual(incomplet);
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir({ personne: b.locataire }))).toEqual({ erreur: "Vérifiez la personne physique, son rôle et la date du pouvoir." });
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir({ fin: "2020-01-01" }))).toEqual({ erreur: "Vérifiez la personne physique, son rôle et la date du pouvoir." });
      const ailleurs = await fiche(espace.org, "justificatif", "Pièce d'une autre fiche");
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir({ justificatif: ailleurs }))).toEqual({ erreur: "Joignez un justificatif PDF du pouvoir à la fiche de la société." });
      expect(await designerRepresentantBail(espace.org, b.bail, representant, {}, pouvoir())).toEqual({ erreur: "Cette société ne détient pas ce logement." });
      await banc.sql("update public.baux set etat='actif' where id=$1", [b.bail]);
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir())).toEqual({ erreur: "Ce brouillon n’est plus accessible." });
      expect(await pouvoirs()).toEqual([]);
    });

    it("designer : mauvais rôle, visiteur, autre espace, et gestionnaire d'agence (geste réservé au bailleur) : refusés", async () => {
      await sci();
      const voisin = await banc.creerEspace();
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir())).toEqual({ erreur: "Ce brouillon n’est plus accessible." });
      await banc.agir(null);
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir())).toEqual({ erreur: "Ce brouillon n’est plus accessible." });
      await banc.agir(voisin.compte);
      expect(await designerRepresentantBail(voisin.org, b.bail, societe, {}, pouvoir())).toEqual({ erreur: "Ce brouillon n’est plus accessible." });
      expect(await pouvoirs()).toEqual([]);
      await sci("agence");
      expect(await designerRepresentantBail(espace.org, b.bail, societe, {}, pouvoir())).toEqual({ erreur: "Bail inaccessible" });
      expect(await pouvoirs()).toEqual([]);
    });

    const prenom = async (id: string) => (await banc.sql<{ prenom: string | null }>("select prenom from public.persons where id=$1", [id]))[0].prenom;
    async function ficheSansPrenom() {
      await sci();
      return (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,qualite) values($1,'ANCIENNE FICHE','Personne physique') returning id", [espace.org]))[0].id;
    }

    it("compléter le prénom : la fiche ancienne reçoit son prénom, les écrans du bail et de la fiche sont rafraîchis", async () => {
      const id = await ficheSansPrenom();
      const retour = await completerPrenomRepresentantBail(espace.org, b.bail, id, {}, formulaire({ prenom: "  Dominique " }));
      expect(retour).toEqual({ succes: "Prénom enregistré." });
      expect(await prenom(id)).toBe("Dominique");
      expect(etat.revalidations).toContain(`/espace/${espace.org}/personnes/${id}`);
      expect(etat.revalidations).toContain(`/espace/${espace.org}/baux/${b.bail}`);
    });

    it("compléter le prénom : double envoi, prénom vide ou trop long, société, fiche inconnue : refusés sans écraser", async () => {
      const id = await ficheSansPrenom();
      const longueur = { erreur: "Indiquez un prénom de 100 caractères au plus." };
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, id, {}, formulaire({ prenom: "   " }))).toEqual(longueur);
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, id, {}, formulaire({ prenom: "a".repeat(101) }))).toEqual(longueur);
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, "pas-un-identifiant", {}, formulaire({ prenom: "Dominique" }))).toEqual({ erreur: "Fiche introuvable." });
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, societe, {}, formulaire({ prenom: "Dominique" }))).toEqual({ erreur: "La fiche de cette personne n’est plus disponible." });
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, crypto.randomUUID(), {}, formulaire({ prenom: "Dominique" }))).toEqual({ erreur: "La fiche de cette personne n’est plus disponible." });
      expect(await prenom(id)).toBeNull();
      await completerPrenomRepresentantBail(espace.org, b.bail, id, {}, formulaire({ prenom: "Dominique" }));
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, id, {}, formulaire({ prenom: "Autre" }))).toEqual({ erreur: "Le prénom est déjà renseigné. Rechargez le bail pour sélectionner cette personne." });
      expect(await prenom(id)).toBe("Dominique");
    });

    it("compléter le prénom : mauvais rôle, visiteur, autre espace, gestionnaire d'agence : refusés, la fiche ne change pas", async () => {
      const id = await ficheSansPrenom();
      const voisin = await banc.creerEspace();
      const refus = { erreur: "Ce brouillon n’est plus accessible." };
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, id, {}, formulaire({ prenom: "Dominique" }))).toEqual(refus);
      await banc.agir(null);
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, id, {}, formulaire({ prenom: "Dominique" }))).toEqual(refus);
      await banc.agir(voisin.compte);
      expect(await completerPrenomRepresentantBail(voisin.org, b.bail, id, {}, formulaire({ prenom: "Dominique" }))).toEqual(refus);
      // Le voisin part de SON brouillon et vise la fiche d'autrui : la fiche n'est pas de son espace.
      const chezLui = await banc.creerBail(voisin.org, { etat: "brouillon" });
      expect(await completerPrenomRepresentantBail(voisin.org, chezLui.bail, id, {}, formulaire({ prenom: "Dominique" }))).toEqual({ erreur: "La fiche de cette personne n’est plus disponible." });
      expect(await prenom(id)).toBeNull();
      await sci("agence");
      const autre = (await banc.sql<{ id: string }>("insert into public.persons(organization_id,nom,qualite) values($1,'ANCIENNE FICHE','Personne physique') returning id", [espace.org]))[0].id;
      expect(await completerPrenomRepresentantBail(espace.org, b.bail, autre, {}, formulaire({ prenom: "Dominique" }))).toEqual(refus);
      expect(await prenom(autre)).toBeNull();
    });
  });
});
