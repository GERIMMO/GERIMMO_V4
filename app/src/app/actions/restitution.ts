"use server";
import { resoudreDepotsFormulaire } from "@/lib/depot-direct";


import { sansJargon } from "@/lib/erreurs";
import { revalidatePath } from "next/cache";
import { verifierGerant } from "@/lib/ged-acces";
import { eur } from "@/lib/ged";
import { depotPrevuNonEnregistre } from "@/lib/depot-prevu";
import { preparerFichierGed, type FichierPrepareGed } from "@/lib/ged-depot";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { erreurDuChamp, lireDecimalFacultatif, lireMontant } from "@/lib/saisie-montant";
import { estRefusFichierDejaDepose, PIECE_DEPOSEE_PAR_UN_AUTRE } from "@/lib/justificatif-retenue";

// Le Storage n'est pas transactionnel : quand la règle métier refuse la
// retenue, l'octet est déjà monté. Sans fiche il est déjà illisible (la policy
// du bucket exige un document vivant), mais il porte des données du locataire :
// il part dans la file de purge physique, vidée par le Super Admin. Échec
// éventuel ignoré — l'agent doit lire le refus métier, pas un incident de
// ménage.
async function abandonnerPiece(
  supabase: Awaited<ReturnType<typeof verifierGerant>>["supabase"],
  piece: FichierPrepareGed
): Promise<void> {
  await supabase.rpc("purger_fichier_sans_fiche", { p_storage_path: piece.chemin });
}

// Reprise du lot D3 (B1, décision Q49) : le fichier choisi est DÉJÀ rangé dans Documents (un devis unique pour plusieurs
// réparations, l'état des lieux de sortie…). Un même fichier ne se dépose qu'une fois par espace : on rattache donc la
// pièce existante à la retenue, sans copie. La base vérifie que cette pièce est du même espace, lisible par la personne
// connectée et pas rangée dans le dossier d'une autre personne, d'un autre bail ou d'un autre logement (migrations
// 20261124200000 et 20261124220000).
const PIECE_DEJA_RANGEE = "Ce fichier est déjà dans vos documents : il a été rattaché à cette retenue, sans copie supplémentaire.";

// Seconde reprise du lot D3 (point 2) : le refus d'un dépôt NOUVEAU. Si la base répond « fichier identique déjà
// présent » alors que l'écran n'avait trouvé aucun doublon, c'est que la pièce existe mais que la personne connectée ne
// la lit pas (agent limité à son portefeuille, pièce déposée par un collègue) : on lui dit à qui s'adresser.
function refusDuDepot(message: string): string {
  return estRefusFichierDejaDepose(message) ? PIECE_DEPOSEE_PAR_UN_AUTRE : sansJargon(message);
}

export type EtatRestit = {
  erreur?: string;
  succes?: string;
  // Saisie renvoyée en erreur pour que le formulaire la repose (recette 22/08)
  valeurs?: Record<string, string>;
};

export async function demarrerRestitution(
  orgId: string,
  bailId: string,
  _etat: EtatRestit,
  formData: FormData
): Promise<EtatRestit> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "demarrage_restitution", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const date = String(formData.get("date_remise_cles") ?? "").trim();
  if (!date) return { erreur: "Date de remise des clés obligatoire.", valeurs };
  const conforme = formData.get("conforme") === "on";
  const { error } = await supabase.rpc("demarrer_restitution", {
    p_bail: bailId,
    p_date_remise: date,
    p_conforme: conforme,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/baux/${bailId}`);
  // Décision D35 (1) : tant que la restitution est « en cours », le même geste la corrige —
  // la base ne réarrête alors aucun montant.
  return {
    succes:
      formData.get("correction") === "1"
        ? "Remise des clés corrigée — les montants arrêtés ne changent pas."
        : "Restitution démarrée.",
  };
}

export async function ajouterRetenue(
  orgId: string,
  bailId: string,
  restitutionId: string,
  _etat: EtatRestit,
  formData: FormData
): Promise<EtatRestit> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "ajout_retenue", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const libelle = String(formData.get("libelle") ?? "").trim();
  if (!libelle) return { erreur: "Libellé obligatoire.", valeurs };
  // Montant lu sur le texte tel que tapé (« 840,00 » vaut 840) : champ en `type="text"` (VFL-07).
  const coutLu = lireMontant(formData.get("cout"));
  if ("erreur" in coutLu) return { erreur: coutLu.erreur, valeurs };
  const cout = coutLu.montant;
  // Durée de vie et âge (en années) lus sur le texte tel que tapé (« 7,5 » vaut 7,5) : champs en `type="text"`,
  // jamais `type="number"` qui donne 75 à un navigateur non francophone (VER-TS-02). Vide : « non renseigné ».
  const dureeLue = lireDecimalFacultatif(formData.get("duree_vie"));
  if ("erreur" in dureeLue) return { erreur: erreurDuChamp("Durée de vie", dureeLue.erreur), valeurs };
  const ageLu = lireDecimalFacultatif(formData.get("age"));
  if ("erreur" in ageLu) return { erreur: erreurDuChamp("Âge", ageLu.erreur), valeurs };

  // Le justificatif ne doit exister en GED que si la retenue existe. Refuser
  // une retenue est courant et légitime — « Élément entièrement amorti »
  // (RM-2.4.5), « Sans EDL d'entrée » (RM-2.4.3) : à l'ancien ordre (dépôt
  // puis RPC), chaque refus laissait derrière lui une pièce rattachée à rien
  // qui, par son empreinte, interdisait ensuite de redéposer le même devis.
  // L'octet monte au Storage (non transactionnel, il précède forcément), la
  // fiche naît dans la transaction de la retenue — ou n'existe jamais.
  let piece: FichierPrepareGed | null = null;
  let avertissement: string | undefined;
  const erreurDepotDirect = await resoudreDepotsFormulaire(supabase, formData);
  if (erreurDepotDirect) return { erreur: erreurDepotDirect };
  const fichier = formData.get("justificatif");
  let pieceDejaRangee: string | null = null;
  if (fichier instanceof File && fichier.size > 0) {
    const prep = await preparerFichierGed(supabase, orgId, fichier);
    if (prep.doublonId) pieceDejaRangee = prep.doublonId; // B1 : rattachée sans copie, voir PIECE_DEJA_RANGEE
    else if (prep.erreur || !prep.fichier) return { erreur: prep.erreur ?? "Échec du dépôt du justificatif.", valeurs };
    else {
      piece = prep.fichier;
      avertissement = prep.avertissement;
    }
  }

  const { error } = piece
    ? await supabase.rpc("ajouter_retenue_avec_justificatif", {
        p_restitution: restitutionId,
        p_libelle: libelle,
        p_cout: cout,
        p_duree_vie: dureeLue.valeur,
        p_age: ageLu.valeur,
        p_storage_path: piece.chemin,
        p_mime: piece.mime,
        p_taille: piece.taille,
        p_empreinte: piece.empreinte,
      })
    : await supabase.rpc("ajouter_retenue", {
        p_restitution: restitutionId,
        p_libelle: libelle,
        p_cout: cout,
        p_duree_vie: dureeLue.valeur,
        p_age: ageLu.valeur,
        p_justificatif: pieceDejaRangee,
      });
  if (error) {
    if (piece) await abandonnerPiece(supabase, piece);
    return { erreur: piece ? refusDuDepot(error.message) : sansJargon(error.message), valeurs };
  }
  revalidatePath(`/agence/${orgId}/baux/${bailId}`);
  if (pieceDejaRangee) return { succes: `Retenue ajoutée. ${PIECE_DEJA_RANGEE}` };
  return { succes: avertissement ? `Retenue ajoutée. ${avertissement}` : "Retenue ajoutée." };
}

export async function supprimerRetenue(
  orgId: string,
  bailId: string,
  retenueId: string
): Promise<EtatRestit> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "suppression_retenue", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  // Revue 29/08 : le DELETE direct ne supprimait rien (aucune policy DELETE)
  // tout en affichant « Retenue retirée » — on passe par la fonction, qui
  // ferme aussi l'alerte « sans justificatif » liée à cette retenue.
  const { error } = await supabase.rpc("supprimer_retenue", { p_retenue: retenueId });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/baux/${bailId}`);
  return { succes: "Retenue retirée." };
}

// Justificatif fourni après coup : ferme l'alerte « retenue sans justificatif »
// (alerte liée à son événement d'origine — décision 29/08).
export async function justifierRetenue(
  orgId: string,
  bailId: string,
  retenueId: string,
  _etat: EtatRestit,
  formData: FormData
): Promise<EtatRestit> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "justification_retenue", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  const erreurDepotDirect = await resoudreDepotsFormulaire(supabase, formData);
  if (erreurDepotDirect) return { erreur: erreurDepotDirect };
  const fichier = formData.get("justificatif");
  if (!(fichier instanceof File) || fichier.size === 0) return { erreur: "Choisissez le devis ou la facture." };
  // Même indivisibilité qu'à l'ajout : « Cette retenue a déjà un justificatif »
  // (double-clic, deux agents sur le même dossier) ne doit pas laisser la
  // seconde pièce derrière lui.
  const prep = await preparerFichierGed(supabase, orgId, fichier);
  if (prep.doublonId) {
    // B1 : la pièce existante est rattachée sans copie. `justifier_retenue` ferme aussi l'alerte « sans justificatif ».
    const { error } = await supabase.rpc("justifier_retenue", { p_retenue: retenueId, p_document: prep.doublonId });
    if (error) return { erreur: sansJargon(error.message) };
    revalidatePath(`/agence/${orgId}/baux/${bailId}`);
    return { succes: `Justificatif joint. ${PIECE_DEJA_RANGEE}` };
  }
  if (prep.erreur || !prep.fichier) return { erreur: prep.erreur ?? "Échec du dépôt du justificatif." };
  const piece = prep.fichier;
  const { error } = await supabase.rpc("justifier_retenue_avec_piece", {
    p_retenue: retenueId,
    p_storage_path: piece.chemin,
    p_mime: piece.mime,
    p_taille: piece.taille,
    p_empreinte: piece.empreinte,
  });
  if (error) {
    await abandonnerPiece(supabase, piece);
    return { erreur: refusDuDepot(error.message) };
  }
  revalidatePath(`/agence/${orgId}/baux/${bailId}`);
  return { succes: prep.avertissement ? `Justificatif joint. ${prep.avertissement}` : "Justificatif joint." };
}

// Le dépôt et les impayés du décompte sont un INSTANTANÉ pris au démarrage, pas
// un calcul permanent. Entre le démarrage et la finalisation, le locataire
// règle souvent son arriéré — précisément parce qu'on le lui réclame pour qu'il
// récupère son dépôt. À quelle date les impayés DOIVENT être arrêtés n'est
// tranché nulle part (le wiki porte la question en « point à trancher ») : on
// ne décide donc pas à la place du gérant, on lui donne le geste. Refusé en
// base une fois le décompte figé (RM-2.7.3).
export async function rafraichirMontantsRestitution(
  orgId: string,
  bailId: string,
  restitutionId: string
): Promise<EtatRestit> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "actualisation_restitution", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  const { data, error } = await supabase.rpc("rafraichir_montants_restitution", {
    p_restitution: restitutionId,
  });
  if (error) return { erreur: sansJargon(error.message) };
  revalidatePath(`/agence/${orgId}/baux/${bailId}`);
  return {
    succes: `Montants réarrêtés à aujourd'hui — loyers et charges restant dus : ${Number(data)} €.`,
  };
}

// Décompte envoyé au locataire : l'événement qui ferme l'alerte d'envoi.
export async function marquerDecompteEnvoye(
  orgId: string,
  bailId: string,
  restitutionId: string,
  _etat: EtatRestit,
  formData: FormData
): Promise<EtatRestit> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "decompte_envoye", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  const valeurs = valeursDuFormulaire(formData);
  const date = String(formData.get("date") ?? "").trim();
  if (!date) return { erreur: "Indiquez la date d'envoi.", valeurs };
  const { error } = await supabase.rpc("marquer_decompte_envoye", {
    p_restitution: restitutionId,
    p_date: date,
  });
  if (error) return { erreur: sansJargon(error.message), valeurs };
  revalidatePath(`/agence/${orgId}/baux/${bailId}`);
  // Décision D36 : l'envoi n'est qu'un envoi. La mise à disposition du décompte au locataire
  // (« Mes documents », option C) est reportée : c'est un geste distinct (partager_document_locataire,
  // RM-12), et l'effet d'une créance publiée n'a pas encore été examiné.
  return { succes: "Décompte marqué envoyé — l'alerte d'envoi est fermée." };
}

export async function finaliserDecompte(
  orgId: string,
  bailId: string,
  restitutionId: string,
  options: { depotConfirme?: boolean } = {}
): Promise<EtatRestit> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "finalisation_decompte", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  // Audit des écrans du 05/12 (P-46, bloquant) : un dépôt prévu au bail mais absent du décompte se confirme
  // explicitement avant de figer le solde. Lecture sous RLS : une restitution illisible (autre espace, identifiant
  // inconnu) laisse la base répondre, avec ses propres refus.
  if (!options.depotConfirme) {
    const { data: lue } = await supabase.from("restitutions").select("depot, bail_id, statut").eq("id", restitutionId).maybeSingle();
    if (lue && lue.statut !== "finalise") {
      const { data: bailLu } = await supabase.from("baux").select("depot_garantie").eq("id", lue.bail_id).maybeSingle();
      const manque = depotPrevuNonEnregistre(bailLu?.depot_garantie, lue.depot);
      if (manque)
        return {
          erreur: `Le bail prévoit ${eur(manque.prevu)} de dépôt de garantie et ${manque.enregistre === 0
            ? "aucun versement n'est enregistré"
            : `${eur(manque.enregistre)} seulement sont enregistrés`} : confirmez ce montant avant de finaliser.`,
        };
    }
  }
  const { data, error } = await supabase.rpc("finaliser_decompte", { p_restitution: restitutionId });
  if (error) return { erreur: sansJargon(error.message) };
  const solde = Number(data);
  revalidatePath(`/agence/${orgId}/baux/${bailId}`);
  // La restitution écrit au journal : la page comptabilité suit.
  revalidatePath(`/agence/${orgId}/comptabilite`);
  return {
    succes:
      solde < 0
        // Audit des gestes du 30/11 (D2) : le montant au format de l'écran (« 779,50 € »), pas le nombre brut (« 779.5 € »).
        ? `Décompte finalisé — créance de ${eur(Math.abs(solde))} sur le locataire.`
        : `Décompte finalisé — ${eur(solde)} à restituer au locataire.`,
  };
}
