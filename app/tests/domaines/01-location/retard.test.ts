import { expect, test } from "vitest";
import { suivreDepot, type SuiviDepot } from "@/domaines/01-location/retard";
import type { ContexteBail } from "@/domaines/01-location/acces";

const cible = { organisationId: "ici", lotId: "lot", bailId: "bail", edlId: "sortie" };
const titulaire = { compteId: "bailleur", organisationId: cible.organisationId, role: "proprietaire_direct" } as const;
const contexte: ContexteBail = {
  compteId: titulaire.compteId, adhesion: { ...titulaire, statut: "active" }, lien: { ...titulaire, bailId: cible.bailId },
};
const dossier: SuiviDepot["dossier"] = {
  ...cible, depotRecuCentimes: 80000, entreeId: "entree", conformite: "conforme", ecarts: [], lignes: [],
  remise: { ...cible, le: "2025-11-30", preuveId: "remise", definitiveVerifiee: true },
};
const piece = { ...cible, documentId: "arrete", verifie: true };
const provision = { ...piece, montantCentimes: 16000, valideePar: "bailleur", approbation: null };
const retenue = { ...piece, ligneId: "charges", documentId: "justificatif", montantCentimes: 3500, valideePar: "bailleur" };
const approbation = { ...piece, documentId: "comptes", le: "2026-03-31", retenue };
const solde = { ...piece, documentId: "paiement", le: "2025-12-30", montantCentimes: 64000 };
const exceptionAdresse = { ...piece, documentId: "attestation", adresseNonTransmise: true, causeDuRetardConfirmee: true };
const vide = { solde: null, exceptionAdresse: null };
const base: SuiviDepot = {
  dossier, collectif: true, accordSoldeImmediat: false, loyerHcCentimes: 70000, provision: null,
  initial: vide, regularisation: vide,
};
function suivre(modif: Partial<SuiviDepot>, jour = "2026-01-15") {
  return suivreDepot(contexte, { ...base, ...modif }, jour);
}

test("160 € sur 800 €, pas un centime au-delà et aucune prolongation du délai initial", () => {
  const avant = structuredClone(provision);
  const resultat = suivre({ provision });
  expect(resultat).toMatchObject({
    provisionCentimes: 16000, plafondCentimes: 16000,
    premier: { duCentimes: 64000, echeance: "2025-12-30", periodesRetard: 1 },
    second: { duCentimes: null, echeance: null }, majorationCentimes: 7000,
  });
  expect(suivre({ provision })).toEqual(resultat);
  expect(provision).toEqual(avant);
  for (const montantCentimes of [16001, -1, 0, 15999.1]) {
    expect(() => suivre({ provision: { ...provision, montantCentimes } })).toThrow();
  }
  expect(() => suivre({ dossier: { ...dossier, depotRecuCentimes: 79999 }, provision })).toThrow("20 %");
});

test("l’arrêté provisoire doit être justifié, en collectif, sans accord pour solder immédiatement", () => {
  expect(() => suivre({ collectif: false, provision })).toThrow("Provision");
  expect(() => suivre({ accordSoldeImmediat: true, provision })).toThrow("Provision");
  expect(() => suivre({ provision: { ...provision, verifie: false } })).toThrow("Provision");
  expect(() => suivre({ provision: { ...provision, documentId: "" } })).toThrow("Provision");
  expect(suivre({ accordSoldeImmediat: true })).toMatchObject({
    provisionCentimes: 0, premier: { duCentimes: 80000 }, second: null,
  });
});

test("un dépôt nul ne produit aucun retard, une ligne de retenue à zéro est refusée", () => {
  const sansDepot = { ...dossier, depotRecuCentimes: 0 };
  expect(suivre({ dossier: sansDepot })).toMatchObject({
    premier: { duCentimes: 0, periodesRetard: 0 }, majorationCentimes: 0,
  });
  const ligne = {
    ...cible, nature: "loyer" as const, ligneId: "vide", libelle: "À vérifier", coutCentimes: 0,
    justificatif: null, validation: null,
  };
  expect(() => suivre({ dossier: { ...dossier, lignes: [ligne] } })).toThrow("Coût à vérifier");
});

test("le plafond ne permet pas de conserver davantage que le solde disponible", () => {
  const ligne = {
    ...cible, nature: "loyer" as const, ligneId: "impaye", libelle: "Loyer", coutCentimes: 70000,
    justificatif: { ...piece, verifiee: true, disponible: true },
    validation: { ...cible, ligneId: "impaye", montantCentimes: 70000, documentId: piece.documentId, compteId: "bailleur" },
  };
  const modif = { dossier: { ...dossier, lignes: [ligne] } };
  expect(() => suivre({ ...modif, provision })).toThrow("Provision");
  expect(suivre({ ...modif, provision: { ...provision, montantCentimes: 10000 } }))
    .toMatchObject({ premier: { duCentimes: 0, periodesRetard: 0 }, majorationCentimes: 0 });
});

test("approbation le 31 mars, solde de 125 € le 30 avril au plus tard, sans suspendre le premier délai", () => {
  const modif = { provision: { ...provision, approbation }, initial: { ...vide, solde } };
  expect(suivre(modif, "2026-04-30")).toMatchObject({
    premier: { duCentimes: 64000, regleLe: "2025-12-30", periodesRetard: 0 },
    second: { duCentimes: 12500, echeance: "2026-04-30", periodesRetard: 0 }, majorationCentimes: 0,
  });
  expect(suivre(modif, "2026-05-01")).toMatchObject({
    second: { periodesRetard: 1 }, majorationCentimes: 7000,
  });
  const paiement = { ...piece, documentId: "reliquat", le: "2026-05-02", montantCentimes: 12500 };
  expect(suivre({ ...modif, regularisation: { ...vide, solde: paiement } }, "2026-08-31").majorationCentimes).toBe(7000);
});

test("un justificatif final attendu n’arrête pas le délai et ne donne aucun montant inventé", () => {
  const modif = { provision: { ...provision, approbation: { ...approbation, retenue: null } }, initial: { ...vide, solde } };
  expect(suivre(modif, "2026-05-01")).toMatchObject({
    second: { echeance: "2026-04-30", duCentimes: null, periodesRetard: 1 }, majorationCentimes: null,
  });
});

test("refuser approbation future, retenue excédentaire, preuves non vérifiées et règlement sans provision", () => {
  expect(() => suivre({ provision: { ...provision, approbation } })).toThrow("Approbation");
  for (const modif of [{ le: "2025-10-10" }, { documentId: "" }, { verifie: false }]) {
    expect(() => suivre({ provision: { ...provision, approbation: { ...approbation, ...modif } } }, "2026-05-01")).toThrow("Approbation");
  }
  for (const modif of [{ montantCentimes: 16001 }, { documentId: "" }, { verifie: false }]) {
    expect(() => suivre({ provision: { ...provision, approbation: {
      ...approbation, retenue: { ...retenue, ...modif },
    } } }, "2026-05-01")).toThrow("Régularisation");
  }
  expect(() => suivre({ regularisation: { ...vide, solde } })).toThrow("Aucune provision");
});

test.each([
  ["2025-12-29", 0], ["2025-12-30", 0], ["2025-12-31", 1], ["2026-01-30", 1],
  ["2026-01-31", 2], ["2026-02-28", 2], ["2026-03-01", 3], ["2026-03-30", 3],
])("au %s, %i période(s) commencée(s), 10 % du loyer hors charges par période", (jour, periodesRetard) => {
  expect(suivre({}, jour)).toMatchObject({ premier: { periodesRetard }, majorationCentimes: 7000 * periodesRetard });
});

test("seule la cause confirmée du retard peut écarter la majoration, pas un champ d’adresse vide", () => {
  const initial = { ...vide, exceptionAdresse };
  expect(suivre({ initial })).toMatchObject({ premier: { periodesRetard: 1, periodesMajorees: 0 }, majorationCentimes: 0 });
  for (const modif of [{ causeDuRetardConfirmee: false }, { adresseNonTransmise: false }, { verifie: false }, { documentId: "" }]) {
    expect(suivre({ initial: { ...vide, exceptionAdresse: { ...exceptionAdresse, ...modif } } }).majorationCentimes).toBe(7000);
  }
});

test("un solde versé en retard arrête le décompte à sa date réelle, une fausse preuve ne l’arrête pas", () => {
  const regle = { ...solde, le: "2026-01-10", montantCentimes: 80000 };
  expect(suivre({ initial: { ...vide, solde: regle } }, "2026-06-01").majorationCentimes).toBe(7000);
  for (const modif of [{ le: "2026-01-16" }, { le: "2024-01-01" }, { montantCentimes: 1 }, { verifie: false }]) {
    expect(() => suivre({ initial: { ...vide, solde: { ...regle, ...modif } } })).toThrow("Solde");
  }
  expect(() => suivre({ provision, initial: { ...vide, solde }, regularisation: { ...vide, solde } })).toThrow("deux fois");
});

test("Q136 et Q137, ni délai inventé, ni double majoration", () => {
  expect(suivre({ dossier: { ...dossier, conformite: null } })).toMatchObject({
    decompte: { alerte: "2025-12-30" }, premier: { echeance: null }, majorationCentimes: null,
  });
  expect(suivre({ provision: { ...provision, approbation } }, "2026-05-01")).toMatchObject({
    premier: { periodesRetard: 5 }, second: { periodesRetard: 1 }, cumulAExaminer: true, majorationCentimes: null,
  });
});

test("R4, vérifier chaque preuve du dossier, le signataire et le rôle du bailleur", () => {
  expect(() => suivreDepot(null, base, "2026-01-15")).toThrow("Accès");
  expect(() => suivreDepot({ ...contexte, adhesion: { ...titulaire, statut: "inactive" } }, base, "2026-01-15")).toThrow("Accès");
  expect(() => suivre({ provision: { ...provision, valideePar: "autre" } })).toThrow("Accès");
  for (const autre of [{ organisationId: "ailleurs" }, { lotId: "voisin" }, { bailId: "autre" }, { edlId: "autre" }]) {
    expect(() => suivre({ provision: { ...provision, ...autre } })).toThrow("Accès");
    expect(() => suivre({ initial: { ...vide, solde: { ...solde, ...autre } } })).toThrow("Accès");
    expect(() => suivre({ regularisation: { ...vide, exceptionAdresse: { ...exceptionAdresse, ...autre } } })).toThrow("Accès");
    expect(() => suivre({ provision: { ...provision, approbation: { ...approbation, ...autre } } })).toThrow("Accès");
    expect(() => suivre({ provision: { ...provision, approbation: {
      ...approbation, retenue: { ...retenue, ...autre },
    } } })).toThrow("Accès");
  }
});

test("refuser un loyer invalide et arrondir le total en centimes", () => {
  for (const n of [0, -1, NaN, 0.1]) expect(() => suivre({ loyerHcCentimes: n })).toThrow();
  expect(suivre({ loyerHcCentimes: 70005 }, "2026-02-28").majorationCentimes).toBe(14001);
});
