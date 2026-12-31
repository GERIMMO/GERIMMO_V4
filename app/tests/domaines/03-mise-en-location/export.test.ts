import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { crc32, inflateRawSync } from "node:zlib";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { beforeAll, expect, test } from "vitest";
import { ecranDomaine } from "../../socle/navigateur";
import { exporterAnnonce, type ActionExport, type LectureExport } from "@/domaines/03-mise-en-location/export";
import { cycle, jour, offre, conditions, diagnostic } from "./exemple-annonce";

const origine = "https://visites.example.invalid";
const visite = { ...cycle, codePublic:"OffreFictive5874", active:true };
const lien = origine + "/visites/" + visite.codePublic;
const lecture: LectureExport = { source:offre, aujourdHui:jour, etat:"ouverte", supportCompatible:true,
  visite, photos:[] };

beforeAll(async () => {
  const jpeg = await sharp({ create:{ width:18, height:12, channels:3, background:"ivory" } })
    .withMetadata().jpeg().toBuffer();
  expect((await sharp(jpeg).metadata()).exif).toBeDefined();
  const photo = { ...cycle, autorisee:true, jpeg, nom:"famille-privee.jpg" };
  lecture.photos = [photo];
});

function obtenir(action: ActionExport, donnees: LectureExport | null = lecture) {
  return exporterAnnonce(cycle, action, origine, async () => donnees);
}

// Relire les données réellement compressées, comme dans le test d'export complet.
function lire(zip: Buffer) {
  const fichiers = new Map<string,Buffer>();
  let p = 0;
  while (zip.readUInt32LE(p) === 0x04034b50) {
    const taille = zip.readUInt32LE(p+18);
    const finNom = p + 30 + zip.readUInt16LE(p+26);
    const nom = zip.toString("utf8",p+30,finNom);
    const debut = finNom + zip.readUInt16LE(p+28);
    const donnees = zip.subarray(debut,debut+taille);
    const brut = zip.readUInt16LE(p+8) === 8 ? inflateRawSync(donnees) : donnees;
    expect(crc32(brut) >>> 0).toBe(zip.readUInt32LE(p+14));
    fichiers.set(nom,brut);
    p = debut + taille;
  }
  expect(zip.readUInt32LE(p)).toBe(0x02014b50);
  return fichiers;
}

test("les trois supports ont les mêmes montants, mentions et lien, seules les images publiques sortent", async () => {
  const copie = await obtenir("copier");
  const dossier = await obtenir("telecharger");
  if (copie.type !== "copier" || dossier.type !== "telecharger") throw new Error("Export refusé");
  const fichiers = lire(Buffer.from(dossier.archive));
  expect([...fichiers.keys()]).toEqual(["annonce.txt","energie.png","climat.png","photo-1.jpg","annonce.html"]);
  expect(fichiers.get("annonce.txt")?.toString()).toBe(copie.texte);
  const html = fichiers.get("annonce.html")!.toString();
  for (const mention of ["820 € par mois charges comprises","760 €","60 €","800 €","85 € TTC",
    "Énergie · Classe D","Climat · Classe B","910 €","Géorisques",lien]) {
    expect(copie.texte).toContain(mention);
    expect(html).toContain(mention);
  }
  expect(html + copie.texte).not.toMatch(/famille|adresse|Confidentielle|secret@|script|organisationId/);
  expect(html).not.toContain(cycle.lotId);
  for (const nom of ["energie.png","climat.png","photo-1.jpg"]) {
    expect(html).toContain('src="' + nom + '"');
    const image = await sharp(fichiers.get(nom)!).metadata();
    expect(image.format).toBe(nom.endsWith(".png") ? "png" : "jpeg");
    expect(image.exif).toBeUndefined();
  }
  expect(fichiers.get("energie.png")).not.toEqual(fichiers.get("climat.png"));
  expect(await obtenir("telecharger")).toEqual(dossier);
});

test("une modification, un retrait ou une échéance bloque les deux sorties sans ancien contenu de secours", async () => {
  const photo = lecture.photos[0];
  const defauts: (LectureExport | null)[] = [null, { ...lecture, etat:"suspendue" }, { ...lecture, etat:"retenue" },
    { ...lecture, supportCompatible:false }, { ...lecture, visite:{ ...visite, active:false } },
    { ...lecture, visite:{ ...visite, codePublic:"../secret?cle=1" } },
    { ...lecture, photos:[{ ...photo, autorisee:false }] },
    { ...lecture, photos:[{ ...photo, jpeg:Buffer.from("privé") }] },
    { ...lecture, source:{ ...offre, conditions:{ ...conditions, baseCentimes:80001 } } },
    { ...lecture, source:{ ...offre, diagnostic:{ ...diagnostic, valableJusquAu:jour } } },
  ];
  for (const cle of ["organisationId","lotId","evenementVacanceId","revision"] as const) {
    const autre = { [cle]:cle === "revision" ? 9 : randomUUID() };
    defauts.push({ ...lecture, photos:[photo,{ ...photo,...autre }] },
      { ...lecture, visite:{ ...visite,...autre } },
      { ...lecture, source:{ ...offre, fiche:{ ...offre.fiche,...autre } } });
  }
  for (const erreur of defauts) {
    for (const action of ["copier","telecharger"] as const) {
      expect(await obtenir(action,erreur)).toEqual({ type:"refus", motifs:expect.arrayContaining([expect.any(String)]) });
    }
  }
  expect((await obtenir("copier")).type).toBe("copier");
});

test("une interruption ne laisse pas de fichier partiel et le lien est produit sur l'origine de confiance", async () => {
  await expect(exporterAnnonce(cycle, "telecharger", origine, async () => { throw new Error("Panne"); }))
    .rejects.toThrow("Panne");
  expect((await obtenir("telecharger")).type).toBe("telecharger");
  for (const adresse of ["http://exemple.invalid","https://secret@exemple.invalid",origine + "/prive"]) {
    expect((await exporterAnnonce(cycle,"copier",adresse,async () => lecture)).type).toBe("refus");
  }
});

test("à 390 px, les deux boutons relisent la source et annoncent les échecs sans publier", async () => {
  const monter = await ecranDomaine("03-mise-en-location","banc-export.tsx");
  const navigateur = await chromium.launch({ executablePath:process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport:{ width:390, height:844 }, hasTouch:true });
    let actif = true, panne = true;
    const copies: string[] = [];
    await page.exposeFunction("copieFictive",(texte: string) => { copies.push(texte); });
    await page.addInitScript(() => Object.defineProperty(navigator,"clipboard",{
      value:{ writeText:(texte: string) => (window as unknown as { copieFictive: (valeur: string) => Promise<void> }).copieFictive(texte) },
    }));
    await page.exposeFunction("obtenirAction",async (action: ActionExport) => {
      if (panne) throw new Error("Erreur interne");
      const resultat = await obtenir(action, actif ? lecture : null);
      return resultat.type === "telecharger" ? { ...resultat, archive:Array.from(resultat.archive) } : resultat;
    });
    await monter(page);
    const copier = page.getByRole("button", { name:"Copier l’annonce" });
    const charger = page.getByRole("button", { name:"Télécharger le dossier de publication" });
    await copier.click();
    await page.getByText("Opération impossible", { exact:false }).waitFor();
    expect(copies).toEqual([]);
    panne = false;
    await copier.click();
    await page.getByText("Texte copié", { exact:false }).waitFor();
    const [fichier] = await Promise.all([page.waitForEvent("download"), charger.click()]);
    expect(fichier.suggestedFilename()).toBe("annonce.zip");
    const archive = lire(await readFile(await fichier.path()));
    expect(copies).toEqual([archive.get("annonce.txt")!.toString()]);
    actif = false;
    await copier.click();
    await page.getByText("Rouvrez la version actuelle", { exact:false }).waitFor();
    expect(copies).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally { await navigateur.close(); }
}, 90000);
