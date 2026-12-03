/**
 * AUDIT DES GESTES (30/11/2026) — L'ÉTAT DES LIEUX : mentions du document, régénération de la grille, retrait d'un
 * relevé de compteur ou d'une clé.
 *
 * Chaque essai appelle l'action serveur elle-même, avec un compte fictif connecté, sur la base locale, puis relit la
 * base. Banc : `audit-gestes-parc-banc.test.ts` (client Supabase simulé sur la connexion du test, sous le rôle et le
 * jeton du compte ; `verifierGerant` n'est pas simulée). Les défauts constatés sont dans `audit-gestes-defauts-parc.test.ts`.
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterMembre, annuler, banc, creer, creerEspace, creerLocation, debuter, fermerBanc, formulaire, lire, oublierAppels, ouvrirBanc, seConnecter, urlBase, type Location } from "./audit-gestes-parc-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import { enregistrerMentionsEdl, regenererGrilleEdl, supprimerCle, supprimerCompteur } from "@/app/actions/edl";

const REFUS = { erreur: "Accès refusé." };
const FIGE = "Cet état des lieux est signé — il est figé, compteurs et clés compris.";
const HORS_BAIL = "Cet état des lieux n’appartient pas à ce bail. Rien n’a été enregistré : rouvrez-le depuis la fiche de son bail.";

describe.skipIf(!urlBase)("gestes de l'état des lieux joués pour de vrai (actions serveur sur la base locale)", () => {
  let org: string, gerant: string, location: Location, edl: string;
  let voisin: { org: string; gerant: string }, edlVoisin: string;

  const creerEdl = (o: string, bail: string, type: "entree" | "sortie" = "entree") =>
    creer("insert into public.etats_des_lieux(organization_id,bail_id,type,date_edl) values($1,$2,$3,current_date-100) returning id", [o, bail, type]);
  const signer = (id: string) => lire("update public.etats_des_lieux set etat='signe', signe_le=now() where id=$1 returning id", [id]);
  const mentions = (id = edl) => lire(
    "select etat::text, to_char(date_edl,'YYYY-MM-DD') date_edl, personnes_presentes, observations, detecteur_fumee_present, detecteur_fumee_etat, attestation_assurance_fournie, adresse_restitution_depot from public.etats_des_lieux where id=$1",
    [id]
  );

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    ({ org, gerant } = await creerEspace("proprietaire_direct", "Espace fictif des états des lieux"));
    location = await creerLocation(org);
    edl = await creerEdl(org, location.bail);
    voisin = await creerEspace("proprietaire_direct", "Espace fictif voisin");
    edlVoisin = await creerEdl(voisin.org, (await creerLocation(voisin.org)).bail);
    seConnecter(gerant);
  });
  afterEach(annuler);

  // ───────────────────────────────────────── Mentions ─────────────────────────────────────────
  describe("enregistrerMentionsEdl — « Enregistrer les mentions »", () => {
    const entree = (champs: Record<string, string | null> = {}) => formulaire({
      personnes_presentes: "Léa Martin, locataire ; Paul Durand, bailleur", observations: "Néant", date_edl: "2026-03-02",
      detecteur_fumee_present: "oui", detecteur_fumee_etat: "Fonctionne, testé sur place", attestation_assurance_fournie: "non", ...champs,
    });

    it("entrée : les mentions sont enregistrées et relues en base", async () => {
      // Audit Codex du 02/12/2026 (PA-EDL-11) : la réponse rend les valeurs relues dans la ligne écrite, que le formulaire
      // affiche après sa remise à zéro (les deux sélecteurs revenaient à « Choisir ») ; les deux adresses sont rafraîchies.
      expect(await enregistrerMentionsEdl(org, location.bail, edl, "entree", {}, entree())).toEqual({
        succes: "Mentions du document enregistrées.",
        valeurs: {
          date_edl: "2026-03-02", personnes_presentes: "Léa Martin, locataire ; Paul Durand, bailleur", observations: "Néant",
          detecteur_fumee_present: "oui", detecteur_fumee_etat: "Fonctionne, testé sur place", attestation_assurance_fournie: "non",
        },
      });
      expect(await mentions()).toEqual([{
        etat: "brouillon", date_edl: "2026-03-02", personnes_presentes: "Léa Martin, locataire ; Paul Durand, bailleur", observations: "Néant",
        detecteur_fumee_present: true, detecteur_fumee_etat: "Fonctionne, testé sur place", attestation_assurance_fournie: false, adresse_restitution_depot: null,
      }]);
      expect(banc.revalidations).toEqual([`/agence/${org}/baux/${location.bail}/edl/${edl}`, `/espace/${org}/baux/${location.bail}/edl/${edl}`]);
      // Sans date saisie, la date existante est gardée, et c'est elle que la réponse rend.
      expect(await enregistrerMentionsEdl(org, location.bail, edl, "entree", {}, entree({ date_edl: "", detecteur_fumee_present: "non", attestation_assurance_fournie: "oui", observations: "Trace d'humidité au plafond de la salle d'eau" }))).toMatchObject({
        succes: "Mentions du document enregistrées.",
        valeurs: { date_edl: "2026-03-02", detecteur_fumee_present: "non", attestation_assurance_fournie: "oui", observations: "Trace d'humidité au plafond de la salle d'eau" },
      });
      expect(await mentions()).toMatchObject([{ date_edl: "2026-03-02", detecteur_fumee_present: false, attestation_assurance_fournie: true, observations: "Trace d'humidité au plafond de la salle d'eau" }]);
    });

    it("sortie : l'adresse du nouveau domicile est exigée, puis enregistrée", async () => {
      const sortie = await creerEdl(org, location.bail, "sortie");
      const saisie = { personnes_presentes: "Léa Martin", observations: "Néant" };
      expect((await enregistrerMentionsEdl(org, location.bail, sortie, "sortie", {}, formulaire(saisie))).erreur).toBe("L’adresse du nouveau domicile ou du lieu d’hébergement du locataire est obligatoire.");
      expect(await enregistrerMentionsEdl(org, location.bail, sortie, "sortie", {}, formulaire({ ...saisie, adresse_restitution_depot: " 3 rue des Fictifs, 69003 Lyon " }))).toEqual({
        succes: "Mentions du document enregistrées.",
        valeurs: { date_edl: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), personnes_presentes: "Léa Martin", observations: "Néant", adresse_restitution_depot: "3 rue des Fictifs, 69003 Lyon" },
      });
      expect(await mentions(sortie)).toMatchObject([{ personnes_presentes: "Léa Martin", observations: "Néant", adresse_restitution_depot: "3 rue des Fictifs, 69003 Lyon", detecteur_fumee_present: null }]);
    });

    it("refuse une saisie incomplète, une date future ou impossible : rien n'est écrit, la saisie est rendue", async () => {
      const avant = await mentions();
      oublierAppels();
      for (const [champs, message] of [
        [{ personnes_presentes: " " }, /personnes présentes et les observations sont obligatoires/],
        [{ observations: "" }, /personnes présentes et les observations sont obligatoires/],
        [{ detecteur_fumee_present: "" }, /détecteur de fumée, son état et l'attestation d'assurance sont obligatoires/],
        [{ detecteur_fumee_etat: "" }, /détecteur de fumée, son état et l'attestation d'assurance sont obligatoires/],
        [{ attestation_assurance_fournie: null }, /détecteur de fumée, son état et l'attestation d'assurance sont obligatoires/],
        [{ date_edl: "2999-01-01" }, /Vérifiez la date de l’état des lieux/],
        [{ date_edl: "2026-02-30" }, /Vérifiez la date de l’état des lieux/],
      ] as const) {
        const rendu = await enregistrerMentionsEdl(org, location.bail, edl, "entree", {}, entree(champs));
        expect(rendu.erreur, JSON.stringify(champs)).toMatch(message);
        expect(rendu.valeurs).toBeDefined();
      }
      expect(banc.appels.filter((a) => a.startsWith("update:"))).toEqual([]);
      expect(await mentions()).toEqual(avant);
    });

    it("état des lieux signé : les mentions sont figées, avec un message clair", async () => {
      await signer(edl);
      const avant = await mentions();
      expect(await enregistrerMentionsEdl(org, location.bail, edl, "entree", {}, entree())).toEqual({ erreur: "Cet état des lieux est signé — ses mentions sont figées." });
      expect(await mentions()).toEqual(avant);
    });

    it("refuse le locataire, le visiteur, le gérant d'un autre espace ; l'état des lieux du voisin reste intact", async () => {
      const avant = await mentions();
      for (const compte of [location.compteLocataire, voisin.gerant, null]) {
        seConnecter(compte);
        expect(await enregistrerMentionsEdl(org, location.bail, edl, "entree", {}, entree())).toEqual(REFUS);
      }
      expect(await mentions()).toEqual(avant);
      seConnecter(gerant);
      const chezVoisin = await mentions(edlVoisin);
      await enregistrerMentionsEdl(org, location.bail, edlVoisin, "entree", {}, entree());
      expect(await mentions(edlVoisin)).toEqual(chezVoisin);
    });
  });

  // ───────────────────────────────────────── Grille ─────────────────────────────────────────
  describe("regenererGrilleEdl — « Générer la grille », « Régénérer la grille depuis les pièces du lot »", () => {
    const lignes = (id = edl) => lire("select categorie, piece, libelle, etat::text, commentaire from public.edl_lignes where edl_id=$1 order by ordre", [id]);

    it("sans pièce déclarée : sept éléments généraux ; avec pièces et équipement : sept par pièce, plus l'équipement", async () => {
      expect(await regenererGrilleEdl(org, location.bail, edl, {}, formulaire())).toEqual({ succes: "Grille régénérée depuis les pièces du lot (7 lignes)." });
      expect((await lignes()).map((l) => `${l.categorie}:${l.libelle}`)).toEqual(
        ["Sols", "Murs", "Plafonds", "Fenêtres et volets", "Portes", "Prises électriques", "Éclairage et interrupteurs"].map((e) => `general:${e}`)
      );

      await lire("insert into public.lot_pieces(lot_id,organization_id,nom,ordre) values($1,$2,'Entrée',0),($1,$2,'Chambre',1) returning id", [location.lot, org]);
      const four = await creer("insert into public.equipements_catalogue(organization_id,nom) values($1,'Four') returning id", [org]);
      await lire("insert into public.lot_equipements(lot_id,equipement_id) values($1,$2) returning lot_id", [location.lot, four]);
      expect(await regenererGrilleEdl(org, location.bail, edl, {}, formulaire())).toEqual({ succes: "Grille régénérée depuis les pièces du lot (15 lignes)." });
      const grille = await lignes();
      expect(grille).toHaveLength(15);
      expect(grille.slice(0, 7).every((l) => l.categorie === "piece" && l.piece === "Entrée")).toBe(true);
      expect(grille.slice(7, 14).every((l) => l.categorie === "piece" && l.piece === "Chambre")).toBe(true);
      expect(grille[14]).toMatchObject({ categorie: "equipement", libelle: "Four" });
      expect(banc.revalidations).toContain(`/agence/${org}/baux/${location.bail}/edl/${edl}`);
    });

    it("double envoi : la grille n'est pas doublée ; régénérer REMPLACE les états déjà saisis (l'écran en avertit)", async () => {
      await regenererGrilleEdl(org, location.bail, edl, {}, formulaire());
      await lire("update public.edl_lignes set etat='bon', commentaire='Rayure' where edl_id=$1 returning id", [edl]);
      await regenererGrilleEdl(org, location.bail, edl, {}, formulaire());
      const grille = await lignes();
      expect(grille).toHaveLength(7);
      expect(grille.every((l) => l.etat === null && l.commentaire === null)).toBe(true);
    });

    it("état des lieux signé : la grille ne se régénère pas et reste telle quelle", async () => {
      await regenererGrilleEdl(org, location.bail, edl, {}, formulaire());
      await lire("update public.edl_lignes set etat='bon' where edl_id=$1 returning id", [edl]);
      await signer(edl);
      expect(await regenererGrilleEdl(org, location.bail, edl, {}, formulaire())).toEqual({ erreur: "La grille ne se régénère pas sur un EDL signé" });
      expect((await lignes()).map((l) => l.etat)).toEqual(Array(7).fill("bon"));
    });

    it("refuse l'état des lieux d'un autre espace, le locataire et le visiteur", async () => {
      await lire("insert into public.edl_lignes(organization_id,edl_id,categorie,libelle,etat) values($1,$2,'general','Sols','bon') returning id", [voisin.org, edlVoisin]);
      // PA-EDL-02 (02/12/2026) : l'action vérifie, avant la base, que l'état des lieux est celui du bail de l'adresse dans
      // cet espace ; celui du voisin ne l'est pas. (La base refusait aussi : « Accès refusé ».)
      expect(await regenererGrilleEdl(org, location.bail, edlVoisin, {}, formulaire())).toEqual({ erreur: HORS_BAIL });
      expect(await lignes(edlVoisin)).toEqual([{ categorie: "general", piece: null, libelle: "Sols", etat: "bon", commentaire: null }]);
      for (const compte of [location.compteLocataire, null]) {
        seConnecter(compte);
        expect(await regenererGrilleEdl(org, location.bail, edl, {}, formulaire())).toEqual(REFUS);
      }
      expect(await lignes()).toEqual([]);
    });
  });

  // ───────────────────────────────────────── Compteurs et clés ─────────────────────────────────────────
  describe("supprimerCompteur / supprimerCle — « Retirer » un relevé de compteur, une clé", () => {
    const compteur = (id = edl, o = org) => creer("insert into public.edl_compteurs(organization_id,edl_id,type,numero,releve) values($1,$2,'eau_froide','C-001',123.5) returning id", [o, id]);
    const cle = (id = edl, o = org) => creer("insert into public.edl_cles(organization_id,edl_id,libelle,nombre,reference) values($1,$2,'Porte d''entrée',2,'A12') returning id", [o, id]);
    const reste = async (table: "edl_compteurs" | "edl_cles", id: string) => (await lire(`select 1 from public.${table} where id=$1`, [id])).length;

    it("retire le relevé et la clé : les lignes disparaissent de la base", async () => {
      const [c, k, autreCle] = [await compteur(), await cle(), await cle()];
      expect(await supprimerCompteur(org, location.bail, edl, c)).toEqual({ succes: "Relevé retiré." });
      expect(await supprimerCle(org, location.bail, edl, k)).toEqual({ succes: "Clé retirée." });
      expect([await reste("edl_compteurs", c), await reste("edl_cles", k), await reste("edl_cles", autreCle)]).toEqual([0, 0, 1]);
      expect(banc.revalidations).toContain(`/agence/${org}/baux/${location.bail}/edl/${edl}`);
    });

    it("état des lieux signé : compteurs et clés sont figés", async () => {
      const [c, k] = [await compteur(), await cle()];
      await signer(edl);
      expect(await supprimerCompteur(org, location.bail, edl, c)).toEqual({ erreur: FIGE });
      expect(await supprimerCle(org, location.bail, edl, k)).toEqual({ erreur: FIGE });
      expect([await reste("edl_compteurs", c), await reste("edl_cles", k)]).toEqual([1, 1]);
    });

    it("la garde ne se contourne pas en désignant un AUTRE état des lieux, encore en brouillon : rien n'est retiré", async () => {
      const [c, k] = [await compteur(), await cle()];
      await signer(edl);
      const brouillon = await creerEdl(org, location.bail, "sortie");
      const refusCompteur = await supprimerCompteur(org, location.bail, brouillon, c);
      const refusCle = await supprimerCle(org, location.bail, brouillon, k);
      // PA-EDL-02 (02/12/2026) : le relevé et la clé doivent être de l'état des lieux désigné ; ils ne le sont pas, rien
      // n'est retiré avant même la garde de la base (qui refusait : « État des lieux signé : il est figé… »).
      expect(refusCompteur.erreur).toBe("Ce relevé n'a pas pu être retiré : il n'est plus dans cet état des lieux. Rechargez la page.");
      expect(refusCle.erreur).toBe("Cette clé n'a pas pu être retirée : elle n'est plus dans cet état des lieux. Rechargez la page.");
      expect([await reste("edl_compteurs", c), await reste("edl_cles", k)]).toEqual([1, 1]);
    });

    it("le relevé et la clé d'un autre espace ne sont pas retirés ; ni le locataire ni le visiteur n'agissent", async () => {
      const [cVoisin, kVoisin] = [await compteur(edlVoisin, voisin.org), await cle(edlVoisin, voisin.org)];
      await supprimerCompteur(org, location.bail, edl, cVoisin);
      await supprimerCle(org, location.bail, edl, kVoisin);
      expect([await reste("edl_compteurs", cVoisin), await reste("edl_cles", kVoisin)]).toEqual([1, 1]);
      const [c, k] = [await compteur(), await cle()];
      for (const compte of [location.compteLocataire, await ajouterMembre(voisin.org, "agent"), null]) {
        seConnecter(compte);
        expect(await supprimerCompteur(org, location.bail, edl, c)).toEqual(REFUS);
        expect(await supprimerCle(org, location.bail, edl, k)).toEqual(REFUS);
      }
      expect([await reste("edl_compteurs", c), await reste("edl_cles", k)]).toEqual([1, 1]);
    });
  });
});
