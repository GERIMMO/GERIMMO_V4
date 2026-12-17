import { describe, expect, it } from "vitest";
import {
  anneeDeDepart, anneeIncomplete, assemblerExercice, enchainerExercices, periodesRetenues, premiereAnneeChainee,
  type Classement, type EcritureLmnp, type ImmobilisationRattachee, type LotLmnp,
} from "@/lib/lmnp/recapitulatif";

const lot = (patch: Partial<LotLmnp> = {}): LotLmnp => ({
  id: "lot-a", nom: "Studio du Verger", bienId: "bien-a", detentions: [{ du: "2020-01-01", au: null, quotePart: 100 }],
  periodesMeublees: [{ debut: "2026-01-01", fin: "2026-12-31", quotePart: 100 }], meubleSelonFiche: true, loyersSuivisDepuis: [], ...patch,
});
const ecriture = (patch: Partial<EcritureLmnp> = {}): EcritureLmnp => ({
  id: crypto.randomUUID(), lotId: "lot-a", bienId: "bien-a", categorie: "assurance", sens: "depense", montant: "100.00",
  datePiece: "2026-03-10", contreEcritureDe: null, ...patch,
});
const unLotParBien = new Map([["bien-a", 1], ["bien-b", 3]]);
const douze = (montant: string, annee = 2026) => Array.from({ length: 12 }, (_, i) => ({ lotId: "lot-a", periode: `${annee}-${String(i + 1).padStart(2, "0")}-01`, montantDu: montant }));
const assembler = (lots: LotLmnp[], appels = douze("650.00"), ecritures: EcritureLmnp[] = [], classements = new Map<string, Classement>()) =>
  assemblerExercice(2026, lots, appels, ecritures, unLotParBien, classements);

describe("loyers acquis", () => {
  it("appels de l'année (loyer et provisions), pas les encaissements ni l'année d'avant", () => {
    const d = assembler([lot()], [...douze("650.00"), ...douze("650.00", 2025)]);
    expect(d.loyersAcquisCents).toBe(780_000);
    expect(d.alertes).toEqual([]);
  });

  it("un mois compte dès qu'il chevauche la période meublée (début au 15 juillet : juillet compté)", () => {
    const d = assembler([lot({ periodesMeublees: [{ debut: "2026-07-15", fin: "2026-12-31" }] })]);
    expect(d.loyersAcquisCents).toBe(650_00 * 6);
  });

  it("régularisation annuelle : écart provisions − charges réelles, rattaché à l'année de son émission ; encaissements du plan non recomptés", () => {
    const regularisations = [
      { lotId: "lot-a", dateEmission: "2026-03-15", ecartCents: 30_000 },
      { lotId: "lot-a", dateEmission: "2026-04-01", ecartCents: -20_000 },
      { lotId: "lot-a", dateEmission: "2025-03-15", ecartCents: 99_900 },
    ];
    const d = assemblerExercice(2026, [lot()], douze("100.00"), [
      ecriture({ categorie: "regularisation_charges", sens: "recette", montant: "80.00" }),
      ecriture({ categorie: "Régularisation des charges", sens: "depense", montant: "30.00" }),
    ], unLotParBien, new Map(), regularisations);
    expect(d.loyersAcquisCents).toBe(120_000 - 30_000 + 20_000);
    expect(d.chargesBienCents).toBe(0);
  });

  it("un bail meublé qui finit le 15 juin et un bail nu qui commence le 16 ne se mêlent pas", () => {
    const appels = [
      { lotId: "lot-a", periode: "2026-06-01", montantDu: "325.00", bailDebut: "2025-01-01", bailFin: "2026-06-15" },
      { lotId: "lot-a", periode: "2026-06-01", montantDu: "300.00", bailDebut: "2026-06-16", bailFin: null },
      { lotId: "lot-a", periode: "2026-07-01", montantDu: "600.00", bailDebut: "2026-06-16", bailFin: null },
    ];
    const d = assembler([lot({ periodesMeublees: [{ debut: "2026-01-01", fin: "2026-06-15" }] })], appels);
    expect(d.loyersAcquisCents).toBe(32_500);
  });

  it("reprise d'un bail en cours : les loyers d'avant la date de suivi manquent, c'est dit", () => {
    const d = assembler([lot({ loyersSuivisDepuis: ["2026-11-01"] })], douze("650.00").slice(10));
    expect(d.alertes.join(" ")).toMatch(/ne suit les loyers que depuis le 01\/11\/2026/);
  });
});

describe("charges du bien", () => {
  it("par catégorie, annulations déduites ; dépôt de garantie, trop-perçu rendu et recettes jamais comptés", () => {
    const annulee = ecriture({ montant: "240.00" });
    const d = assembler([lot()], [], [
      annulee,
      ecriture({ categorie: "assurance", sens: "recette", montant: "240.00", contreEcritureDe: annulee.id }),
      ecriture({ montant: "180.00" }),
      ecriture({ categorie: "taxe_fonciere", montant: "900.00" }),
      ecriture({ categorie: "depot_garantie", montant: "1300.00" }),
      ecriture({ categorie: "trop_percu_restitue", montant: "650.00" }),
      ecriture({ categorie: "loyer", sens: "recette", montant: "650.00" }),
      ecriture({ montant: "50.00", datePiece: "2025-12-31" }),
    ]);
    expect(d.chargesBienCents).toBe(108_000);
    expect(d.chargesParCategorie).toEqual([{ categorie: "taxe_fonciere", montantCents: 90_000 }, { categorie: "assurance", montantCents: 18_000 }]);
  });

  it("travaux et mobilier à classer ; « immeuble » n'est pas « meuble », et le libellé ne compte pas", () => {
    const d = assembler([lot()], [], [
      ecriture({ categorie: "travaux", montant: "2400.00" }),
      ecriture({ categorie: "Mobilier", montant: "800.00" }),
      ecriture({ categorie: "Assurance immeuble", montant: "300.00" }),
      ecriture({ categorie: "Taxe foncière", libelle: "Taxe foncière · Immeuble des Lilas", montant: "900.00" }),
      ecriture({ categorie: "charges", libelle: "Achat ampoules", montant: "20.00" }),
    ]);
    expect(d.chargesBienCents).toBe(122_000);
    expect(d.aClasser.map(l => l.montantCents)).toEqual([240_000, 80_000]);
    expect(d.aClasser.every(l => l.classable)).toBe(true);
  });

  it("le classement du loueur s'applique : en charge, compté ; au registre, exclu ; une annulation suit sa pièce", () => {
    const travaux = ecriture({ categorie: "travaux", montant: "2400.00" });
    const meubles = ecriture({ categorie: "mobilier", montant: "800.00" });
    const annulation = ecriture({ categorie: "mobilier", sens: "recette", montant: "800.00", contreEcritureDe: meubles.id });
    const d = assembler([lot()], [], [travaux, meubles, annulation], new Map([[travaux.id, "charge"], [meubles.id, "immobilisation"]]));
    expect(d.chargesBienCents).toBe(240_000);
    expect(d.aClasser).toEqual([]);
    expect(d.classeesEnImmobilisation).toBe(2);
  });

  it("dépense de l'immeuble : comptée si l'immeuble n'a que ce lot (annulation comprise), sinon à répartir", () => {
    const taxe = ecriture({ lotId: null, categorie: "Taxe foncière", montant: "700.00" });
    const seul = assembler([lot()], [], [taxe, ecriture({ lotId: null, categorie: "Taxe foncière", sens: "recette", montant: "700.00", contreEcritureDe: taxe.id }), ecriture({ lotId: null, categorie: "Taxe foncière", montant: "650.00" })]);
    expect(seul.chargesBienCents).toBe(65_000);
    const partage = assembler([lot({ bienId: "bien-b" })], [], [ecriture({ lotId: null, bienId: "bien-b", categorie: "Taxe foncière", montant: "700.00" })]);
    expect(partage.chargesBienCents).toBe(0);
    expect(partage.aRepartir).toHaveLength(1);
    expect(partage.aRepartir[0].classable).toBe(false);
  });
});

describe("périmètre : périodes, détentions, quote-parts", () => {
  it("seules les périodes meublées confirmées et détenues comptent", () => {
    const l = lot({ periodesMeublees: [{ debut: "2026-01-01", fin: "2026-06-30" }, { debut: "2026-10-01", fin: "2026-12-31" }], detentions: [{ du: "2026-02-01", au: null, quotePart: 100 }] });
    expect(periodesRetenues(l, 2026).periodes).toEqual([{ debut: "2026-02-01", fin: "2026-06-30" }, { debut: "2026-10-01", fin: "2026-12-31" }]);
    const d = assembler([l], douze("650.00"), [ecriture({ datePiece: "2026-08-15" }), ecriture({ datePiece: "2026-11-02" })]);
    expect(d.loyersAcquisCents).toBe(650_00 * 8);
    expect(d.chargesBienCents).toBe(10_000);
    expect(d.alertes.join(" ")).toMatch(/Meublé une partie de 2026 seulement/);
  });

  it("deux détentions du même lot se cumulent", () => {
    const d = assembler([lot({ detentions: [{ du: "2020-01-01", au: "2026-06-30", quotePart: 100 }, { du: "2026-07-01", au: null, quotePart: 100 }] })], douze("100.00"));
    expect(d.loyersAcquisCents).toBe(120_000);
    expect(d.lotsPartiels).toEqual([]);
  });

  it("quote-part autre que 100 % (détention ou période confirmée) : hors calcul, signalée", () => {
    expect(assembler([lot({ detentions: [{ du: "2020-01-01", au: null, quotePart: 50 }] })]).alertes[0]).toMatch(/50 %/);
    const periode = assembler([lot({ periodesMeublees: [{ debut: "2026-01-01", fin: "2026-12-31", quotePart: 50 }] })]);
    expect(periode.loyersAcquisCents).toBe(0);
    expect(periode.alertes[0]).toMatch(/confirmée à 50 %/);
  });

  it("année non confirmée : la fiche meublée sert de repli, signalé ; un lot non meublé n'est pas retenu", () => {
    const repli = assembler([lot({ periodesMeublees: null })], douze("100.00"));
    expect(repli.loyersAcquisCents).toBe(120_000);
    expect(repli.alertes[0]).toMatch(/n['’]est pas confirmé/);
    expect(assembler([lot({ periodesMeublees: null, meubleSelonFiche: false })]).lotsRetenus).toEqual([]);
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
    expect(r[0].dotationsCents).toBe(400_000);
    expect(r[0].resultat.amortissementDeductibleCents).toBe(400_000);
    expect(r[0].resultat.deficitExerciceCents).toBe(20_000);
    expect(r[1].resultat.deficitsImputes).toEqual([{ annee: 2025, montantCents: 20_000 }]);
    expect(r[1].resultat.beneficeImposableCents).toBe(160_000);
  });

  it("un élément d'un lot non retenu cette année n'est pas déduit, et c'est dit", () => {
    const r = enchainerExercices({
      debut: 2026, fin: 2026, convention: "jours_exacts", immobilisations: [meubles],
      donnees: annee => assemblerExercice(annee, [lot({ periodesMeublees: null, meubleSelonFiche: false })], [], [], unLotParBien),
    })!;
    expect(r[0].dotationsCents).toBe(0);
    expect(r[0].alertes.join(" ")).toMatch(/n['’]est pas retenu en meublé pour 2026/);
  });

  it("une année dont les loyers ne sont suivis qu'en partie (reprise d'un bail) n'entre pas dans la chaîne", () => {
    const repris = lot({ loyersSuivisDepuis: ["2025-11-01"], periodesMeublees: [{ debut: "2025-01-01", fin: "2025-12-31" }] });
    expect(anneeIncomplete([repris], 2025)).toBe(true);
    expect(anneeIncomplete([lot({ loyersSuivisDepuis: ["2025-11-01"] })], 2026)).toBe(false);
    expect(premiereAnneeChainee(2026, () => "reel", a => !anneeIncomplete([{ ...repris, periodesMeublees: [{ debut: `${a}-01-01`, fin: `${a}-12-31` }] }], a))).toBe(2026);
  });

  it("les reports saisis ancrent le départ, sans limite d'ancienneté ; sinon la remontée par défaut", () => {
    expect(anneeDeDepart(2037, [2026], 2030)).toBe(2026);
    expect(anneeDeDepart(2026, [2024, 2027], 2025)).toBe(2024);
    expect(anneeDeDepart(2026, [2027], 2025)).toBe(2025);
    expect(anneeDeDepart(2026, [], 2026)).toBe(2026);
  });

  it("la chaîne ne remonte qu'aux années au réel connues de Thira (pas de stock fantôme)", () => {
    const reel = new Set([2023, 2024, 2025, 2026]);
    const loyers = new Set([2025, 2026]);
    expect(premiereAnneeChainee(2026, a => reel.has(a) ? "reel" : "micro", a => loyers.has(a))).toBe(2025);
    expect(premiereAnneeChainee(2026, () => null, () => true)).toBe(2026);
    expect(premiereAnneeChainee(2026, () => "reel", () => true)).toBe(2016);
  });
});
