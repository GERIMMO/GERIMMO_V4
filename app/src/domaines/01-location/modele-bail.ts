import "server-only";
import { refusBailDureeReduite } from "@/lib/documents/modeles/bail-nu";
import { refusEpouxPacs } from "@/lib/documents/modeles/mentions-location";
import type { ContexteBail as DonneesDocument } from "@/lib/documents/modeles/communs";
import { ajouterMois, lendemain } from "@/lib/delai-conge-bailleur";
import { jourValide } from "@/lib/presentation-document";
import { dureeBailNuAnnees, estQualiteBailleur } from "@/lib/qualite-bailleur";
import { estClasseDpe, territoireDuCodePostal } from "@/lib/renovation/regles";
import { autoriseBail, type ContexteBail } from "./acces";

export type Cible = { organisationId: string; bailId: string };
type Partie<T> = T & Cible;

// Projection privée fournie par le serveur. Chaque partie a un lien vérifié
// au brouillon. Aucune valeur n'est lue dans un formulaire de prévisualisation.
export type DossierModele = Cible & {
  cadre: "prive_principal" | "conventionne" | "hlm" | "secondaire" | "mobilite" | "commercial" | null;
  document: Omit<DonneesDocument, "bailleurs" | "locataires" | "garants"> & {
    organisation: DonneesDocument["organisation"] & { id: string };
    bail: DonneesDocument["bail"] & { organisationId: string; lotId: string };
    lot: DonneesDocument["lot"] & { organisationId: string; bienId: string };
    bien: DonneesDocument["bien"] & { organisationId: string };
    bailleurs: Partie<DonneesDocument["bailleurs"][number]>[];
    locataires: Partie<DonneesDocument["locataires"][number]>[];
    garants: Partie<DonneesDocument["garants"][number]>[];
  };
  dpe: (Cible & { lotId: string; classe: string }) | null;
  annexes: { notice: boolean; dossierTechnique: boolean; extraitCopropriete: boolean };
};

type ProjetBail = {
  titre: string;
  html: string;
  aCompleter: string[];
};
export type ApercuBail = ProjetBail | { erreur: string };

export function verifierPerimetreModele(contexte: ContexteBail | null, dossier: DossierModele) {
  if (!autoriseBail(contexte, dossier, "modifierBail")) throw new Error("Accès refusé");
  const { organisationId, bailId, dpe, document } = dossier;
  const { bail, organisation, lot, bien, bailleurs, locataires, garants } = document;
  const memeBail = (p: Cible) => p.organisationId === organisationId && p.bailId === bailId;
  if (organisation.id !== organisationId || bail.organisationId !== organisationId || bail.id !== bailId
    || lot.organisationId !== organisationId || bien.organisationId !== organisationId
    || !lot.id.trim() || !bien.id.trim() || bail.lotId !== lot.id || lot.bienId !== bien.id
    || (dpe && (!memeBail(dpe) || dpe.lotId !== lot.id))) throw new Error("Accès refusé");
  for (const groupe of [bailleurs, locataires, garants]) {
    const ids = new Set<string>();
    for (const p of groupe) {
      if (!memeBail(p) || !p.id.trim() || ids.has(p.id)) throw new Error("Accès refusé");
      ids.add(p.id);
    }
  }
  if (bail.locataire_principal && locataires[0]?.id !== bail.locataire_principal) throw new Error("Accès refusé");
}

// Décret 2015-587, annexes 1 et 2. Les chambres et la colocation ont leur propre
// parcours. Les autres régimes exclus ne basculent jamais par défaut sur le contrat demandé.
// https://www.legifrance.gouv.fr/codes/section_lc/JORFTEXT000030649868/JORFSCTA000030649889/2026-10-01
// https://www.service-public.gouv.fr/particuliers/vosdroits/F920
export function preparerModele(
  contexte: ContexteBail | null, dossier: DossierModele, type: "nu" | "meuble" | "colocation",
): { document: DossierModele["document"]; classe: string | null; manquants: Set<string> } | { erreur: string } {
  verifierPerimetreModele(contexte, dossier);
  const { document, dpe, annexes } = dossier;
  const { organisation, bail, lot, bien, bailleurs, locataires } = document;
  if (bail.etat !== "brouillon") return { erreur: "Seul un brouillon peut être prévisualisé ici." };
  const colocation = type === "colocation";
  const meuble = colocation ? lot.meuble : type === "meuble";
  const formeIncompatible = colocation
    ? bail.locataires_epoux_pacses
    : bail.chambre_id || document.chambre || (locataires.length > 1 && !bail.locataires_epoux_pacses);
  if (organisation.type !== "proprietaire_direct" || dossier.cadre !== "prive_principal"
    || bail.type !== type || typeof meuble !== "boolean" || lot.meuble !== meuble
    || typeof bail.meuble_etudiant !== "boolean" || (!meuble && bail.meuble_etudiant) || formeIncompatible) {
    if (colocation) return { erreur: "Vérifiez le régime de colocation privée en résidence principale." };
    const contrat = meuble ? "meublé" : "nu ordinaire";
    return { erreur: "Ce modèle est réservé au bail " + contrat + " d’une résidence principale du parc privé." };
  }
  if (meuble && bail.duree_reduite_evenement?.trim()) {
    return { erreur: "Vérifiez les clauses. Ce modèle meublé ne prévoit pas de durée réduite pour un événement." };
  }
  const refus = refusEpouxPacs(document) ?? (meuble ? null : refusBailDureeReduite(document, {}));
  if (refus) return refus;

  const manquants = new Set<string>();
  if (!bail.locataire_principal || !locataires.length) manquants.add("Locataire principal");
  if (locataires.some(p => !p.nom.trim() || !p.prenom?.trim())) manquants.add("Nom et prénom du locataire");
  if (!bailleurs.length || bailleurs.some(p => !estQualiteBailleur(p.qualite))) manquants.add("Qualité du bailleur");
  if (bailleurs.some(p => !p.nom.trim())) manquants.add("Nom ou dénomination du bailleur");
  if (bailleurs.some(p => !p.address_line1?.trim() || !p.city?.trim() || !p.postal_code?.trim())) {
    manquants.add("Domicile ou siège du bailleur");
  }
  if (!bien.address_line1?.trim() || !bien.postal_code?.trim() || !bien.city?.trim()) manquants.add("Adresse du logement");
  if (!bien.type.trim()) manquants.add("Type d’habitat");
  if (!lot.surface_m2 || !Number.isFinite(lot.surface_m2) || lot.surface_m2 < 0) manquants.add("Surface habitable");
  if (!Number.isInteger(lot.pieces) || (lot.pieces ?? 0) < 1) manquants.add("Nombre de pièces principales");
  if (!Number.isInteger(bail.jour_echeance) || bail.jour_echeance < 1 || bail.jour_echeance > 31) manquants.add("Jour d’échéance");
  if (typeof bail.revision_irl !== "boolean") manquants.add("Choix de la clause de révision");
  if (!bail.charges_mode) manquants.add("Mode de règlement des charges");
  if (!["echu", "echoir"].includes(bail.paiement_echeance)) manquants.add("Paiement à échoir ou à terme échu");
  if (!bail.loyer_hc || !Number.isFinite(bail.loyer_hc) || bail.loyer_hc < 0) manquants.add("Loyer hors charges");
  if (bail.charges === null || !Number.isFinite(bail.charges) || bail.charges < 0) manquants.add("Montant des charges");
  if (!annexes.notice) manquants.add("Notice d’information");
  if (!annexes.dossierTechnique) manquants.add("Dossier de diagnostic technique");
  if (bien.copropriete && !annexes.extraitCopropriete) manquants.add("Extrait du règlement de copropriété");

  // Le modèle historique imprime la durée ordinaire. Ne jamais afficher
  // cette durée à la place de dates contractuelles qui s'en écartent.
  if (meuble && !bail.date_fin) manquants.add("Date de fin du bail meublé");
  if (bail.date_fin && jourValide(bail.date_debut)) {
    const mois = meuble ? (bail.meuble_etudiant ? 9 : 12) : 12 * dureeBailNuAnnees(bailleurs.map(b => b.qualite));
    const anniversaire = ajouterMois(bail.date_debut, mois);
    if (!jourValide(bail.date_fin) || !jourValide(anniversaire) || lendemain(bail.date_fin) !== anniversaire) {
      return { erreur: "Vérifiez les dates. La durée choisie ne correspond pas à celle de ce modèle." };
    }
  }
  // Décret 2023-796, articles 5 et 7. Le modèle historique attend un texte.
  // Une date ou un territoire inconnu ne donne jamais droit à une dispense.
  // https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000047980618/
  const territoire = territoireDuCodePostal(bien.postal_code);
  const date = bail.date_conclusion_prevue;
  if (!territoire) manquants.add("Territoire du logement");
  const dispense = territoire === "outre_mer" && jourValide(date) && date < "2028-01-01";
  const identifiant = lot.identifiant_fiscal?.trim() || (dispense ? "Non exigé à cette date" : null);
  const classe = estClasseDpe(dpe?.classe) ? dpe.classe : null;
  const dates = { date_debut: jourValide(bail.date_debut) ? bail.date_debut : null,
    date_conclusion_prevue: jourValide(date) ? date : null };
  return {
    document: { ...document, bail: { ...bail, ...dates }, lot: { ...lot, identifiant_fiscal: identifiant } },
    classe, manquants,
  };
}

export function terminerApercu(
  titre: string, manquants: Set<string>, rendu: { html: string; manquants: string[] },
): ProjetBail {
  // Les repères courts du document imprimé sont déjà nommés précisément
  // dans la liste ci-dessus, notamment les deux montants mensuels.
  for (const nom of rendu.manquants) {
    if (!["en m²", "nombre", "montant mensuel"].includes(nom)) manquants.add(nom);
  }

  // L'aperçu reste en lecture seule. La tâche 22 relira le dossier et les
  // preuves avant la moindre invitation, même si tous les champs sont présents.
  return { titre, html: rendu.html, aCompleter: [...manquants] };
}
