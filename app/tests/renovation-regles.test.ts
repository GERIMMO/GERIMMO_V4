/**
 * RÉNOVATION ÉNERGÉTIQUE ET AIDES — règles (29/11/2026). Chaque attendu vient d'un texte officiel lu le 29/11/2026 et cité dans
 * livrables/aides-20261129/MEMO-AIDES-RENOVATION.md (paragraphe entre parenthèses).
 */
import { describe, expect, it } from "vitest";
import { dpeDepartDeficitFoncier, estimerEcoPtz, estimerMaPrimeRenovAmpleur, finValiditeAncienDpe, gainDeClasses, gelLoyersDepuis, limiteDeficitFoncier, prefiltreMaPrimeRenovAmpleur, lendemain, signatureDuBail, situationBail, statutDecence, termeNecessaire, territoireDuCodePostal, validiteDpe, veille } from "../src/lib/renovation/regles";

describe("décence énergétique (mémo § 1.2)", () => {
  it("métropole : G depuis le 01/01/2025, F au 01/01/2028, E au 01/01/2034, A à D sans échéance", () => {
    expect(statutDecence("G", "metropole", "2026-11-29")).toEqual({ etat: "interdit", depuis: "2025-01-01" });
    expect(statutDecence("F", "metropole", "2026-11-29")).toEqual({ etat: "echeance", le: "2028-01-01", jours: 398 });
    expect(statutDecence("F", "metropole", "2028-01-01")).toEqual({ etat: "interdit", depuis: "2028-01-01" });
    expect(statutDecence("E", "metropole", "2026-11-29")).toMatchObject({ etat: "echeance", le: "2034-01-01" });
    for (const c of ["A", "B", "C", "D"] as const) expect(statutDecence(c, "metropole", "2040-01-01")).toEqual({ etat: "sans_echeance" });
  });

  it("outre-mer, selon la loi : G au 01/01/2028, F au 01/01/2031, E sans échéance (la fiche F2042 dit autre chose, § 1.6)", () => {
    expect(statutDecence("G", "outre_mer", "2026-11-29")).toMatchObject({ etat: "echeance", le: "2028-01-01" });
    expect(statutDecence("F", "outre_mer", "2028-06-01")).toMatchObject({ etat: "echeance", le: "2031-01-01" });
    expect(statutDecence("E", "outre_mer", "2035-01-01")).toEqual({ etat: "sans_echeance" });
  });

  it("territoire d'après le code postal : métropole et Corse, cinq départements d'outre-mer, rien pour les autres collectivités", () => {
    expect(territoireDuCodePostal("69003")).toBe("metropole");
    expect(territoireDuCodePostal("20200")).toBe("metropole");
    for (const cp of ["97110", "97200", "97300", "97400", "97600"]) expect(territoireDuCodePostal(cp)).toBe("outre_mer");
    expect(territoireDuCodePostal("97500")).toBeNull();
    // Saint-Barthélemy et Saint-Martin : code postal en 971, mais hors des cinq territoires nommés par la loi.
    expect(territoireDuCodePostal("97133")).toBeNull();
    expect(territoireDuCodePostal("97150")).toBeNull();
    expect(territoireDuCodePostal("98000")).toBeNull();
    expect(territoireDuCodePostal("abc")).toBeNull();
    expect(territoireDuCodePostal(null)).toBeNull();
  });
});

// Le calendrier se lit « à partir de la date du bail » : signature, renouvellement ou reconduction tacite (mémo § 1.2). Le
// terme vient de la base (`terme_bail`, la règle du congé du bailleur) ; ici, il est donné.
describe("un bail en cours face à une échéance de décence (mémo § 1.2)", () => {
  const G = { seuil: "2025-01-01", jour: "2026-11-29", reconductible: true };
  it("bail commencé à compter de l'échéance : concerné depuis son début, sans regarder le terme ; sa signature est rendue si elle est enregistrée", () => {
    expect(situationBail({ ...G, debut: "2025-02-10", premierTerme: null })).toEqual({ etat: "concerne", motif: "debut", depuis: "2025-02-10", signature: null });
    expect(situationBail({ ...G, debut: "2025-01-01", conclusion: "2025-01-01", premierTerme: null })).toEqual({ etat: "concerne", motif: "debut", depuis: "2025-01-01", signature: "2025-01-01" });
    // Une « signature » postérieure au début n'en est pas une : ignorée.
    expect(situationBail({ ...G, debut: "2025-02-10", conclusion: "2025-03-01", premierTerme: null })).toEqual({ etat: "concerne", motif: "debut", depuis: "2025-02-10", signature: null });
    expect(signatureDuBail("2025-03-01", "2025-02-10")).toBeNull();
    expect(signatureDuBail("pas une date", "2025-02-10")).toBeNull();
  });
  // Relecture du 29/11 : le début ne vaut pas signature. Un bail signé en décembre 2024 pour le 15/01/2025 est un bail
  // d'avant l'échéance : il se situe par sa reconduction, comme un bail plus ancien.
  it("bail signé avant l'échéance et commencé après : situé par sa reconduction, jamais « concerné » par son début", () => {
    expect(situationBail({ ...G, debut: "2025-01-15", conclusion: "2024-12-20", premierTerme: "2028-01-14" })).toEqual({ etat: "a_la_reconduction", terme: "2028-01-14", reconduction: "2028-01-15" });
    expect(situationBail({ ...G, debut: "2025-01-15", conclusion: "2024-12-20", premierTerme: null })).toEqual({ etat: "terme_inconnu" });
    expect(termeNecessaire({ debut: "2025-01-15", conclusion: "2024-12-20", seuil: "2025-01-01" })).toBe(true);
    expect(termeNecessaire({ debut: "2025-01-15", conclusion: null, seuil: "2025-01-01" })).toBe(false);
    expect(termeNecessaire({ debut: "2024-06-01", conclusion: null, seuil: "2025-01-01" })).toBe(true);
    expect(termeNecessaire({ debut: null, conclusion: null, seuil: "2025-01-01" })).toBe(false);
  });
  it("bail plus ancien déjà reconduit depuis l'échéance : concerné depuis sa reconduction, le lendemain du terme", () => {
    // Trois ans depuis le 15/03/2022 : terme le 14/03/2025, reconduction le 15/03/2025.
    expect(situationBail({ ...G, debut: "2022-03-15", premierTerme: "2025-03-14" })).toEqual({ etat: "concerne", motif: "reconduction", depuis: "2025-03-15" });
    // Terme la veille de l'échéance : la reconduction tombe le jour même, elle compte.
    expect(situationBail({ ...G, debut: "2022-01-01", premierTerme: "2024-12-31" })).toEqual({ etat: "concerne", motif: "reconduction", depuis: "2025-01-01" });
    // Reconduit aujourd'hui même.
    expect(situationBail({ ...G, debut: "2023-11-29", premierTerme: "2026-11-28" })).toEqual({ etat: "concerne", motif: "reconduction", depuis: "2026-11-29" });
  });
  it("bail plus ancien pas encore reconduit : la date de sa prochaine reconduction, rien d'affirmé d'ici là", () => {
    expect(situationBail({ ...G, debut: "2024-06-01", premierTerme: "2027-05-31" })).toEqual({ etat: "a_la_reconduction", terme: "2027-05-31", reconduction: "2027-06-01" });
    expect(situationBail({ ...G, debut: "2023-11-30", premierTerme: "2026-11-29" })).toEqual({ etat: "a_la_reconduction", terme: "2026-11-29", reconduction: "2026-11-30" });
  });
  it("échéance à venir (classe F, 01/01/2028) : la première reconduction à compter de l'échéance", () => {
    const F = { seuil: "2028-01-01", jour: "2026-11-29", reconductible: true };
    expect(situationBail({ ...F, debut: "2025-09-01", premierTerme: "2028-08-31" })).toEqual({ etat: "a_la_reconduction", terme: "2028-08-31", reconduction: "2028-09-01" });
    expect(situationBail({ ...F, debut: "2025-01-01", premierTerme: "2027-12-31" })).toEqual({ etat: "a_la_reconduction", terme: "2027-12-31", reconduction: "2028-01-01" });
  });
  it("bail étudiant de neuf mois : il prend fin à son terme, sans reconduction", () => {
    // Terme passé au 29/11/2026 : « échu », l'écran ne dit pas « il prend fin » (relecture du 29/11).
    expect(situationBail({ ...G, reconductible: false, debut: "2024-09-01", premierTerme: "2025-05-31" })).toEqual({ etat: "sans_reconduction", terme: "2025-05-31", echu: true });
    expect(situationBail({ seuil: "2028-01-01", jour: "2026-11-29", reconductible: false, debut: "2026-09-01", premierTerme: "2027-05-31" })).toEqual({ etat: "sans_reconduction", terme: "2027-05-31", echu: false });
    // Le jour du terme n'est pas encore « passé ».
    expect(situationBail({ seuil: "2028-01-01", jour: "2027-05-31", reconductible: false, debut: "2026-09-01", premierTerme: "2027-05-31" })).toMatchObject({ echu: false });
  });
  it("terme non calculé, date de début absente ou terme incohérent : rien n'est déduit", () => {
    expect(situationBail({ ...G, debut: "2024-06-01", premierTerme: null })).toEqual({ etat: "terme_inconnu" });
    expect(situationBail({ ...G, debut: null, premierTerme: "2027-05-31" })).toEqual({ etat: "terme_inconnu" });
    expect(situationBail({ ...G, debut: "pas une date", premierTerme: "2027-05-31" })).toEqual({ etat: "terme_inconnu" });
    expect(situationBail({ ...G, debut: "2020-01-01", premierTerme: "2022-12-31" })).toEqual({ etat: "terme_inconnu" });
  });
  it("veille et lendemain : fins de mois, d'année, 29 février", () => {
    expect(veille("2025-01-01")).toBe("2024-12-31");
    expect(veille("2028-03-01")).toBe("2028-02-29");
    expect(lendemain("2027-02-28")).toBe("2027-03-01");
    expect(lendemain("2026-12-31")).toBe("2027-01-01");
  });
});

describe("gel des loyers F et G (mémo § 1.3)", () => {
  it("F et G : baux depuis le 24/08/2022 en métropole, le 01/07/2024 outre-mer ; rien pour A à E", () => {
    expect(gelLoyersDepuis("F", "metropole")).toBe("2022-08-24");
    expect(gelLoyersDepuis("G", "outre_mer")).toBe("2024-07-01");
    expect(gelLoyersDepuis("E", "metropole")).toBeNull();
  });
});

describe("validité du DPE (mémo § 2.1)", () => {
  it("anciens DPE : 2018 au 30/06/2021 valables jusqu'au 31/12/2024 ; 2013 à 2017 jusqu'au 31/12/2022, quoi que dise le rapport", () => {
    expect(validiteDpe("2021-06-30", "2031-06-30", "2026-11-29")).toEqual({ valableJusquAu: "2024-12-31", valable: false, ancien: true });
    expect(validiteDpe("2018-01-01", "2028-01-01", "2024-12-31")).toEqual({ valableJusquAu: "2024-12-31", valable: true, ancien: true });
    expect(validiteDpe("2017-12-31", null, "2026-11-29")).toEqual({ valableJusquAu: "2022-12-31", valable: false, ancien: true });
    expect(finValiditeAncienDpe("2013-01-01")).toBe("2022-12-31");
  });
  it("DPE depuis le 01/07/2021 : la date d'expiration du rapport, sans dépasser dix ans après l'établissement", () => {
    expect(validiteDpe("2021-07-01", "2031-06-30", "2026-11-29")).toEqual({ valableJusquAu: "2031-06-30", valable: true, ancien: false });
    expect(validiteDpe("2022-03-15", "2032-03-14", "2032-03-15")).toEqual({ valableJusquAu: "2032-03-14", valable: false, ancien: false });
    // Une date saisie vingt ans plus tard n'est pas suivie : dix ans au plus.
    // Dernier jour : la veille du dixième anniversaire, comme la date de fin de validité publiée par l'ADEME.
    expect(validiteDpe("2022-03-15", "2042-03-15", "2026-11-29")).toEqual({ valableJusquAu: "2032-03-14", valable: true, ancien: false });
    expect(validiteDpe("2026-01-12", "2036-01-11", "2026-11-29")).toEqual({ valableJusquAu: "2036-01-11", valable: true, ancien: false });
    expect(validiteDpe("2024-02-29", "2040-01-01", "2034-03-01")).toEqual({ valableJusquAu: "2034-02-28", valable: false, ancien: false });
    // Avant 2013 avec une date d'expiration saisie : plafonnée elle aussi, donc expirée.
    expect(validiteDpe("2012-06-01", "2030-06-01", "2026-11-29")).toEqual({ valableJusquAu: "2022-05-31", valable: false, ancien: false });
    expect(finValiditeAncienDpe("2021-07-01")).toBeNull();
  });
  it("sans date d'expiration enregistrée, ni règle : rien n'est affirmé", () => {
    expect(validiteDpe("2023-05-01", null, "2026-11-29")).toEqual({ valableJusquAu: null, valable: null, ancien: false });
    expect(validiteDpe("2012-12-31", null, "2026-11-29")).toEqual({ valableJusquAu: null, valable: null, ancien: false });
    expect(validiteDpe(null, "", "2026-11-29")).toEqual({ valableJusquAu: null, valable: null, ancien: false });
  });
});

describe("MaPrimeRénov' rénovation d'ampleur (mémo § 3)", () => {
  it("barème du 01/09/2026 : taux par catégorie, plafond de 30 000 € HT pour 2 classes, 40 000 € HT pour 3 classes ou plus", () => {
    expect(estimerMaPrimeRenovAmpleur({ categorie: "tres_modeste", gainClasses: 2, travauxHtCents: 5_000_000 })).toMatchObject({ baseCents: 3_000_000, taux: 0.8, primeCents: 2_400_000, retenueCents: 2_400_000 });
    expect(estimerMaPrimeRenovAmpleur({ categorie: "modeste", gainClasses: 3, travauxHtCents: 5_000_000 })).toMatchObject({ baseCents: 4_000_000, primeCents: 2_400_000 });
    expect(estimerMaPrimeRenovAmpleur({ categorie: "intermediaire", gainClasses: 4, travauxHtCents: 2_000_000 })).toMatchObject({ baseCents: 2_000_000, primeCents: 900_000 });
    expect(estimerMaPrimeRenovAmpleur({ categorie: "superieur", gainClasses: 2, travauxHtCents: 3_000_000 })).toMatchObject({ primeCents: 300_000 });
  });
  it("écrêtement : l'ensemble des aides ne dépasse pas 100, 90, 80 ou 50 % du montant TTC", () => {
    // Intermédiaire, 10 000 € HT, 10 550 € TTC : 45 % × 10 000 = 4 500 € ; plafond 80 % × 10 550 = 8 440 € → 4 500 €.
    expect(estimerMaPrimeRenovAmpleur({ categorie: "intermediaire", gainClasses: 2, travauxHtCents: 1_000_000, travauxTtcCents: 1_055_000 })).toMatchObject({ primeCents: 450_000, ecretementCents: 844_000, retenueCents: 450_000 });
    // Très modeste, 30 000 € HT, 20 000 € TTC (saisie incohérente) : la prime est écrêtée à 100 % du TTC.
    expect(estimerMaPrimeRenovAmpleur({ categorie: "tres_modeste", gainClasses: 2, travauxHtCents: 3_000_000, travauxTtcCents: 2_000_000 })).toMatchObject({ primeCents: 2_400_000, retenueCents: 2_000_000 });
  });
  it("aucune estimation sous 2 classes de gain ou sans montant", () => {
    expect(estimerMaPrimeRenovAmpleur({ categorie: "modeste", gainClasses: 1, travauxHtCents: 1_000_000 })).toBeNull();
    expect(estimerMaPrimeRenovAmpleur({ categorie: "modeste", gainClasses: 2, travauxHtCents: 0 })).toBeNull();
  });
  it("pré-filtre : « non » dès qu'une condition lue n'est pas remplie, sinon « à vérifier » (jamais « oui » : l'Anah décide)", () => {
    const base = { classe: "F" as const, territoire: "metropole" as const, anneeConstruction: 1975, bailleur: "physique" as const, anneeDuJour: 2026 };
    expect(prefiltreMaPrimeRenovAmpleur(base).verdict).toBe("a_verifier");
    expect(prefiltreMaPrimeRenovAmpleur({ ...base, classe: "D" }).verdict).toBe("non");
    expect(prefiltreMaPrimeRenovAmpleur({ ...base, territoire: "outre_mer" }).verdict).toBe("non");
    expect(prefiltreMaPrimeRenovAmpleur({ ...base, anneeConstruction: 2020 }).verdict).toBe("non");
    // Une société : le décret ne la vise pas, mais la position de l'Anah n'a pas été lue → « à vérifier », pas « non ».
    const societe = prefiltreMaPrimeRenovAmpleur({ ...base, bailleur: "societe" });
    expect(societe.verdict).toBe("a_verifier");
    expect(societe.criteres.find(c => c.libelle === "Bailleur personne physique")).toMatchObject({ reponse: "a_verifier" });
    // Propriétaire non renseigné : « à vérifier », jamais « oui ».
    expect(prefiltreMaPrimeRenovAmpleur({ ...base, bailleur: "inconnu" }).criteres.find(c => c.libelle === "Bailleur personne physique")).toMatchObject({ reponse: "a_verifier", detail: "Propriétaire du logement non renseigné." });
    // L'ancienneté s'apprécie à la décision d'octroi : 14 ou 15 ans dans l'année → « à vérifier » ; 16 → oui ; 13 → non.
    const anciennete = (annee: number) => prefiltreMaPrimeRenovAmpleur({ ...base, anneeConstruction: annee }).criteres.find(c => c.libelle.startsWith("Logement d’au moins"))!.reponse;
    expect([anciennete(2010), anciennete(2011), anciennete(2012), anciennete(2013)]).toEqual(["oui", "a_verifier", "a_verifier", "non"]);
    expect(prefiltreMaPrimeRenovAmpleur({ ...base, anneeConstruction: 2012 }).verdict).toBe("a_verifier");
    expect(prefiltreMaPrimeRenovAmpleur({ ...base, classe: null, anneeConstruction: null, territoire: null }).verdict).toBe("a_verifier");
  });
});

describe("éco-PTZ (mémo § 4)", () => {
  it("plafonds : 7 000, 15 000, 25 000, 30 000 et 50 000 € ; 15 ans, ou 20 ans pour une rénovation globale", () => {
    expect(estimerEcoPtz({ travaux: "parois_vitrees", resteAPayerCents: 1_000_000 })).toEqual({ plafondCents: 700_000, montantCents: 700_000, dureeMaxAnnees: 15, mensualiteCents: 3_889 });
    expect(estimerEcoPtz({ travaux: "une_action", resteAPayerCents: 900_000 })).toMatchObject({ plafondCents: 1_500_000, montantCents: 900_000, mensualiteCents: 5_000 });
    expect(estimerEcoPtz({ travaux: "deux_travaux", resteAPayerCents: 9_000_000 })).toMatchObject({ montantCents: 2_500_000 });
    expect(estimerEcoPtz({ travaux: "trois_travaux_ou_plus", resteAPayerCents: 9_000_000 })).toMatchObject({ montantCents: 3_000_000 });
    expect(estimerEcoPtz({ travaux: "renovation_globale", resteAPayerCents: 6_000_000, gainClasses: 2 })).toEqual({ plafondCents: 5_000_000, montantCents: 5_000_000, dureeMaxAnnees: 20, mensualiteCents: 20_834 });
    // Rénovation globale : l'audit doit montrer un gain d'au moins 2 classes ; sinon aucun montant.
    expect(estimerEcoPtz({ travaux: "renovation_globale", resteAPayerCents: 6_000_000, gainClasses: 1 })).toBeNull();
    expect(estimerEcoPtz({ travaux: "renovation_globale", resteAPayerCents: 6_000_000 })).toBeNull();
    expect(estimerEcoPtz({ travaux: "une_action", resteAPayerCents: 0 })).toBeNull();
  });
});

describe("déficit foncier relevé (mémo § 5)", () => {
  it("10 700 € + dépenses de rénovation énergétique, sans dépasser 21 400 €, pour un passage de E, F ou G à A, B, C ou D", () => {
    expect(limiteDeficitFoncier({ classeAvant: "F", classeApres: "C", travauxEnergetiquesCents: 500_000 })).toEqual({ eligible: true, limiteCents: 1_570_000 });
    expect(limiteDeficitFoncier({ classeAvant: "G", classeApres: "D", travauxEnergetiquesCents: 5_000_000 })).toEqual({ eligible: true, limiteCents: 2_140_000 });
    expect(limiteDeficitFoncier({ classeAvant: "G", classeApres: "E", travauxEnergetiquesCents: 5_000_000 })).toEqual({ eligible: false, limiteCents: 1_070_000 });
    expect(limiteDeficitFoncier({ classeAvant: "D", classeApres: "B", travauxEnergetiquesCents: 5_000_000 })).toEqual({ eligible: false, limiteCents: 1_070_000 });
  });
  // Décret n° 2026-1062 du 17/11/2026, relu le 30/11 : DPE initial « en cours de validité à une date comprise entre le
  // 1er janvier 2026 et la veille de la réalisation des travaux ».
  it("DPE de départ : il convient s'il était encore valide au 01/01/2026 ; périmé avant, il ne convient pas ; sans fin de validité, rien n'est affirmé", () => {
    expect(dpeDepartDeficitFoncier({ valableJusquAu: "2033-04-09", valable: true, ancien: false })).toBe("convient");
    expect(dpeDepartDeficitFoncier({ valableJusquAu: "2026-01-01", valable: false, ancien: false })).toBe("convient");
    expect(dpeDepartDeficitFoncier({ valableJusquAu: "2025-12-31", valable: false, ancien: false })).toBe("perime_avant");
    // Un DPE de 2019 n'était valable que jusqu'au 31/12/2024 (règle des anciens DPE).
    expect(dpeDepartDeficitFoncier(validiteDpe("2019-05-20", "2029-05-19", "2026-11-30"))).toBe("perime_avant");
    expect(dpeDepartDeficitFoncier({ valableJusquAu: null, valable: null, ancien: false })).toBe("a_verifier");
  });
  it("gain de classes entre deux lettres", () => {
    expect(gainDeClasses("G", "D")).toBe(3);
    expect(gainDeClasses("E", "C")).toBe(2);
    expect(gainDeClasses("C", "E")).toBe(0);
  });
});
