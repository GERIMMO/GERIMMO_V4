import { describe, expect, it } from "vitest";
import { assemblerExercice, enchainerExercices, periodesRetenues, type EcritureLmnp, type ImmobilisationRattachee, type LotLmnp } from "@/lib/lmnp/recapitulatif";

const lot = (patch: Partial<LotLmnp> = {}): LotLmnp => ({
  id: "lot-a", nom: "Studio du Verger", bienId: "bien-a", quotePart: 100, detenuDu: "2020-01-01", detenuAu: null,
  periodesMeublees: [{ debut: "2026-01-01", fin: "2026-12-31" }], meubleSelonFiche: true, ...patch,
});
const ecriture = (patch: Partial<EcritureLmnp> = {}): EcritureLmnp => ({
  id: crypto.randomUUID(), lotId: "lot-a", bienId: null, categorie: "assurance", sens: "depense", montant: "100.00",
  datePiece: "2026-03-10", contreEcritureDe: null, ...patch,
});
const unLotParBien = new Map([["bien-a", 1], ["bien-b", 3]]);
const douze = (montant: string, annee = 2026) => Array.from({ length: 12 }, (_, i) => ({ lotId: "lot-a", periode: `${annee}-${String(i + 1).padStart(2, "0")}-01`, montantDu: montant }));

describe("assemblage d'un exercice LMNP", () => {
  it("loyers acquis = appels de l'année (loyer et provisions), pas les encaissements", () => {
    const d = assemblerExercice(2026, [lot()], [...douze("650.00"), ...douze("650.00", 2025)], [], unLotParBien);
    expect(d.loyersAcquisCents).toBe(780_000);
    expect(d.lotsRetenus).toEqual(["lot-a"]);
    expect(d.alertes).toEqual([]);
  });

  it("charges du bien par catégorie, contre-écritures déduites, dépôt de garantie et recettes ignorés", () => {
    const annulee = ecriture({ categorie: "assurance", montant: "240.00" });
    const d = assemblerExercice(2026, [lot()], [], [
      annulee,
      ecriture({ id: "x", categorie: "assurance", sens: "recette", montant: "240.00", contreEcritureDe: annulee.id }),
      ecriture({ categorie: "assurance", montant: "180.00" }),
      ecriture({ categorie: "taxe_fonciere", montant: "900.00" }),
      ecriture({ categorie: "depot_garantie", montant: "1300.00" }),
      ecriture({ categorie: "loyer", sens: "recette", montant: "650.00" }),
      ecriture({ categorie: "assurance", montant: "50.00", datePiece: "2025-12-31" }),
    ], unLotParBien);
    expect(d.chargesBienCents).toBe(108_000);
    expect(d.chargesParCategorie).toEqual([{ categorie: "taxe_fonciere", montantCents: 90_000 }, { categorie: "assurance", montantCents: 18_000 }]);
  });

  it("travaux et achats de mobilier ne sont pas comptés d'office : ils sont à classer", () => {
    const d = assemblerExercice(2026, [lot()], [], [
      ecriture({ categorie: "travaux", montant: "2400.00" }),
      ecriture({ categorie: "Fournitures", libelle: "Achat canapé", montant: "800.00" }),
      ecriture({ categorie: "charges", montant: "300.00" }),
    ], unLotParBien);
    expect(d.chargesBienCents).toBe(30_000);
    expect(d.aClasser.map(l => l.montantCents)).toEqual([240_000, 80_000]);
  });

  it("dépense de l'immeuble : comptée si l'immeuble n'a que ce lot, sinon à répartir", () => {
    const seul = assemblerExercice(2026, [lot()], [], [ecriture({ lotId: null, bienId: "bien-a", categorie: "Taxe foncière", montant: "700.00" })], unLotParBien);
    expect(seul.chargesBienCents).toBe(70_000);
    const partage = assemblerExercice(2026, [lot({ bienId: "bien-b" })], [], [ecriture({ lotId: null, bienId: "bien-b", categorie: "Taxe foncière", montant: "700.00" })], unLotParBien);
    expect(partage.chargesBienCents).toBe(0);
    expect(partage.aRepartir).toHaveLength(1);
  });

  it("seules les périodes meublées confirmées et détenues comptent", () => {
    const l = lot({ periodesMeublees: [{ debut: "2026-01-01", fin: "2026-06-30" }, { debut: "2026-10-01", fin: "2026-12-31" }], detenuDu: "2026-02-01" });
    expect(periodesRetenues(l, 2026).periodes).toEqual([{ debut: "2026-02-01", fin: "2026-06-30" }, { debut: "2026-10-01", fin: "2026-12-31" }]);
    const d = assemblerExercice(2026, [l], douze("650.00"), [ecriture({ datePiece: "2026-08-15" }), ecriture({ datePiece: "2026-11-02" })], unLotParBien);
    expect(d.loyersAcquisCents).toBe(650_00 * 8);
    expect(d.chargesBienCents).toBe(10_000);
  });

  it("année non confirmée : la fiche meublée sert de repli, signalé ; un lot non meublé n'est pas retenu", () => {
    const repli = assemblerExercice(2026, [lot({ periodesMeublees: null })], douze("100.00"), [], unLotParBien);
    expect(repli.loyersAcquisCents).toBe(120_000);
    expect(repli.alertes[0]).toMatch(/n'est pas confirmé/);
    expect(assemblerExercice(2026, [lot({ periodesMeublees: null, meubleSelonFiche: false })], douze("100.00"), [], unLotParBien).lotsRetenus).toEqual([]);
  });

  it("indivision : hors calcul, signalée", () => {
    const d = assemblerExercice(2026, [lot({ quotePart: 50 })], douze("100.00"), [ecriture()], unLotParBien);
    expect(d.loyersAcquisCents).toBe(0);
    expect(d.alertes[0]).toMatch(/50 %/);
  });
});

describe("enchaînement des exercices", () => {
  const meubles: ImmobilisationRattachee = { id: "m", lotId: "lot-a", lotNom: "Studio du Verger", nature: "mobilier", libelle: "Mobilier", valeurCents: 500_000, miseEnService: "2025-01-01", dureeAnnees: 5 };
  const bati: ImmobilisationRattachee = { id: "s", lotId: "lot-a", lotNom: "Studio du Verger", nature: "structure", libelle: "Bâti", valeurCents: 9_000_000, miseEnService: "2025-01-01", dureeAnnees: 30 };

  it("reporte les amortissements différés et les déficits d'une année sur l'autre", () => {
    const loyers = new Map([[2025, 700_000], [2026, 900_000]]);
    const r = enchainerExercices({
      debut: 2025, fin: 2026, convention: "jours_exacts", immobilisations: [meubles, bati],
      donnees: annee => ({ ...assemblerExercice(annee, [lot({ periodesMeublees: [{ debut: `${annee}-01-01`, fin: `${annee}-12-31` }] })], [], [], unLotParBien), loyersAcquisCents: loyers.get(annee)!, chargesBienCents: 300_000 }),
      chargesActiviteCents: () => 20_000,
    })!;
    // 2025 : plafond 400 000, dotations 100 000 + 300 000 = 400 000 → tout déduit ; frais de comptabilité → déficit 20 000.
    expect(r[0].dotationsCents).toBe(400_000);
    expect(r[0].resultat.amortissementDeductibleCents).toBe(400_000);
    expect(r[0].resultat.deficitExerciceCents).toBe(20_000);
    // 2026 : plafond 600 000, dotations 400 000 → déduites ; résultat 600 000 − 400 000 − 20 000 = 180 000 ; déficit 2025 imputé.
    expect(r[1].resultat.deficitsImputes).toEqual([{ annee: 2025, montantCents: 20_000 }]);
    expect(r[1].resultat.beneficeImposableCents).toBe(160_000);
  });

  it("un élément d'un lot non retenu cette année n'est pas déduit, et c'est dit", () => {
    const r = enchainerExercices({
      debut: 2026, fin: 2026, convention: "jours_exacts", immobilisations: [meubles],
      donnees: annee => assemblerExercice(annee, [lot({ periodesMeublees: null, meubleSelonFiche: false })], [], [], unLotParBien),
    })!;
    expect(r[0].dotationsCents).toBe(0);
    expect(r[0].alertes.join(" ")).toMatch(/n'est pas retenu en meublé pour 2026/);
  });
});
