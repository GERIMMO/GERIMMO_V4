import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { chromium, type Browser } from "@playwright/test";
import type { ContexteBail } from "@/domaines/01-location/acces";
import { exigerPouvoirSignature, presenterBailleur, type DossierBailleur } from "@/domaines/01-location/bailleur";
import { assemblerEcran } from "./navigateur";

const bail = { organisationId: "espace", bailId: "bail" };
const titulaire = { compteId: "compte", organisationId: bail.organisationId, role: "proprietaire_direct" } as const;
const contexte = {
  compteId: titulaire.compteId,
  adhesion: { ...titulaire, statut: "active" } as const,
  lien: { ...titulaire, ...bail },
};
const alice = { ...bail, personneId: "A", nom: "Alice Exemple", adresse: "5 rue du Test" };
const benoît = { ...bail, personneId: "B", nom: "Benoît Exemple", adresse: "12 rue du Test" };
const societe = { ...bail, personneId: "S", nom: "SCI des Tilleuls", adresse: "9 rue des Essais" };
const pouvoir = {
  ...bail, preuveId: "preuve-privee", version: "v2", compteId: contexte.compteId,
  nature: "representation", signataireId: alice.personneId, acte: "signer_bail", etat: "verifiee",
} as const;
const indivision: DossierBailleur = {
  ...bail, version: "v2", qualite: "Indivision (personnes physiques)", titulaires: [alice, benoît],
  representant: alice, preuve: { ...pouvoir, titulaires: ["B", "A"] },
};
const sci: DossierBailleur = {
  ...bail, version: "v2", qualite: "SCI", titulaires: [societe],
  representant: alice, preuve: { ...pouvoir, titulaires: ["S"] },
};
const propre: DossierBailleur = {
  ...bail, version: "v2", qualite: "Personne physique", titulaires: [alice],
  representant: null, preuve: { ...pouvoir, nature: "identite", titulaires: ["A"] },
};

function verifierBlocage(dossier: DossierBailleur) {
  expect(presenterBailleur(contexte, dossier).blocage).toBeTruthy();
  expect(() => exigerPouvoirSignature(contexte, dossier)).toThrow("Signature bloquée");
}

test.each([propre, indivision, sci, { ...sci, qualite: "SCI familiale" as const }])(
  "$qualite, il faut une preuve même avec une session active", dossier => {
    expect(exigerPouvoirSignature(contexte, dossier)).toEqual({
      version: "v2", signataireId: "A", preuveId: "preuve-privee",
    });
    const vue = presenterBailleur(contexte, dossier);
    expect(vue.blocage).toBeNull();
    expect(vue.titulaires).toEqual(dossier.titulaires.map(({ nom, adresse }) => ({ nom, adresse })));
    expect(vue.representant).toEqual(dossier.representant ? { nom: alice.nom, adresse: alice.adresse } : null);
    expect(JSON.stringify(vue)).not.toMatch(/preuve-privee|personneId|compteId|organisationId|bailId|signataireId/);
    verifierBlocage({ ...dossier, preuve: null });
    verifierBlocage({ ...dossier, version: "v3" });
  },
);

test("le contrôle est refait après affichage, sans réutiliser une preuve révoquée", () => {
  const dossier = structuredClone(sci);
  expect(presenterBailleur(contexte, dossier).blocage).toBeNull();
  dossier.preuve!.etat = "revoquee";
  verifierBlocage(dossier);
});

test("le droit de préparer le même dossier ne transfère pas le pouvoir de signer", () => {
  const second = {
    compteId: "autre",
    adhesion: { ...contexte.adhesion, compteId: "autre" },
    lien: { ...contexte.lien, compteId: "autre" },
  };
  expect(presenterBailleur(second, sci).blocage).toMatch(/pouvoir/);
  expect(() => exigerPouvoirSignature(second, sci)).toThrow("Signature bloquée");
});

test("un représentant distinct des indivisaires peut porter une preuve couvrant le dossier", () => {
  const mandataire = { ...bail, personneId: "M", nom: "Alex Exemple", adresse: "4 rue du Test" };
  const dossier = {
    ...indivision,
    representant: mandataire,
    preuve: { ...indivision.preuve!, signataireId: mandataire.personneId },
  };
  expect(exigerPouvoirSignature(contexte, dossier).signataireId).toBe("M");
  expect(presenterBailleur(contexte, dossier).titulaires).toHaveLength(2);
});

test.each([
  { acte: "gestion" }, { etat: "en_attente" }, { etat: "expiree" }, { preuveId: " " },
  { compteId: "tiers" }, { signataireId: "B" }, { nature: "identite" },
  { titulaires: [] }, { titulaires: ["A"] }, { titulaires: ["A", "A"] }, { titulaires: ["A", "C"] },
  { titulaires: ["A", "B", "C"] },
] as const)("pouvoir incomplet ou étranger à la signature %#", modification => {
  verifierBlocage({ ...indivision, preuve: { ...indivision.preuve!, ...modification } });
});

test("un identifiant vide bloque même quand la preuve reproduit la même valeur", () => {
  verifierBlocage({
    ...sci, titulaires: [{ ...societe, personneId: " " }],
    preuve: { ...sci.preuve!, titulaires: [" "] },
  });
  verifierBlocage({
    ...sci, representant: { ...alice, personneId: " " },
    preuve: { ...sci.preuve!, signataireId: " " },
  });
});

test("dossiers incomplets et identités incohérentes", () => {
  verifierBlocage({ ...sci, version: " ", preuve: { ...sci.preuve!, version: " " } });
  verifierBlocage({ ...sci, representant: { ...alice, nom: " " } });
  verifierBlocage({ ...sci, representant: { ...alice, adresse: " " } });
  verifierBlocage({ ...propre, titulaires: [] });
  verifierBlocage({ ...propre, representant: benoît });
  verifierBlocage({ ...propre, preuve: { ...propre.preuve!, nature: "representation" } });
  verifierBlocage({ ...sci, titulaires: [{ ...societe, nom: " " }] });
  verifierBlocage({ ...sci, titulaires: [{ ...societe, adresse: " " }] });
  verifierBlocage({ ...sci, representant: null });
  verifierBlocage({ ...sci, representant: societe, preuve: { ...sci.preuve!, signataireId: "S" } });
  verifierBlocage({ ...indivision, representant: { ...alice, nom: "Autre" } });
  verifierBlocage({ ...indivision, titulaires: [alice, alice, benoît] });
  verifierBlocage({ ...indivision, titulaires: [alice], preuve: { ...indivision.preuve!, titulaires: ["A"] } });
});

function verifierRefus(acteur: ContexteBail | null, dossier: DossierBailleur) {
  expect(() => presenterBailleur(acteur, dossier)).toThrow("Accès refusé");
  expect(() => exigerPouvoirSignature(acteur, dossier)).toThrow("Accès refusé");
}

test("R4, ni lecture ni autorisation sans accès au dossier du propriétaire", () => {
  verifierRefus(null, sci);
  verifierRefus({ ...contexte, adhesion: { ...contexte.adhesion, statut: "inactive" } }, sci);
  for (const role of ["locataire", "garant"] as const) {
    verifierRefus({ ...contexte, adhesion: { ...contexte.adhesion, role }, lien: { ...contexte.lien, role } }, sci);
  }
  for (const ecart of [{ organisationId: "ailleurs" }, { bailId: "autre" }]) {
    verifierRefus(contexte, { ...sci, ...ecart });
    verifierRefus(contexte, { ...sci, titulaires: [{ ...societe, ...ecart }] });
    verifierRefus(contexte, { ...sci, representant: { ...alice, ...ecart } });
    verifierRefus(contexte, { ...sci, preuve: { ...sci.preuve!, ...ecart } });
  }
});

describe("parties du bail dans Chromium", () => {
  let navigateur: Browser;
  let monter: Awaited<ReturnType<typeof assemblerEcran>>;
  beforeAll(async () => {
    monter = await assemblerEcran("banc-bailleur.tsx");
    navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  }, 90_000);
  afterAll(async () => { await navigateur?.close(); });

  test.each([390, 768, 1366])("indivision, SCI, nom propre et erreurs à %i px", async width => {
    const page = await navigateur.newPage({ viewport: { width, height: 844 }, locale: "fr-FR", hasTouch: width < 1000 });
    let dossier: DossierBailleur | null = indivision;
    try {
      await page.exposeFunction("consulter", () => dossier && presenterBailleur(contexte, dossier));
      await monter(page);
      await page.getByText("Bailleurs en indivision").waitFor();
      const lignes = page.getByRole("listitem");
      expect(await lignes.allTextContents()).toEqual([
        "Alice ExempleDomicile · 5 rue du Test", "Benoît ExempleDomicile · 12 rue du Test",
      ]);
      await page.getByText("Pouvoir de signature vérifié pour ce bail.").waitFor();
      dossier = { ...sci, preuve: null };
      await monter(page);
      await page.getByText(societe.nom).waitFor();
      await page.getByText("Siège social · 9 rue des Essais").waitFor();
      await page.getByText(alice.nom).waitFor();
      expect(await page.getByRole("alert").innerText()).toContain("Signature bloquée");
      expect(await page.getByRole("button").count()).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      dossier = propre;
      await monter(page);
      await page.getByText("Identité du bailleur vérifiée pour ce bail.").waitFor();
      expect(await page.getByText("Représentant proposé").count()).toBe(0);
      dossier = { ...propre, titulaires: [] };
      await monter(page);
      await page.getByText("Aucun bailleur renseigné.").waitFor();
      dossier = null;
      await monter(page);
      await page.getByText(/Dossier indisponible/).waitFor();
      expect(await lignes.count()).toBe(0);
    } finally { await page.close(); }
  }, 45_000);
});
