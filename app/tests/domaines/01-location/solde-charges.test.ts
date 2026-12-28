import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import type { ContexteBail } from "@/domaines/01-location/acces";
import { integrerSoldeCharges, type CompteCharges, type Regularisation } from "@/domaines/01-location/solde-charges";

const cible = { organisationId: randomUUID(), bailId: randomUUID() };
function session(role: "proprietaire_direct" | "locataire" | "garant"): ContexteBail {
  const id = { organisationId: cible.organisationId, compteId: randomUUID(), role };
  return { compteId: id.compteId, adhesion: { ...id, statut: "active" }, lien: { ...id, bailId: cible.bailId } };
}

const proprietaire = session("proprietaire_direct");
const vide: CompteCharges = { ...cible, lignes: [] };
const demande = { locataire: session("locataire"), le: "2025-12-24" };

function detail(appelees = 25000, versees = appelees, part = 30000): Regularisation["detail"] {
  return {
    etat: "calcule", exercice: 2024, joursExercice: 366, joursOccupes: 183,
    periodes: [{ du: "2024-01-01", au: "2024-07-01" }], exclus: [],
    lignes: [{
      libelle: "Eau", documentId: randomUUID(), montantCentimes: part * 4, partCentimes: part,
      repartition: { methode: "commune", part: 1, total: 2 },
    }],
    partCentimes: part, provisionsAppeleesCentimes: appelees, provisionsVerseesCentimes: versees,
    resteExerciceCentimes: part - versees, impayesDejaSuivisCentimes: appelees - versees,
    ecartCentimes: part - appelees,
  };
}

const archive: Regularisation = {
  ...cible, detail: detail(), envoyeLe: "2025-11-23", exigibleLe: "2024-08-15",
  regulariseLe: "2026-01-01", departLe: null, demande: null,
};
const calcul = (modif: Partial<Regularisation> = {}, compte = vide) =>
  integrerSoldeCharges(proprietaire, compte, { ...archive, ...modif }, "2026-02-20");

test("R8, le complément de 50 € ne reprend pas les 30 € encore suivis dans les loyers", () => {
  expect(calcul({ detail: detail(25000, 22000) }).lignes).toMatchObject([
    { nature: "complement", montantSigneCentimes: 5000, destination: "bail", douziemes: [] },
  ]);
});

test("l'avoir est déduit une seule fois après le départ, y compris au rejeu", () => {
  const dossier = { detail: detail(32000), departLe: "2024-07-01" };
  const compte = calcul(dossier);
  expect(compte.lignes).toMatchObject([{ nature: "avoir", montantSigneCentimes: -2000, destination: "depart" }]);
  expect(calcul(dossier, compte)).toEqual(compte);
  expect(vide.lignes).toEqual([]);
});

test("un exercice équilibré reste visible sans somme réclamée", () => {
  expect(calcul({ detail: detail(30000) }).lignes).toMatchObject([
    { nature: "equilibre", montantSigneCentimes: 0, douziemes: [] },
  ]);
});

test("le départ bascule la ligne existante, préserve les autres exercices et les douzièmes", () => {
  const ancien = calcul({ detail: { ...detail(), exercice: 2023 } });
  const bail = calcul({ demande, departLe: "2026-02-21" }, ancien);
  const sortie = { demande, departLe: "2026-02-20" };
  const fin = calcul(sortie, bail);
  expect(bail.lignes[1].destination).toBe("bail");
  expect(fin.lignes).toEqual([ancien.lignes[0], { ...bail.lignes[1], destination: "depart" }]);
  expect(calcul(sortie, fin)).toEqual(fin);
  expect(() => calcul({ demande }, fin)).toThrow("rapprocher");
});

test("borne civile de l'exigibilité, refus le 31 décembre et accord dès le 1er janvier suivant", () => {
  expect(() => calcul({ demande, regulariseLe: "2025-12-31" })).toThrow("inapplicable");
  expect(calcul({ demande }).lignes[0].douziemes).toHaveLength(12);
  expect(() => calcul({ demande, exigibleLe: "2025-01-02" })).toThrow("inapplicable");
});

test("douze termes, 11 fois 4,16 € et 4,24 € en décembre sans nouvelle créance", () => {
  const compte = calcul({ demande }, calcul());
  const termes = compte.lignes[0].douziemes;
  expect(compte.lignes).toHaveLength(1);
  expect(termes).toEqual(Array.from({ length: 12 }, (_, i) => ({
    le: "2026-" + String(i + 1).padStart(2, "0") + "-01", montantCentimes: i === 11 ? 424 : 416,
  })));
  expect(calcul({ demande }, compte)).toEqual(compte);
  expect(() => calcul({}, compte)).toThrow("rapprocher");
});

test("de 1 à 135 centimes, aucune tranche négative et somme exacte", () => {
  for (let n = 1; n <= 135; n++) {
    const termes = calcul({ demande, detail: detail(0, 0, n) }).lignes[0].douziemes;
    expect(termes.every(t => Number.isSafeInteger(t.montantCentimes) && t.montantCentimes >= 0)).toBe(true);
    expect(termes.reduce((s, t) => s + t.montantCentimes, 0)).toBe(n);
  }
});

test("si la demande arrive après la régularisation, aucune tranche n'est antidatée", () => {
  const termes = calcul({ demande: { ...demande, le: "2026-02-20" } }).lignes[0].douziemes;
  expect(termes[0].le).toBe("2026-03-01");
  expect(termes[11].le).toBe("2027-02-01");
});

test("le mois de communication reste nécessaire même après le départ", () => {
  const d = { departLe: "2024-07-01", envoyeLe: "2025-12-31" };
  expect(() => calcul({ ...d, regulariseLe: "2026-01-30" })).toThrow("prématurée");
  expect(calcul({ ...d, regulariseLe: "2026-01-31" }).lignes[0].destination).toBe("depart");
  expect(() => calcul({ regulariseLe: "2026-02-21" })).toThrow("prématurée");
  expect(() => calcul({ exigibleLe: "2026-02-30" })).toThrow("invalide");
});

test("aucun étalement d'un avoir, d'un solde nul ou sans demande datée valable", () => {
  for (const n of [30000, 31000]) expect(() => calcul({ demande, detail: detail(n) })).toThrow("inapplicable");
  for (const le of ["2025-11-22", "2026-02-21"]) {
    expect(() => calcul({ demande: { ...demande, le } })).toThrow("inapplicable");
  }
  expect(calcul().lignes[0].douziemes).toEqual([]);
});

test("une modification du montant déjà intégré ou une archive incohérente est signalée", () => {
  expect(() => calcul({ detail: detail(24000) }, calcul())).toThrow("rapprocher");
  expect(() => calcul({ detail: { ...detail(), ecartCentimes: 8000 } })).toThrow("incohérent");
  expect(() => calcul({ detail: detail(0, 0, 1.5) })).toThrow("incohérent");
});

test("R4, compte, archive et demande relèvent du même bail et des bons rôles", () => {
  for (const modif of [{ organisationId: randomUUID() }, { bailId: randomUUID() }]) {
    expect(() => calcul(modif)).toThrow("Accès refusé");
    expect(() => calcul({}, { ...vide, ...modif })).toThrow("Accès refusé");
    const locataire = { ...demande.locataire, lien: { ...demande.locataire.lien!, ...modif } };
    expect(() => calcul({ demande: { ...demande, locataire } })).toThrow("non autorisée");
  }
  for (const locataire of [proprietaire, session("garant"), { ...demande.locataire, adhesion: null }]) {
    expect(() => calcul({ demande: { ...demande, locataire } })).toThrow("non autorisée");
  }
  for (const acces of [null, demande.locataire, { ...proprietaire, adhesion: null }]) {
    expect(() => integrerSoldeCharges(acces, vide, archive, "2026-01-01")).toThrow("Accès refusé");
  }
});
