// LMNP AU RÉEL — assemblage d'un exercice à partir des données de Gerimmo (29/11/2026).
//
// Pur et testable : reçoit les lots du détenteur, les appels de loyer et les écritures, rend les montants de l'année
// et ce qui reste à vérifier. Aucun montant n'est deviné : ce qui ne se rattache pas sans doute est listé, pas compté.
//
// - Loyers acquis = loyers courus (art. 38, 2 bis CGI) : les appels de loyer de l'année (loyer et provisions de charges,
//   dépenses mises à la charge du locataire comprises : BOI-BIC-AMT-20-40-10-20, § 50), pas les encaissements.
// - Charges : écritures de dépense du lot sur ses périodes meublées. Les travaux et achats de mobilier ne sont pas comptés
//   d'office : ils sont peut-être des immobilisations (BOI-BIC-CHG-20-20-20) ; ils sont listés « à classer ».
// - Indivision (quote-part < 100 %) : hors de cette première version, listée pour le comptable.
// - Les charges liées à l'activité mais pas au bien (frais de comptabilité, CFE…) ne figurent pas dans le livre d'un lot :
//   le loueur les ajoute lui-même (elles ne réduisent pas le plafond de l'art. 39 C).

import { dotationExercice, resultatExercice, type ConventionJours, type DeficitReporte, type Immobilisation, type ResultatExercice } from "./amortissements";

export type PeriodeMeublee = { debut: string; fin: string };

export type LotLmnp = {
  id: string;
  nom: string;
  bienId: string;
  /** Quote-part du détenteur, en %. */
  quotePart: number;
  /** Détention du lot par la personne : début et fin éventuelle. */
  detenuDu: string;
  detenuAu: string | null;
  /** Périodes « meublé » confirmées dans l'aide fiscale pour l'année ; null si l'année n'est pas confirmée. */
  periodesMeublees: PeriodeMeublee[] | null;
  /** Le lot est déclaré meublé dans sa fiche (repli quand l'année n'est pas confirmée). */
  meubleSelonFiche: boolean;
};

export type AppelLmnp = { lotId: string; periode: string; montantDu: number | string };

export type EcritureLmnp = {
  id: string;
  lotId: string | null;
  bienId: string | null;
  categorie: string;
  sens: string;
  montant: number | string;
  datePiece: string;
  contreEcritureDe: string | null;
  libelle?: string | null;
};

export type LigneAVerifier = { id: string; date: string; categorie: string; libelle: string | null; montantCents: number; motif: string };

export type DonneesExercice = {
  annee: number;
  loyersAcquisCents: number;
  chargesBienCents: number;
  chargesParCategorie: { categorie: string; montantCents: number }[];
  aClasser: LigneAVerifier[];
  aRepartir: LigneAVerifier[];
  lotsRetenus: string[];
  alertes: string[];
};

const centimes = (v: number | string) => Math.round(Number(v) * 100);
const IMMOBILISABLE = /travaux|mobilier|meuble|equipement|équipement|electromenager|électroménager|achat/i;

function dansPeriodes(date: string, periodes: PeriodeMeublee[]): boolean {
  return periodes.some(p => p.debut <= date && date <= p.fin);
}

/** Périodes où le lot compte pour le LMNP du détenteur, dans l'année : régime meublé et détention. */
export function periodesRetenues(lot: LotLmnp, annee: number): { periodes: PeriodeMeublee[]; alerte: string | null } {
  const debutAnnee = `${annee}-01-01`, finAnnee = `${annee}-12-31`;
  const debut = lot.detenuDu > debutAnnee ? lot.detenuDu : debutAnnee;
  const fin = lot.detenuAu && lot.detenuAu < finAnnee ? lot.detenuAu : finAnnee;
  if (debut > fin) return { periodes: [], alerte: null };
  if (lot.periodesMeublees) {
    const periodes = lot.periodesMeublees
      .map(p => ({ debut: p.debut > debut ? p.debut : debut, fin: p.fin < fin ? p.fin : fin }))
      .filter(p => p.debut <= p.fin);
    return { periodes, alerte: null };
  }
  if (!lot.meubleSelonFiche) return { periodes: [], alerte: null };
  return {
    periodes: [{ debut, fin }],
    alerte: `${lot.nom} : le régime meublé de ${annee} n'est pas confirmé dans l'aide fiscale ; Gerimmo retient la fiche du logement.`,
  };
}

export function assemblerExercice(annee: number, lots: LotLmnp[], appels: AppelLmnp[], ecritures: EcritureLmnp[], lotsParBien: Map<string, number>): DonneesExercice {
  const alertes = new Set<string>();
  const retenus = new Map<string, PeriodeMeublee[]>();
  for (const lot of lots) {
    if (lot.quotePart !== 100) {
      alertes.add(`${lot.nom} : détenu à ${lot.quotePart} %. L'indivision n'est pas calculée ici ; faites-la avec votre comptable.`);
      continue;
    }
    const { periodes, alerte } = periodesRetenues(lot, annee);
    if (alerte) alertes.add(alerte);
    if (periodes.length) retenus.set(lot.id, periodes);
  }
  const bienDuLot = new Map(lots.map(l => [l.id, l.bienId]));

  let loyers = 0;
  for (const a of appels) {
    const periodes = retenus.get(a.lotId);
    if (!periodes || !a.periode.startsWith(String(annee))) continue;
    const montant = centimes(a.montantDu);
    if (!Number.isSafeInteger(montant) || montant < 0) { alertes.add("Un appel de loyer porte un montant illisible : il n'est pas compté."); continue; }
    if (dansPeriodes(a.periode, periodes)) loyers += montant;
  }

  let charges = 0;
  const parCategorie = new Map<string, number>();
  const aClasser: LigneAVerifier[] = [], aRepartir: LigneAVerifier[] = [];
  for (const e of ecritures) {
    if (!e.datePiece.startsWith(String(annee)) || e.categorie === "depot_garantie") continue;
    const sens = e.contreEcritureDe ? (e.sens === "recette" ? "depense" : "recette") : e.sens;
    if (sens !== "depense") continue;
    const brut = centimes(e.montant);
    if (!Number.isSafeInteger(brut) || brut <= 0) { alertes.add("Une pièce porte un montant illisible : elle n'est pas comptée."); continue; }
    const montant = e.contreEcritureDe ? -brut : brut;
    const ligne = { id: e.contreEcritureDe ?? e.id, date: e.datePiece, categorie: e.categorie, libelle: e.libelle ?? null, montantCents: montant };
    let lotId = e.lotId;
    if (!lotId && e.bienId) {
      const lotsDuBien = lots.filter(l => l.bienId === e.bienId && retenus.has(l.id));
      if (!lotsDuBien.length) continue;
      if ((lotsParBien.get(e.bienId) ?? 0) !== 1 || lotsDuBien.length !== 1) {
        aRepartir.push({ ...ligne, motif: "Dépense commune à l'immeuble : sa part pour le meublé est à répartir." });
        continue;
      }
      lotId = lotsDuBien[0].id;
    }
    const periodes = lotId ? retenus.get(lotId) : undefined;
    if (!periodes || !bienDuLot.has(lotId!) || !dansPeriodes(e.datePiece, periodes)) continue;
    if (IMMOBILISABLE.test(e.categorie) || IMMOBILISABLE.test(e.libelle ?? "")) {
      aClasser.push({ ...ligne, motif: "Travaux ou achat de mobilier : charge de l'année, ou immobilisation à inscrire au registre." });
      continue;
    }
    charges += montant;
    parCategorie.set(e.categorie, (parCategorie.get(e.categorie) ?? 0) + montant);
  }
  if (charges < 0) { alertes.add("Les annulations dépassent les charges de l'année : vérifiez le livre."); }

  return {
    annee,
    loyersAcquisCents: loyers,
    chargesBienCents: Math.max(0, charges),
    chargesParCategorie: [...parCategorie].map(([categorie, montantCents]) => ({ categorie, montantCents })).sort((a, b) => b.montantCents - a.montantCents),
    aClasser,
    aRepartir,
    lotsRetenus: [...retenus.keys()],
    alertes: [...alertes],
  };
}

export type ImmobilisationRattachee = Immobilisation & { lotId: string; lotNom: string };

export type ExerciceCalcule = { donnees: DonneesExercice; dotationsCents: number; resultat: ResultatExercice; alertes: string[] };

/**
 * Enchaîne les exercices de `debut` à `fin` : le stock d'amortissements différés et les déficits passent d'une année à
 * l'autre. Les reports d'avant Gerimmo sont fournis par le loueur (0 par défaut, signalé à l'écran).
 */
export function enchainerExercices(params: {
  debut: number; fin: number;
  donnees: (annee: number) => DonneesExercice;
  immobilisations: ImmobilisationRattachee[];
  convention: ConventionJours;
  chargesActiviteCents?: (annee: number) => number;
  reportsInitiaux?: { amortissementsDifferesCents: number; deficits: DeficitReporte[] };
}): ExerciceCalcule[] | null {
  const resultats: ExerciceCalcule[] = [];
  let differes = params.reportsInitiaux?.amortissementsDifferesCents ?? 0;
  let deficits = params.reportsInitiaux?.deficits ?? [];
  for (let annee = params.debut; annee <= params.fin; annee++) {
    const donnees = params.donnees(annee);
    const lots = new Set(donnees.lotsRetenus);
    let dotations = 0;
    const alertes = new Set(donnees.alertes);
    for (const immo of params.immobilisations) {
      const d = dotationExercice(immo, annee, params.convention);
      if (d === null) return null;
      if (lots.has(immo.lotId)) dotations += d;
      else if (d > 0) alertes.add(`${immo.lotNom} n'est pas retenu en meublé pour ${annee} : l'amortissement de ses éléments n'est pas compté.`);
    }
    const resultat = resultatExercice({
      annee, loyersAcquisCents: donnees.loyersAcquisCents, chargesBienCents: donnees.chargesBienCents,
      chargesActiviteCents: params.chargesActiviteCents?.(annee) ?? 0, dotationsCents: dotations,
      amortissementsDifferesCents: differes, deficitsAnterieurs: deficits,
    });
    if (!resultat) return null;
    resultats.push({ donnees, dotationsCents: dotations, resultat, alertes: [...alertes] });
    differes = resultat.amortissementsDifferesFinCents;
    deficits = resultat.deficitsReportesFin;
  }
  return resultats;
}
