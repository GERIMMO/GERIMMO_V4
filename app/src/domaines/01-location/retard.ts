import "server-only";
import { ajouterMois } from "@/lib/delai-conge-bailleur";
import type { ContexteBail } from "./acces";
import { dateCivile } from "./calendrier";
import { preparerDepot, type DossierDepot } from "./depot";

type Cible = Pick<DossierDepot, "organisationId" | "lotId" | "bailId" | "edlId">;
type Justificatif = Cible & { documentId: string; verifie: boolean };
type Provision = Justificatif & {
  montantCentimes: number;
  valideePar: string;
  approbation: (Justificatif & {
    le: string;
    // Le montant définitif est fourni après la régularisation des charges.
    retenue: (Justificatif & { ligneId: string; montantCentimes: number; valideePar: string }) | null;
  }) | null;
};
type Suivi = {
  // Seul le règlement complet du principal arrête le compteur.
  solde: (Justificatif & { le: string; montantCentimes: number }) | null;
  exceptionAdresse: (Justificatif & { adresseNonTransmise: boolean; causeDuRetardConfirmee: boolean }) | null;
};

export type SuiviDepot = {
  dossier: DossierDepot;
  loyerHcCentimes: number;
  collectif: boolean;
  accordSoldeImmediat: boolean;
  provision: Provision | null;
  initial: Suivi;
  regularisation: Suivi;
};

function centimes(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error("Montant à vérifier.");
  return n;
}

// Calcul par mois civils depuis la même échéance, sans décaler les
// anniversaires suivants si l'un des mois est plus court.
function periodes(echeance: string, fin: string) {
  if (fin <= echeance) return 0;
  const debut = dateCivile(echeance);
  const terme = dateCivile(fin);
  const mois = 12 * (terme.getUTCFullYear() - debut.getUTCFullYear()) + terme.getUTCMonth() - debut.getUTCMonth();
  return mois + (fin > ajouterMois(echeance, mois) ? 1 : 0);
}

function suivreTerme(
  suivi: Suivi, duCentimes: number | null, debut: string | null, echeance: string | null, jour: string,
) {
  const { solde, exceptionAdresse } = suivi;
  if (solde && (!debut || !duCentimes || solde.montantCentimes !== duCentimes || solde.verifie !== true
    || !solde.documentId.trim() || dateCivile(solde.le) > dateCivile(jour) || solde.le < debut)) {
    throw new Error("Solde à vérifier.");
  }
  const retard = duCentimes === 0 ? 0 : echeance ? periodes(echeance, solde?.le ?? jour) : null;
  const exoneration = exceptionAdresse?.verifie === true && !!exceptionAdresse.documentId.trim()
    && exceptionAdresse.adresseNonTransmise === true && exceptionAdresse.causeDuRetardConfirmee === true;
  return {
    duCentimes, echeance, regleLe: solde?.le ?? null, periodesRetard: retard,
    periodesMajorees: duCentimes === 0 || exoneration ? 0 : duCentimes === null ? null : retard,
  };
}

// Article 22. https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006475255/
// Le suivi ne modifie aucun compte. Il ne valide ni charges ni paiement.
export function suivreDepot(contexte: ContexteBail | null, suivi: SuiviDepot, jourParis: string) {
  const { dossier, provision, initial, regularisation } = suivi;
  const decompte = preparerDepot(contexte, dossier, jourParis);
  const approbation = provision?.approbation;
  const retenue = approbation?.retenue;
  const pieces = [provision, approbation, retenue, initial.solde, initial.exceptionAdresse,
    regularisation.solde, regularisation.exceptionAdresse];
  if (pieces.some(p => p && (p.organisationId !== dossier.organisationId || p.bailId !== dossier.bailId
    || p.lotId !== dossier.lotId || p.edlId !== dossier.edlId))
    || (provision && provision.valideePar !== contexte?.compteId)
    || (retenue && retenue.valideePar !== contexte?.compteId)) throw new Error("Accès refusé.");
  if (initial.solde && initial.solde.documentId === regularisation.solde?.documentId) {
    throw new Error("Une preuve ne peut solder deux fois le dépôt.");
  }
  if (!centimes(suivi.loyerHcCentimes)) throw new Error("Loyer hors charges à vérifier.");

  const plafondCentimes = Math.floor(decompte.depotRecuCentimes / 5);
  const reserve = provision ? centimes(provision.montantCentimes) : 0;
  if (provision && (!reserve || suivi.collectif !== true || suivi.accordSoldeImmediat !== false
    || provision.verifie !== true || !provision.documentId.trim()
    || !decompte.solde || reserve > plafondCentimes || reserve > decompte.solde.aRendreCentimes)) {
    throw new Error("Provision à vérifier, dans la limite de 20 % du dépôt et du solde disponible.");
  }
  if (approbation && (approbation.verifie !== true || !approbation.documentId.trim()
    || dateCivile(approbation.le) > dateCivile(jourParis)
    || !decompte.remiseLe || approbation.le < decompte.remiseLe)) {
    throw new Error("Approbation définitive à vérifier.");
  }
  if (retenue && (retenue.verifie !== true || !retenue.documentId.trim()
    || centimes(retenue.montantCentimes) > reserve
    || !retenue.ligneId.trim() || decompte.lignes.some(l => l.ligneId === retenue.ligneId))) {
    throw new Error("Régularisation à vérifier.");
  }
  if (!provision && (regularisation.exceptionAdresse || regularisation.solde)) {
    throw new Error("Aucune provision à régulariser.");
  }

  const premier = suivreTerme(initial, decompte.solde ? decompte.solde.aRendreCentimes - reserve : null,
    decompte.remiseLe, decompte.echeance, jourParis);
  const second = provision ? suivreTerme(regularisation, retenue ? reserve - retenue.montantCentimes : null,
    approbation?.le ?? null, approbation ? ajouterMois(approbation.le, 1) : null, jourParis) : null;

  // Pas de double majoration automatique si les deux soldes sont en
  // retard. Le cas est réservé à la vérification juridique (Q137).
  const a = premier.periodesMajorees;
  const b = second?.echeance ? second.periodesMajorees : 0;
  const cumulAExaminer = !!a && !!b;
  const nombre = a === null || b === null || cumulAExaminer ? null : a + b;
  const majorationCentimes = nombre === null ? null : centimes(Number(
    (BigInt(suivi.loyerHcCentimes) * BigInt(nombre) + BigInt(5)) / BigInt(10),
  ));
  return { decompte, plafondCentimes, provisionCentimes: reserve, premier, second, cumulAExaminer, majorationCentimes };
}
