import { describe, expect, it } from "vitest";
import {
  baseMicroBicCents, dotationExercice, planAmortissement, resultatExercice, tableauImmobilisations, verifierImmobilisation,
  type EntreeExercice, type Immobilisation,
} from "@/lib/lmnp/amortissements";
import { ABATTEMENT_MICRO_BIC_MEUBLE, parametreAnnee, SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE } from "@/lib/lmnp/parametres";

const mobilier = (patch: Partial<Immobilisation> = {}): Immobilisation => ({
  id: "m1", nature: "mobilier", libelle: "Mobilier du séjour", valeurCents: 700_000,
  miseEnService: "2026-07-01", dureeAnnees: 10, ...patch,
});

const exercice = (patch: Partial<EntreeExercice> = {}): EntreeExercice => ({
  annee: 2026, loyersAcquisCents: 0, chargesBienCents: 0, chargesActiviteCents: 0,
  dotationsCents: 0, amortissementsDifferesCents: 0, deficitsAnterieurs: [], ...patch,
});

describe("plan d'amortissement linéaire (BOI-BIC-AMT-20-10)", () => {
  it("première annuité au prorata en jours exacts depuis la mise en service, puis annuités pleines", () => {
    // 1er juillet → 31 décembre 2026 : 184 jours sur 365.
    expect(dotationExercice(mobilier(), 2026, "jours_exacts")).toBe(Math.round(700_000 * (184 / 365) / 10));
    expect(dotationExercice(mobilier(), 2027, "jours_exacts")).toBe(70_000);
    expect(dotationExercice(mobilier(), 2025, "jours_exacts")).toBe(0);
  });

  // Année de 360 jours, défaut d'un nouveau plan depuis le 30/11/2026 : 3 600 € sur dix ans = 360 € par an, soit 1 € par
  // jour du décompte. Chaque cas se lit donc en jours. Le 31 vaut un 30 ; la fin de février n'est PAS ramenée à 30
  // (point soumis à l'expert-comptable : écart d'au plus 2 jours sur 360).
  it("360 jours : fins de mois, février, sortie et entrée-sortie la même année", () => {
    const d = (miseEnService: string, annee: number, sortieLe: string | null = null) => dotationExercice(mobilier({ valeurCents: 360_000, dureeAnnees: 10, miseEnService, sortieLe }), annee, "annee_360");
    expect(d("2026-01-31", 2026)).toBe(33_100);          // le 31 compté comme un 30 : 331 jours
    expect(d("2026-01-30", 2026)).toBe(33_100);          // même décompte que le 31
    expect(d("2026-03-15", 2026)).toBe(28_600);          // 286 jours (288 € en jours exacts)
    expect(d("2026-02-28", 2026)).toBe(30_300);          // 303 jours : le 28 février reste un 28
    expect(d("2028-02-29", 2028)).toBe(30_200);          // 302 jours, année bissextile
    expect(d("2026-03-01", 2026)).toBe(30_000);          // dix mois pleins
    expect(d("2026-12-31", 2026)).toBe(100);             // un jour
    // Sortie : l'année de sortie est comptée du 1er janvier au jour de la sortie.
    expect(d("2025-01-01", 2026, "2026-06-30")).toBe(18_000);   // six mois
    expect(d("2025-01-01", 2026, "2026-02-28")).toBe(5_800);    // 58 jours : février non ramené à 30
    expect(d("2025-01-01", 2026, "2026-03-01")).toBe(6_100);    // 61 jours
    expect(d("2025-01-01", 2027, "2026-06-30")).toBe(0);        // plus rien après la sortie
    // Entrée et sortie la même année.
    expect(d("2026-03-15", 2026, "2026-09-14")).toBe(18_000);   // 180 jours
    // Le plan entier rend exactement le prix de revient, dernière année comprise.
    const plan = planAmortissement(mobilier({ valeurCents: 360_000, dureeAnnees: 10, miseEnService: "2026-03-15" }), "annee_360")!;
    expect(plan.reduce((s, l) => s + l.dotationCents, 0)).toBe(360_000);
    expect(plan.find(l => l.annee === 2036)?.dotationCents).toBe(7_400);   // 74 jours la onzième année (72 € en jours exacts)
  });

  it("avec la convention de 360 jours, le 1er juillet donne exactement une demi-annuité", () => {
    expect(dotationExercice(mobilier(), 2026, "annee_360")).toBe(35_000);
    expect(dotationExercice(mobilier({ miseEnService: "2026-01-01" }), 2026, "annee_360")).toBe(70_000);
  });

  it("le cumul égale exactement le prix de revient, sans dérive d'arrondi, quelle que soit la durée", () => {
    for (const [valeurCents, dureeAnnees, miseEnService] of [
      [700_000, 10, "2026-07-01"], [12_345_678, 50, "2024-03-17"], [99_999, 7.5, "2026-12-31"], [100, 3, "2028-02-29"],
    ] as const) {
      for (const convention of ["jours_exacts", "annee_360"] as const) {
        const plan = planAmortissement(mobilier({ valeurCents, dureeAnnees, miseEnService }), convention)!;
        expect(plan.reduce((s, l) => s + l.dotationCents, 0)).toBe(valeurCents);
        expect(plan.at(-1)!.valeurNetteCents).toBe(0);
        expect(plan.every(l => l.dotationCents >= 0)).toBe(true);
      }
    }
  });

  it("une année bissextile compte 366 jours", () => {
    // 1er juillet → 31 décembre 2028 : 184 jours sur 366.
    expect(dotationExercice(mobilier({ miseEnService: "2028-07-01" }), 2028, "jours_exacts")).toBe(Math.round(700_000 * (184 / 366) / 10));
  });

  it("la sortie arrête le plan à sa date, au prorata", () => {
    const plan = planAmortissement(mobilier({ miseEnService: "2026-01-01", sortieLe: "2028-06-30" }), "jours_exacts")!;
    expect(plan.map(l => l.annee)).toEqual([2026, 2027, 2028]);
    expect(plan[2].dotationCents).toBe(Math.round(700_000 * (2 + 182 / 366) / 10) - 140_000);
    expect(dotationExercice(mobilier({ miseEnService: "2026-01-01", sortieLe: "2028-06-30" }), 2029, "jours_exacts")).toBe(0);
  });

  it("le terrain ne s'amortit pas et n'a pas de durée", () => {
    const terrain = mobilier({ nature: "terrain", libelle: "Terrain", valeurCents: 3_000_000, dureeAnnees: null });
    expect(planAmortissement(terrain, "jours_exacts")).toEqual([{ annee: 2026, dotationCents: 0, cumulCents: 0, valeurNetteCents: 3_000_000 }]);
    expect(verifierImmobilisation({ ...terrain, dureeAnnees: 50 })).toMatch(/terrain/i);
  });

  it("refuse une saisie inutilisable au lieu de calculer un montant faux", () => {
    expect(verifierImmobilisation(mobilier({ miseEnService: "2026-02-30" }))).toMatch(/mise en service/);
    expect(verifierImmobilisation(mobilier({ dureeAnnees: 0 }))).toMatch(/durée/);
    expect(verifierImmobilisation(mobilier({ valeurCents: -1 }))).toMatch(/prix de revient/);
    expect(verifierImmobilisation(mobilier({ sortieLe: "2026-06-30" }))).toMatch(/sortie/);
    expect(dotationExercice(mobilier({ dureeAnnees: null }), 2026, "jours_exacts")).toBeNull();
    expect(planAmortissement(mobilier({ valeurCents: 1.5 }), "jours_exacts")).toBeNull();
  });
});

describe("plafond de l'art. 39 C et reports", () => {
  it("exemple officiel : loyers 10 000 €, charges 8 000 €, amortissement 3 000 € → 2 000 € déduits, 1 000 € reportés", () => {
    const r = resultatExercice(exercice({ loyersAcquisCents: 1_000_000, chargesBienCents: 800_000, dotationsCents: 300_000 }))!;
    expect(r.plafondAmortissementCents).toBe(200_000);
    expect(r.amortissementDeductibleCents).toBe(200_000);
    expect(r.amortissementsDifferesFinCents).toBe(100_000);
    expect(r.resultatExerciceCents).toBe(0);
    expect(r.beneficeImposableCents).toBe(0);
    expect(r.deficitExerciceCents).toBe(0);
  });

  it("le stock d'amortissements différés se déduit l'année suivante en plus de l'annuité, dans la même limite", () => {
    const r = resultatExercice(exercice({ annee: 2027, loyersAcquisCents: 1_000_000, chargesBienCents: 500_000, dotationsCents: 300_000, amortissementsDifferesCents: 100_000 }))!;
    expect(r.amortissementDeductibleCents).toBe(400_000);
    expect(r.amortissementsDifferesFinCents).toBe(0);
    expect(r.beneficeImposableCents).toBe(100_000);
  });

  it("l'amortissement ne crée jamais de déficit, mais les charges liées à l'activité le peuvent", () => {
    const r = resultatExercice(exercice({ loyersAcquisCents: 1_000_000, chargesBienCents: 600_000, chargesActiviteCents: 100_000, dotationsCents: 500_000 }))!;
    expect(r.plafondAmortissementCents).toBe(400_000);
    expect(r.amortissementDeductibleCents).toBe(400_000);
    expect(r.amortissementsDifferesFinCents).toBe(100_000);
    expect(r.resultatExerciceCents).toBe(-100_000);
    expect(r.deficitExerciceCents).toBe(100_000);
    expect(r.deficitsReportesFin).toEqual([{ annee: 2026, montantCents: 100_000 }]);
  });

  it("des charges du bien supérieures aux loyers donnent un plafond nul et un déficit", () => {
    const r = resultatExercice(exercice({ loyersAcquisCents: 300_000, chargesBienCents: 500_000, dotationsCents: 200_000 }))!;
    expect(r.plafondAmortissementCents).toBe(0);
    expect(r.amortissementDeductibleCents).toBe(0);
    expect(r.amortissementsDifferesFinCents).toBe(200_000);
    expect(r.deficitExerciceCents).toBe(200_000);
  });

  it("les déficits s'imputent sur le bénéfice LMNP pendant dix ans, les plus anciens d'abord, puis expirent", () => {
    const r = resultatExercice(exercice({
      annee: 2026, loyersAcquisCents: 1_000_000, chargesBienCents: 400_000, dotationsCents: 0,
      deficitsAnterieurs: [{ annee: 2020, montantCents: 300_000 }, { annee: 2016, montantCents: 200_000 }, { annee: 2015, montantCents: 900_000 }],
    }))!;
    expect(r.deficitsExpires).toEqual([{ annee: 2015, montantCents: 900_000 }]);
    expect(r.deficitsImputes).toEqual([{ annee: 2016, montantCents: 200_000 }, { annee: 2020, montantCents: 300_000 }]);
    expect(r.beneficeImposableCents).toBe(100_000);
    expect(r.deficitsReportesFin).toEqual([]);
  });

  it("un bénéfice insuffisant laisse le reste du déficit à reporter", () => {
    const r = resultatExercice(exercice({ annee: 2027, loyersAcquisCents: 500_000, chargesBienCents: 400_000, deficitsAnterieurs: [{ annee: 2026, montantCents: 250_000 }] }))!;
    expect(r.deficitsImputes).toEqual([{ annee: 2026, montantCents: 100_000 }]);
    expect(r.beneficeImposableCents).toBe(0);
    expect(r.deficitsReportesFin).toEqual([{ annee: 2026, montantCents: 150_000 }]);
  });

  it("refuse des montants négatifs, non entiers ou un déficit daté de l'exercice lui-même", () => {
    expect(resultatExercice(exercice({ loyersAcquisCents: -1 }))).toBeNull();
    expect(resultatExercice(exercice({ chargesBienCents: 10.5 }))).toBeNull();
    expect(resultatExercice(exercice({ deficitsAnterieurs: [{ annee: 2026, montantCents: 1 }] }))).toBeNull();
  });
});

describe("comparaison indicative avec le micro-BIC", () => {
  it("abattement de 50 %, au minimum 305 €, jamais au-delà des recettes", () => {
    const { taux, minimum } = ABATTEMENT_MICRO_BIC_MEUBLE.valeur;
    expect(baseMicroBicCents(960_000, taux, minimum)).toBe(480_000);
    expect(baseMicroBicCents(40_000, taux, minimum)).toBe(9_500);
    expect(baseMicroBicCents(20_000, taux, minimum)).toBe(0);
  });

  it("les seuils sont datés : une année sans paramètre lu n'a pas de seuil", () => {
    expect(parametreAnnee(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE, 2026)?.valeur).toBe(83_600);
    expect(parametreAnnee(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE, 2025)?.valeur).toBe(77_700);
    expect(parametreAnnee(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE, 2027)).toBeNull();
  });
});

describe("tableau des immobilisations de l'année (aide au 2033-C)", () => {
  const avec = (patch: Partial<Immobilisation> & { acquisLe?: string } = {}) => ({ ...mobilier(patch), acquisLe: patch.acquisLe ?? "2026-06-15" });
  it("valeurs brutes et amortissements : début, entrées, dotations, sorties, fin, par groupe", () => {
    const lignes = tableauImmobilisations([
      { ...avec({ id: "t", nature: "terrain", libelle: "Terrain", valeurCents: 3_000_000, dureeAnnees: null, miseEnService: "2024-01-01" }), acquisLe: "2024-01-01" },
      { ...avec({ id: "b", nature: "structure", libelle: "Bâti", valeurCents: 9_000_000, dureeAnnees: 30, miseEnService: "2024-01-01" }), acquisLe: "2024-01-01" },
      { ...avec({ id: "m", valeurCents: 700_000, miseEnService: "2026-07-01" }) },
      { ...avec({ id: "v", libelle: "Ancien canapé", valeurCents: 100_000, dureeAnnees: 5, miseEnService: "2024-01-01", sortieLe: "2026-06-30" }), acquisLe: "2024-01-01" },
    ], 2026, "jours_exacts")!;
    expect(lignes.map(l => l.groupe)).toEqual(["Terrains", "Constructions", "Autres immobilisations corporelles (mobilier)"]);
    expect(lignes[0]).toMatchObject({ valeurDebutCents: 3_000_000, valeurFinCents: 3_000_000, dotationsCents: 0 });
    expect(lignes[1]).toMatchObject({ valeurDebutCents: 9_000_000, amortissementsDebutCents: 600_000, dotationsCents: 300_000, amortissementsFinCents: 900_000 });
    const mob = lignes[2];
    expect(mob.augmentationsCents).toBe(700_000);
    expect(mob.valeurDebutCents).toBe(100_000);
    expect(mob.diminutionsCents).toBe(100_000);
    expect(mob.valeurFinCents).toBe(700_000);
    expect(mob.amortissementsDebutCents).toBe(40_000);
    // Canapé : 20 000 par an, sorti au 30/06 (181/365) ; mobilier neuf : 184/365 de 70 000.
    expect(mob.dotationsCents).toBe(Math.round(100_000 * (2 + 181 / 365) / 5) - 40_000 + Math.round(700_000 * (184 / 365) / 10));
    expect(mob.amortissementsSortisCents).toBe(Math.round(100_000 * (2 + 181 / 365) / 5));
    expect(mob.valeurDebutCents + mob.augmentationsCents - mob.diminutionsCents).toBe(mob.valeurFinCents);
    expect(mob.amortissementsDebutCents + mob.dotationsCents - mob.amortissementsSortisCents).toBe(mob.amortissementsFinCents);
  });
  it("un élément invalide empêche le tableau", () => {
    expect(tableauImmobilisations([{ ...avec({ dureeAnnees: 0 }) }], 2026, "jours_exacts")).toBeNull();
  });
});
