import { expect, test } from "vitest";
import { chromium } from "@playwright/test";
import { MOBILIER_DECRET_2015_981 } from "@/lib/inventaire-meuble";
import { previsualiserBailColocation, type DossierModeleColocation } from "@/domaines/01-location/modele-colocation";
import { acces, brouillon, cible } from "./dossier-modele";
import { assemblerEcran } from "./navigateur";

function commun(meuble = false): DossierModeleColocation {
  const d = brouillon();
  const { bail, lot, locataires } = d.document;
  bail.type = "colocation";
  lot.meuble = meuble;
  if (meuble) bail.date_fin = "2027-12-31";
  locataires.push(
    { ...locataires[0], id: "p2", nom: "Marchand", prenom: "Emma", email: "emma@example.invalid" },
    { ...locataires[0], id: "p3", nom: "Roux", prenom: "Hugo", email: "hugo@example.invalid" },
  );
  return {
    ...d, document: { ...d.document, chambre: null }, solidariteConvenue: true,
    situation: "autre", objet: "logement", loyersDuLot: [], etudiant: null,
    inventaire: meuble ? MOBILIER_DECRET_2015_981.map(designation => ({
      ...cible, lotId: lot.id, designation, quantite: 1, piece: null, etat: "bon", observation: null,
    })) : [],
  };
}

function individuel(numero: 1 | 2, meuble = false) {
  const d = commun(meuble);
  const { lot, bail, locataires } = d.document;
  const bailId = "b" + numero;
  const occupant = locataires[numero - 1];
  d.bailId = bail.id = bailId;
  d.objet = "chambre";
  d.solidariteConvenue = false;
  d.document.locataires = [{ ...occupant, bailId }];
  bail.locataire_principal = occupant.id;
  for (const partie of [...d.document.bailleurs, ...d.inventaire, d.dpe!]) partie.bailId = bailId;
  bail.chambre_id = "piece-" + numero;
  d.document.chambre = {
    organisationId: d.organisationId, lotId: lot.id, bailId, id: bail.chambre_id,
    nom: numero === 1 ? "Chambre Jardin" : "Chambre Cour", surface_m2: 9, volume_m3: 20,
    description: "Porte " + numero, espaces_partages: "Cuisine et séjour", equipements: "Bureau",
  };
  if (meuble) d.inventaire[0].observation = "Literie du contrat " + numero;
  bail.loyer_hc = numero === 1 ? 311.01 : 378.99;
  d.document.plafondColocation = 690;
  d.loyersDuLot = [{
    organisationId: d.organisationId, lotId: lot.id, etat: "actif",
    bailId: numero === 1 ? "b2" : "b1", loyerHcCentimes: numero === 1 ? 37899 : 31101,
  }];
  return d;
}

const droit = (bailId: string) => ({ ...acces, lien: { ...acces.lien, bailId } });
const preparer = (d: DossierModeleColocation) => previsualiserBailColocation(droit(d.bailId), d);

function voir(d: DossierModeleColocation) {
  const projet = preparer(d);
  if ("erreur" in projet) throw new Error(projet.erreur);
  return { ...projet.apercu, ids: projet.signatairesLocataires };
}

test.each([false, true])("trois colocataires sur le contrat commun, meublé %s", meuble => {
  const d = commun(meuble);
  const initial = structuredClone(d);
  const vue = voir(d);
  expect(vue.ids).toEqual(["p1", "p2", "p3"]);
  expect(vue.aCompleter).toEqual([]);
  expect(d).toEqual(initial);
  expect(vue.html).toContain("Contrat commun de colocation");
  expect(vue.html.match(/class="bandeau">Colocataire [1-3]</g)).toHaveLength(3);
  for (const nom of ["Leblanc", "Marchand", "Roux"]) expect(vue.html).toContain(nom);
  expect(vue.html).toContain("tenus solidairement");
  expect(vue.html.includes("Inventaire du mobilier")).toBe(meuble);
  expect(vue.html).not.toContain("Chambre Jardin");
});

test.each([false, true])("deux contrats du même lot isolent personnes, montants et chambres, meublé %s", meuble => {
  const jardin = voir(individuel(1, meuble));
  const cour = voir(individuel(2, meuble));
  expect(jardin.ids).toEqual(["p1"]);
  expect(cour.ids).toEqual(["p2"]);
  for (const seul of [jardin, cour]) {
    expect(seul.aCompleter).toEqual([]);
    expect(seul.html).toContain("Contrat individuel de colocation");
    expect(seul.html).toContain("Cuisine et séjour");
    expect(seul.html).toContain("aucune solidarité");
    expect(seul.html).not.toMatch(/Contrat type — annexe|Colocataire 2|tenus solidairement/);
  }
  for (const texte of ["Chambre Jardin", "Leblanc", "311,01", ...(meuble ? ["Literie du contrat 1"] : [])]) {
    expect(jardin.html).toContain(texte);
    expect(cour.html).not.toContain(texte);
  }
  for (const texte of ["Chambre Cour", "Marchand", "378,99", ...(meuble ? ["Literie du contrat 2"] : [])]) {
    expect(cour.html).toContain(texte);
    expect(jardin.html).not.toContain(texte);
  }
});

test("l’option étudiante concerne ce seul contrat et sa vérification", () => {
  const d = individuel(2, true);
  d.document.bail.meuble_etudiant = true;
  d.document.bail.date_fin = "2027-09-30";
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/étudiant/) });
  d.etudiant = { organisationId: d.organisationId, bailId: d.bailId, locataireId: "p2", verifie: true };
  expect(voir(d).html).toContain("neuf mois");
  expect(voir(individuel(1, true)).html).toContain("un an, reconduit tacitement");
  d.etudiant.locataireId = "p1";
  expect(() => preparer(d)).toThrow("Accès refusé");
});

test("le mobilier absent est signalé dans le seul contrat concerné", () => {
  const d = individuel(1, true);
  d.inventaire.pop();
  expect(voir(d).aCompleter).toEqual(["Mobilier à vérifier — Matériel d'entretien ménager"]);
  expect(voir(individuel(2, true)).aCompleter).toEqual([]);
});

test("un montant non représentable en centimes ou un cumul trop élevé n’est jamais imprimé", () => {
  const d = individuel(1);
  d.document.bail.loyer_hc = 311.011;
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/loyer/) });
  d.document.bail.loyer_hc = 311.02;
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/plafond/) });
  d.document.bail.loyer_hc = 311.01;
  d.document.plafondColocation = null;
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/plafond/) });
});

test("la partie privative et les espaces communs imprimés sont ceux contrôlés par la tâche 16", () => {
  const d = individuel(2);
  const piece = d.document.chambre!;
  piece.surface_m2 = 8.99;
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/9 m²/) });
  piece.surface_m2 = 9;
  piece.volume_m3 = 19.99;
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/20 m³/) });
  piece.volume_m3 = 20;
  piece.espaces_partages = " ";
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/espaces partagés/) });
});

test("un couple seul et un occupant isolé ne sont pas basculés sur le bail commun", () => {
  const d = commun();
  d.document.locataires.pop();
  d.situation = "epoux_seuls";
  expect(preparer(d)).not.toHaveProperty("apercu");
  d.situation = "autre";
  d.document.bail.locataires_epoux_pacses = true;
  expect(preparer(d)).not.toHaveProperty("apercu");
  d.document.bail.locataires_epoux_pacses = false;
  d.document.locataires.pop();
  expect(preparer(d)).not.toHaveProperty("apercu");
});

test("la solidarité du modèle commun n’est jamais imposée par défaut", () => {
  const d = commun();
  d.solidariteConvenue = null;
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/solidarité/) });
  d.solidariteConvenue = false;
  expect(preparer(d)).not.toHaveProperty("signatairesLocataires");
  const chambre = individuel(2);
  chambre.solidariteConvenue = true;
  expect(preparer(chambre)).not.toHaveProperty("apercu");
});

test("un second signataire dans une chambre ou une identité en double bloque le contrat", () => {
  const d = individuel(1);
  d.document.locataires.push(commun().document.locataires[1]);
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/un seul locataire/) });
  const tous = commun();
  tous.document.locataires.push(tous.document.locataires[0]);
  expect(() => preparer(tous)).toThrow("Accès refusé");
});

test("les choix incomplets ne produisent pas de liste de signataires", () => {
  const d = commun(true);
  d.document.bail.locataire_principal = null;
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/principal/) });
  d.document.bail.locataire_principal = d.document.locataires[0].id;
  d.situation = null;
  expect(preparer(d)).not.toHaveProperty("signatairesLocataires");
  d.situation = "autre";
  d.document.bail.meuble_etudiant = true;
  d.document.bail.date_fin = "2027-09-30";
  d.etudiant = { ...cible, locataireId: d.document.locataires[0].id, verifie: true };
  expect(preparer(d)).toEqual({ erreur: expect.stringMatching(/étudiante individuelle/) });
});

test("un brouillon ordinaire, actif ou hors périmètre ne donne pas de contrat commun", () => {
  const d = commun();
  d.document.bail.type = "nu";
  expect(preparer(d)).not.toHaveProperty("apercu");
  d.document.bail.type = "colocation";
  d.document.bail.etat = "actif";
  expect(preparer(d)).not.toHaveProperty("apercu");
  d.document.bail.etat = "brouillon";
  d.cadre = "secondaire";
  expect(preparer(d)).not.toHaveProperty("apercu");
});

test("R4, une chambre substituée ou un lien retiré n’expose aucun occupant", () => {
  const autre = individuel(2);
  expect(() => previsualiserBailColocation(acces, autre)).toThrow("Accès refusé");
  expect(() => previsualiserBailColocation(null, autre)).toThrow("Accès refusé");
  for (const cle of ["organisationId", "bailId", "lotId", "id"] as const) {
    const d = individuel(1);
    d.document.chambre![cle] = "ailleurs";
    expect(() => preparer(d)).toThrow("Accès refusé");
  }
  autre.document.chambre = null;
  expect(() => preparer(autre)).toThrow("Accès refusé");
});

test("R4, ni locataire, ni garant, ni inventaire, ni loyer d’un autre périmètre", () => {
  const d = individuel(1, true);
  const autre = individuel(2, true);
  for (const objet of [d.document.locataires[0], d.inventaire[0], d.loyersDuLot[0]]) {
    objet.organisationId = "autre";
    expect(() => preparer(d)).toThrow("Accès refusé");
    objet.organisationId = d.organisationId;
  }
  d.inventaire.push(autre.inventaire[0]);
  expect(() => preparer(d)).toThrow("Accès refusé");
  d.inventaire.pop();
  d.document.garants = [{ ...d.document.locataires[0], id: "g1", garant_de: "p2" }];
  expect(() => preparer(d)).toThrow("Accès refusé");
});

test("dans l’aperçu, chaque colocataire a son cadre et le contrat individuel reste séparé", async () => {
  const monter = await assemblerEcran("banc-modele.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    for (const width of [390, 768, 1366]) {
      const page = await navigateur.newPage({ viewport: { width, height: 844 }, locale: "fr-FR", hasTouch: width < 1000 });
      let dossier = commun(true);
      page.setDefaultTimeout(5000);
      await page.exposeFunction("consulter", () => {
        const projet = preparer(dossier);
        return "erreur" in projet ? projet : projet.apercu;
      });
      await monter(page);
      await page.getByText("Prévisualiser le contrat").click();
      const cadre = page.frameLocator("iframe");
      await cadre.getByText("Contrat commun de colocation", { exact: true }).waitFor();
      const cases = cadre.locator(".signature").filter({ hasText: /Colocataire [1-3]/ });
      expect(await cases.count()).toBe(3);
      for (const [index, nom] of ["Leblanc", "Marchand", "Roux"].entries()) {
        expect(await cases.nth(index).innerText()).toContain(nom);
      }
      expect(await cadre.locator("html").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      dossier = individuel(2, true);
      await monter(page);
      await page.getByText("Prévisualiser le contrat").click();
      await cadre.getByText("Contrat individuel de colocation", { exact: true }).waitFor();
      expect(await cadre.locator("body").innerText()).toContain("Chambre Cour");
      expect(await cadre.locator("body").innerText()).not.toContain("Leblanc");
      expect(await cadre.locator("html").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      expect(await cases.count()).toBe(0);
      expect(await cadre.locator("button,form").count()).toBe(0);
      dossier.solidariteConvenue = true;
      await monter(page);
      await page.getByRole("alert").waitFor();
      expect(await page.locator("iframe").count()).toBe(0);
      await page.close();
    }
  } finally { await navigateur.close(); }
}, 60_000);
