/**
 * Audit des gestes d'argent du propriétaire-bailleur (30/11/2026) : les DÉFAUTS constatés en jouant les actions.
 *
 * Chaque essai écrit le comportement ATTENDU et est marqué `it.fails` : il échoue aujourd'hui (c'est le défaut), donc
 * la suite reste verte et le défaut reste visible. Le jour où le code est corrigé, l'essai réussit, `it.fails` passe au
 * rouge : il suffit alors de remplacer `it.fails` par `it` (et de déplacer l'essai dans le fichier de son thème).
 * Rien n'est corrigé ici : `app/src` n'a pas été touché par l'audit.
 *
 * Garde contre le faux vert : `it.fails` réussit dès que l'essai lève, y compris si sa PRÉPARATION casse. La préparation
 * passe donc par `preparer()`, qui rend `PANNE` au lieu de lever : l'essai se termine alors sans erreur, et `it.fails`
 * le signale en rouge (« censé échouer »), au lieu de masquer la panne.
 *
 * Les actions sont jouées pour de vrai sur la base locale (voir tests/audit-gestes-argent-banc.test.ts).
 * Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 *
 * CORRECTIONS DU 30/11/2026 : les six premiers défauts (retrait du dépôt après le décompte, format du solde, double
 * annulation, double dépense, mois mal écrit, règlement de copropriété sans bail) sont corrigés (code de `src/` et
 * migration 20261130140000). Leurs essais sont passés de `it.fails` à `it`, attendu inchangé : ils doivent maintenant
 * réussir, sur une base où la migration est appliquée ; une préparation en panne les fait échouer. Les commentaires
 * gardent le constat d'origine (ce qui était observé AVANT la correction). Reste en `it.fails` : le fournisseur créé
 * alors que la dépense est refusée (dernier essai).
 */
import { describe, expect, it, vi } from "vitest";
import { URL_BASE, formulaire, ouvrirBanc, pdfFictif } from "./audit-gestes-argent-banc.test";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidations: [] as string[] }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => etat.client }));
vi.mock("next/cache", () => ({ revalidatePath: (chemin: string) => { etat.revalidations.push(chemin); } }));

import { deposerReglementCopropriete } from "@/app/actions/baux";
import { ajouterEcriture, cloturerMois, genererRapport, passerContreEcriture } from "@/app/actions/compta";
import { ajouterDepenseSimple } from "@/app/actions/depense-simple";
import { encaisserDepot, supprimerEncaissementDepot } from "@/app/actions/depot";
import { demarrerRestitution, finaliserDecompte } from "@/app/actions/restitution";

const PANNE = Symbol("préparation en panne");
async function preparer<T>(travail: () => Promise<T>): Promise<T | typeof PANNE> {
  try { return await travail(); } catch (e) { console.error("[audit] préparation en panne :", e); return PANNE; }
}
/** Essai CORRIGÉ (`it`) : une préparation en panne fait échouer l'essai, au lieu de le laisser passer au vert sans rien vérifier. */
const PREPARATION_EN_PANNE = "préparation en panne : l'essai ne prouve rien (voir l'erreur affichée au-dessus)";
const GENERIQUE = /Gerimmo n’a pas pu terminer cette action/;

describe.skipIf(!URL_BASE)("Gestes d'argent — défauts constatés (essais attendus en échec)", () => {
  const banc = ouvrirBanc(etat);

  /** Un bailleur, un bail actif, un dépôt encaissé du montant donné, une restitution démarrée. */
  async function restitutionEnCours(montantDepot: string) {
    const espace = await banc.creerEspace();
    const b = await banc.creerBail(espace.org);
    await banc.agir(espace.compte);
    const encaisse = await encaisserDepot(espace.org, b.bail, {}, formulaire({ montant: montantDepot, date: "2026-01-05", moyen: "virement", cle_envoi: crypto.randomUUID() }));
    if (!encaisse.succes) throw new Error(`dépôt non encaissé : ${encaisse.erreur}`);
    const demarre = await demarrerRestitution(espace.org, b.bail, {}, formulaire({ date_remise_cles: "2026-11-20", conforme: "on" }));
    if (!demarre.succes) throw new Error(`restitution non démarrée : ${demarre.erreur}`);
    const [{ id: encaissement }] = await banc.sql<{ id: string }>("select id from public.depot_encaissements where bail_id=$1", [b.bail]);
    const [{ id: restitution }] = await banc.sql<{ id: string }>("select id from public.restitutions where bail_id=$1", [b.bail]);
    return { espace, b, encaissement, restitution };
  }

  /**
   * IMPORTANT — `supprimerEncaissementDepot` (src/app/actions/depot.ts:88, fonction `supprimer_encaissement_depot`).
   * Scénario : dépôt de 780 € encaissé, restitution démarrée, décompte FINALISÉ (780 € à restituer, sortie écrite au
   * journal). Le bailleur clique ensuite « Retirer l'encaissement » sur la carte « Dépôt de garantie » (le bouton reste
   * affiché après la finalisation : formulaire-depot.tsx:113) et donne un motif.
   * Observé : « Encaissement retiré — le motif est inscrit au journal. » ; le journal porte alors + 780 (dépôt reçu),
   * − 780 (restitution), − 780 (contre-écriture) : le dépôt est à − 780 € et le décompte figé annonce un dépôt de 780 €
   * qui n'est plus encaissé.
   * Attendu : refus, comme `encaisser_depot` refuse d'encaisser après la finalisation (RM-2.7.3, « le décompte est figé » ;
   * la confirmation de l'écran dit elle-même que Gerimmo ne produit pas de décompte rectificatif).
   */
  it("retirer l'encaissement du dépôt est refusé une fois le décompte de restitution finalisé", async () => {
    const pret = await preparer(async () => {
      const r = await restitutionEnCours("780");
      const finalise = await finaliserDecompte(r.espace.org, r.b.bail, r.restitution);
      if (!finalise.succes) throw new Error(`décompte non finalisé : ${finalise.erreur}`);
      return r;
    });
    if (pret === PANNE) throw new Error(PREPARATION_EN_PANNE);
    const retour = await supprimerEncaissementDepot(pret.espace.org, pret.b.bail, pret.encaissement, formulaire({ motif: "Saisi par erreur" }));
    const [{ solde }] = await banc.sql<{ solde: number }>(
      "select coalesce(sum(case when sens='recette' then montant else -montant end),0)::float8 as solde from public.ecritures where bail_id=$1 and categorie='depot_garantie'", [pret.b.bail]);
    expect({ refuse: Boolean(retour.erreur), soldeDuDepotAuJournal: solde }).toEqual({ refuse: true, soldeDuDepotAuJournal: 0 });
  });

  /**
   * MINEUR — `finaliserDecompte` (src/app/actions/restitution.ts:275-276).
   * Scénario : dépôt encaissé de 779,50 €, aucune retenue, « Finaliser le décompte ».
   * Observé : « Décompte finalisé — 779.5 € à restituer au locataire. » (nombre brut, point décimal, un seul chiffre).
   * Attendu : le format monétaire du reste de l'écran (« 779,50 € », lib/ged `eur`), comme la modale de confirmation.
   * La base est juste (solde 779,50) : seul le message est en cause.
   */
  it("le message de finalisation écrit le solde au format monétaire français", async () => {
    const pret = await preparer(() => restitutionEnCours("779,50"));
    if (pret === PANNE) throw new Error(PREPARATION_EN_PANNE);
    // Depuis l'audit des écrans du 05/12 (P-46) : 779,50 € enregistrés pour 780 € prévus au bail, le bailleur confirme
    // ce montant avant de figer (sans confirmation, refus testé dans tests/audit-gestes-argent-depot.test.ts).
    const retour = await finaliserDecompte(pret.espace.org, pret.b.bail, pret.restitution, { depotConfirme: true });
    expect(retour.succes).toMatch(/779,50\s€/);
  });

  /**
   * MINEUR — `passerContreEcriture` (src/app/actions/compta.ts:182-183, fonction `contre_ecriture`).
   * Scénario : « Annuler l'écriture » confirmé deux fois sur la même écriture (double clic, deux onglets).
   * Observé : le second envoi n'écrit rien (index unique `ecritures_une_contre_ecriture_par_origine`), mais répond
   * « Gerimmo n'a pas pu terminer cette action. Réessayez dans un instant… » : une panne est annoncée et un nouvel essai
   * est conseillé, alors que l'écriture est bien annulée et que réessayer échouera toujours.
   * Attendu : un message qui dit que l'écriture est déjà annulée (la fonction `ecriture_annulable_depuis_le_journal`
   * explique déjà les autres refus).
   */
  it("annuler deux fois la même écriture dit qu'elle est déjà annulée, pas qu'une panne est survenue", async () => {
    const pret = await preparer(async () => {
      const espace = await banc.creerEspace();
      const b = await banc.creerBail(espace.org);
      await banc.agir(espace.compte);
      const saisie = await ajouterEcriture(espace.org, {}, formulaire({ categorie: "Travaux", sens: "depense", montant: "120", date_piece: "2026-11-10", date_imputation: "2026-11-10", libelle: "Plombier", lot_id: b.lot, cle_envoi: crypto.randomUUID() }));
      if (!saisie.succes) throw new Error(`écriture non saisie : ${saisie.erreur}`);
      const [{ id }] = await banc.sql<{ id: string }>("select id from public.ecritures where organization_id=$1", [espace.org]);
      const premiere = await passerContreEcriture(espace.org, id, {}, formulaire({ motif: "Doublon" }));
      if (!premiere.succes) throw new Error(`première annulation refusée : ${premiere.erreur}`);
      return { espace, id };
    });
    if (pret === PANNE) throw new Error(PREPARATION_EN_PANNE);
    const second = await passerContreEcriture(pret.espace.org, pret.id, {}, formulaire({ motif: "Doublon" }));
    expect(second.erreur).not.toMatch(GENERIQUE);
  });

  /**
   * MINEUR — `ajouterDepenseSimple` (src/app/actions/depense-simple.ts:9, puis consommations.ts:114-115).
   * Scénario : la même dépense (même fournisseur, même justificatif) est envoyée deux fois.
   * Observé : pas de seconde facture (unicité du justificatif et de la référence par fournisseur), mais le second envoi
   * répond « Gerimmo n'a pas pu terminer cette action. Réessayez dans un instant… » : même faux signal de panne.
   * Attendu : un message qui dit que cette facture est déjà enregistrée.
   */
  it("envoyer deux fois la même dépense dit qu'elle est déjà enregistrée, pas qu'une panne est survenue", async () => {
    const depense = () => formulaire({ fournisseur: "Plomberie fictive", categorie: "entretien", periode_debut: "2026-10-01", periode_fin: "2026-10-31", total: "120,50", document: pdfFictif("Facture plombier octobre", "facture-plombier-octobre.pdf") });
    const pret = await preparer(async () => {
      const espace = await banc.creerEspace();
      const b = await banc.creerBail(espace.org);
      await banc.agir(espace.compte);
      const premiere = await ajouterDepenseSimple(espace.org, b.bien, {}, depense());
      if (!premiere.succes) throw new Error(`première dépense refusée : ${premiere.erreur}`);
      return { espace, b };
    });
    if (pret === PANNE) throw new Error(PREPARATION_EN_PANNE);
    const second = await ajouterDepenseSimple(pret.espace.org, pret.b.bien, {}, depense());
    expect(second.erreur).not.toMatch(GENERIQUE);
  });

  /**
   * MINEUR (important sur les navigateurs sans champ « mois ») — `cloturerMois` et `genererRapport`
   * (src/app/actions/compta.ts:231-232 et 35-36 ; champs `type="month"` de formulaire-compta.tsx:188 et 427).
   * Scénario : le champ `<input type="month">` de « Clôturer le mois » et de « Générer le rapport » est un champ de texte
   * libre dans les navigateurs qui ne connaissent pas ce type ; la personne y tape « 10/2026 ».
   * Observé : « invalid input syntax for type date: "10/2026-01" » (message brut de la base, en anglais), affiché tel quel.
   * Attendu : un refus en français qui dit le format à écrire, avant tout appel à la base.
   * Le comportement du navigateur n'a pas été joué ici : seul le retour de l'action pour cette saisie l'a été.
   */
  it("un mois tapé « 10/2026 » est refusé en français, sans message brut de la base", async () => {
    const pret = await preparer(async () => {
      const espace = await banc.creerEspace();
      await banc.agir(espace.compte);
      return espace;
    });
    if (pret === PANNE) throw new Error(PREPARATION_EN_PANNE);
    const cloture = await cloturerMois(pret.org, {}, formulaire({ mois: "10/2026" }));
    const rapport = await genererRapport(pret.org, crypto.randomUUID(), {}, formulaire({ mois: "10/2026" }));
    expect([cloture.erreur, rapport.erreur].join(" | ")).not.toMatch(/invalid input syntax|date\/time field/);
  });

  /**
   * MINEUR — `deposerReglementCopropriete` (src/app/actions/baux.ts:515-517, branche sans activation).
   * Scénario : le brouillon de bail a été supprimé dans un autre onglet (ou son identifiant n'est pas de cet espace), et
   * le formulaire resté ouvert envoie le règlement de copropriété.
   * Observé : « Règlement de copropriété déposé. » ; le PDF est bien rangé dans les documents de l'espace, mais il n'est
   * rattaché à AUCUN bail : la mise à jour ne trouve aucune ligne et l'action ne le vérifie pas.
   * Attendu : une erreur qui dit que le bail est introuvable (et, idéalement, pas de PDF laissé sans rattachement).
   * Aucune fuite : le bail d'un autre espace n'est pas modifié (vérifié dans tests/audit-gestes-argent-bail.test.ts).
   */
  it("déposer le règlement de copropriété sur un bail introuvable n'annonce pas un succès", async () => {
    const pret = await preparer(async () => {
      const espace = await banc.creerEspace();
      await banc.agir(espace.compte);
      return espace;
    });
    if (pret === PANNE) throw new Error(PREPARATION_EN_PANNE);
    const retour = await deposerReglementCopropriete(pret.org, crypto.randomUUID(), {}, formulaire({ fichier: pdfFictif("Règlement sans bail") }));
    expect(retour.succes).toBeUndefined();
  });

  /**
   * MINEUR — `ajouterDepenseSimple` (src/app/actions/depense-simple.ts:31-35 : la fiche est créée avant le dépôt du justificatif).
   * Scénario : première dépense d'un nouveau fournisseur, avec un justificatif que le dépôt refuse (fichier qui n'est pas
   * un PDF, ou PDF coupé pendant l'envoi).
   * Observé : la dépense est refusée (« Format refusé… »), aucune facture n'est créée, mais la fiche du fournisseur
   * (`contrats_fourniture`, active) est déjà créée et reste, sans facture. Le commentaire du code annonce l'inverse
   * (« Valider tout le formulaire avant de créer le moindre fournisseur »). Un nouvel essai avec un bon fichier réutilise
   * cette fiche : pas de doublon, seulement un fournisseur sans dépense si la personne renonce.
   * Attendu : rien n'est créé tant que le justificatif n'est pas accepté.
   */
  it.fails("une dépense dont le justificatif est refusé ne laisse pas de fournisseur sans facture", async () => {
    const pret = await preparer(async () => {
      const espace = await banc.creerEspace();
      const b = await banc.creerBail(espace.org);
      await banc.agir(espace.compte);
      return { espace, b };
    });
    if (pret === PANNE) return;
    const refusee = await ajouterDepenseSimple(pret.espace.org, pret.b.bien, {}, formulaire({
      fournisseur: "Plomberie fictive", categorie: "entretien", periode_debut: "2026-10-01", periode_fin: "2026-10-31", total: "120,50",
      document: new File(["ceci n'est pas un PDF"], "facture.pdf", { type: "application/pdf" }),
    }));
    const fournisseurs = await banc.sql("select fournisseur from public.contrats_fourniture where organization_id=$1", [pret.espace.org]);
    expect({ refusee: Boolean(refusee.erreur), fournisseurs }).toEqual({ refusee: true, fournisseurs: [] });
  });
});
