import "server-only";
import { estUuid } from "@/lib/identifiants";
import { jourValide } from "@/lib/presentation-document";
import { estQualiteBailleur, type QualiteBailleur } from "@/lib/qualite-bailleur";

// Les références et les attestations viennent du parcours source. Le titre
// d'un fichier ou le seul rôle de garant ne prouvent aucun engagement.
type Lien = { organisationId: string; bailId: string; locataireId: string };
export type BailGaranti = Lien & {
  usage: "essai" | "reel";
  documentBailId: string;
  signeLe: string;
  effetLe: string;
};
type Justificatif = Lien & { documentId: string; recuLe: string };
export type Visa = Justificatif & { certifie: boolean; debut: string; finIncluse: string };
export type ContratVisale = Justificatif & {
  visaId: string;
  valideLe: string;
  ordreConfirmeSiMemeJour: boolean | null;
};

export type SituationCaution = {
  bailleurs: readonly (QualiteBailleur | null)[];
  statut: "etudiant_non_boursier" | "etudiant_boursier" | "apprenti" | "autre" | null;
  // Garantie couvrant le même risque sur la période examinée.
  autreGarantie: "aucune" | "gli_compatible" | "gli_incompatible" | "visale" | null;
};

export type ActeCaution = Justificatif & {
  acteId: string;
  garantId: string;
  signeLe: string;
  personnePhysique: boolean;
  forme: "simple" | "solidaire" | null;
  colocataireDesigneId: string | null;
  attestations: {
    mentionParCaution: boolean;
    limiteEnLettres: boolean;
    limiteEnChiffres: boolean;
    loyer: boolean;
    revision: boolean;
    mentionsRequises: boolean;
    remiseDuBail: boolean;
  };
};

const preuvesReellesOuvertes = false; // En attente de 00 et Q127.

function jour(valeur: string) {
  return typeof valeur === "string" && jourValide(valeur) && !valeur.startsWith("0000");
}

function bailVerifie(bail: BailGaranti) {
  return (bail.usage === "essai" || (preuvesReellesOuvertes && bail.usage === "reel"))
    && [bail.organisationId, bail.bailId, bail.locataireId, bail.documentBailId].every(estUuid)
    && jour(bail.signeLe) && jour(bail.effetLe);
}

function rattache(bail: BailGaranti, piece: Justificatif) {
  return piece.organisationId === bail.organisationId && piece.bailId === bail.bailId
    && piece.locataireId === bail.locataireId && estUuid(piece.documentId)
    && piece.documentId !== bail.documentBailId && jour(piece.recuLe);
}

function refus(motif: string) {
  return { conforme: false, motif } as const;
}

// https://www.visale.fr/faq/quelles-sont-les-conditions-liees-a-la-date-de-signature-et-deffet-du-bail/
// Les dates sont des jours civils de Paris. La réception tardive d'une
// pièce ne change ni la date du contrat ni la validité à la signature.
export function verifierPreuvesVisale(bail: BailGaranti, visa: Visa | null, contrat: ContratVisale | null) {
  if (!bailVerifie(bail)) return refus("Bail à vérifier.");
  if (!visa || !rattache(bail, visa) || visa.certifie !== true) return refus("Visa certifié à vérifier.");
  if (!jour(visa.debut) || !jour(visa.finIncluse) || visa.debut > bail.signeLe || visa.finIncluse < bail.signeLe) {
    return refus("Le visa doit être valide à la signature du bail.");
  }
  if (!contrat || !rattache(bail, contrat) || contrat.documentId === visa.documentId ||
      contrat.visaId !== visa.documentId) return refus("Contrat Visale du propriétaire à vérifier.");
  if (!jour(contrat.valideLe) || contrat.valideLe < visa.debut || contrat.valideLe > bail.signeLe ||
      contrat.valideLe > contrat.recuLe ||
      (contrat.valideLe === bail.signeLe && contrat.ordreConfirmeSiMemeJour !== true)) {
    return refus("Vérifiez que le contrat a été validé pendant la validité du visa et avant le bail.");
  }
  const limite = new Date(visa.finIncluse + "T00:00:00Z");
  limite.setUTCMonth(limite.getUTCMonth() + 1, 1);
  // Une prise d'effet rétroactive sort du parcours pris en charge.
  if (bail.effetLe < bail.signeLe || Date.parse(bail.effetLe) > limite.getTime()) {
    return refus("Date d’effet du bail à vérifier pour Visale.");
  }
  return { conforme: true, motif: null } as const;
}

// Art. 22-1 de la loi du 6 juillet 1989. Ce parcours se limite aux cautions
// physiques. Il ne couvre pas les organismes désignés par décret.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044073458/
// https://www.visale.fr/faq/le-bailleur-peut-il-cumuler-visale-avec-une-autre-garantie/
export function verifierSituationCaution(situation: SituationCaution) {
  const { bailleurs, statut, autreGarantie } = situation;
  if (!bailleurs.length || !bailleurs.every(estQualiteBailleur)) return refus("Qualité du bailleur à vérifier.");
  const societe = bailleurs.some(b => b === "SCI" || b === "Personne morale");
  if (societe && statut !== "etudiant_non_boursier") {
    return refus("Ce bailleur doit vérifier que le locataire est étudiant sans bourse de l’enseignement supérieur.");
  }
  const exception = statut === "etudiant_non_boursier" || statut === "etudiant_boursier" || statut === "apprenti";
  if (autreGarantie !== "aucune" && !(autreGarantie === "gli_compatible" && exception)) {
    return refus("Cumul des garanties incompatible ou à vérifier.");
  }
  return { conforme: true, motif: null } as const;
}

// Mentions attestées par la source, y compris les renonciations éventuelles.
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044071230
// https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000041587279/
export function verifierActeCaution(
  bail: BailGaranti & SituationCaution & { colocation: boolean; garantId: string; acteId: string },
  acte: ActeCaution | null,
) {
  if (!bailVerifie(bail)) return refus("Bail à vérifier.");
  if (!acte || !rattache(bail, acte) || !estUuid(bail.acteId) || acte.acteId !== bail.acteId ||
      !jour(acte.signeLe) || acte.signeLe > acte.recuLe) return refus("Acte de cautionnement signé distinct à vérifier.");
  if (acte.personnePhysique !== true || !estUuid(bail.garantId) || acte.garantId !== bail.garantId ||
      acte.garantId === bail.locataireId) return refus("Identité de la caution physique à vérifier.");
  if (typeof bail.colocation !== "boolean" ||
      ((bail.colocation || acte.colocataireDesigneId !== null) && acte.colocataireDesigneId !== bail.locataireId)) {
    return refus("Le colocataire couvert doit être désigné dans l’acte.");
  }
  if (acte.forme !== "simple" && acte.forme !== "solidaire") return refus("Nature de la caution à vérifier.");
  const a = acte.attestations;
  if (!a || a.mentionParCaution !== true || a.limiteEnLettres !== true || a.limiteEnChiffres !== true ||
      a.loyer !== true || a.revision !== true || a.mentionsRequises !== true || a.remiseDuBail !== true) {
    return refus("Mentions de l’acte et remise du bail à vérifier.");
  }
  const situation = verifierSituationCaution(bail);
  if (!situation.conforme) return situation;
  return { conforme: true, motif: null, forme: acte.forme } as const;
}
