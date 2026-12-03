// OUTIL GRATUIT — SIMULATEUR LMNP, LOCATION MEUBLÉE DE LONGUE DURÉE (29/09).
//
// Hors périmètre : les meublés de tourisme (autres plafonds et abattements),
// le statut de loueur professionnel (LMP), la plus-value à la revente.
//
// Audit Codex du 02/12/2026 (SP-01) : aucun paramètre fiscal n'est écrit ici. Le seuil du micro-BIC, l'abattement et
// le taux des prélèvements sociaux sont ceux de l'année de revenus choisie, lus dans le référentiel daté du module LMNP
// privé (lib/lmnp/parametres.ts, une seule source). Avant, ce fichier fixait le seuil des revenus 2025 et le taux de la
// location nue, sans année.
//
// Micro-BIC : plafond vérifié avec les recettes des deux années précédentes ; abattement de l'année ;
// impôt = base × (TMI + prélèvements sociaux de l'année).
//
// Régime réel : résultat avant amortissement = recettes − charges.
// Amortissement annuel = (prix + frais si retenus) × (1 − part du terrain)
// ÷ durée du bâti + mobilier ÷ sa durée + travaux ÷ leur durée.
// L'amortissement déduit ne peut pas créer ni augmenter un déficit (article
// 39 C du CGI) : il est plafonné au résultat positif, l'excédent est reporté
// sans limite de durée. Un résultat négatif AVANT amortissement est un
// déficit, imputable sur les bénéfices de même nature des 10 années suivantes.

import { situationPlafondMicroBic, type ParametresLmnpAnnee, type RecettesReferenceMicroBic } from "@/lib/lmnp/parametres";
import { arrondiCentime, formaterNombre } from "./nombres";

export type EntreeLmnp = RecettesReferenceMicroBic & {
  recettes: number;
  charges: number;
  prix: number;
  frais: number;
  /** Les frais d'acquisition sont-ils ajoutés au prix amorti ? */
  fraisAmortis: boolean;
  /** Part du terrain, non amortissable, en fraction (0,20). */
  partTerrain: number;
  dureeBati: number;
  mobilier: number;
  dureeMobilier: number;
  travaux: number;
  dureeTravaux: number;
  /** Tranche marginale d'imposition, en fraction (0,30). */
  tmi: number;
};

/**
 * L'exemple de la page. Il est choisi pour un cas d'école lisible — un studio
 * loué 800 € par mois — et vérifié dans tests/outils-lmnp.test.ts : impôt au
 * réel nul, micro-BIC 2 332,80 € pour les revenus 2025 comme 2026 (18,6 % de
 * prélèvements sociaux ; 2 265,60 € avant SP-01, au taux de la location nue),
 * amortissement reporté 554,29 €. Le taux social n'est plus dans l'exemple : il
 * vient de l'année choisie. Depuis la
 * décision du 25/11/2026 (Q123), il n'est plus posé dans les champs : il ne
 * s'affiche qu'en texte indicatif, et seule l'option « frais amortis » sert
 * encore de valeur de départ.
 */
export const DEFAUTS_LMNP: EntreeLmnp = {
  recettes: 9600,
  precedente: 9600,
  avantDerniere: 9600,
  charges: 3800,
  prix: 160_000,
  frais: 14_000,
  fraisAmortis: true,
  partTerrain: 0.2,
  dureeBati: 30,
  mobilier: 5000,
  dureeMobilier: 7,
  travaux: 10_000,
  dureeTravaux: 10,
  tmi: 0.3,
};

export type ResultatMicro =
  | { applicable: false; motif: string; aVerifier?: true }
  | { applicable: true; abattement: number; base: number; impot: number };

export type ResultatReel = {
  resultatAvantAmortissement: number;
  amortissementBati: number;
  amortissementMobilier: number;
  amortissementTravaux: number;
  amortissementAnnuel: number;
  /** La part de l'amortissement déduite cette année (plafonnée au résultat positif). */
  amortissementUtilise: number;
  /** La part non déduite, reportée sur les années suivantes. */
  amortissementReporte: number;
  /** Déficit avant amortissement, imputable 10 ans sur les BIC non professionnels. */
  deficitReportable: number;
  base: number;
  impot: number;
};

export type ResultatLmnp = {
  micro: ResultatMicro;
  reel: ResultatReel;
  /** Impôt micro − impôt réel, si le micro-BIC est ouvert (positif : le réel coûte moins). */
  economieReel: number | null;
};

const division = (montant: number, duree: number) => (duree > 0 && montant > 0 ? arrondiCentime(montant / duree) : 0);

export function simulerMicroBic(e: Pick<EntreeLmnp, "recettes" | "tmi"> & RecettesReferenceMicroBic, p: ParametresLmnpAnnee): ResultatMicro {
  const seuil = p.seuilMicro.valeur;
  const situation = situationPlafondMicroBic(seuil, e);
  if (situation === "a-verifier") {
    return { applicable: false, aVerifier: true, motif: "Indiquez les recettes des années précédentes pour vérifier le plafond du micro-BIC." };
  }
  if (situation === "deux-depassements") {
    return {
      applicable: false,
      motif: `Les recettes de ${p.annee - 2} et de ${p.annee - 1} dépassent toutes deux le seuil du micro-BIC pour les revenus ${p.annee} (${formaterNombre(seuil)} €). Le régime réel s’applique.`,
    };
  }
  const { taux, minimum } = p.abattement.valeur;
  const recettes = Math.max(0, e.recettes);
  const abattement = arrondiCentime(Math.min(recettes, Math.max(recettes * taux, minimum)));
  const base = arrondiCentime(recettes - abattement);
  return { applicable: true, abattement, base, impot: arrondiCentime(base * (e.tmi + p.prelevementsSociaux.valeur)) };
}

export function simulerReel(e: EntreeLmnp, p: ParametresLmnpAnnee): ResultatReel {
  const resultatAvantAmortissement = arrondiCentime(e.recettes - e.charges);
  const baseBati = (e.prix + (e.fraisAmortis ? e.frais : 0)) * (1 - e.partTerrain);
  const amortissementBati = division(baseBati, e.dureeBati);
  const amortissementMobilier = division(e.mobilier, e.dureeMobilier);
  const amortissementTravaux = division(e.travaux, e.dureeTravaux);
  const amortissementAnnuel = arrondiCentime(amortissementBati + amortissementMobilier + amortissementTravaux);
  const positif = Math.max(0, resultatAvantAmortissement);
  const amortissementUtilise = Math.min(amortissementAnnuel, positif);
  const base = arrondiCentime(positif - amortissementUtilise);
  return {
    resultatAvantAmortissement,
    amortissementBati,
    amortissementMobilier,
    amortissementTravaux,
    amortissementAnnuel,
    amortissementUtilise,
    amortissementReporte: arrondiCentime(amortissementAnnuel - amortissementUtilise),
    deficitReportable: resultatAvantAmortissement < 0 ? -resultatAvantAmortissement : 0,
    base,
    impot: arrondiCentime(base * (e.tmi + p.prelevementsSociaux.valeur)),
  };
}

export function simulerLmnp(e: EntreeLmnp, p: ParametresLmnpAnnee): ResultatLmnp {
  const micro = simulerMicroBic(e, p);
  const reel = simulerReel(e, p);
  return {
    micro,
    reel,
    economieReel: micro.applicable ? arrondiCentime(micro.impot - reel.impot) : null,
  };
}
