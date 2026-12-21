import "server-only";
import { autoriseBail, type ContexteBail } from "./acces";

type Logement = { organisationId: string; lotId: string };
type Cible = Logement & { bailId: string };
type Chambre = Logement & {
  chambreId: string;
  designation: string;
  surfacePrivativeM2: number;
  volumePrivatifM3: number;
  espacesPartages: string;
};

// Le serveur relit le dossier, la situation de l'ensemble des occupants
// à la conclusion et les seules données de loyer utiles pour ce lot.
// Aucune identité ni pièce des autres baux n'est nécessaire.
export type DossierColocation = Cible & {
  locataires: readonly (Cible & { personneId: string })[];
  situation: "epoux_seuls" | "partenaires_pacses_seuls" | "autre" | null;
  objet: "logement" | "chambre";
  loyerHcCentimes: number;
  chambre: Chambre | null;
  loyersDuLot: readonly (Cible & {
    etat: "brouillon" | "actif" | "preavis" | "termine";
    loyerHcCentimes: number;
  })[];
  plafondDuLotCentimes: number | null;
};

function verifierAcces(contexte: ContexteBail | null, bail: DossierColocation) {
  const memeLogement = (cible: Logement) => cible.organisationId === bail.organisationId
    && cible.lotId === bail.lotId;
  if (!autoriseBail(contexte, bail, "modifierBail") || !bail.lotId.trim()
    || bail.locataires.some(l => !memeLogement(l) || l.bailId !== bail.bailId)
    || (bail.chambre && !memeLogement(bail.chambre))
    || !bail.loyersDuLot.every(memeLogement)) {
    throw new Error("Accès refusé");
  }
}

function montantValide(centimes: number | null): centimes is number {
  return centimes !== null && Number.isSafeInteger(centimes) && centimes > 0;
}

// Même périmètre que controler_contrat_individuel. Compter la proposition
// une fois, même lors d'une révision du bail déjà présent en base.
function cumulIndividuel(bail: DossierColocation) {
  if (!montantValide(bail.plafondDuLotCentimes)) return { erreur: "Vérifiez le plafond du logement entier." };
  const vus = new Set<string>();
  let total = bail.loyerHcCentimes;
  for (const autre of bail.loyersDuLot) {
    if (!autre.bailId.trim() || vus.has(autre.bailId)) return { erreur: "Vérifiez la liste des baux du logement." };
    vus.add(autre.bailId);
    if (autre.bailId === bail.bailId || autre.etat === "brouillon" || autre.etat === "termine") continue;
    if ((autre.etat !== "actif" && autre.etat !== "preavis") || !montantValide(autre.loyerHcCentimes)) {
      return { erreur: "Vérifiez les loyers en cours du logement." };
    }
    total += autre.loyerHcCentimes;
  }
  if (!Number.isSafeInteger(total) || total > bail.plafondDuLotCentimes) {
    return { erreur: "La somme des loyers hors charges dépasse le plafond du logement." };
  }
  return { forme: "individuel" as const, cumulHcCentimes: total };
}

// Loi du 6 juillet 1989, art. 8-1, II, première dérogation pour plusieurs contrats.
// Chaque chambre privative doit atteindre à la fois 9 m² et 20 m³.
// Voir aussi la rubrique « Bail individuel », puis « Logement » de Service Public.
// https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000041587279/2026-03-11
// https://www.service-public.gouv.fr/particuliers/vosdroits/F34661
export function controlerColocation(contexte: ContexteBail | null, bail: DossierColocation) {
  verifierAcces(contexte, bail);
  const { locataires, chambre, situation } = bail;
  const ids = new Set(locataires.map(l => l.personneId));
  if (!ids.size || ids.size !== locataires.length || locataires.some(l => !l.personneId.trim())) {
    return { erreur: "Vérifiez la liste des locataires du bail." };
  }
  if (situation === "epoux_seuls" || situation === "partenaires_pacses_seuls") {
    if (ids.size > 2) return { erreur: "Vérifiez les occupants à la conclusion du bail." };
    // L’article 8-1, I exclut ce couple. Le parcours ordinaire garde ses propres contrôles.
    return { forme: "hors_colocation" as const };
  }
  if (situation !== "autre") return { erreur: "Précisez la situation des occupants à la conclusion du bail." };
  if (!montantValide(bail.loyerHcCentimes)) return { erreur: "Vérifiez le loyer hors charges." };
  if (bail.objet === "logement" && !chambre) {
    return ids.size > 1 ? { forme: "commun" as const } : { forme: "hors_colocation" as const };
  }
  if (bail.objet !== "chambre" || !chambre) return { erreur: "Vérifiez la chambre liée au contrat individuel." };
  if (ids.size !== 1) return { erreur: "Le contrat individuel désigne un seul locataire." };
  if (!chambre.chambreId.trim() || !chambre.designation.trim() || !chambre.espacesPartages.trim()) {
    return { erreur: "Désignez la chambre privative et les espaces partagés." };
  }
  if (!Number.isFinite(chambre.surfacePrivativeM2) || chambre.surfacePrivativeM2 < 9) {
    return { erreur: "La chambre privative doit mesurer au moins 9 m²." };
  }
  if (!Number.isFinite(chambre.volumePrivatifM3) || chambre.volumePrivatifM3 < 20) {
    return { erreur: "La chambre privative doit offrir un volume d’au moins 20 m³." };
  }
  return cumulIndividuel(bail);
}
