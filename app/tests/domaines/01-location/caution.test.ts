import { expect, test } from "vitest";
import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { construireBailNu } from "@/lib/documents/modeles/bail-nu";
import { Fusion } from "@/lib/documents/gabarit";
import { RESILIATION_CAUTION_DUREE_INDETERMINEE } from "@/lib/documents/modeles/cautionnement";
import { copierEngagement, lireEngagement, preparerActeCaution, verifierMentionGarant,
  type DossierCaution, type RelireEngagement } from "@/domaines/01-location/caution";
import { autoriseBail } from "@/domaines/01-location/acces";
import { acces, brouillon, cible } from "./dossier-modele";
import { assemblerEcran } from "./navigateur";

function demande(): DossierCaution {
  const d = brouillon();
  const locataire = d.document.locataires[0];
  const version = "version-1";
  d.document.garants = [{ ...locataire, id: "c1", nom: "Petit", prenom: "Noé", garant_de: locataire.id }];
  const copie = construireBailNu(d.document, { f: new Fusion(), dpeClasse: "C" });
  return {
    ...d, choix: { ...cible, acteId: "acte-1", garantId: "c1", locataireId: locataire.id, version, empreinteBail: copie.empreinte,
      forme: "solidaire", plafondCentimes: 1200050, personnePhysique: true, autreGarantie: "aucune", statut: "autre" },
    copieBail: { ...cible, version, document: copie },
  };
}

function banc(d = demande()) {
  const engagement = preparerActeCaution(acces, d);
  if ("erreur" in engagement) throw new Error(engagement.erreur);
  const compte = { compteId: "compte-caution", organisationId: d.organisationId, role: "garant" } as const;
  const contexte = { compteId: compte.compteId, adhesion: { ...compte, statut: "active" } as const,
    lien: { ...compte, bailId: d.bailId } };
  const lien = { ...cible, compteId: compte.compteId, actif: true, garantId: d.choix.garantId,
    acteId: d.choix.acteId, version: d.choix.version };
  const relire: RelireEngagement = async () => ({ contexte, lien, engagement });
  return { contexte, lien, engagement, relire };
}

test("loyer, révision, montant en lettres et chiffres, durée et renonciations dans l’acte", () => {
  const { engagement: e } = banc();
  expect(e.locataire).toBe("Leblanc Julie");
  expect(e.plafond).toMatch(/douze mille euros et cinquante centimes/i);
  expect(e.plafond).toMatch(/12\s000,50/);
  expect(e.mention).toContain(e.plafond);
  expect(e.mention).toContain("Petit Noé");
  expect(e.mention).toContain("divise ses poursuites");
  for (const texte of [e.locataire, "650,00", "90,00", "date anniversaire", "IRL", "durée indéterminée",
    RESILIATION_CAUTION_DUREE_INDETERMINEE, e.mention]) expect(e.acte.html).toContain(texte);
});

test("une caution simple sans clause de révision n’ajoute ni indexation ni renonciation", () => {
  const d = demande();
  d.choix.forme = "simple";
  d.document.bail.revision_irl = false;
  d.copieBail!.document = construireBailNu(d.document, { f: new Fusion(), dpeClasse: "C" });
  d.choix.empreinteBail = d.copieBail!.document.empreinte;
  const e = banc(d).engagement;
  expect(e.mention).not.toContain("divise ses poursuites");
  expect(e.acte.html).toContain("ne prévoit pas de révision annuelle");
  expect(e.acte.html).not.toContain("IRL");
});

test.each(["interdit", "cumul_permis", null] as const)("assurance ou cumul incertain pour un locataire ordinaire, %s", garantie => {
  const d = demande();
  d.choix.autreGarantie = garantie;
  expect(preparerActeCaution(acces, d)).toEqual({ erreur: expect.stringMatching(/Cumul/) });
});

test.each(["etudiant_boursier", "etudiant_non_boursier", "apprenti"] as const)("cumul vérifié, %s", statut => {
  const d = demande();
  d.choix.statut = statut;
  d.choix.autreGarantie = "interdit";
  expect(preparerActeCaution(acces, d)).not.toHaveProperty("acte");
  d.choix.autreGarantie = "cumul_permis";
  expect(preparerActeCaution(acces, d)).toHaveProperty("acte");
});

test("une SCI non familiale distingue étudiant boursier, non boursier et apprenti", () => {
  const d = demande();
  d.document.bailleurs[0].qualite = "SCI";
  for (const s of ["etudiant_boursier", "apprenti", "autre", null] as const) {
    d.choix.statut = s;
    expect(preparerActeCaution(acces, d)).not.toHaveProperty("acte");
  }
  d.choix.statut = "etudiant_non_boursier";
  expect(preparerActeCaution(acces, d)).toHaveProperty("acte");
  d.document.bailleurs[0].qualite = "SCI familiale";
  d.choix.statut = "autre";
  expect(preparerActeCaution(acces, d)).toHaveProperty("acte");
  d.document.bailleurs[0].qualite = null;
  expect(preparerActeCaution(acces, d)).not.toHaveProperty("acte");
});

test("la caution d’un colocataire n’engage pas les autres et ne peut pas être ambiguë", () => {
  const d = demande();
  d.document.bail.type = "colocation";
  d.document.locataires.push({ ...d.document.locataires[0], id: "p2", nom: "Richard" });
  d.document.garants[0].garant_de = null;
  expect(preparerActeCaution(acces, d)).not.toHaveProperty("acte");
  d.document.garants[0].garant_de = "p2";
  expect(preparerActeCaution(acces, d)).not.toHaveProperty("acte");
  d.choix.locataireId = "p2";
  d.copieBail!.document = construireBailNu(d.document, { f: new Fusion(), dpeClasse: "C" });
  d.choix.empreinteBail = d.copieBail!.document.empreinte;
  const e = banc(d).engagement;
  expect(e.mention).toContain("Richard");
  expect(e.mention).not.toContain("Leblanc");
  expect(e.acte.html).toContain("la solidarité du colocataire garanti");
});

test("les homonymes restent ambigus sur le document même avec deux identifiants différents", () => {
  const d = demande();
  d.document.locataires.push({ ...d.document.locataires[0], id: "p2", nom: " LEBLANC " });
  expect(preparerActeCaution(acces, d)).toEqual({ erreur: expect.stringMatching(/homonymes/) });
});

test("sans identité, révision, plafond ou copie complète aucun acte n’est proposé", () => {
  const modifications: ((d: DossierCaution) => void)[] = [
    d => d.choix.plafondCentimes = 0, d => d.choix.plafondCentimes = 1.5, d => d.choix.personnePhysique = false,
    d => d.document.bail.irl_valeur = null, d => d.document.bail.revision_irl = null, d => d.document.bail.loyer_hc = null,
    d => d.document.garants[0].prenom = " ", d => d.document.bail.etat = "termine", d => d.copieBail = null,
    d => d.copieBail!.document.manquants.push("loyer"), d => d.copieBail!.document.reference = "Autre",
  ];
  for (const modifier of modifications) {
    const d = demande();
    modifier(d);
    expect(preparerActeCaution(acces, d)).not.toHaveProperty("acte");
  }
});

test("une copie différente avec la même référence courte n’est pas remise au garant", () => {
  const d = demande();
  const copie = d.copieBail!;
  d.document.bail.loyer_hc = 655;
  const ancienneReference = copie.document.reference;
  copie.document = construireBailNu(d.document, { f: new Fusion(), dpeClasse: "C" });
  expect(copie.document.reference).toBe(ancienneReference);
  expect(preparerActeCaution(acces, d)).not.toHaveProperty("acte");
});

test("mention intégrale obligatoire, aucun accord abrégé, ni retrait des renonciations", async () => {
  const { relire } = banc();
  const { version, mention } = await lireEngagement(relire);
  for (const texte of ["", null, "OK", mention.replace("Petit", "Autre"), mention.replace("000,50", "000,51"),
    mention.split(" Je reconnais")[0]]) {
    expect(await verifierMentionGarant(relire, version, texte)).toBe(false);
  }
  expect(await verifierMentionGarant(relire, version, mention.replaceAll("'", "’"))).toBe(true);
});

test("R4, ni acte ni accès aux loyers pour le garant, ni substitution avant préparation", () => {
  const d = demande();
  const { contexte } = banc(d);
  expect(autoriseBail(contexte, d, "lireLoyers")).toBe(false);
  expect(() => preparerActeCaution(contexte, d)).toThrow("Accès refusé");
  for (const objet of [d.choix, d.copieBail!, d.document.garants[0], d.document.locataires[0]]) {
    objet.organisationId = "autre";
    expect(() => preparerActeCaution(acces, d)).toThrow("Accès refusé");
    objet.organisationId = d.organisationId;
  }
  d.copieBail!.version = "autre";
  expect(() => preparerActeCaution(acces, d)).toThrow("Accès refusé");
});

test("R4, les droits sur le bail ne suffisent jamais à lire l’acte d’un autre garant", async () => {
  const { engagement, contexte, lien, relire } = banc();
  const { version } = await lireEngagement(relire);
  for (const cle of ["organisationId", "bailId", "acteId", "garantId", "compteId", "version"] as const) {
    const etranger = async () => ({ engagement, contexte, lien: { ...lien, [cle]: "autre" } });
    await expect(lireEngagement(etranger)).rejects.toThrow("Accès refusé");
    await expect(copierEngagement(etranger, version, "acte")).rejects.toThrow("Accès refusé");
  }
  await expect(lireEngagement(async () => ({ engagement, contexte: acces, lien: { ...lien, compteId: acces.compteId } })))
    .rejects.toThrow("Accès refusé");
  lien.actif = false;
  await expect(verifierMentionGarant(relire, version, engagement.mention)).rejects.toThrow("Accès refusé");
  await expect(copierEngagement(relire, version, "bail")).rejects.toThrow("Accès refusé");
});

test("R4, deux identifiants absents ne prouvent pas le lien du garant", async () => {
  for (const cle of ["acteId", "garantId", "version"] as const) {
    const { engagement, lien, relire } = banc();
    engagement[cle] = lien[cle] = " ";
    await expect(lireEngagement(relire)).rejects.toThrow("Accès refusé");
  }
});

test("R4, un changement de version invalide la saisie et la copie précédentes", async () => {
  const { engagement, lien, relire } = banc();
  const { version, mention } = await lireEngagement(relire);
  engagement.version = lien.version = "version-2";
  await expect(verifierMentionGarant(relire, version, mention)).rejects.toThrow("Accès refusé");
  await expect(copierEngagement(relire, version, "bail")).rejects.toThrow("Accès refusé");
});

test("deux engagements portant le même numéro de version ne sont pas interchangeables", async () => {
  const { engagement, lien, relire } = banc();
  const { version } = await lireEngagement(relire);
  engagement.acteId = lien.acteId = "acte-2";
  await expect(copierEngagement(relire, version, "acte")).rejects.toThrow("Accès refusé");
});

test("espace du garant sur navigateur isolé, mention vide, copies PDF et retrait des droits", async () => {
  const monter = await assemblerEcran("banc-garant.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    for (const width of [390, 768, 1366]) {
      const page = await navigateur.newPage({ viewport: { width, height: 844 }, locale: "fr-FR", hasTouch: width < 1000 });
      const { lien, relire } = banc();
      const dossier = await lireEngagement(relire);
      let vide = false;
      page.setDefaultTimeout(7500);
      await page.exposeFunction("lire", () => vide ? null : lireEngagement(relire));
      await page.exposeFunction("copier", async (v: string, p: "bail" | "acte") => Array.from(await copierEngagement(relire, v, p)));
      await page.exposeFunction("verifier", (v: string, mention: string) => verifierMentionGarant(relire, v, mention));
      await monter(page);
      await page.getByText("Lire le bail").click();
      await page.frameLocator('iframe[title="Bail associé"]').getByText("Contrat de location", { exact: true }).waitFor();
      await page.getByText("Lire l’acte").click();
      const cadre = page.frameLocator('iframe[title="Projet d’acte"]');
      await cadre.getByText("Projet d’acte de cautionnement", { exact: true }).waitFor();
      expect(await cadre.locator("body").innerText()).toContain("Leblanc");
      expect(await cadre.locator("html").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // Refermer le lecteur du contrat avant de passer au formulaire.
      await page.getByRole("button", { name: "Fermer l’acte" }).click();
      await page.locator("iframe").waitFor({ state: "detached" });
      const champ = page.getByLabel("Saisir ma mention");
      const verifier = page.getByRole("button", { name: "Vérifier ma mention" });
      expect(await champ.inputValue()).toBe("");
      await verifier.evaluate(e => e.scrollIntoView({ block: "center", behavior: "instant" }));
      await verifier.click();
      await page.getByText(/mention est absente/).waitFor();
      await champ.fill(dossier.mention);
      await verifier.click();
      await page.getByText(/Mention conforme/).waitFor();
      if (width === 390) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        for (const [bouton, nom] of [["Télécharger mon acte", "projet-cautionnement.pdf"], ["Télécharger la copie du bail", "copie-bail.pdf"]]) {
          const attente = page.waitForEvent("download", { timeout: 30000 });
          await page.getByRole("button", { name: bouton }).click();
          const fichier = await attente;
          expect(fichier.suggestedFilename()).toBe(nom);
          expect((await readFile(await fichier.path())).subarray(0, 5).toString()).toBe("%PDF-");
        }
      }
      lien.actif = false;
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.getByRole("button", { name: "Télécharger mon acte" }).click();
      await page.getByText(/Opération indisponible/).waitFor();
      vide = true;
      await monter(page);
      await page.getByText("Aucun engagement disponible.").waitFor();
      expect(await page.locator("iframe").count()).toBe(0);
      await page.close();
    }
  } finally { await navigateur.close(); }
}, 90_000);
