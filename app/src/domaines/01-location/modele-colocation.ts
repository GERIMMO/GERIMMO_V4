import "server-only";
import { Fusion } from "@/lib/documents/gabarit";
import { construireBailNu } from "@/lib/documents/modeles/bail-nu";
import { construireBailMeuble } from "@/lib/documents/modeles/bail-meuble";
import type { ChambreDocument } from "@/lib/documents/modeles/communs";
import type { ContexteBail } from "./acces";
import { controlerColocation, type DossierColocation } from "./colocation";
import { preparerModele, terminerApercu, type Cible } from "./modele-bail";
import { preparerInventaire, refusEtudiant, type DossierMeuble } from "./modele-meuble";

// Projection du seul contrat demandé. Pour les autres chambres le serveur
// ne fournit que les montants et états nécessaires au contrôle du plafond.
export type DossierModeleColocation = DossierMeuble & {
  document: { chambre?: (ChambreDocument & Cible & { lotId: string }) | null };
  situation: DossierColocation["situation"];
  objet: DossierColocation["objet"];
  loyersDuLot: DossierColocation["loyersDuLot"];
  solidariteConvenue: boolean | null;
};

function enCentimes(montant: number | null | undefined) {
  if (montant == null) return null;
  const centimes = Math.round(montant * 100);
  return Number.isSafeInteger(centimes) && centimes / 100 === montant ? centimes : null;
}

// Réutiliser la vérification de la tâche 16 avec exactement les personnes,
// la chambre et le loyer que le modèle va imprimer.
function verifierContrat(contexte: ContexteBail | null, dossier: DossierModeleColocation) {
  const { organisationId, bailId, objet, situation, loyersDuLot } = dossier;
  const { bail, lot, chambre, locataires, garants, plafondColocation } = dossier.document;
  const cible = { organisationId, bailId, lotId: lot.id };
  if ((chambre && (chambre.id !== bail.chambre_id || chambre.organisationId !== organisationId
    || chambre.lotId !== lot.id || chambre.bailId !== bailId)) || (!chambre && bail.chambre_id != null)) {
    throw new Error("Accès refusé");
  }
  if (garants.some(g => g.garant_de && !locataires.some(p => p.id === g.garant_de))) throw new Error("Accès refusé");

  return controlerColocation(contexte, {
    ...cible, objet, situation, loyersDuLot,
    locataires: locataires.map(p => ({ ...cible, personneId: p.id })),
    loyerHcCentimes: enCentimes(bail.loyer_hc) ?? 0,
    plafondDuLotCentimes: enCentimes(plafondColocation),
    chambre: chambre ? {
      ...cible, chambreId: chambre.id, designation: chambre.nom,
      surfacePrivativeM2: chambre.surface_m2, volumePrivatifM3: chambre.volume_m3,
      espacesPartages: chambre.espaces_partages,
    } : null,
  });
}

// Loi de 1989, article 8-1. Le contrat individuel décrit la partie privative
// et les droits d'usage communs. Il ne relève pas du contrat type commun.
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000041587279/2026-03-11
// https://www.service-public.gouv.fr/particuliers/vosdroits/F34661
export function previsualiserBailColocation(contexte: ContexteBail | null, dossier: DossierModeleColocation) {
  const projet = preparerModele(contexte, dossier, "colocation");
  if ("erreur" in projet) return projet;
  const { document, manquants, classe } = projet;
  const { bail, lot, locataires } = document;
  const controle = verifierContrat(contexte, dossier);
  if ("erreur" in controle && controle.erreur) return { erreur: controle.erreur };
  if (controle.forme === "hors_colocation") return { erreur: "Ce dossier ne correspond pas à une colocation." };
  if (!bail.locataire_principal) return { erreur: "Désignez le locataire principal du contrat." };

  // Le modèle commun existant imprime la solidarité. Ne jamais l'ajouter
  // par défaut ni la transposer aux baux indépendants.
  const commun = controle.forme === "commun";
  if (commun && dossier.solidariteConvenue !== true) {
    return { erreur: "Ce modèle commun contient une clause de solidarité. Vérifiez le choix des parties." };
  }
  if (!commun && dossier.solidariteConvenue) return { erreur: "Vérifiez l’indépendance des contrats individuels." };
  if (commun && bail.meuble_etudiant) {
    return { erreur: "La vérification étudiante individuelle ne suffit pas pour ce modèle commun." };
  }
  const refus = refusEtudiant(dossier);
  if (refus) return refus;

  const options = { dpeClasse: classe, f: new Fusion() };
  const rendu = lot.meuble
    ? construireBailMeuble(document, { ...options, inventaire: preparerInventaire(dossier, manquants) })
    : construireBailNu(document, options);
  const titre = (commun ? "Bail commun" : "Contrat individuel") + (lot.meuble ? " meublé" : " nu");
  // Seul l'aperçu va au composant. Cette liste reste sur le serveur et
  // n'ouvre aucune signature. Les droits seront relus à la tâche 22.
  return {
    apercu: terminerApercu(titre, manquants, rendu),
    signatairesLocataires: locataires.map(p => p.id),
  };
}
