// LMNP AU RÉEL — assemblage d'un exercice à partir des données de Gerimmo (29/11/2026, repris après relecture).
//
// Pur et testable : reçoit les logements du détenteur, les appels de loyer et les écritures du livre, rend les montants
// de l'année et ce qui reste à vérifier. Aucun montant n'est deviné : ce qui ne se rattache pas sans doute est listé.
//
// - Loyers acquis = loyers courus (art. 38, 2 bis CGI) : appels de loyer dont la période du bail, dans le mois, chevauche
//   une période retenue (loyer et provisions de charges : dépenses mises à la charge du locataire,
//   BOI-BIC-AMT-20-40-10-20, § 50), corrigés des régularisations annuelles de charges (écart provisions − charges
//   réelles, rattaché à l'année de son émission ; rattachement à confirmer avec le comptable). Les encaissements d'un
//   plan de régularisation sont de la trésorerie : ils ne comptent pas une seconde fois.
// - Charges du bien : dépenses du livre sur les périodes retenues. Ne sont jamais des charges : dépôt de garantie,
//   trop-perçu restitué (loyer rendu, jamais acquis), reversement. Les travaux et achats de mobilier sont « à classer »
//   par le loueur (charge de l'année ou élément du registre) ; tant qu'ils ne le sont pas, ils ne sont pas comptés.
// - Quote-part autre que 100 % (indivision, période partagée) : hors calcul, signalée.
// - Le plafond de l'art. 39 C est appliqué ici à l'ensemble des logements meublés retenus du détenteur ; plafond
//   logement par logement ou global : à valider avec un expert-comptable (mémo, § 7.6), et dit à l'écran.

import { dotationExercice, resultatExercice, type ConventionJours, type DeficitReporte, type Immobilisation, type ResultatExercice } from "./amortissements";
import { MARQUE } from "../marque";

export type PeriodeMeublee = { debut: string; fin: string; quotePart?: number };
export type DetentionLmnp = { du: string; au: string | null; quotePart: number };

export type LotLmnp = {
  id: string;
  nom: string;
  bienId: string;
  /** Toutes les détentions du lot par la personne (plusieurs lignes possibles). */
  detentions: DetentionLmnp[];
  /** Périodes « meublé » confirmées dans l'aide fiscale pour l'année ; null si l'année n'est pas confirmée. */
  periodesMeublees: PeriodeMeublee[] | null;
  /** Le lot est déclaré meublé dans sa fiche (repli quand l'année n'est pas confirmée). */
  meubleSelonFiche: boolean;
  /** Dates à partir desquelles Gerimmo suit les loyers des baux du lot (reprise d'un bail en cours). */
  loyersSuivisDepuis: string[];
};

export type AppelLmnp = { lotId: string; periode: string; montantDu: number | string; bailDebut?: string | null; bailFin?: string | null };

/** Régularisation annuelle des charges d'un bail : écart = provisions − charges réelles (positif : dû au locataire). */
export type RegularisationLmnp = { lotId: string; dateEmission: string; ecartCents: number };

export type EcritureLmnp = {
  id: string;
  lotId: string | null;
  /** Immeuble résolu (vue journal_par_bien) : celui de l'écriture, de son lot, de sa facture ou de sa pièce d'origine. */
  bienId: string | null;
  categorie: string;
  sens: string;
  montant: number | string;
  datePiece: string;
  contreEcritureDe: string | null;
  libelle?: string | null;
};

export type Classement = "charge" | "immobilisation";

export type LigneAVerifier = {
  /** Identifiant de l'écriture affichée (unique). */
  id: string;
  /** Pièce d'origine : celle qu'on classe (une annulation suit sa pièce). */
  piece: string;
  date: string;
  categorie: string;
  libelle: string | null;
  montantCents: number;
  motif: string;
  classable: boolean;
};

export type DonneesExercice = {
  annee: number;
  loyersAcquisCents: number;
  chargesBienCents: number;
  chargesParCategorie: { categorie: string; montantCents: number }[];
  aClasser: LigneAVerifier[];
  aRepartir: LigneAVerifier[];
  classeesEnImmobilisation: number;
  lotsRetenus: string[];
  /** Lots meublés une partie de l'année seulement. */
  lotsPartiels: string[];
  alertes: string[];
};

const centimes = (v: number | string) => Math.round(Number(v) * 100);
const normaliser = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/[\s-]+/g, "_");
const JAMAIS_CHARGES = new Set(["depot_garantie", "trop_percu_restitue", "reversement"]);
/** Encaissements d'un plan de régularisation : déjà comptés par la régularisation elle-même (voir l'en-tête). */
const REGULARISATIONS = new Set(["regularisation_charges", "regularisation_des_charges"]);
/** Catégories qui désignent des travaux ou du mobilier, mot entier seulement (« immeuble » n'est pas « meuble »). */
const IMMOBILISABLE = /(^|_)(travaux|mobilier|meubles?|equipements?|electromenager|ameublement)(_|$)/;

function dernierJourDuMois(periode: string): string {
  const [a, m] = periode.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}
const chevauche = (debut: string, fin: string, periodes: PeriodeMeublee[]) => periodes.some(p => p.debut <= fin && debut <= p.fin);
const dans = (date: string, periodes: PeriodeMeublee[]) => periodes.some(p => p.debut <= date && date <= p.fin);

/** L'année est incomplète dans Gerimmo si le suivi des loyers d'un lot retenu commence après le début de sa période. */
export function anneeIncomplete(lots: LotLmnp[], annee: number): boolean {
  return lots.some(lot => {
    const { periodes } = periodesRetenues(lot, annee);
    return periodes.length > 0 && lot.loyersSuivisDepuis.some(d => d > periodes[0].debut && d <= `${annee}-12-31`);
  });
}

/** Périodes où le lot compte pour le LMNP du détenteur dans l'année : régime meublé, détention à 100 %. */
export function periodesRetenues(lot: LotLmnp, annee: number): { periodes: PeriodeMeublee[]; alertes: string[] } {
  const debutAnnee = `${annee}-01-01`, finAnnee = `${annee}-12-31`;
  const alertes: string[] = [];
  const detenues: PeriodeMeublee[] = [];
  for (const d of lot.detentions) {
    const debut = d.du > debutAnnee ? d.du : debutAnnee;
    const fin = d.au && d.au < finAnnee ? d.au : finAnnee;
    if (debut > fin) continue;
    if (d.quotePart !== 100) { alertes.push(`${lot.nom} : détenu à ${String(d.quotePart).replace(".", ",")} % sur une période. L'indivision n'est pas calculée ici ; faites-la avec votre comptable.`); continue; }
    detenues.push({ debut, fin });
  }
  let meublees: PeriodeMeublee[];
  if (lot.periodesMeublees) {
    meublees = [];
    for (const p of lot.periodesMeublees) {
      if (p.quotePart !== undefined && p.quotePart !== 100) { alertes.push(`${lot.nom} : une période meublée confirmée à ${String(p.quotePart).replace(".", ",")} % n'est pas calculée ici.`); continue; }
      meublees.push(p);
    }
  } else if (lot.meubleSelonFiche) {
    meublees = [{ debut: debutAnnee, fin: finAnnee }];
    if (detenues.length) alertes.push(`${lot.nom} : le régime meublé de ${annee} n'est pas confirmé dans l'aide fiscale ; ${MARQUE.nom} retient la fiche du logement.`);
  } else {
    meublees = [];
  }
  const periodes: PeriodeMeublee[] = [];
  for (const d of detenues) for (const m of meublees) {
    const debut = d.debut > m.debut ? d.debut : m.debut, fin = d.fin < m.fin ? d.fin : m.fin;
    if (debut <= fin) periodes.push({ debut, fin });
  }
  periodes.sort((a, b) => a.debut.localeCompare(b.debut));
  if (periodes.length) {
    const premier = periodes[0].debut;
    for (const depuis of lot.loyersSuivisDepuis) {
      if (depuis > premier && depuis <= finAnnee) alertes.push(`${lot.nom} : ${MARQUE.nom} ne suit les loyers que depuis le ${depuis.split("-").reverse().join("/")} ; ceux d'avant manquent au total de ${annee}.`);
    }
  }
  return { periodes, alertes };
}

function couvreLAnnee(periodes: PeriodeMeublee[], annee: number): boolean {
  let curseur = `${annee}-01-01`;
  for (const p of periodes) {
    if (p.debut > curseur) return false;
    if (p.fin >= curseur) {
      const lendemain = new Date(Date.parse(`${p.fin}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      curseur = lendemain;
    }
  }
  return curseur > `${annee}-12-31`;
}

export function assemblerExercice(annee: number, lots: LotLmnp[], appels: AppelLmnp[], ecritures: EcritureLmnp[], lotsParBien: Map<string, number>, classements: Map<string, Classement> = new Map(), regularisations: RegularisationLmnp[] = []): DonneesExercice {
  const alertes = new Set<string>();
  const retenus = new Map<string, PeriodeMeublee[]>();
  const partiels: string[] = [];
  for (const lot of lots) {
    const { periodes, alertes: a } = periodesRetenues(lot, annee);
    a.forEach(x => alertes.add(x));
    if (!periodes.length) continue;
    retenus.set(lot.id, periodes);
    if (!couvreLAnnee(periodes, annee)) partiels.push(lot.nom);
  }
  if (partiels.length) alertes.add(`Meublé une partie de ${annee} seulement : ${partiels.join(", ")}. La part d'amortissement à retenir est à vérifier avec votre comptable.`);

  let loyers = 0;
  for (const a of appels) {
    const periodes = retenus.get(a.lotId);
    if (!periodes || !a.periode.startsWith(String(annee))) continue;
    const montant = centimes(a.montantDu);
    if (!Number.isSafeInteger(montant) || montant < 0) { alertes.add("Un appel de loyer porte un montant illisible : il n'est pas compté."); continue; }
    // La part du mois couverte par CE bail : un bail meublé qui finit le 15 et un bail nu qui commence le 16 ne se mêlent pas.
    const debutMois = a.bailDebut && a.bailDebut > a.periode ? a.bailDebut : a.periode;
    const finMois = a.bailFin && a.bailFin < dernierJourDuMois(a.periode) ? a.bailFin : dernierJourDuMois(a.periode);
    if (debutMois <= finMois && chevauche(debutMois, finMois, periodes)) loyers += montant;
  }
  for (const r of regularisations) {
    if (!r.dateEmission.startsWith(String(annee)) || !retenus.has(r.lotId)) continue;
    if (!Number.isSafeInteger(r.ecartCents)) { alertes.add("Une régularisation de charges porte un montant illisible : elle n'est pas comptée."); continue; }
    loyers -= r.ecartCents;
  }

  let charges = 0, enImmobilisation = 0;
  const parCategorie = new Map<string, number>();
  const aClasser: LigneAVerifier[] = [], aRepartir: LigneAVerifier[] = [];
  for (const e of ecritures) {
    if (!e.datePiece.startsWith(String(annee))) continue;
    const categorie = normaliser(e.categorie);
    if (JAMAIS_CHARGES.has(categorie)) continue;
    const sens = e.contreEcritureDe ? (e.sens === "recette" ? "depense" : "recette") : e.sens;
    const brut = centimes(e.montant);
    if (!Number.isSafeInteger(brut) || brut <= 0) { alertes.add("Une pièce porte un montant illisible : elle n'est pas comptée."); continue; }
    const signe = e.contreEcritureDe ? -1 : 1;
    const piece = e.contreEcritureDe ?? e.id;
    const ligne = { id: e.id, piece, date: e.datePiece, categorie: e.categorie, libelle: e.libelle ?? null, montantCents: signe * brut };

    let lotId = e.lotId && retenus.has(e.lotId) ? e.lotId : null;
    if (e.lotId && !lotId) continue;
    if (!lotId) {
      if (!e.bienId) continue;
      const lotsDuBien = lots.filter(l => l.bienId === e.bienId && retenus.has(l.id));
      if (!lotsDuBien.length) continue;
      if ((lotsParBien.get(e.bienId) ?? 0) !== 1 || lotsDuBien.length !== 1) {
        if (sens === "depense") aRepartir.push({ ...ligne, motif: "Dépense commune à l'immeuble : sa part pour le meublé est à répartir.", classable: false });
        continue;
      }
      lotId = lotsDuBien[0].id;
    }
    if (!dans(e.datePiece, retenus.get(lotId)!)) continue;

    if (REGULARISATIONS.has(categorie)) continue;
    if (sens !== "depense") continue;
    const classement = classements.get(piece);
    if (classement === "immobilisation") { enImmobilisation++; continue; }
    if (!classement && IMMOBILISABLE.test(categorie)) {
      aClasser.push({ ...ligne, motif: "Travaux ou mobilier : charge de l'année, ou élément à inscrire au registre ? Classez-le.", classable: true });
      continue;
    }
    charges += signe * brut;
    parCategorie.set(e.categorie, (parCategorie.get(e.categorie) ?? 0) + signe * brut);
  }
  if (charges < 0) alertes.add("Les annulations dépassent les charges de l'année : vérifiez le livre.");
  if (loyers < 0) alertes.add("Les remboursements de charges dépassent les loyers de l'année : vérifiez le livre.");

  return {
    annee,
    loyersAcquisCents: Math.max(0, loyers),
    chargesBienCents: Math.max(0, charges),
    chargesParCategorie: [...parCategorie].map(([categorie, montantCents]) => ({ categorie, montantCents })).sort((a, b) => b.montantCents - a.montantCents),
    aClasser,
    aRepartir,
    classeesEnImmobilisation: enImmobilisation,
    lotsRetenus: [...retenus.keys()],
    lotsPartiels: partiels,
    alertes: [...alertes],
  };
}

export type ImmobilisationRattachee = Immobilisation & { lotId: string; lotNom: string };

export type ExerciceCalcule = { donnees: DonneesExercice; dotationsCents: number; resultat: ResultatExercice; alertes: string[] };

/**
 * Enchaîne les exercices de `debut` à `fin` : le stock d'amortissements différés et les déficits passent d'une année à
 * l'autre. `debut` est choisi par l'appelant parmi les années au réel connues de Gerimmo ; les reports d'avant sont
 * fournis par le loueur (0 par défaut, dit à l'écran).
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

/**
 * Première année du calcul : on remonte depuis `annee` tant que le profil fiscal du détenteur dit « réel » pour la
 * location meublée et que Gerimmo a des loyers pour l'année. Jamais avant : un stock d'amortissements différés ne se
 * reconstitue pas sur des années inconnues (passage du micro au réel, reprise : mémo § 2.10 et § 7.9).
 */
export function premiereAnneeChainee(annee: number, regimeMeuble: (a: number) => string | null, anneeUtilisable: (a: number) => boolean, limite = 10): number {
  let debut = annee;
  for (let a = annee - 1; a >= annee - limite; a--) {
    if (regimeMeuble(a) !== "reel" || !anneeUtilisable(a)) break;
    debut = a;
  }
  return debut;
}

/**
 * Point de départ retenu : la dernière année (au plus celle affichée) pour laquelle le loueur a saisi ses reports — ils
 * valent au 1er janvier de cette année, sans limite d'ancienneté ; à défaut, la remontée de `premiereAnneeChainee`.
 */
export function anneeDeDepart(annee: number, anneesAvecReports: number[], parDefaut: number): number {
  const ancrages = anneesAvecReports.filter(a => a <= annee);
  return ancrages.length ? Math.max(...ancrages) : parDefaut;
}
