import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { calculerPartAnnuelle, type ChargeAnnuelle, type DossierCharges } from "@/domaines/01-location/prorata";

const organisationId = randomUUID();
const bailId = randomUUID();
const lotId = randomUUID();
const id = { organisationId, compteId:randomUUID(), role:"proprietaire_direct" as const };
const acces = { compteId:id.compteId, adhesion:{ ...id, statut:"active" as const }, lien:{ ...id, bailId } };
const commun = {
  organisationId, lotId, exercice:2024, posteId:randomUUID(), documentId:randomUUID(), montantCentimes:120000,
  repartition:"commune" as const, cle:{ part:500, total:1000 },
};
const mesure = {
  organisationId, lotId, exercice:2024, posteId:randomUUID(), documentId:randomUUID(), montantCentimes:2125,
  repartition:"mesuree" as const, bailId, periode:{ du:"2024-02-01", au:"2024-02-29" },
};
const dossier: DossierCharges = {
  organisationId, lotId, bailId, exercice:2024, mode:"provision",
  occupations:[{ du:"2024-01-01", au:"2024-07-01" }], postes:[commun],
  provisionsAppeleesCentimes:25000, provisionsVerseesCentimes:25000,
};
const calcul = (modif: Partial<DossierCharges> = {}) => calculerPartAnnuelle(acces,{ ...dossier,...modif });

test("R8, 1 200 € × 50 % × 183/366 donnent 300 €, puis 50 € de complément après provisions", () => {
  const avant = structuredClone(dossier);
  expect(calcul()).toMatchObject({
    etat:"calcule", joursOccupes:183, joursExercice:366, periodes:dossier.occupations,
    lignes:[{ ...commun, partCentimes:30000 }], partCentimes:30000,
    provisionsVerseesCentimes:25000, ecartCentimes:5000,
  });
  expect(dossier).toEqual(avant);
});

test("R8, le forfait ne produit aucun décompte, même avec des mesures disponibles", () => {
  expect(calcul({ mode:"forfait", postes:[commun,mesure] })).toEqual({ etat:"forfait" });
});

test("montants versés, appelés et encore suivis dans les loyers restent distincts", () => {
  expect(calcul({ provisionsVerseesCentimes:20000 })).toMatchObject({
    resteExerciceCentimes:10000, impayesDejaSuivisCentimes:5000, ecartCentimes:5000,
  });
  expect(calcul({ provisionsAppeleesCentimes:32000, provisionsVerseesCentimes:32000 }))
    .toMatchObject({ ecartCentimes:-2000 });
  expect(calcul({ provisionsAppeleesCentimes:30000 })).toMatchObject({ ecartCentimes:0 });
});

test("année ordinaire, entrée le 1er mars et fin après la clôture", () => {
  expect(calcul({
    exercice:2025, occupations:[{ du:"2025-03-01", au:"2026-03-01" }],
    postes:[{ ...commun, exercice:2025, cle:{ part:1,total:1 } }],
  })).toMatchObject({ joursOccupes:306, joursExercice:365, partCentimes:100603 });
});

test("les jours sans occupant restent à la charge du propriétaire, sans modifier le diviseur", () => {
  const occupations = [{ du:"2024-12-01", au:null }, { du:"2023-12-01", au:"2024-01-31" }];
  const avant = structuredClone(occupations);
  expect(calcul({ occupations, postes:[{ ...commun, montantCentimes:73200 }] })).toMatchObject({
    joursOccupes:62, joursExercice:366, partCentimes:6200,
    periodes:[{ du:"2024-01-01",au:"2024-01-31" },{ du:"2024-12-01",au:"2024-12-31" }],
  });
  expect(occupations).toEqual(avant);
  expect(calcul({ occupations:[{ du:"2025-01-01",au:null }] })).toEqual({ etat:"hors_occupation" });
  expect(calcul({ occupations:[] })).toEqual({ etat:"hors_occupation" });
});

test("un seul jour, y compris au changement d'heure, compte pour un", () => {
  for (const du of ["2024-02-29","2024-03-31","2024-10-27"]) {
    expect(calcul({ occupations:[{ du,au:du }], postes:[{ ...commun,montantCentimes:366 }] }))
      .toMatchObject({ joursOccupes:1, partCentimes:1 });
  }
});

test("la consommation mesurée est déjà affectée, sans second prorata ni clé de l'immeuble", () => {
  const occupations = [{ du:"2024-01-01",au:"2024-02-14" },{ du:"2024-02-15",au:"2024-07-01" }];
  expect(calcul({ occupations,postes:[commun,mesure] })).toMatchObject({
    lignes:[{ partCentimes:30000 },{ ...mesure,partCentimes:2125 }], partCentimes:32125, ecartCentimes:7125,
  });
});

test("aucune estimation si une mesure chevauche une vacance ou un autre exercice", () => {
  const occupations = [{ du:"2024-01-01",au:"2024-02-14" },{ du:"2024-02-16",au:"2024-07-01" }];
  for (const periode of [mesure.periode, { du:"2023-12-31",au:"2024-01-01" },{ du:"2024-06-30",au:"2024-07-02" }]) {
    expect(calcul({ occupations, postes:[commun,{ ...mesure,periode }] })).toEqual({
      etat:"suspendu", motif:"Consommation à isoler sur les jours occupés.",
    });
  }
});

test("une clé ou une pièce absente suspend l'ensemble, sans solde partiel", () => {
  const cas: ChargeAnnuelle[][] = [[],[mesure,{ ...commun,cle:null }],[commun,{ ...mesure,documentId:null }]];
  for (const postes of cas) {
    const resultat = calcul({ postes });
    expect(resultat.etat).toBe("suspendu");
    expect(resultat).not.toHaveProperty("ecartCentimes");
  }
});

test("un seul arrondi et un produit exact même au-delà de la précision du nombre flottant", () => {
  expect(calcul({ postes:[{ ...commun,montantCentimes:1 }] })).toMatchObject({ partCentimes:0 });
  expect(calcul({ postes:[{ ...commun,montantCentimes:2 }] })).toMatchObject({ partCentimes:1 });
  expect(calcul({ postes:[{ ...commun,montantCentimes:Number.MAX_SAFE_INTEGER }] }))
    .toMatchObject({ partCentimes:2251799813685248 });
  const haut = { ...mesure,montantCentimes:Number.MAX_SAFE_INTEGER };
  expect(() => calcul({ postes:[haut,commun] })).toThrow("limites");
});

test("R4, aucun calcul pour un compte ou un poste étranger au bail", () => {
  const autre = randomUUID();
  expect(() => calculerPartAnnuelle(null,dossier)).toThrow("Accès refusé");
  for (const role of ["locataire","garant"] as const) {
    expect(() => calculerPartAnnuelle({
      ...acces, adhesion:{ ...acces.adhesion,role }, lien:{ ...acces.lien,role },
    },dossier)).toThrow("Accès refusé");
  }
  expect(() => calcul({ bailId:autre })).toThrow("Accès refusé");
  expect(() => calcul({ organisationId:autre })).toThrow("Accès refusé");
  for (const poste of [{ ...commun,organisationId:autre },{ ...commun,lotId:autre },
    { ...commun,exercice:2023 },{ ...mesure,bailId:autre }]) {
    expect(() => calcul({ postes:[poste] })).toThrow("Accès refusé");
  }
});

test("dépenses et périodes incohérentes ne produisent aucun montant", () => {
  for (const cle of [{ part:1,total:0 },{ part:-1,total:10 },{ part:11,total:10 },{ part:0.1,total:1 }]) {
    expect(() => calcul({ postes:[{ ...commun,cle }] })).toThrow("Clé");
  }
  expect(() => calcul({ postes:[commun,commun] })).toThrow("déjà compté");
  expect(() => calcul({ postes:[{ ...commun,montantCentimes:0.1 }] })).toThrow("Poste");
  expect(() => calcul({ provisionsVerseesCentimes:25001 })).toThrow("Provisions");
  expect(() => calcul({ provisionsVerseesCentimes:-1 })).toThrow("Provisions");
  expect(() => calcul({ exercice:2024.5 })).toThrow("exercice");
  expect(() => calcul({ occupations:[{ du:"2023-02-29",au:null }] })).toThrow("invalide");
  expect(() => calcul({ occupations:[{ du:"2024-05-01",au:"2024-04-30" }] })).toThrow("inversée");
  expect(() => calcul({ occupations:[...dossier.occupations,{ du:"2024-07-01",au:null }] })).toThrow("deux fois");
});
