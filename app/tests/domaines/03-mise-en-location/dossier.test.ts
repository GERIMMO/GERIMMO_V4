import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ecranDomaine } from "../../socle/navigateur";
import { cycle } from "./exemple-annonce";
import { DepotDossier } from "@/domaines/03-mise-en-location/depot-dossier";
import {
  consulterPartage, orienterDepot, voirDepot,
  type ContexteDepot, type DemandeDepot, type LectureDepot,
} from "@/domaines/03-mise-en-location/dossier";

const portee = { ...cycle, offreId:randomUUID(), candidatId:randomUUID() };
const candidat: ContexteDepot = { ...portee, usage:"essai", acteur:"candidat" };
const proprietaire: ContexteDepot = { ...candidat, acteur:"proprietaire" };
const partage = { id:randomUUID(), mode:"dossierfacile", etat:"actif", accord:true } as const;
const source: LectureDepot = { ...portee, version:3, offreOuverte:true, autorise:true, visiteEffectuee:true, partage,
  piecesProposees:["I-A","I-A","I-B","I-C-1","I-D-1","I-D-2","II-C","releve_bancaire","dossier_medical"] };
const titres = ["Identité (une pièce)","Domicile (une seule pièce)","Activités professionnelles","Ressources"];
const demande = { mode:"classique", version:3 } as const;

test("la réservation seule ne donne aucun dossier, même en forçant l'ouverture", async () => {
  const ouvrir = vi.fn(async () => {});
  for (const cas of [null, { ...source, visiteEffectuee:false }, { ...source, autorise:false },
    { ...source, offreOuverte:false }, { ...source, version:0 }]) {
    const relire = async () => cas;
    const vue = await voirDepot(candidat,relire);
    expect(vue).toBeNull();
    expect(renderToStaticMarkup(createElement(DepotDossier, { vue, ouvrirAction:async () => true }))).toBe("");
    expect(await orienterDepot(candidat,demande,relire,ouvrir)).toBe(false);
    expect(await consulterPartage(proprietaire,partage.id,3,relire,ouvrir)).toBe(false);
  }
  expect(ouvrir).not.toHaveBeenCalled();
});

test("les deux modes mènent aux mêmes rubriques, sans document libre, pièce de caution ou preuve de complétude", async () => {
  const copie = { ...source, lien:"https://interdit.example.invalid/confidentiel", complet:true };
  const relire = async () => copie;
  const ouvrir = vi.fn(async () => {});
  expect(await voirDepot(candidat,relire)).toEqual({ version:3, rubriques:titres });
  const horsListe = async () => ({ ...source, piecesProposees:["II-A","II-C","releve_bancaire","assurance_habitation","I-Z"] });
  expect((await voirDepot(candidat,horsListe))?.rubriques).toEqual([]);
  for (const mode of ["classique","dossierfacile"] as const) {
    expect(await orienterDepot(candidat,{ ...demande, mode },relire,ouvrir)).toBe(true);
    expect(ouvrir).toHaveBeenLastCalledWith({
      offreId:portee.offreId, candidatId:portee.candidatId, version:3, mode, rubriques:titres,
    });
  }
  for (const ajout of [{ document:"releve_bancaire" },{ lien:copie.lien },{ version:2 }]) {
    expect(await orienterDepot(candidat,{ ...demande,...ajout },relire,ouvrir)).toBe(false);
  }
  expect(ouvrir).toHaveBeenCalledTimes(2);
});

test("le propriétaire perd la consultation dès révocation, retrait, remplacement ou perte du consentement", async () => {
  for (const mode of ["classique","dossierfacile"] as const) {
    const consulter = vi.fn(async () => {});
    let courant: LectureDepot = { ...source, partage:{ ...partage, mode } };
    const relire = async () => courant;
    const lire = () => consulterPartage(proprietaire,partage.id,3,relire,consulter);
    expect(await lire()).toBe(true);
    expect(consulter).toHaveBeenCalledWith(partage.id,3);
    for (const changement of [{ etat:"revoque" },{ etat:"retire" },{ accord:false },{ id:randomUUID() }] as const) {
      courant = { ...source, partage:{ ...partage, mode,...changement } };
      expect(await lire()).toBe(false);
    }
    courant = { ...source, version:4 };
    expect(await lire()).toBe(false);
    courant = { ...source, partage:null };
    expect(await lire()).toBe(false);
    expect(consulter).toHaveBeenCalledTimes(1);
  }
});

test("Q127, séparation entre rôles, organisations, candidats, annonces et cycles", async () => {
  const appel = vi.fn(async () => {});
  const relire = vi.fn(async () => source);
  expect(await voirDepot({ ...candidat, usage:"reel" },relire)).toBeNull();
  expect(await orienterDepot({ ...candidat, usage:"reel" },demande,relire,appel)).toBe(false);
  expect(await consulterPartage({ ...proprietaire, usage:"reel" },partage.id,3,relire,appel)).toBe(false);
  expect(await orienterDepot(proprietaire,demande,relire,appel)).toBe(false);
  expect(await consulterPartage(candidat,partage.id,3,relire,appel)).toBe(false);
  expect(relire).not.toHaveBeenCalled();
  for (const cle of ["organisationId","lotId","evenementVacanceId","offreId","candidatId"]) {
    const echange = async () => ({ ...source, [cle]:randomUUID() });
    expect(await voirDepot(candidat,echange)).toBeNull();
    expect(await orienterDepot(candidat,demande,echange,appel)).toBe(false);
    expect(await consulterPartage(proprietaire,partage.id,3,echange,appel)).toBe(false);
  }
  expect(appel).not.toHaveBeenCalled();
});

test("à 390 px, reprendre après panne, éviter le double clic et fermer le parcours si l'accès est retiré", async () => {
  const monter = await ecranDomaine("03-mise-en-location","banc-dossier.tsx");
  const navigateur = await chromium.launch({ executablePath:process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport:{ width:390, height:844 }, hasTouch:true });
    let actif = true, panne = true;
    const relire = async () => ({ ...source, autorise:actif });
    const modes: string[] = [];
    await page.exposeFunction("vueDepot",() => voirDepot(candidat,relire));
    await page.exposeFunction("ouvrirDepot",(choix: DemandeDepot) => orienterDepot(candidat,choix,relire,async dto => {
      if (panne) { panne = false; throw new Error("Indisponible"); }
      modes.push(dto.mode);
    }));
    await monter(page);
    const classique = page.getByRole("button",{ name:"Utiliser mon dossier" });
    const partage = page.getByRole("button",{ name:"Partager mon dossier DossierFacile" });
    await classique.waitFor();
    expect(await page.locator("li").allTextContents()).toEqual(titres);
    expect(await page.locator("input").count()).toBe(0);
    expect(await page.locator("main").innerText()).not.toMatch(/bancaire|médical|caution|I-A|_/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    if (process.env.CAPTURES_LOYERS) await page.screenshot({
      path:join(process.env.CAPTURES_LOYERS,"dossier-390.png"), fullPage:true,
    });
    await classique.click();
    await page.getByText("Ouverture interrompue", { exact:false }).waitFor();
    await classique.evaluate(el => { (el as HTMLElement).click(); (el as HTMLElement).click(); });
    await page.getByText("Parcours ouvert", { exact:false }).waitFor();
    expect(modes).toEqual(["classique"]);
    await partage.click();
    await page.waitForFunction(() => !document.querySelector("button:disabled"));
    expect(modes).toEqual(["classique","dossierfacile"]);
    actif = false;
    await partage.click();
    await page.getByText("Le dossier n’est plus disponible.", { exact:false }).waitFor();
    expect(await page.getByRole("button").count()).toBe(0);
    expect(modes).toHaveLength(2);
  } finally { await navigateur.close(); }
}, 90000);
