import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { chromium, type Browser } from "@playwright/test";
import { previsualiserBailNu, type ApercuBail, type DossierModele } from "@/domaines/01-location/modele-nu";
import { acces, brouillon } from "./dossier-modele";
import { assemblerEcran } from "./navigateur";

function voir(dossier: DossierModele) {
  const vue = previsualiserBailNu(acces, dossier);
  if ("erreur" in vue) throw new Error(vue.erreur);
  return vue;
}

test("le contrat reprend le brouillon, sans modifier la source ni délivrer de droit à signer", () => {
  const d = brouillon();
  const initial = structuredClone(d);
  const vue = voir(d);
  expect(vue.aCompleter).toEqual([]);
  expect(d).toEqual(initial);
  expect(Object.keys(vue).sort()).toEqual(["aCompleter", "html", "titre"]);
  for (const texte of ["Moreau", "Leblanc", "12 rue des Lilas", "1234567890123", "trois ans", "650", "90", "Annexes"]) {
    expect(vue.html).toContain(texte);
  }
  expect(vue.html).not.toContain("organisation-test");
  expect(vue.html).not.toMatch(/<script|<form|<button/i);
  d.document.bailleurs[0].qualite = "SCI";
  d.document.bail.date_fin = "2032-12-31";
  expect(voir(d).html).toContain("six ans");
});

test("l’aperçu nomme les informations et annexes à compléter", () => {
  const d = brouillon();
  d.document.lot.surface_m2 = null;
  d.document.lot.identifiant_fiscal = null;
  d.document.bail.date_debut = null;
  d.document.bail.loyer_hc = null;
  d.document.bail.revision_irl = null;
  d.document.bail.locataire_principal = null;
  d.document.locataires = [];
  d.dpe = null;
  d.annexes = { notice: false, dossierTechnique: false, extraitCopropriete: false };
  const manquants = voir(d).aCompleter;
  expect(manquants).toEqual(expect.arrayContaining([
    "Surface habitable", "identifiant fiscal du logement", "Date d’entrée du bail", "Loyer hors charges",
    "Choix de la clause de révision", "Locataire principal", "classe DPE du logement",
    "Dossier de diagnostic technique", "Notice d’information", "Extrait du règlement de copropriété",
  ]));
  expect(new Set(manquants).size).toBe(manquants.length);
});

test("les champs partiels ne disparaissent pas derrière le nom, l’étage ou le montant déjà présent", () => {
  const d = brouillon();
  d.document.bien.address_line1 = null;
  d.document.locataires[0].prenom = " ";
  d.document.bailleurs[0].nom = " ";
  d.document.bailleurs[0].city = null;
  d.document.bail.charges = null;
  d.document.bail.date_debut = "2027-02-29";
  d.document.bail.date_conclusion_prevue = "inconnue";
  expect(voir(d).aCompleter).toEqual(expect.arrayContaining([
    "Nom et prénom du locataire", "Nom ou dénomination du bailleur", "Domicile ou siège du bailleur",
    "Adresse du logement", "Montant des charges", "Date d’entrée du bail", "date prévue de conclusion du contrat",
  ]));
});

test("le modèle signale les champs conditionnels sans inventer d’indice ou de précédent loyer", () => {
  const d = brouillon();
  d.document.bail.irl_valeur = null;
  d.document.bail.dernier_loyer = null;
  d.document.bail.loyer_reference_majore = null;
  const manque = voir(d).aCompleter.join(" ");
  expect(manque).toMatch(/indice|IRL/i);
  expect(manque).toMatch(/dernier loyer/i);
  expect(manque).toMatch(/majoré/i);
  d.document.bail.revision_irl = false;
  d.document.bail.precedente_location = "premiere";
  d.document.bail.encadrement_loyer = false;
  d.document.bien.copropriete = false;
  d.annexes.extraitCopropriete = false;
  expect(voir(d).aCompleter).toEqual([]);
});

test("l’identifiant fiscal tient compte du territoire et de la date de conclusion", () => {
  const d = brouillon();
  d.document.lot.identifiant_fiscal = null;
  d.document.bien.postal_code = "97100";
  d.document.bail.date_conclusion_prevue = "2027-12-31";
  expect(voir(d).aCompleter).toEqual([]);
  expect(voir(d).html).toContain("Non exigé à cette date");
  d.document.bail.date_conclusion_prevue = "2028-01-01";
  expect(voir(d).aCompleter).toContain("identifiant fiscal du logement");
  d.document.bail.date_conclusion_prevue = null;
  expect(voir(d).aCompleter).toContain("identifiant fiscal du logement");
});

test.each(["conventionne", "hlm", "secondaire", "mobilite", "commercial", null] as const)(
  "un cadre exclu ou inconnu ne produit aucune copie du bail %#", cadre => {
    expect(previsualiserBailNu(acces, { ...brouillon(), cadre })).toEqual({ erreur: expect.stringMatching(/réservé/) });
  },
);

test("un meublé, un bail actif, une chambre ou une durée incompatible ne produisent pas de contrat nu", () => {
  for (const ecart of [{ type: "meuble" }, { type: "colocation" }, { chambre_id: "chambre" }, { etat: "actif" },
    { duree_reduite_evenement: "Retour" }, { date_fin: "2029-12-30" }, { date_fin: "2034-01-01" }]) {
    const d = brouillon();
    Object.assign(d.document.bail, ecart);
    expect(previsualiserBailNu(acces, d)).toEqual({ erreur: expect.any(String) });
  }
  const d = brouillon();
  d.document.lot.meuble = true;
  expect(previsualiserBailNu(acces, d)).toHaveProperty("erreur");
});

test("un couple seul déclaré conserve le modèle ordinaire, les autres colocations sont orientées à part", () => {
  const d = brouillon();
  d.document.locataires.push({ ...d.document.locataires[0], id: "p2", nom: "Autre" });
  expect(previsualiserBailNu(acces, d)).toHaveProperty("erreur");
  d.document.bail.locataires_epoux_pacses = true;
  expect(voir(d).html).toContain("Autre");
  d.document.locataires.pop();
  expect(previsualiserBailNu(acces, d)).toHaveProperty("erreur");
});

test("R4, un lien rompu entre le dossier et ses objets interdit toute lecture", () => {
  const refuser = (modifier: (d: DossierModele) => void) => {
    const d = brouillon();
    modifier(d);
    expect(() => previsualiserBailNu(acces, d)).toThrow("Accès refusé");
  };
  refuser(d => { d.document.organisation.id = "autre"; });
  refuser(d => { d.document.bail.id = "autre"; });
  refuser(d => { d.document.bail.lotId = "autre"; });
  refuser(d => { d.document.bail.locataire_principal = "autre"; });
  refuser(d => { d.document.bailleurs[0].bailId = "autre"; });
  refuser(d => { d.document.bailleurs.push(d.document.bailleurs[0]); });
  refuser(d => { d.document.garants = [{ ...d.document.locataires[0], bailId: "autre", garant_de: "p1" }]; });
  refuser(d => { d.dpe!.lotId = "autre"; });
  refuser(d => { d.dpe!.bailId = "autre"; });
});

test("R4, ni aperçu ni liste des manques sans droit sur le brouillon", () => {
  const d = brouillon();
  expect(() => previsualiserBailNu(null, d)).toThrow("Accès refusé");
  for (const role of ["garant", "locataire"] as const) {
    const tiers = { ...acces, lien: { ...acces.lien, role }, adhesion: { ...acces.adhesion, role } };
    expect(() => previsualiserBailNu(tiers, d)).toThrow("Accès refusé");
  }
  const { document } = d;
  for (const source of [d, document.bail, document.bien, document.lot, document.locataires[0], document.bailleurs[0], d.dpe!]) {
    const origine = source.organisationId;
    source.organisationId = "ailleurs";
    expect(() => previsualiserBailNu(acces, d)).toThrow("Accès refusé");
    source.organisationId = origine;
  }
  document.locataires[0].bailId = "autre";
  expect(() => previsualiserBailNu(acces, d)).toThrow("Accès refusé");
  document.locataires[0].bailId = d.bailId;
  document.lot.bienId = "autre";
  expect(() => previsualiserBailNu(acces, d)).toThrow("Accès refusé");
});

describe("aperçu du bail nu sur banc isolé", () => {
  let navigateur: Browser;
  let monter: Awaited<ReturnType<typeof assemblerEcran>>;
  beforeAll(async () => {
    monter = await assemblerEcran("banc-modele.tsx");
    navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  }, 90_000);
  afterAll(async () => { await navigateur?.close(); });

  test.each([390, 768, 1366])("contrat, champs manquants et erreurs à %i px", async width => {
    const page = await navigateur.newPage({ viewport: { width, height: 844 }, locale: "fr-FR", hasTouch: width < 1000 });
    const d = brouillon();
    d.document.lot.identifiant_fiscal = null;
    d.document.bail.clauses_particulieres = "<script>document.body.innerText = 'intrusion'</script>";
    let projet: ApercuBail | null = voir(d);
    try {
      page.setDefaultTimeout(5000);
      await page.exposeFunction("consulter", () => projet);
      await monter(page);
      await page.getByText("identifiant fiscal du logement", { exact: true }).waitFor();
      await page.getByText("Prévisualiser le contrat").click();
      const cadre = page.locator("iframe");
      expect(await cadre.getAttribute("sandbox")).toBe("");
      const contrat = page.frameLocator("iframe");
      await contrat.getByText("Contrat de location", { exact: true }).first().waitFor();
      expect(await contrat.locator("body").innerText()).toContain("Leblanc");
      expect(await contrat.locator("script,form,button").count()).toBe(0);
      expect(await contrat.locator("html").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      expect(await page.getByRole("button").count()).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      projet = voir(brouillon());
      await monter(page);
      await page.getByText(/Relisez le projet/).waitFor();
      expect(await page.getByRole("alert").count()).toBe(0);
      projet = { erreur: "Modèle indisponible" };
      await monter(page);
      await page.getByText("Modèle indisponible").waitFor();
      expect(await cadre.count()).toBe(0);
      projet = null;
      await monter(page);
      await page.getByText(/Sélectionnez un brouillon/).waitFor();
    } finally { await page.close(); }
  }, 45_000);
});
