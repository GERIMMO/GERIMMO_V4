// RÉNOVATION ÉNERGÉTIQUE ET AIDES — règles (29/11/2026). Fonctions pures, à partir des paramètres datés (./parametres) : aucune
// lecture, aucune date du jour implicite. Chaque règle est « mécanique » au sens du mémo (§ 8.1) : une date, un plafond, un
// taux lus dans un texte officiel. Tout ce qui dépend d'un examen (montant accordé, éligibilité du ménage, position de l'Anah
// sur une SCI) reste « à vérifier » et renvoie vers France Rénov'.

import { departementDuCodePostal } from "@/lib/territoire";
import { DEFICIT_FONCIER, ECHEANCES_DECENCE, ECO_PTZ, GEL_LOYERS_DEPUIS, MA_PRIME_RENOV_AMPLEUR, VALIDITE_DPE, type CategorieRevenus, type ClasseDpe, type Territoire, type TravauxEcoPtz } from "./parametres";

const CLASSES: ClasseDpe[] = ["A", "B", "C", "D", "E", "F", "G"];
const OUTRE_MER = new Set(["971", "972", "973", "974", "976"]);
const HORS_GUADELOUPE = new Set(["97133", "97150"]);

export const estClasseDpe = (v: unknown): v is ClasseDpe => typeof v === "string" && (CLASSES as string[]).includes(v);

/** Le territoire d'un logement d'après son code postal ; `null` si le code n'est pas lisible ou hors des deux calendriers lus. */
export function territoireDuCodePostal(codePostal: string | null | undefined): Territoire | null {
  const departement = departementDuCodePostal(codePostal);
  if (!departement) return null;
  // Saint-Barthélemy (97133) et Saint-Martin (97150) portent un code postal en 971 sans être la Guadeloupe : la loi nomme
  // cinq territoires, ces deux collectivités n'en sont pas (relecture du 29/11).
  if (HORS_GUADELOUPE.has((codePostal ?? "").replace(/\s/g, ""))) return null;
  if (OUTRE_MER.has(departement)) return "outre_mer";
  // 975, 977, 978, 98x : collectivités dont le calendrier n'a pas été lu.
  return departement.length === 3 ? null : "metropole";
}

const jourUtc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export const joursEntre = (du: string, au: string) => Math.round((jourUtc(au) - jourUtc(du)) / 86_400_000);

export type StatutDecence =
  /** La classe n'est plus admise pour un bail signé, renouvelé ou reconduit depuis `depuis`. */
  | { etat: "interdit"; depuis: string }
  /** Elle ne le sera plus à partir de `le`, dans `jours` jours. */
  | { etat: "echeance"; le: string; jours: number }
  /** Aucune échéance prévue par la loi pour cette classe. */
  | { etat: "sans_echeance" };

/** Décence énergétique d'un logement de cette classe, au jour donné (AAAA-MM-JJ). */
export function statutDecence(classe: ClasseDpe, territoire: Territoire, jour: string): StatutDecence {
  const echeance = ECHEANCES_DECENCE[territoire].find(e => e.classe === classe);
  if (!echeance) return { etat: "sans_echeance" };
  if (echeance.depuis <= jour) return { etat: "interdit", depuis: echeance.depuis };
  return { etat: "echeance", le: echeance.depuis, jours: joursEntre(jour, echeance.depuis) };
}

const decaler = (iso: string, jours: number) => new Date(jourUtc(iso) + jours * 86_400_000).toISOString().slice(0, 10);
/** La veille et le lendemain d'un jour (AAAA-MM-JJ). */
export const veille = (iso: string) => decaler(iso, -1);
export const lendemain = (iso: string) => decaler(iso, 1);

/**
 * Où en est UN bail en cours par rapport à une échéance de décence (29/11/2026 ; suite du chantier choisie par l'agent après
 * « continue » du dirigeant ; relecture indépendante du même jour).
 * Les fiches officielles lisent le calendrier « à partir de la date du bail » : sa signature, son renouvellement ou sa
 * reconduction tacite (mémo, § 1.2). Gerimmo applique donc la date de l'échéance à ce qu'il connaît : la date de conclusion
 * du bail quand elle est enregistrée, son début, et sa première reconduction à compter de l'échéance, calculée par la base
 * (`terme_bail`, la règle du congé du bailleur : 3 ou 6 ans en location nue, 1 an en meublé, reconductions de même durée).
 * Cette reconduction est une DÉDUCTION : Gerimmo ne connaît ni un congé non enregistré, ni une durée différente au contrat ;
 * l'écran le dit.
 *  · « concerne », motif « debut » : le bail a commencé à compter de l'échéance. `signature` : sa date de conclusion si elle
 *    est enregistrée ; sinon l'écran reste conditionnel (un bail peut être signé avant l'échéance et commencer après) ;
 *  · « concerne », motif « reconduction » : bail plus ancien, reconduit depuis l'échéance d'après sa durée légale ;
 *  · « a_la_reconduction » : bail plus ancien ; `reconduction` est sa première reconduction à compter de l'échéance. Pour
 *    une échéance PASSÉE, `terme` est le terme en cours ; pour une échéance à venir, d'autres termes peuvent le précéder ;
 *  · « sans_reconduction » : bail meublé étudiant de neuf mois ; `echu` : son terme est passé ;
 *  · « terme_inconnu » : date de début absente ou durée réduite, la base ne calcule pas le terme.
 * Aucune source lue ne dit l'effet de l'échéance sur un bail ancien AVANT sa reconduction : l'écran renvoie alors vers un
 * professionnel du droit.
 */
export type SituationBail =
  | { etat: "concerne"; motif: "debut"; depuis: string; signature: string | null }
  | { etat: "concerne"; motif: "reconduction"; depuis: string }
  | { etat: "a_la_reconduction"; terme: string; reconduction: string }
  | { etat: "sans_reconduction"; terme: string; echu: boolean }
  | { etat: "terme_inconnu" };

const estJour = (v: string | null | undefined): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** La date de conclusion du bail, si elle est enregistrée et ne suit pas son début (une date postérieure n'est pas une signature). */
export const signatureDuBail = (conclusion: string | null | undefined, debut: string | null): string | null =>
  estJour(conclusion) && estJour(debut) && conclusion <= debut ? conclusion : null;

/**
 * Le terme du bail est-il nécessaire pour le situer ? Non quand il a commencé à compter de l'échéance sans avoir été signé
 * avant elle : son début suffit. Une seule règle pour la lecture (appels à la base) et pour le calcul.
 */
export function termeNecessaire(p: { debut: string | null; conclusion: string | null; seuil: string }): boolean {
  if (!estJour(p.debut)) return false;
  const signature = signatureDuBail(p.conclusion, p.debut);
  return p.debut < p.seuil || (signature !== null && signature < p.seuil);
}

/**
 * `premierTerme` : le premier terme du bail qui ne précède pas la VEILLE de l'échéance (`terme_bail(bail, veille(seuil))`) :
 * un bail dont le terme tombe la veille se reconduit le jour même de l'échéance. `reconductible` : faux pour un bail
 * meublé étudiant de neuf mois.
 */
export function situationBail(p: { debut: string | null; conclusion?: string | null; seuil: string; premierTerme: string | null; reconductible: boolean; jour: string }): SituationBail {
  if (!estJour(p.debut)) return { etat: "terme_inconnu" };
  const signature = signatureDuBail(p.conclusion, p.debut);
  if (!termeNecessaire({ debut: p.debut, conclusion: p.conclusion ?? null, seuil: p.seuil })) return { etat: "concerne", motif: "debut", depuis: p.debut, signature };
  if (!estJour(p.premierTerme)) return { etat: "terme_inconnu" };
  if (!p.reconductible) return { etat: "sans_reconduction", terme: p.premierTerme, echu: p.premierTerme < p.jour };
  const reconduction = lendemain(p.premierTerme);
  // Garde : la base rend un terme à compter de la veille de l'échéance ; une reconduction antérieure ne se lit pas.
  if (reconduction < p.seuil) return { etat: "terme_inconnu" };
  return reconduction <= p.jour ? { etat: "concerne", motif: "reconduction", depuis: reconduction } : { etat: "a_la_reconduction", terme: p.premierTerme, reconduction };
}

/** Le loyer d'un logement F ou G est gelé pour les baux signés, renouvelés ou reconduits depuis cette date ; `null` sinon. */
export function gelLoyersDepuis(classe: ClasseDpe, territoire: Territoire): string | null {
  return classe === "F" || classe === "G" ? GEL_LOYERS_DEPUIS[territoire] : null;
}

/**
 * Fin de validité LÉGALE d'un ancien DPE, d'après sa date d'établissement : réalisé de 2013 à 2017, valable jusqu'au 31/12/2022 ;
 * du 01/01/2018 au 30/06/2021, jusqu'au 31/12/2024. `null` pour les autres : leur validité (10 ans) se lit sur la date
 * d'expiration du rapport, déjà enregistrée avec le diagnostic ; Gerimmo ne la recalcule pas.
 */
export function finValiditeAncienDpe(dateRealisation: string | null | undefined): string | null {
  const date = (dateRealisation ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return VALIDITE_DPE.anciens.find(a => a.du <= date && date <= a.au)?.valableJusquAu ?? null;
}

export type ValiditeDpe = { valableJusquAu: string | null; valable: boolean | null; ancien: boolean };

/**
 * Dernier jour de validité d'un DPE de dix ans : la veille du dixième anniversaire de son établissement. C'est la date que
 * l'ADEME publie (« date_fin_validite_dpe ») : relevé le 29/11/2026 sur 2 000 DPE de ses données ouvertes, sans exception.
 */
function dixAnsApres(date: string): string {
  const fin = new Date(Date.UTC(Number(date.slice(0, 4)) + 10, Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))));
  fin.setUTCDate(fin.getUTCDate() - 1);
  return fin.toISOString().slice(0, 10);
}

/**
 * Validité d'un DPE au jour donné : la règle des anciens DPE l'emporte sur la date du rapport ; sinon la date d'expiration
 * enregistrée, sans dépasser dix ans après l'établissement (un DPE vaut dix ans au plus : une date saisie plus tardive n'est pas
 * suivie) ; sans date d'expiration, rien n'est affirmé.
 */
export function validiteDpe(dateRealisation: string | null | undefined, dateExpiration: string | null | undefined, jour: string): ValiditeDpe {
  const ancien = finValiditeAncienDpe(dateRealisation);
  if (ancien) return { valableJusquAu: ancien, valable: jour <= ancien, ancien: true };
  const realise = (dateRealisation ?? "").slice(0, 10), expire = (dateExpiration ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expire)) return { valableJusquAu: null, valable: null, ancien: false };
  const plafond = /^\d{4}-\d{2}-\d{2}$/.test(realise) ? dixAnsApres(realise) : null;
  const fin = plafond && plafond < expire ? plafond : expire;
  return { valableJusquAu: fin, valable: jour <= fin, ancien: false };
}

export type Reponse = "oui" | "non" | "a_verifier";
export type Critere = { libelle: string; reponse: Reponse; detail?: string };

/**
 * Pré-filtre MaPrimeRénov' « Rénovation d'ampleur » pour un bailleur : ce que les données de Gerimmo permettent de dire, sans
 * montant. « à vérifier » : ce que seul le propriétaire ou France Rénov' sait.
 */
export type Bailleur = "physique" | "societe" | "inconnu";

export function prefiltreMaPrimeRenovAmpleur(d: { classe: ClasseDpe | null; territoire: Territoire | null; anneeConstruction: number | null; bailleur: Bailleur; anneeDuJour: number }): { verdict: Reponse; criteres: Criteres } {
  const p = MA_PRIME_RENOV_AMPLEUR;
  const criteres: Critere[] = [
    d.classe === null ? { libelle: "Classe E, F ou G avant les travaux", reponse: "a_verifier", detail: "Enregistrez le DPE du logement." }
      : { libelle: "Classe E, F ou G avant les travaux", reponse: p.classesAvantTravaux.includes(d.classe) ? "oui" : "non", detail: `Classe ${d.classe} enregistrée.` },
    d.territoire === null ? { libelle: "Logement en métropole", reponse: "a_verifier", detail: "Code postal du bien à vérifier." }
      : { libelle: "Logement en métropole", reponse: d.territoire === "metropole" ? "oui" : "non", detail: d.territoire === "outre_mer" ? "La rénovation d’ampleur ne s’applique pas en outre-mer." : undefined },
    // L'ancienneté s'apprécie à la décision d'octroi, à venir : à un an près de part et d'autre, « à vérifier » (relecture du 29/11).
    d.anneeConstruction === null ? { libelle: `Logement d’au moins ${p.ancienneteMinimaleAnnees} ans`, reponse: "a_verifier", detail: "Année de construction non renseignée sur le bien." }
      : { libelle: `Logement d’au moins ${p.ancienneteMinimaleAnnees} ans`, reponse: d.anneeDuJour - d.anneeConstruction > p.ancienneteMinimaleAnnees ? "oui" : d.anneeDuJour - d.anneeConstruction < p.ancienneteMinimaleAnnees - 1 ? "non" : "a_verifier", detail: `Construit en ${d.anneeConstruction}.` },
    // Le décret ne vise que des personnes physiques ; la position de l'Anah sur les SCI n'a pas été lue (mémo, § 3.1).
    d.bailleur === "physique" ? { libelle: "Bailleur personne physique", reponse: "oui" }
      : d.bailleur === "societe" ? { libelle: "Bailleur personne physique", reponse: "a_verifier", detail: "Le décret vise les personnes physiques : une société n’y figure pas. À confirmer avec France Rénov’." }
      : { libelle: "Bailleur personne physique", reponse: "a_verifier", detail: "Propriétaire du logement non renseigné." },
    { libelle: `Gain d’au moins ${p.gainMinimalClasses} classes après travaux`, reponse: "a_verifier", detail: "Établi par l’audit énergétique." },
    { libelle: `Au plus ${p.logementsMaxSurCinqAns} logements aidés sur 5 ans`, reponse: "a_verifier" },
    { libelle: `Location en résidence principale pendant ${p.dureeLocationAnnees} ans`, reponse: "a_verifier", detail: "Engagement à prendre." },
  ];
  const verdict: Reponse = criteres.some(c => c.reponse === "non") ? "non" : "a_verifier";
  return { verdict, criteres };
}
type Criteres = Critere[];

export type EstimationMaPrimeRenov = {
  /** Montant hors taxes retenu, plafonné. */
  baseCents: number; plafondCents: number; taux: number;
  /** Prime indicative avant écrêtement. */
  primeCents: number;
  /** Plafond de l'ensemble des aides (part du montant TTC), si le montant TTC est donné. */
  ecretementCents: number | null;
  /** Prime indicative retenue : la plus petite des deux. */
  retenueCents: number;
};

/** Montant indicatif de MaPrimeRénov' « Rénovation d'ampleur » (barème du 01/09/2026). `null` si le gain est inférieur à 2 classes. */
export function estimerMaPrimeRenovAmpleur(d: { categorie: CategorieRevenus; gainClasses: number; travauxHtCents: number; travauxTtcCents?: number | null }): EstimationMaPrimeRenov | null {
  const p = MA_PRIME_RENOV_AMPLEUR;
  if (!Number.isInteger(d.gainClasses) || d.gainClasses < p.gainMinimalClasses || !(d.travauxHtCents > 0)) return null;
  const plafondCents = d.gainClasses >= 3 ? p.plafondTravauxHtCents.troisClassesOuPlus : p.plafondTravauxHtCents.deuxClasses;
  const baseCents = Math.min(d.travauxHtCents, plafondCents), taux = p.taux[d.categorie];
  const primeCents = Math.round(baseCents * taux);
  const ecretementCents = d.travauxTtcCents && d.travauxTtcCents > 0 ? Math.round(d.travauxTtcCents * p.ecretementTtc[d.categorie]) : null;
  return { baseCents, plafondCents, taux, primeCents, ecretementCents, retenueCents: ecretementCents === null ? primeCents : Math.min(primeCents, ecretementCents) };
}

export type EstimationEcoPtz = { plafondCents: number; montantCents: number; dureeMaxAnnees: number; mensualiteCents: number };

/** Éco-PTZ : montant finançable (reste à payer, dans la limite du plafond) et mensualité sans intérêt sur la durée maximale. */
export function estimerEcoPtz(d: { travaux: TravauxEcoPtz; resteAPayerCents: number; gainClasses?: number }): EstimationEcoPtz | null {
  if (!(d.resteAPayerCents > 0)) return null;
  // Rénovation globale : un audit doit montrer un gain d'au moins 2 classes (fiche F19905).
  if (d.travaux === "renovation_globale" && (d.gainClasses ?? 0) < ECO_PTZ.gainMinimalRenovationGlobale) return null;
  const plafondCents = ECO_PTZ.plafondsCents[d.travaux];
  const dureeMaxAnnees = d.travaux === "renovation_globale" ? ECO_PTZ.dureeMaxAnnees.renovation_globale : ECO_PTZ.dureeMaxAnnees.ponctuelle;
  const montantCents = Math.min(d.resteAPayerCents, plafondCents);
  return { plafondCents, montantCents, dureeMaxAnnees, mensualiteCents: Math.ceil(montantCents / (dureeMaxAnnees * 12)) };
}

/**
 * Limite d'imputation du déficit foncier sur le revenu global : 10 700 €, relevée des dépenses de rénovation énergétique
 * éligibles sans dépasser 21 400 € (ligne 436 ou 441 de la déclaration n° 2044). `eligible` : passage de E, F ou G à A, B, C ou D.
 */
export function limiteDeficitFoncier(d: { classeAvant: ClasseDpe; classeApres: ClasseDpe; travauxEnergetiquesCents: number }): { eligible: boolean; limiteCents: number } {
  const eligible = DEFICIT_FONCIER.classesAvant.includes(d.classeAvant) && DEFICIT_FONCIER.classesApres.includes(d.classeApres);
  if (!eligible || !(d.travauxEnergetiquesCents > 0)) return { eligible, limiteCents: DEFICIT_FONCIER.limiteCents };
  return { eligible, limiteCents: Math.min(DEFICIT_FONCIER.limiteCents + d.travauxEnergetiquesCents, DEFICIT_FONCIER.limiteRenovationCents) };
}

/**
 * Le DPE de départ pour le déficit foncier relevé (dépenses payées en 2026 et 2027) : il doit être « en cours de validité à
 * une date comprise entre le 1er janvier 2026 et la veille de la réalisation des travaux » (décret n° 2026-1062). Pour des
 * travaux à venir, un DPE déjà établi convient donc s'il était encore valide au 1er janvier 2026 ; un DPE périmé avant cette
 * date ne convient pas ; sans date de fin de validité connue, rien n'est affirmé.
 */
export function dpeDepartDeficitFoncier(validite: ValiditeDpe): "convient" | "perime_avant" | "a_verifier" {
  if (!validite.valableJusquAu) return "a_verifier";
  return validite.valableJusquAu >= DEFICIT_FONCIER.dpeDepartValideAPartirDu ? "convient" : "perime_avant";
}

/** Le nombre de classes gagnées entre deux lettres (0 si la classe ne s'améliore pas). */
export function gainDeClasses(avant: ClasseDpe, apres: ClasseDpe): number {
  return Math.max(0, CLASSES.indexOf(avant) - CLASSES.indexOf(apres));
}
