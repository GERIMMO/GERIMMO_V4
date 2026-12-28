import { randomBytes, randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { assemblerEcran } from "./navigateur";
import type { ContexteBail } from "@/domaines/01-location/acces";
import { enregistrerVisite, ouvrirVisite, type SaisieVisite, type VisitePrivee } from "@/domaines/01-location/visite";

function situation() {
  const organisationId = randomUUID(), bailId = randomUUID(), visiteId = randomUUID(), compteId = randomUUID();
  const id = { compteId, organisationId, role: "proprietaire_direct" as const };
  const auteur: ContexteBail = { compteId, adhesion: { ...id, statut: "active" }, lien: { ...id, bailId } };
  const visite: VisitePrivee = {
    organisationId, bailId, visiteId, auteurId: compteId, type: "entree", signee: false,
    cleCopie: randomBytes(32).toString("base64"), equipements: ["Hotte", "Radiateur"],
    saisie: { visiteId, revision: randomUUID(), precedente: null, grille: { pieces: [], compteurs: [], cles: [] } },
  };
  const element = { id: randomUUID(), element: "Sol", observation: "Marque", etat: "usage", photo: null };
  const saisie: SaisieVisite = {
    visiteId, revision: randomUUID(), precedente: visite.saisie.revision,
    grille: {
      pieces: [{ id: randomUUID(), nom: "Séjour", elements: [element] }],
      compteurs: [{ id: randomUUID(), designation: "Eau (m³)", index: "10,25" }],
      cles: [{ id: randomUUID(), designation: "Entrée", quantite: "2" }],
    },
  };
  return { auteur, visite, saisie };
}

test("les modifications et les doubles envois conservent une ligne par repère", () => {
  const { auteur, visite, saisie } = situation();
  const premiere = enregistrerVisite(auteur, visite, saisie);
  expect(enregistrerVisite(auteur, premiere, structuredClone(saisie))).toBe(premiere);
  const copie = ouvrirVisite(auteur, premiere).saisie;
  copie.grille.cles[0].quantite = "3";
  expect(premiere.saisie.grille.cles[0].quantite).toBe("2");
  expect(() => enregistrerVisite(auteur, premiere, copie)).toThrow("ailleurs");
  const suite = { ...copie, revision: randomUUID(), precedente: premiere.saisie.revision };
  const seconde = enregistrerVisite(auteur, premiere, suite);
  expect(seconde.saisie.grille).toEqual(copie.grille);
  expect(() => enregistrerVisite(auteur, seconde, saisie)).toThrow("ailleurs");
});

test("R4, ni copie ni écriture sur un autre bail, une visite signée ou après perte du droit", () => {
  const { auteur, visite, saisie } = situation();
  for (const changement of [
    { organisationId: randomUUID() }, { bailId: randomUUID() }, { auteurId: randomUUID() }, { signee: true },
  ]) {
    const autre = { ...visite, ...changement };
    expect(() => ouvrirVisite(auteur, autre)).toThrow("indisponible");
    expect(() => enregistrerVisite(auteur, autre, saisie)).toThrow("indisponible");
  }
  for (const role of ["locataire", "garant"] as const) {
    const autre = { ...auteur, adhesion: { ...auteur.adhesion!, role }, lien: { ...auteur.lien!, role } };
    expect(() => ouvrirVisite(autre, visite)).toThrow("indisponible");
    expect(() => enregistrerVisite(autre, visite, saisie)).toThrow("indisponible");
  }
  expect(() => ouvrirVisite(null, visite)).toThrow("indisponible");
  expect(() => enregistrerVisite({ ...auteur, adhesion: null }, visite, saisie)).toThrow("indisponible");
  expect(() => enregistrerVisite(auteur, visite, { ...saisie, visiteId: randomUUID() })).toThrow("indisponible");
});

test("les photos externes, fichiers renommés et éléments inventés sont refusés", () => {
  const { auteur, visite, saisie } = situation();
  const ligne = saisie.grille.pieces[0].elements[0];
  for (const photo of ["https://example.invalid/photo", "data:image/jpeg;base64,JVBERi0=", "data:image/jpeg;base64,/9j/"]) {
    ligne.photo = photo;
    expect(() => enregistrerVisite(auteur, visite, saisie)).toThrow("photo");
  }
  ligne.photo = null;
  ligne.element = "Inconnu";
  expect(() => enregistrerVisite(auteur, visite, saisie)).toThrow("Élément");
  ligne.element = "Sol";
  ligne.etat = "inconnu";
  expect(() => enregistrerVisite(auteur, visite, saisie)).toThrow("Élément");
});

test("aucun champ de signature ou de rattachement ne peut être injecté dans un brouillon", () => {
  const { auteur, visite, saisie } = situation();
  const avecSignature = { ...saisie, signee: true };
  expect(() => enregistrerVisite(auteur, visite, avecSignature)).toThrow("Champs");
  Object.assign(saisie.grille.pieces[0].elements[0], { bailId: randomUUID() });
  expect(() => enregistrerVisite(auteur, visite, saisie)).toThrow("Champs");
});

test("doublons, index et clés incohérents sont refusés à la reprise", () => {
  const { auteur, visite, saisie } = situation();
  const grille = saisie.grille;
  grille.compteurs[0].index = "-1";
  expect(() => enregistrerVisite(auteur, visite, saisie)).toThrow("Relevé");
  grille.compteurs[0].index = "01.3";
  grille.cles[0].quantite = "1.5";
  expect(() => enregistrerVisite(auteur, visite, saisie)).toThrow("clés");
  grille.cles[0].quantite = "3";
  grille.cles[0].id = grille.pieces[0].elements[0].id;
  expect(() => enregistrerVisite(auteur, visite, saisie)).toThrow("double");
});

test("visite à 390 px, coupure, copie chiffrée, réponse perdue et reprise privée sans doublon", async () => {
  const b = situation();
  const afficher = await assemblerEcran("banc-visite.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    const erreurs: string[] = [];
    page.on("pageerror", e => erreurs.push(e.message));
    let essais = 0;
    await page.exposeFunction("ouvrir", () => ouvrirVisite(b.auteur, b.visite));
    await page.exposeFunction("enregistrer", (s: SaisieVisite) => {
      b.visite = enregistrerVisite(b.auteur, b.visite, s);
      if (++essais === 1) throw new Error("Réponse perdue sur le banc.");
    });
    const bouton = (name: string) => page.getByRole("button", { name, exact: true });
    const champ = (nom: string) => page.getByLabel(nom, { exact: true });
    const hotte = page.locator("details").filter({ hasText: "Hotte" });
    await afficher(page);
    await bouton("Ajouter une pièce").click();
    await page.context().setOffline(true);
    await champ("Nom de la pièce").fill("Cuisine");
    await page.getByRole("combobox", { name: "Ajouter un équipement" }).selectOption("Hotte");
    await hotte.locator("summary").click();
    await hotte.getByLabel("État").selectOption("usage");
    await hotte.getByLabel("Observation").fill("Filtre à remplacer");
    const fichier = hotte.getByLabel("Ajouter une photo");
    // Même sur un téléphone en anglais, seul le libellé français est
    // dessiné. Le champ reste accessible au clavier et par le libellé.
    await fichier.focus();
    expect(await fichier.evaluate(input => input === document.activeElement)).toBe(true);
    expect(await fichier.evaluate(input => input.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
    await fichier.setInputFiles({ name: "erreur.png", mimeType: "image/png", buffer: Buffer.from("invalide") });
    await page.getByText(/Photo illisible/).waitFor();
    const image = await page.locator("h1").screenshot();
    const libelle = hotte.getByText("Ajouter une photo", { exact: true });
    expect((await libelle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const [choix] = await Promise.all([page.waitForEvent("filechooser"), libelle.click()]);
    await choix.setFiles({ name: "photo-privee.png", mimeType: "image/png", buffer: image });
    await hotte.getByRole("img").waitFor();
    await hotte.getByText("Remplacer la photo", { exact: true }).waitFor();
    await bouton("Ajouter un compteur").click();
    await champ("Compteur et unité").fill("Eau (m³)");
    await champ("Index").fill("-8");
    await page.getByText(/Saisissez un index/).waitFor();
    expect(await bouton("Enregistrer et reprendre").isDisabled()).toBe(true);
    await champ("Index").fill("031,4");
    await bouton("Ajouter une clé").click();
    await champ("Type de clé").fill("Porte");
    await champ("Quantité").fill("1,2");
    await page.getByText(/Saisissez un nombre entier/).waitFor();
    expect(await bouton("Enregistrer et reprendre").isDisabled()).toBe(true);
    await champ("Quantité").fill("2");
    await page.getByText(/Brouillon conservé/).waitFor();
    await bouton("Enregistrer et reprendre").click();
    await page.getByText(/Hors ligne/).waitFor();
    expect(essais).toBe(0);
    const copie = await page.evaluate(async () => {
      const ouverture = indexedDB.open("gerimmo-reprises");
      return new Promise<boolean>(resolve => {
        ouverture.onsuccess = () => {
          const demande = ouverture.result.transaction("copies").objectStore("copies").getAll();
          demande.onsuccess = () => {
            const [copie] = demande.result;
            resolve(copie.donnees.contenu instanceof ArrayBuffer && copie.donnees.iv.length === 12
              && !JSON.stringify(copie).includes("Filtre") && !JSON.stringify(copie).includes("data:image"));
            ouverture.result.close();
          };
        };
      });
    });
    expect(copie).toBe(true);
    // Même appareil, clé différente. La reprise échoue sans exposer ou détruire la copie.
    const clePrivee = b.visite.cleCopie;
    b.visite.cleCopie = randomBytes(32).toString("base64");
    await afficher(page);
    await page.getByText(/Reprise impossible/).waitFor();
    expect(await page.getByText("Cuisine").count()).toBe(0);
    expect(await page.getByRole("img").count()).toBe(0);
    b.visite.cleCopie = clePrivee;
    await afficher(page);
    await page.getByText(/Brouillon retrouvé/).waitFor();
    expect(await champ("Nom de la pièce").inputValue()).toBe("Cuisine");
    await hotte.locator("summary").click();
    expect(await hotte.getByLabel("Observation").inputValue()).toBe("Filtre à remplacer");
    expect(await hotte.getByLabel("État").inputValue()).toBe("usage");
    expect(await hotte.getByRole("img").evaluate(async i => {
      const photo = i as HTMLImageElement;
      await photo.decode();
      return photo.naturalWidth;
    })).toBeGreaterThan(0);
    expect(await champ("Index").inputValue()).toBe("031,4");
    expect(await champ("Quantité").inputValue()).toBe("2");
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.context().setOffline(false);
    await page.getByText(/Enregistrement non confirmé/).waitFor();
    await bouton("Enregistrer et reprendre").click();
    await page.getByText(/Visite enregistrée/).waitFor();
    expect(essais).toBe(2);
    expect(b.visite.saisie.grille).toMatchObject({
      pieces: [{ nom: "Cuisine" }], compteurs: [{ designation: "Eau (m³)", index: "031,4" }],
      cles: [{ designation: "Porte", quantite: "2" }],
    });
    expect(b.visite.saisie.grille.pieces[0].elements).toHaveLength(6);
    await afficher(page);
    await hotte.locator("summary").click();
    await hotte.getByRole("img").waitFor();
    expect(await hotte.getByLabel("Observation").inputValue()).toBe("Filtre à remplacer");
    expect(await champ("Quantité").count()).toBe(1);
    b.auteur.adhesion = null;
    await afficher(page);
    await page.getByText("Visite indisponible.").waitFor();
    expect(await page.getByRole("img").count()).toBe(0);
    expect(erreurs).toEqual([]);
  } finally { await navigateur.close(); }
}, 30_000);
