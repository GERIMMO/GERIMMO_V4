import type { LigneReleve } from "./releve-bancaire";

export type EcritureArapprocher = {
  id: string;
  jour: string;
  centimes: number;
  categorie: string;
  libelle: string | null;
};

export const MOTIFS_HORS_JOURNAL = {
  virement_interne: "Virement entre mes comptes",
  hors_location: "Opération étrangère à la location",
} as const;

export type MotifHorsJournal = keyof typeof MOTIFS_HORS_JOURNAL;
export type DecisionBancaire = { ecritures: string[]; motif: MotifHorsJournal | null };
export type MouvementRapproche = DecisionBancaire & { jour: string; centimes: number };

export type EtatRapprochement = {
  mois: string;
  version: number;
  cree_le: string;
  solde_ouverture_cents: number;
  solde_cloture_cents: number;
  a_revoir: boolean;
  ecritures_hors_releve: number;
  mouvements_hors_journal: number;
};

export const MOIS_BANCAIRE = /^(199\d|20\d{2}|2100)-(0[1-9]|1[0-2])-01$/;

export function moisPrecedent(jour: string): string {
  const date = new Date(`${jour.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 10);
}

export function moisSuivant(mois: string): string {
  const date = new Date(`${mois}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

/** Un libellé ou un montant proche ne suffit pas. En cas de doublon, l'utilisateur décide. */
export function proposerRapprochements(lignes: LigneReleve[], ecritures: EcritureArapprocher[]): Record<number, DecisionBancaire> {
  const cle = (jour: string, centimes: number) => `${jour}/${centimes}`;
  const ecrituresParCle = new Map<string, EcritureArapprocher[]>();
  const mouvementsParCle = new Map<string, number>();
  for (const ecriture of ecritures) {
    const k = cle(ecriture.jour, ecriture.centimes);
    ecrituresParCle.set(k, [...(ecrituresParCle.get(k) ?? []), ecriture]);
  }
  for (const ligne of lignes) {
    const k = cle(ligne.date, ligne.centimes);
    mouvementsParCle.set(k, (mouvementsParCle.get(k) ?? 0) + 1);
  }
  const decisions: Record<number, DecisionBancaire> = {};
  for (const ligne of lignes) {
    const k = cle(ligne.date, ligne.centimes);
    const candidates = ecrituresParCle.get(k);
    if (mouvementsParCle.get(k) === 1 && candidates?.length === 1) {
      decisions[ligne.position] = { ecritures: [candidates[0].id], motif: null };
    }
  }
  return decisions;
}

export function verifierRapprochement(
  lignes: LigneReleve[],
  ecritures: EcritureArapprocher[],
  decisions: Record<number, DecisionBancaire>,
  horsReleve: ReadonlySet<string>,
) {
  const montants = new Map(ecritures.map(e => [e.id, e.centimes]));
  const liees = new Map<string, number>();
  const mouvements: MouvementRapproche[] = [];
  let aRevoir = 0;
  for (const ligne of lignes) {
    const decision = decisions[ligne.position];
    if (!decision) { aRevoir++; continue; }
    const { ecritures: ids, motif } = decision;
    for (const id of ids) liees.set(id, (liees.get(id) ?? 0) + 1);
    const total = ids.reduce((somme, id) => somme + (montants.get(id) ?? NaN), 0);
    if (motif ? ids.length !== 0 : ids.length === 0 || total !== ligne.centimes) aRevoir++;
    mouvements.push({ jour: ligne.date, centimes: ligne.centimes, ...decision });
  }
  const doublon = [...liees].some(([id, n]) => n > 1 || horsReleve.has(id));
  const nonTraitees = ecritures.filter(e => !liees.has(e.id) && !horsReleve.has(e.id));
  return { mouvements, aRevoir, doublon, nonTraitees, liees };
}

/** Le dépôt d'une année relève toujours du propriétaire. Cette synthèse constate les mois examinés. */
export function couvertureBancaire(annee: number, etats: EtatRapprochement[]) {
  const parMois = new Map(etats.map(etat => [etat.mois, etat]));
  const mois = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, "0")}-01`);
  const ruptures = mois.slice(1).filter((courant, i) => {
    const precedent = parMois.get(mois[i]);
    const etat = parMois.get(courant);
    return precedent && etat && precedent.solde_cloture_cents !== etat.solde_ouverture_cents;
  });
  return {
    aFaire: mois.filter(m => !parMois.has(m)),
    aRevoir: etats.filter(etat => etat.a_revoir).map(etat => etat.mois),
    ruptures,
    ecrituresHorsReleve: etats.reduce((total, etat) => total + etat.ecritures_hors_releve, 0),
    mouvementsHorsJournal: etats.reduce((total, etat) => total + etat.mouvements_hors_journal, 0),
  };
}
