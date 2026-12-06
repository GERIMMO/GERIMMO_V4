/**
 * Audit des gestes d'argent du propriétaire-bailleur (30/11/2026) : le dépôt de garantie.
 *
 *  - `supprimerEncaissementDepot` (fiche du bail, carte « Dépôt de garantie », lien « Retirer » puis bouton « Retirer »
 *    avec son motif) : retire un encaissement du dépôt et contre-passe son écriture au journal ;
 *  - `finaliserDecompte` (fiche du bail, carte « Restitution du dépôt », bouton « Finaliser le décompte ») : fige le
 *    décompte, calcule le solde et écrit la restitution au journal.
 *
 * Les actions sont jouées pour de vrai sur la base locale (voir tests/audit-gestes-argent-banc.test.ts) : garde d'accès
 * de production, RLS, déclencheurs. Chaque essai relit la base hors RLS pour vérifier ce qui est réellement enregistré.
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { describe, expect, it, vi } from "vitest";
import { URL_BASE, formulaire, ouvrirBanc, type BailFictif, type Espace } from "./audit-gestes-argent-banc.test";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidations: [] as string[] }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => etat.client }));
vi.mock("next/cache", () => ({ revalidatePath: (chemin: string) => { etat.revalidations.push(chemin); } }));

import { encaisserDepot, supprimerEncaissementDepot } from "@/app/actions/depot";
import { demarrerRestitution, finaliserDecompte } from "@/app/actions/restitution";

describe.skipIf(!URL_BASE)("Gestes d'argent — dépôt de garantie", () => {
  const banc = ouvrirBanc(etat);
  let espace: Espace;
  let b: BailFictif;

  /** Un espace de bailleur, un bail actif, et le dépôt de 780 € encaissé par le geste réel. */
  async function depotEncaisse() {
    espace = await banc.creerEspace();
    b = await banc.creerBail(espace.org);
    await banc.agir(espace.compte);
    const encaisse = await encaisserDepot(espace.org, b.bail, {}, formulaire({ montant: "780", date: "2026-01-05", moyen: "virement", cle_envoi: crypto.randomUUID() }));
    expect(encaisse).toEqual({ succes: "Encaissement enregistré." });
    const [{ id }] = await banc.sql<{ id: string }>("select id from public.depot_encaissements where bail_id=$1", [b.bail]);
    etat.revalidations = [];
    return id;
  }
  const journal = () => banc.sql<{ sens: string; montant: number; contre: boolean; motif: string | null }>(
    "select sens, montant::float8 as montant, contre_ecriture_de is not null as contre, motif from public.ecritures where bail_id=$1 and categorie='depot_garantie' order by created_at, contre_ecriture_de nulls first", [b.bail]);
  const encaissements = async () => (await banc.sql<{ n: number }>("select count(*)::int as n from public.depot_encaissements where bail_id=$1", [b.bail]))[0].n;

  describe("supprimerEncaissementDepot — retirer un encaissement du dépôt", () => {
    it("avec un motif : l'encaissement disparaît, le journal porte une contre-écriture motivée, l'écran est rafraîchi", async () => {
      const enc = await depotEncaisse();
      expect(await journal()).toEqual([{ sens: "recette", montant: 780, contre: false, motif: null }]);

      const retour = await supprimerEncaissementDepot(espace.org, b.bail, enc, formulaire({ motif: "Saisi deux fois par erreur" }));

      expect(retour).toEqual({ succes: "Encaissement retiré — le motif est inscrit au journal." });
      expect(await encaissements()).toBe(0);
      const lignes = await journal();
      expect(lignes).toHaveLength(2);
      expect(lignes[0]).toEqual({ sens: "recette", montant: 780, contre: false, motif: null });
      // La contre-écriture annule le montant (signe opposé ou sens opposé) et porte le motif saisi à l'écran.
      expect(lignes[1].contre).toBe(true);
      expect(lignes[1].motif).toBe("Saisi deux fois par erreur");
      const solde = lignes.reduce((s, l) => s + (l.sens === "recette" ? l.montant : -l.montant), 0);
      expect(solde).toBe(0);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/baux/${b.bail}`, `/agence/${espace.org}/comptabilite`]);
    });

    it("sans motif (ou motif fait d'espaces) : refusé avant toute écriture", async () => {
      const enc = await depotEncaisse();
      const attendu = { erreur: "Dites pourquoi vous retirez cet encaissement : le motif reste au journal." };
      expect(await supprimerEncaissementDepot(espace.org, b.bail, enc)).toEqual(attendu);
      expect(await supprimerEncaissementDepot(espace.org, b.bail, enc, formulaire({ motif: "   " }))).toEqual(attendu);
      expect(await encaissements()).toBe(1);
      expect(await journal()).toHaveLength(1);
      expect(etat.revalidations).toEqual([]);
    });

    it("double envoi : le second dit que l'encaissement est introuvable et n'écrit pas de seconde contre-écriture", async () => {
      const enc = await depotEncaisse();
      await supprimerEncaissementDepot(espace.org, b.bail, enc, formulaire({ motif: "Doublon" }));
      const second = await supprimerEncaissementDepot(espace.org, b.bail, enc, formulaire({ motif: "Doublon" }));
      expect(second).toEqual({ erreur: "Encaissement de dépôt introuvable" });
      expect(await journal()).toHaveLength(2);
    });

    it("mauvais rôle (un locataire de l'espace) ou personne non connectée : accès refusé, rien ne bouge", async () => {
      const enc = await depotEncaisse();
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await supprimerEncaissementDepot(espace.org, b.bail, enc, formulaire({ motif: "Essai" }))).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await supprimerEncaissementDepot(espace.org, b.bail, enc, formulaire({ motif: "Essai" }))).toEqual({ erreur: "Accès refusé." });
      expect(await encaissements()).toBe(1);
      expect(await journal()).toHaveLength(1);
    });

    it("autre espace : le bailleur d'un espace voisin ne retire pas l'encaissement, même en nommant son propre espace", async () => {
      const enc = await depotEncaisse();
      const voisin = await banc.creerEspace();
      await banc.agir(voisin.compte);
      // En se réclamant de l'espace visé : la garde d'accès refuse.
      expect(await supprimerEncaissementDepot(espace.org, b.bail, enc, formulaire({ motif: "Essai" }))).toEqual({ erreur: "Accès refusé." });
      // En se réclamant de SON espace avec l'identifiant de l'encaissement d'autrui : la base ne trouve rien à retirer.
      expect(await supprimerEncaissementDepot(voisin.org, b.bail, enc, formulaire({ motif: "Essai" }))).toEqual({ erreur: "Encaissement de dépôt introuvable" });
      expect(await encaissements()).toBe(1);
      expect(await journal()).toHaveLength(1);
    });
  });

  describe("finaliserDecompte — finaliser le décompte de restitution", () => {
    /** Le dépôt est encaissé, puis la restitution est démarrée par le geste réel (clés remises, sortie conforme). */
    async function restitutionEnCours() {
      await depotEncaisse();
      const demarre = await demarrerRestitution(espace.org, b.bail, {}, formulaire({ date_remise_cles: "2026-11-20", conforme: "on" }));
      expect(demarre).toEqual({ succes: "Restitution démarrée." });
      etat.revalidations = [];
      return (await banc.sql<{ id: string }>("select id from public.restitutions where bail_id=$1", [b.bail]))[0].id;
    }
    const restitution = async (id: string) => (await banc.sql<{ statut: string; solde: number | null; depot: number; impayes: number; emise: boolean }>(
      "select statut, solde::float8 as solde, depot::float8 as depot, impayes::float8 as impayes, date_emission is not null as emise from public.restitutions where id=$1", [id]))[0];
    const alertes = (id: string) => banc.sql<{ type: string; titre: string }>(
      "select type, titre from public.alerts where details->>'restitution_id'=$1 and closed_at is null and type in ('decompte','decompte_lrar') order by type", [id]);

    it("dépôt de 780 € sans retenue ni impayé : décompte figé, 780 € à restituer, sortie du dépôt écrite au journal, alerte d'envoi ouverte", async () => {
      const id = await restitutionEnCours();
      expect(await restitution(id)).toMatchObject({ statut: "en_cours", solde: null, depot: 780, impayes: 0 });

      const retour = await finaliserDecompte(espace.org, b.bail, id);

      // Correction du 30/11 (D2) : le solde au format monétaire de l'écran (espace insécable avant « € »).
      expect(retour).toEqual({ succes: "Décompte finalisé — 780,00\u00A0€ à restituer au locataire." });
      expect(await restitution(id)).toEqual({ statut: "finalise", solde: 780, depot: 780, impayes: 0, emise: true });
      expect(await journal()).toEqual([
        { sens: "recette", montant: 780, contre: false, motif: null },
        { sens: "depense", montant: 780, contre: false, motif: null },
      ]);
      expect(await alertes(id)).toEqual([{ type: "decompte", titre: "Décompte de restitution à envoyer" }]);
      expect(etat.revalidations).toEqual([`/agence/${espace.org}/baux/${b.bail}`, `/agence/${espace.org}/comptabilite`]);
    });

    it("impayés supérieurs au dépôt : le message annonce une créance, rien ne sort du dépôt au journal", async () => {
      await depotEncaisse();
      // Deux termes de 840 € appelés et jamais réglés : 1 680 € d'impayés pour 780 € de dépôt.
      await banc.sql("insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) select $1,$2,d::date,(d+interval '4 days')::date,780,60,840 from generate_series('2026-09-01'::date,'2026-10-01'::date,interval '1 month') d", [espace.org, b.bail]);
      expect(await demarrerRestitution(espace.org, b.bail, {}, formulaire({ date_remise_cles: "2026-11-20", conforme: "on" }))).toEqual({ succes: "Restitution démarrée." });
      const [{ id }] = await banc.sql<{ id: string }>("select id from public.restitutions where bail_id=$1", [b.bail]);
      expect(await restitution(id)).toMatchObject({ depot: 780, impayes: 1680 });

      const retour = await finaliserDecompte(espace.org, b.bail, id);

      expect(retour).toEqual({ succes: "Décompte finalisé — créance de 900,00\u00A0€ sur le locataire." });
      expect(await restitution(id)).toMatchObject({ statut: "finalise", solde: -900 });
      expect(await journal()).toEqual([{ sens: "recette", montant: 780, contre: false, motif: null }]);
      expect(await alertes(id)).toEqual([{ type: "decompte", titre: "Solde de tout compte : créance sur le locataire" }]);
    });

    it("double envoi : le second est refusé, une seule sortie du dépôt au journal", async () => {
      const id = await restitutionEnCours();
      await finaliserDecompte(espace.org, b.bail, id);
      expect(await finaliserDecompte(espace.org, b.bail, id)).toEqual({ erreur: "Décompte déjà finalisé" });
      expect((await journal()).filter((l) => l.sens === "depense")).toHaveLength(1);
      expect(await alertes(id)).toHaveLength(1);
    });

    it("mauvais rôle ou personne non connectée : accès refusé, le décompte reste en cours", async () => {
      const id = await restitutionEnCours();
      await banc.agir(await banc.ajouterMembre(espace.org, "locataire"));
      expect(await finaliserDecompte(espace.org, b.bail, id)).toEqual({ erreur: "Accès refusé." });
      await banc.agir(null);
      expect(await finaliserDecompte(espace.org, b.bail, id)).toEqual({ erreur: "Accès refusé." });
      expect(await restitution(id)).toMatchObject({ statut: "en_cours", solde: null });
      expect(await journal()).toHaveLength(1);
    });

    it("autre espace : un bailleur voisin ne finalise pas le décompte d'autrui", async () => {
      const id = await restitutionEnCours();
      const voisin = await banc.creerEspace();
      await banc.agir(voisin.compte);
      expect(await finaliserDecompte(espace.org, b.bail, id)).toEqual({ erreur: "Accès refusé." });
      // En nommant son propre espace : la garde passe, la base refuse (le décompte n'est pas de son espace).
      expect(await finaliserDecompte(voisin.org, b.bail, id)).toEqual({ erreur: "Accès refusé" });
      expect(await restitution(id)).toMatchObject({ statut: "en_cours", solde: null });
    });

    // Audit des écrans du 05/12/2026, P-46 (bloquant) : 780 € prévus au bail, aucun versement enregistré. Le décompte
    // ne se fige pas sans une confirmation explicite que le locataire n'a rien versé.
    it("dépôt prévu au bail mais non enregistré : refus lisible sans confirmation, rien n'est figé", async () => {
      espace = await banc.creerEspace();
      b = await banc.creerBail(espace.org);
      await banc.agir(espace.compte);
      expect(await demarrerRestitution(espace.org, b.bail, {}, formulaire({ date_remise_cles: "2026-11-20", conforme: "on" }))).toEqual({ succes: "Restitution démarrée." });
      const [{ id }] = await banc.sql<{ id: string }>("select id from public.restitutions where bail_id=$1", [b.bail]);
      expect(await restitution(id)).toMatchObject({ statut: "en_cours", depot: 0 });

      expect(await finaliserDecompte(espace.org, b.bail, id)).toEqual({
        erreur: "Le bail prévoit 780,00 € de dépôt de garantie et aucun versement n'est enregistré : confirmez ce montant avant de finaliser.",
      });
      expect(await finaliserDecompte(espace.org, b.bail, id, { depotConfirme: false })).toHaveProperty("erreur");
      expect(await restitution(id)).toMatchObject({ statut: "en_cours", solde: null, emise: false });
      expect(await alertes(id)).toEqual([]);
    });

    it("dépôt prévu au bail mais non enregistré : avec la confirmation, le décompte se fige sur 0 €", async () => {
      espace = await banc.creerEspace();
      b = await banc.creerBail(espace.org);
      await banc.agir(espace.compte);
      await demarrerRestitution(espace.org, b.bail, {}, formulaire({ date_remise_cles: "2026-11-20", conforme: "on" }));
      const [{ id }] = await banc.sql<{ id: string }>("select id from public.restitutions where bail_id=$1", [b.bail]);

      expect(await finaliserDecompte(espace.org, b.bail, id, { depotConfirme: true })).toEqual({ succes: "Décompte finalisé — 0,00 € à restituer au locataire." });
      expect(await restitution(id)).toMatchObject({ statut: "finalise", solde: 0, depot: 0 });
    });

    it("dépôt enregistré en entier : aucune confirmation demandée (le geste habituel ne change pas)", async () => {
      const id = await restitutionEnCours();
      expect(await finaliserDecompte(espace.org, b.bail, id)).toHaveProperty("succes");
    });

    it("identifiant inconnu : refus lisible", async () => {
      await restitutionEnCours();
      expect(await finaliserDecompte(espace.org, b.bail, crypto.randomUUID())).toEqual({ erreur: "Restitution introuvable" });
    });
  });
});
