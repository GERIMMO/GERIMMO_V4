import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ecranDomaine } from "../../socle/navigateur";
import { preparerAnnonce, type SourceAnnonce } from "@/domaines/03-mise-en-location/annonce";

const jour = "2026-12-01", dateBail = "2026-12-15";
const cycle = { organisationId:randomUUID(), lotId:randomUUID(), evenementVacanceId:randomUUID(), revision:3 };
const fiche = { ...cycle, surfaceCentiemesM2:4000, dateSource:"2026-11-12", commune:"Paris", arrondissement:15,
  meuble:false, pieces:2, blocages:[], adresse:"12 rue Confidentielle", proprietaire:"Personne privée" };
const diagnostic = { ...cycle, territoire:"metropole", rapport:"verifie", classe:"D", climat:"B",
  realiseLe:"2026-06-01", valableJusquAu:"2036-05-31" } as const;
const reference = { majoreCentimesM2:2000, debut:"2026-07-01", fin:"2027-06-30",
  verifiee:true, sourceOfficielle:"Arrêté fictif pour les essais" };
const conditions = { ...cycle, dateBail, classe:"D", baseCentimes:76000, complementCentimes:0, complementQualifie:null,
  reference, relocation:"sans_plafond", gel:"non_applicable" } as const;
const mentions = { ...cycle, chargesCentimes:6000, reglement:"provisions", depotCentimes:76000, etatDesLieuxCentimesTTC:8500,
  depensesMinCentimes:91000, depensesMaxCentimes:123000, anneesPrix:[2021,2022,2023], risques:true,
  contact:"secret@example.invalid" } as const;
const offre: SourceAnnonce = { fiche, dateBail, diagnostic, conditions, mentions };
const nue: SourceAnnonce = { ...offre, fiche:{ ...fiche, commune:"Tours", arrondissement:null },
  conditions:{ ...conditions, reference:"hors_zone" } };
const meublee: SourceAnnonce = { ...nue, fiche:{ ...nue.fiche, meuble:true, surfaceCentiemesM2:4075 },
  mentions:{ ...mentions, reglement:"forfait", risques:false, depotCentimes:0, etatDesLieuxCentimesTTC:0 } };

test("l'annonce encadrée produit uniquement les mentions publiques, dans le bon ordre et sans double compte", () => {
  const resultat = preparerAnnonce(offre, jour);
  expect(resultat.blocages).toEqual([]);
  expect(resultat.annonce).toEqual({
    titre:"Paris 15e arrondissement", logement:"Location non meublée · Surface habitable de 40 m²",
    totalCentimes:82000, prix:"820 € par mois charges comprises",
    frais:["Zone soumise à encadrement des loyers",
      "Loyer de référence majoré (loyer de base à ne pas dépasser) : 800 €",
      "Loyer de base : 760 €", "Charges : 60 € par mois, par provisions avec régularisation annuelle",
      "Dépôt de garantie : 760 €", "État des lieux d’entrée à la charge du locataire : 85 € TTC"],
    classe:"D", climat:"B",
    informations:["Montant estimé des dépenses annuelles d’énergie pour un usage standard : 910 € à 1 230 €. Prix de référence de 2021, 2022, 2023.",
      "Les informations sur les risques auxquels ce bien est exposé sont disponibles sur le site Géorisques : www.georisques.gouv.fr."],
  });
  const ajoute = preparerAnnonce({ ...offre, conditions:{ ...conditions, baseCentimes:80000,
    complementCentimes:1010, complementQualifie:true } }, jour);
  expect(ajoute.annonce?.frais[3]).toBe("Complément de loyer : 10,10 €");
  expect(ajoute.annonce?.prix).toBe("870,10 € par mois charges comprises");
  expect(preparerAnnonce(offre, jour)).toEqual(resultat);
});

test("la location nue hors encadrement et le meublé au forfait distinguent leurs mentions", () => {
  expect(preparerAnnonce(nue, jour).annonce?.frais.join()).not.toMatch(/Zone|référence majoré/);
  const annonce = preparerAnnonce(meublee, jour).annonce;
  expect(annonce?.logement).toBe("Location meublée · Surface habitable de 40,75 m²");
  expect(annonce?.frais).toEqual(["Loyer de base : 760 €","Charges : 60 € par mois, au forfait"]);
  expect(annonce?.informations.join()).not.toContain("Géorisques");
  const sans = preparerAnnonce({ ...nue, mentions:{ ...mentions, chargesCentimes:0, reglement:"sans_charges" },
    conditions:{ ...nue.conditions, classe:"F", gel:{ dernierHorsChargesCentimes:76000 } },
    diagnostic:{ ...diagnostic, classe:"F" } }, jour).annonce;
  expect(sans?.prix).toBe("760 € par mois");
  expect(sans?.frais).toContain("Sans charges récupérables");
  expect(sans?.informations).toContain("Logement à consommation énergétique excessive : classe F.");
});

test("une donnée manquante ou périmée empêche tout rendu publiable jusqu'à sa correction", () => {
  const defauts: Partial<SourceAnnonce["mentions"]>[] = [
    { chargesCentimes:null }, { chargesCentimes:-1 }, { chargesCentimes:Number.MAX_SAFE_INTEGER },
    { reglement:null }, { reglement:"sans_charges" }, { depotCentimes:null }, { etatDesLieuxCentimesTTC:1.75 },
    { depensesMinCentimes:null }, { depensesMaxCentimes:100 }, { anneesPrix:[] }, { anneesPrix:[2034] },
    { anneesPrix:[2022,2022] }, { risques:null }, { revision:2 },
  ];
  for (const defaut of defauts) {
    const resultat = preparerAnnonce({ ...offre, mentions:{ ...mentions, ...defaut } }, jour);
    expect(resultat.annonce).toBeNull();
    expect(resultat.blocages.length).toBeGreaterThan(0);
  }
  for (const changement of [
    { diagnostic:null }, { diagnostic:{ ...diagnostic, classe:"C" as const } },
    { fiche:{ ...fiche, arrondissement:null } }, { fiche:{ ...fiche, commune:"Lyon", arrondissement:10 } },
    { fiche:{ ...fiche, commune:fiche.adresse } }, { fiche:{ ...fiche, surfaceCentiemesM2:null } },
    { conditions:{ ...conditions, baseCentimes:80001 } },
  ]) expect(preparerAnnonce({ ...offre, ...changement }, jour).annonce).toBeNull();
  expect(preparerAnnonce(offre, jour).annonce?.totalCentimes).toBe(82000);
});

test("les conditions, le diagnostic et les mentions d'un autre dossier sont refusés", () => {
  for (const cle of ["organisationId","lotId","evenementVacanceId"] as const) {
    for (const partie of ["conditions","diagnostic","mentions"] as const) {
      expect(() => preparerAnnonce({ ...offre, [partie]:{ ...offre[partie], [cle]:randomUUID() } }, jour)).toThrow("correspond");
    }
  }
});

describe("aperçu dans la charte de l’application", () => {
  let navigateur: Browser;
  let monter: Awaited<ReturnType<typeof ecranDomaine>>;
  beforeAll(async () => {
    monter = await ecranDomaine("03-mise-en-location", "banc-annonce.tsx");
    navigateur = await chromium.launch({ executablePath:process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  }, 90000);
  afterAll(async () => { await navigateur?.close(); });

  test.each([390,1366])("total lisible et deux échelles en couleur à %i px", async width => {
    const page = await navigateur.newPage({ viewport:{ width, height:844 }, locale:"fr-FR" });
    try {
      await monter(page);
      const afficher = (source: SourceAnnonce) => page.evaluate(detail => {
        document.dispatchEvent(new CustomEvent("apercu", { detail }));
      }, preparerAnnonce(source, jour));
      await afficher(offre);
      const article = page.getByRole("article");
      const texte = (await article.innerText()).replace(/\s+/gu," ");
      expect(texte).toContain("820 € par mois charges comprises");
      expect(texte).toContain("Énergie · Classe D");
      expect(texte).toContain("Climat · Classe B");
      expect(texte).toContain("Prix de référence de 2021, 2022, 2023.");
      expect(texte).not.toMatch(/Confidentielle|Personne privée|secret@|undefined|null|NaN|_/);
      const taille = (cible: string) => page.getByText(cible).evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      for (const libelle of ["Loyer de base :","Loyer de référence majoré"]) {
        expect(await taille("820 €")).toBeGreaterThan(await taille(libelle));
      }
      const echelles = article.locator("ol");
      expect(await echelles.count()).toBe(2);
      for (const [index,lettre] of ["D","B"].entries()) {
        const lignes = echelles.nth(index).locator("li");
        expect(await lignes.allTextContents()).toEqual(Array.from("ABCDEFG"));
        const couleurs = await lignes.evaluateAll(elements => elements.map(el => getComputedStyle(el).backgroundColor));
        expect(new Set(couleurs).size).toBe(7);
        expect(await lignes.evaluateAll(elements => elements.filter(el => getComputedStyle(el).outlineStyle === "solid")
          .map(el => el.textContent))).toEqual([lettre]);
      }
      expect(await article.evaluate(el => [document.documentElement, el, ...el.querySelectorAll("p,li,h2")]
        .every(noeud => noeud.scrollWidth <= noeud.clientWidth + 1))).toBe(true);
      if (process.env.CAPTURES_LOYERS) await page.screenshot({
        path:join(process.env.CAPTURES_LOYERS, "annonce-" + width + ".png"), fullPage:true,
      });
      await afficher(meublee);
      await page.getByText("Location meublée", { exact:false }).waitFor();
      expect(await article.innerText()).not.toMatch(/encadrement|Géorisques|Dépôt/);
      await afficher({ ...offre, diagnostic:null });
      await page.getByRole("heading", { name:"Annonce à compléter" }).waitFor();
      expect(await article.count()).toBe(0);
      expect(await page.locator("main").innerText()).toContain("Ajoutez le diagnostic");
    } finally { await page.close(); }
  }, 45000);
});
