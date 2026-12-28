import { expect, it } from "vitest";
import { preparerQuittance, type Parties } from "@/domaines/01-location/quittance";

const identite = { compteId: "lea", organisationId: "A", role: "locataire" } as const;
const cible = { organisationId: "A", bailId: "bail-1" };
const contexte = {
  compteId: identite.compteId, adhesion: { ...identite, statut: "active" as const },
  lien: { ...identite, bailId: cible.bailId },
};
const reference = { ...cible, appelId: "avril" };
const terme = {
  ...reference, periode: "2024-04-01", du: "2024-04-01", au: "2024-04-30",
  loyerHcCentimes: 80_000, chargesCentimes: 10_000, montantDuCentimes: 90_000,
};
const parties: Parties = {
  ...cible, bailleurs: ["Camille Exemple"], adresseBailleur: "1 rue de Test, Paris",
  locataires: ["Léa Démo", "Lou Démo"], adresseLogement: "2 rue de Test, Lille",
};
const acompte = {
  ...reference, encaissementId: "v1", ordre: 1, datePaiement: "2024-04-03", montantCentimes: 30_000,
};
const solde = {
  ...reference, encaissementId: "v2", ordre: 2, datePaiement: "2024-04-07", montantCentimes: 60_000,
};
const paiements = [acompte, solde];
const emission = "2024-04-08";

it("R2 — donne la même quittance détaillée après rejeu et conserve le reçu partiel", () => {
  const piece = preparerQuittance(contexte, terme, paiements, parties, emission);
  expect(piece.etat).toBe("prete");
  expect(piece.resteCentimes).toBe(0);
  expect(piece.recus).toHaveLength(1);
  expect(piece.recus[0]).toMatchObject({ encaissementId: "v1", montantCentimes: 30_000 });
  expect(piece.quittance).toMatchObject({
    ...reference, dateEmission: emission, loyerHcCentimes: 80_000,
    chargesCentimes: 10_000, montantDuCentimes: 90_000,
  });
  for (const mention of ["Quittance de loyer", "08/04/2024", "Camille Exemple", "1 rue de Test, Paris",
    "Léa Démo", "Lou Démo", "2 rue de Test, Lille", "du 01/04/2024 au 30/04/2024",
    "Loyer hors charges · 800,00 €", "Charges · 100,00 €", "Total reçu · 900,00 €"]) {
    expect(piece.quittance?.texte).toContain(mention);
  }
  expect(preparerQuittance(contexte, terme, [solde, acompte, solde], parties, emission)).toEqual(piece);
});

it("n'émet aucune quittance pour une promesse ou un paiement partiel", () => {
  for (const versements of [[], [acompte]]) {
    expect(preparerQuittance(contexte, terme, versements, parties, emission))
      .toMatchObject({ etat: "non_solde", quittance: null });
  }
});

it("imprime l'adresse sur une seule ligne et n'ajoute pas les références techniques", () => {
  const adresse = { ...parties, adresseLogement: "  2 rue de Test,\r\nLille  " };
  const resultat = preparerQuittance(contexte, terme, paiements, adresse, emission);
  expect(resultat.quittance?.texte).toContain("Logement · 2 rue de Test, Lille\nPériode");
  expect(resultat.quittance?.texte).not.toContain(cible.bailId);
});

it.each([null, { ...parties, bailleurs: [] }, { ...parties, adresseBailleur: " " },
  { ...parties, bailleurs: [null] }, { ...parties, locataires: ["Léa Démo", " "] },
  { ...parties, locataires: [] }, { ...parties, adresseLogement: null }])(
  "conserve les paiements et remet la pièce en attente si les identités sont incomplètes (cas %#)",
  (incomplet) => {
    const avant = structuredClone(paiements);
    const attente = preparerQuittance(contexte, terme, paiements, incomplet, emission);
    expect(attente).toMatchObject({ etat: "en_attente", quittance: null, resteCentimes: 0,
      message: expect.stringContaining("à compléter") });
    expect(paiements).toEqual(avant);
    const reprise = preparerQuittance(contexte, terme, paiements, parties, emission);
    expect(reprise.etat).toBe("prete");
    expect(reprise.recus).toEqual(attente.recus);
  },
);

it("affiche les jours réellement dus et les centimes de chaque composante", () => {
  const partiel = { ...terme, du: "2024-04-16", loyerHcCentimes: 40_001,
    chargesCentimes: 5_002, montantDuCentimes: 45_003 };
  const paiement = { ...acompte, montantCentimes: 45_003 };
  const piece = preparerQuittance(contexte, partiel, [paiement], parties, "2024-04-18");
  expect(piece.quittance?.texte).toContain("du 16/04/2024 au 30/04/2024");
  expect(piece.quittance?.texte).toContain("400,01 €");
  expect(piece.quittance?.texte).toContain("50,02 €");
  expect(piece.quittance?.texte).toContain("450,03 €");
});

it("refuse les dates incohérentes et les montants qui ne justifient pas le total", () => {
  for (const modification of [{ au: "2024-04-31" }, { du: "2024-03-31" },
    { chargesCentimes: 9_999 }, { chargesCentimes: -1, loyerHcCentimes: 90_001 }]) {
    expect(() => preparerQuittance(contexte, { ...terme, ...modification }, paiements, parties, emission))
      .toThrow(RangeError);
  }
  expect(() => preparerQuittance(contexte, terme, paiements, parties, "2024-04-05")).toThrow(RangeError);
});

it("R4 — refuse la quittance au garant et les données provenant d'un autre bail ou d'une autre organisation", () => {
  const garant = { ...contexte, adhesion: { ...contexte.adhesion, role: "garant" as const },
    lien: { ...contexte.lien, role: "garant" as const } };
  expect(() => preparerQuittance(garant, terme, paiements, parties, emission)).toThrow("Accès refusé");
  for (const changement of [{ organisationId: "B" }, { bailId: "bail-2" }]) {
    expect(() => preparerQuittance(contexte, terme, paiements, { ...parties, ...changement }, emission))
      .toThrow("Accès refusé");
    expect(() => preparerQuittance(contexte, { ...terme, ...changement }, paiements, parties, emission))
      .toThrow("Accès refusé");
  }
});
