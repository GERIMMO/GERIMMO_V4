import { describe, expect, it } from "vitest";
import { lireReleve, lireReleveComplet } from "@/lib/releve-bancaire";
import {
  couvertureBancaire, proposerRapprochements, verifierRapprochement,
  type EtatRapprochement,
} from "@/lib/rapprochement-bancaire";

describe("Rapports bancaires mensuels", () => {
  const date = "2025-11-05";
  const recette = { id: "loyer", jour: date, categorie: "Loyer", libelle: null, centimes: 80000 };
  const depense = { id: "facture", jour: date, categorie: "Travaux", libelle: null, centimes: -15000 };
  const lecture = lireReleveComplet("Date;Libellé;Débit;Crédit\n05/11/2025;Loyer;0;800\n05/11/2025;Facture;150;0");
  if ("erreur" in lecture) throw Error(lecture.erreur);

  it("lit les deux sens sans changer le parcours de pointage des loyers", () => {
    expect(lecture.lignes.map(l => l.centimes)).toEqual([80000, -15000]);
    expect(lireReleve("Date;Libellé;Montant\n05/11/2025;Facture;-150")).toMatchObject({ lignes: [], debits: 1 });
    expect(lireReleveComplet("Date;Libellé;Débit;Crédit\n05/11/2025;Ambigu;150;100")).toMatchObject({ lignes: [], illisibles: 1 });
    expect(lireReleveComplet("<OFX><CURDEF>USD<STMTRS><STMTTRN><DTPOSTED>20251105<TRNAMT>-150</STMTTRN>")).toHaveProperty("erreur");
  });

  it("propose la même date et le même montant signé sans choisir entre doublons", () => {
    expect(proposerRapprochements(lecture.lignes, [recette, depense])).toEqual({
      0: { ecritures: ["loyer"], motif: null }, 1: { ecritures: ["facture"], motif: null },
    });
    expect(proposerRapprochements(lecture.lignes, [recette, { ...depense, jour: "2025-11-06" }, { ...recette, id: "autre" }])).toEqual({});
    expect(proposerRapprochements([...lecture.lignes, { ...lecture.lignes[0], position: 2 }], [recette])).toEqual({});
  });

  it("vérifie qu'une ventilation solde l'opération et détecte les écritures comptées deux fois", () => {
    const ecritures = [recette, { ...depense, centimes: -8500 }, { ...depense, id: "interets", centimes: -6500 }];
    const decisions = {
      0: { ecritures: ["loyer"], motif: null },
      1: { ecritures: ["facture", "interets"], motif: null },
    };
    expect(verifierRapprochement(lecture.lignes, ecritures, decisions, new Set())).toMatchObject({ aRevoir: 0, doublon: false, nonTraitees: [] });
    expect(verifierRapprochement(lecture.lignes, ecritures, decisions, new Set(["interets"]))).toMatchObject({ doublon: true });
    expect(verifierRapprochement(lecture.lignes, ecritures, { ...decisions, 1: { ecritures: ["interets"], motif: null } }, new Set()))
      .toMatchObject({ aRevoir: 1, nonTraitees: [{ id: "facture" }] });
  });

  it("distingue les mois manquants, les journaux modifiés et les ruptures entre soldes", () => {
    const mai: EtatRapprochement = {
      mois: "2025-05-01", version: 1, cree_le: "2025-06-05", solde_ouverture_cents: 0,
      solde_cloture_cents: 30000, a_revoir: false, ecritures_hors_releve: 1, mouvements_hors_journal: 2,
    };
    expect(couvertureBancaire(2025, [mai, { ...mai, mois: "2025-06-01", a_revoir: true }])).toMatchObject({
      aRevoir: ["2025-06-01"], ruptures: ["2025-06-01"], ecrituresHorsReleve: 2, mouvementsHorsJournal: 4,
    });
    expect(couvertureBancaire(2025, [mai]).aFaire).toHaveLength(11);
  });
});
