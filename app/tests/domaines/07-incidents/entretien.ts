import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { ecranDomaine } from "../../socle/navigateur";
import { url } from "../../socle/banc-intervention";
import {
  dateConvenue, verifierEntretien, vueEntretien, type Entretien, type GesteEntretien, type VueEntretien,
} from "@/domaines/07-incidents/entretien";

const choix = { geste: "choisir", artisan: "Atelier fictif", enMonNom: true } as const;
const date = { geste: "dater", rendezVous: "2027-01-15T13:45" } as const;
const debut: Entretien = { artisan: choix.artisan, rendezVous: null, diagnostic: false, preuve: null };
const travaux = { ...debut, rendezVous: date.rendezVous };
const diagnostic = { geste: "diagnostic" } as const;
const fin = { geste: "clore", partager: true, fichier: new File(["preuve"], "essai.png") } as const;

test("07-06 • décisions explicites dans l’ordre, double envoi et changement de cause", () => {
  expect(verifierEntretien(null,choix,false)).toEqual({ geste: "choisir", artisan: choix.artisan });
  expect(verifierEntretien(debut,choix,false)).toBeNull();
  expect(verifierEntretien(debut,date,false)).toEqual(date);
  expect(verifierEntretien(travaux,date,false)).toBeNull();
  expect(verifierEntretien(travaux,diagnostic,false)).toEqual(diagnostic);
  expect(verifierEntretien({ ...travaux, diagnostic: true },diagnostic,false)).toBeNull();
  expect(() => verifierEntretien(travaux,diagnostic,true)).toThrow();
  expect(verifierEntretien(travaux,fin,false)?.geste).toBe("clore");
  for (const action of [date,fin,diagnostic,{ ...choix, enMonNom: false },{ ...choix, artisan: "  " }]) {
    expect(() => verifierEntretien(null,action as GesteEntretien,false)).toThrow();
  }
  expect(() => verifierEntretien(debut,fin,false)).toThrow();
  for (const action of [{ ...choix, artisan: "Autre" },{ ...date, rendezVous: "2027-01-15T14:00" },
    { ...fin, partager: false },{ ...fin, fichier: new File([],"vide") },
    { ...fin, fichier: new File([new Uint8Array(4_194_305)],"long") }]) {
    expect(() => verifierEntretien(travaux,action as GesteEntretien,false)).toThrow();
  }
  for (const valeur of ["2027-02-29T10:00","2027-02-01T24:00","2027-01-15","2027-01-15T02:00Z"]) {
    expect(() => dateConvenue(valeur)).toThrow();
  }
});

test("07-06 • le bailleur ne reçoit que la preuve et l’inversion ne transfère aucun détail", () => {
  expect(vueEntretien(null,"locataire",false,false)).toEqual({ etape: "choix" });
  expect(vueEntretien(debut,"locataire",false,false)).toEqual({ etape: "date", artisan: choix.artisan });
  expect(vueEntretien(travaux,"locataire",true,false)).toMatchObject({ etape: "travaux", signaler: false });
  for (const dossier of [null,debut,travaux]) expect(vueEntretien(dossier,"bailleur",false,false)).toBeNull();
  for (const role of ["bailleur","locataire"] as const) {
    for (const preuve of ["facture","photo"] as const) {
      expect(vueEntretien({ ...travaux, preuve },role,false,false)).toEqual({ etape: "resolu", preuve });
    }
    expect(vueEntretien(travaux,role,true,true)).toEqual({ etape: "transmis" });
  }
});

test.skipIf(!url)("07-06 • choix personnel, rendez-vous, interruption, reprise et preuve sur téléphone puis ordinateur", async () => {
  const afficher = await ecranDomaine("07-incidents","banc-suivi.tsx","/essai/entretien");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    for (const width of [390,1440]) {
      const page = await navigateur.newPage({ viewport: { width, height: 844 } });
      page.setDefaultTimeout(4500);
      let vue: VueEntretien = { etape: "choix" };
      const gestes: unknown[] = [];
      await page.exposeFunction("etapePersonnelle",() => vue);
      await page.exposeFunction("transmettre",(g: GesteEntretien) => {
        gestes.push(g);
        if (g.geste === "choisir") vue = { etape: "date", artisan: g.artisan };
        if (g.geste === "dater") {
          vue = { etape: "travaux", artisan: choix.artisan, rendezVous: g.rendezVous, diagnostic: false, signaler: true };
          throw new Error("Réponse perdue");
        }
        if (g.geste === "clore") vue = { etape: "resolu", preuve: "facture" };
      });
      await afficher(page);
      const bouton = (name: string) => page.getByRole("button",{ name, exact: true });
      await page.getByLabel("Nom de mon artisan").fill(choix.artisan);
      await bouton("Confirmer mon artisan").click();
      expect(gestes).toEqual([]);
      await page.getByRole("checkbox").check();
      await bouton("Confirmer mon artisan").click();
      await page.getByLabel("Date et heure convenues",{ exact: false }).fill(date.rendezVous);
      await bouton("Enregistrer le rendez-vous").click();
      await page.getByRole("alert").waitFor();
      await page.reload();
      await page.getByText(/15\/01\/2027 à 13:45/).waitFor();
      const fichier = Buffer.from("Facture fictive");
      await page.locator('input[type="file"]').setInputFiles({ name: "preuve.pdf", mimeType: "application/pdf", buffer: fichier });
      await bouton("Partager et clore le dossier").click();
      expect(gestes).toEqual([choix,date]);
      await page.getByRole("checkbox").check();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await bouton("Partager et clore le dossier").click();
      await bouton("Consulter la preuve").click();
      await page.getByRole("link",{ name: "Télécharger la facture" }).waitFor();
      expect(gestes).toEqual([choix,date,{ geste: "clore", partager: true, taille: fichier.length }]);
      expect(await page.locator("body").innerText()).not.toContain(choix.artisan);
      await page.close();
    }
  } finally { await navigateur.close(); }
},30000);
