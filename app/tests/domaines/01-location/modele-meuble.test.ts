import { expect, test } from "vitest";
import { chromium } from "@playwright/test";
import { MOBILIER_DECRET_2015_981 } from "@/lib/inventaire-meuble";
import { previsualiserBailMeuble, type DossierMeuble } from "@/domaines/01-location/modele-meuble";
import { acces, brouillon, cible } from "./dossier-modele";
import { assemblerEcran } from "./navigateur";

function meuble(etudiant = false): DossierMeuble {
  const d = brouillon();
  const { bail, lot } = d.document;
  lot.meuble = true;
  bail.type = "meuble";
  bail.meuble_etudiant = etudiant;
  bail.date_fin = etudiant ? "2027-09-30" : "2027-12-31";
  return {
    ...d,
    etudiant: etudiant ? { ...cible, locataireId: d.document.locataires[0].id, verifie: true } : null,
    inventaire: MOBILIER_DECRET_2015_981.map(designation => ({
      ...cible, lotId: lot.id, piece: null, designation, quantite: 1, etat: "bon", observation: null,
    })),
  };
}

function voir(d: DossierMeuble) {
  const vue = previsualiserBailMeuble(acces, d);
  if ("erreur" in vue) throw new Error(vue.erreur);
  return vue;
}

test("un an, inventaire et état annexés au même projet, sans altération du dossier", () => {
  const d = meuble();
  Object.assign(d.inventaire[9], { piece: "Chambre bleue", quantite: 2, etat: "usage", observation: "Abat-jour gris" });
  const original = structuredClone(d);
  const vue = voir(d);
  expect(vue.titre).toBe("Bail meublé");
  expect(vue.aCompleter).toEqual([]);
  expect(d).toEqual(original);
  expect(vue.html).toContain("un an, reconduit tacitement");
  const annexe = vue.html.split("Annexe — Inventaire du mobilier")[1];
  expect(annexe).toBeDefined();
  for (const texte of ["Chambre bleue", "Luminaires", ">2<", "Usagé", "Abat-jour gris"]) expect(annexe).toContain(texte);
  expect(vue.html).not.toContain(cible.organisationId);
});

test("l’option étudiante vérifiée produit neuf mois sans reconduction tacite", () => {
  const d = meuble(true);
  const vue = voir(d);
  expect(vue.titre).toBe("Bail meublé étudiant");
  expect(vue.aCompleter).toEqual([]);
  expect(vue.html).toContain("neuf mois — bail étudiant, non reconductible tacitement");
  expect(vue.html).not.toContain("un an, reconduit tacitement");
  d.etudiant!.verifie = false;
  expect(previsualiserBailMeuble(acces, d)).toEqual({ erreur: expect.stringMatching(/étudiant/) });
  d.etudiant = null;
  expect(previsualiserBailMeuble(acces, d)).not.toHaveProperty("html");
});

test.each([
  [false, "2027-12-30"], [false, "2028-12-31"], [true, "2027-09-29"], [true, "2027-10-01"], [true, "2027-02-29"],
] as const)("durée imprimée incompatible, étudiant %s, fin %s", (option, fin) => {
  const d = meuble(option);
  d.document.bail.date_fin = fin;
  expect(previsualiserBailMeuble(acces, d)).toEqual({ erreur: expect.stringMatching(/durée/) });
});

test("la fin absente et les champs communs sont signalés", () => {
  const d = meuble(true);
  d.document.bail.date_fin = null;
  d.document.lot.surface_m2 = null;
  d.annexes.notice = false;
  expect(voir(d).aCompleter).toEqual(expect.arrayContaining([
    "Date de fin du bail meublé", "Surface habitable", "Notice d’information",
  ]));
});

test("vérifie l’anniversaire en fin de mois et refuse les dates hors calendrier", () => {
  const d = meuble(true);
  const { bail } = d.document;
  bail.date_debut = "2027-05-31";
  bail.date_fin = "2028-02-28";
  expect(voir(d).aCompleter).toEqual([]);
  bail.date_fin = "2028-02-29";
  expect(previsualiserBailMeuble(acces, d)).not.toHaveProperty("html");
  bail.date_debut = "9999-04-01";
  bail.date_fin = "9999-12-31";
  expect(previsualiserBailMeuble(acces, d)).not.toHaveProperty("html");
});

test("un événement de durée réduite ne déclenche pas l’option étudiante", () => {
  const d = meuble();
  d.document.bail.duree_reduite_evenement = "Reprise du logement";
  expect(previsualiserBailMeuble(acces, d)).toEqual({ erreur: expect.stringMatching(/modèle meublé/) });
});

test("les onze familles sont contrôlées individuellement, même en cas de doublons", () => {
  expect(MOBILIER_DECRET_2015_981).toHaveLength(11);
  for (const [index, nom] of MOBILIER_DECRET_2015_981.entries()) {
    const d = meuble();
    d.inventaire.splice(index, 1);
    d.inventaire.push({ ...d.inventaire[0] });
    expect(voir(d).aCompleter).toEqual(["Mobilier à vérifier — " + nom]);
  }
});

test("une annexe vide ne donne jamais l’apparence d’un dossier prêt", () => {
  const d = meuble();
  d.inventaire = [];
  const manquants = voir(d).aCompleter;
  expect(manquants.filter(m => m.startsWith("Mobilier à vérifier"))).toHaveLength(11);
  expect(manquants.join(" ")).toContain("inventaire du mobilier");
});

test("une quantité invalide ou un libellé vide ne couvre aucune catégorie", () => {
  const d = meuble();
  d.inventaire[0].designation = " ";
  d.inventaire[2].quantite = 0;
  d.inventaire[3].quantite = 1.5;
  d.inventaire[4].quantite = NaN;
  const vue = voir(d);
  expect(vue.aCompleter.filter(m => m.startsWith("Mobilier à vérifier"))).toHaveLength(4);
  expect(vue.aCompleter).toContain("Désignation du mobilier à la ligne 1");
  expect(vue.aCompleter).toContain("Quantité à vérifier pour « Plaques de cuisson »");
  expect(vue.html).not.toContain("NaN");
});

test.each(["inconnu", "mauvais", null])("un état %s mérite une vérification", etat => {
  const d = meuble();
  d.inventaire[8].designation = "  ETAGERES   de rangement  ";
  d.inventaire[8].etat = etat;
  expect(voir(d).aCompleter).toEqual(["État à vérifier pour « ETAGERES   de rangement »"]);
});

test("le modèle ne couvre ni le nu ni les régimes exclus", () => {
  const d = meuble();
  d.document.bail.type = "nu";
  expect(previsualiserBailMeuble(acces, d)).not.toHaveProperty("html");
  d.document.bail.type = "meuble";
  d.document.lot.meuble = false;
  expect(previsualiserBailMeuble(acces, d)).not.toHaveProperty("html");
  d.document.lot.meuble = true;
  d.cadre = "mobilite";
  expect(previsualiserBailMeuble(acces, d)).not.toHaveProperty("html");
});

test("R4, une ligne ou une vérification étudiante étrangère refuse le dossier entier", () => {
  expect(() => previsualiserBailMeuble(null, meuble())).toThrow("Accès refusé");
  for (const cle of ["organisationId", "bailId", "lotId"] as const) {
    const d = meuble();
    d.inventaire.at(-1)![cle] = "ailleurs";
    expect(() => voir(d)).toThrow("Accès refusé");
  }
  for (const cle of ["organisationId", "bailId", "locataireId"] as const) {
    const d = meuble(true);
    d.etudiant![cle] = "ailleurs";
    expect(() => voir(d)).toThrow("Accès refusé");
  }
});

test("l’aperçu joint l’annexe, affiche les manques et isole les observations dans le navigateur", async () => {
  const monter = await assemblerEcran("banc-modele.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    for (const width of [390, 768, 1366]) {
      const page = await navigateur.newPage({ viewport: { width, height: 844 }, locale: "fr-FR", hasTouch: width < 1000 });
      const d = meuble(true);
      d.inventaire.splice(2, 1);
      d.inventaire[0].observation = "<button>Signer</button>";
      d.inventaire[1].observation = "Référence" + "0123456789".repeat(12);
      page.setDefaultTimeout(5000);
      await page.exposeFunction("consulter", () => voir(d));
      await monter(page);
      await page.getByText("Bail meublé étudiant", { exact: true }).waitFor();
      await page.getByText("Mobilier à vérifier — Plaques de cuisson", { exact: true }).waitFor();
      await page.getByText("Prévisualiser le contrat").click();
      const contrat = page.frameLocator("iframe");
      await contrat.getByText("Annexe — Inventaire du mobilier", { exact: true }).waitFor();
      await contrat.getByText("<button>Signer</button>", { exact: true }).waitFor();
      expect(await contrat.locator("script,form,button").count()).toBe(0);
      expect(await contrat.locator("table").last().evaluate(e => e.getBoundingClientRect().right <= document.documentElement.clientWidth)).toBe(true);
      expect(await contrat.locator("html").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.close();
    }
  } finally { await navigateur.close(); }
}, 60_000);
