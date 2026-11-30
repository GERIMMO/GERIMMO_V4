// RÉNOVATION ÉNERGÉTIQUE ET AIDES — simulation (29/11/2026). Lit les champs du formulaire (adresse de la page, méthode GET) et
// applique les règles mécaniques (./regles). Aucun montant n'est promis : ce sont des plafonds et des taux lus dans les fiches
// officielles, à confirmer par France Rénov', l'Anah et la banque. Rien n'est enregistré.

import { lireMontant } from "@/lib/saisie-montant";
import { estClasseDpe, estimerEcoPtz, estimerMaPrimeRenovAmpleur, gainDeClasses, limiteDeficitFoncier, type EstimationEcoPtz, type EstimationMaPrimeRenov } from "./regles";
import { DEFICIT_FONCIER, ECO_PTZ, LIBELLES_CATEGORIE, MA_PRIME_RENOV_AMPLEUR, type CategorieRevenus, type ClasseDpe, type TravauxEcoPtz } from "./parametres";

/** `calcul` : posé par le bouton « Calculer ». Sans lui (lien « Simuler des travaux pour ce logement »), le formulaire est seulement prérempli. */
export type SaisieSimulation = { avant?: string; apres?: string; ht?: string; ttc?: string; revenus?: string; pret?: string; calcul?: string; logement?: string };

export type Simulation = {
  avant: ClasseDpe; apres: ClasseDpe; gain: number; htCents: number; ttcCents: number; categorie: CategorieRevenus; pret: TravauxEcoPtz;
  /** `null` : la rénovation d'ampleur ne s'applique pas ; `motifSansPrime` dit pourquoi. */
  prime: EstimationMaPrimeRenov | null;
  motifSansPrime: string | null;
  resteAPayerCents: number;
  ecoPtz: EstimationEcoPtz | null;
  /** Pourquoi aucun prêt n'est chiffré alors qu'il reste à payer (rénovation globale sans gain de 2 classes). */
  motifSansPret: string | null;
  deficit: { eligible: boolean; limiteCents: number };
};

/** Taux de TVA le plus élevé : un montant TTC supérieur de plus de 20 % au hors taxes est une erreur de saisie. */
const TVA_MAXIMALE = 0.2;

export type LectureSimulation = { etat: "vide" } | { etat: "erreur"; message: string } | { etat: "ok"; simulation: Simulation };

const premier = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Les champs de l'adresse, tels que reçus (une valeur répétée ne compte qu'une fois). */
export function saisieDepuisRecherche(recherche: Record<string, string | string[] | undefined>): SaisieSimulation {
  return { avant: premier(recherche.avant), apres: premier(recherche.apres), ht: premier(recherche.ht), ttc: premier(recherche.ttc), revenus: premier(recherche.revenus), pret: premier(recherche.pret), calcul: premier(recherche.calcul), logement: premier(recherche.logement) };
}

/**
 * `exclusions` : les conditions de MaPrimeRénov' que le logement choisi ne remplit pas (pré-filtre « non » : outre-mer, logement
 * trop récent…). Aucune prime n'est alors chiffrée (relecture du 29/11 : la carte disait « non » et le simulateur chiffrait).
 */
export function simuler(saisie: SaisieSimulation, exclusions: string[] = []): LectureSimulation {
  const { avant = "", apres = "", ht = "", ttc = "", revenus = "", pret = "" } = saisie;
  if (!saisie.calcul) return { etat: "vide" };
  if (!estClasseDpe(avant) || !estClasseDpe(apres)) return { etat: "erreur", message: "Choisissez la classe du DPE avant les travaux et la classe visée après." };
  const montantHt = lireMontant(ht.replace(/[\s  ]/g, "")), montantTtc = lireMontant(ttc.replace(/[\s  ]/g, ""));
  if ("erreur" in montantHt) return { etat: "erreur", message: `Montant hors taxes des travaux : ${montantHt.erreur}` };
  if ("erreur" in montantTtc) return { etat: "erreur", message: `Montant toutes taxes comprises des travaux : ${montantTtc.erreur}` };
  const htCents = Math.round(montantHt.montant * 100), ttcCents = Math.round(montantTtc.montant * 100);
  if (ttcCents < htCents) return { etat: "erreur", message: "Le montant toutes taxes comprises ne peut pas être inférieur au montant hors taxes." };
  if (ttcCents > Math.round(htCents * (1 + TVA_MAXIMALE)) + 1) return { etat: "erreur", message: "Le montant toutes taxes comprises dépasse le hors taxes de plus de 20 % : vérifiez les deux montants du devis." };
  // `Object.hasOwn` : « toString » ou « constructor » ne sont pas des catégories (relecture du 29/11).
  if (!Object.hasOwn(LIBELLES_CATEGORIE, revenus)) return { etat: "erreur", message: "Choisissez la catégorie de revenus de votre foyer." };
  if (!Object.hasOwn(ECO_PTZ.plafondsCents, pret)) return { etat: "erreur", message: "Choisissez la nature des travaux pour l’éco-prêt à taux zéro." };
  const categorie = revenus as CategorieRevenus, travaux = pret as TravauxEcoPtz, gain = gainDeClasses(avant, apres);

  let motifSansPrime: string | null = null;
  if (exclusions.length) motifSansPrime = `Ce logement ne remplit pas une condition de la rénovation d’ampleur : ${exclusions.join(" ; ")}.`;
  else if (!MA_PRIME_RENOV_AMPLEUR.classesAvantTravaux.includes(avant)) motifSansPrime = `La rénovation d’ampleur concerne les logements classés E, F ou G avant travaux ; le vôtre est classé ${avant}.`;
  else if (gain < MA_PRIME_RENOV_AMPLEUR.gainMinimalClasses) motifSansPrime = `La rénovation d’ampleur demande un gain d’au moins ${MA_PRIME_RENOV_AMPLEUR.gainMinimalClasses} classes ; de ${avant} à ${apres}, le gain est de ${gain}.`;
  const prime = motifSansPrime ? null : estimerMaPrimeRenovAmpleur({ categorie, gainClasses: gain, travauxHtCents: htCents, travauxTtcCents: ttcCents });
  const resteAPayerCents = Math.max(0, ttcCents - (prime?.retenueCents ?? 0));
  return {
    etat: "ok",
    simulation: {
      avant, apres, gain, htCents, ttcCents, categorie, pret: travaux, prime, motifSansPrime, resteAPayerCents,
      ecoPtz: estimerEcoPtz({ travaux, resteAPayerCents, gainClasses: gain }),
      motifSansPret: travaux === "renovation_globale" && gain < ECO_PTZ.gainMinimalRenovationGlobale && resteAPayerCents > 0
        ? `L’éco-prêt « rénovation globale » demande un audit montrant un gain d’au moins ${ECO_PTZ.gainMinimalRenovationGlobale} classes ; de ${avant} à ${apres}, le gain est de ${gain}. Choisissez une autre nature de travaux.` : null,
      deficit: limiteDeficitFoncier({ classeAvant: avant, classeApres: apres, travauxEnergetiquesCents: ttcCents }),
    },
  };
}

export const LIMITE_DEFICIT_ORDINAIRE_CENTS = DEFICIT_FONCIER.limiteCents;
