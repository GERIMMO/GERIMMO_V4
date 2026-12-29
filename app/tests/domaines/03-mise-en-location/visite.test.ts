import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { ecranDomaine } from "../../socle/navigateur";
import { cycle } from "./exemple-annonce";
import { simulerVisite, voirVisites, type DemandeVisite, type Visiteur } from "@/domaines/03-mise-en-location/visite";
import type { AgendaVisites } from "@/domaines/03-mise-en-location/disponibilites";

const offre = { ...cycle, etat:"ouverte" } as const;
const a = { id:randomUUID(), debut:"2027-01-05T09:00:00.000Z", fin:"2027-01-05T09:30:00.000Z", etat:"libre" } as const;
const b = { id:randomUUID(), debut:"2027-01-05T11:00:00.000Z", fin:"2027-01-05T11:30:00.000Z", etat:"libre" } as const;
const privee = { id:randomUUID(), debut:"2027-01-05T13:00:00.000Z", fin:"2027-01-05T13:30:00.000Z",
  etat:"reservee", nom:"Privé", contact:"secret@example.invalid" } as const;
const passee = { ...a, id:randomUUID(), debut:"2026-01-05T13:00:00.000Z", fin:"2026-01-05T13:30:00.000Z" };
const agenda: AgendaVisites = { ...cycle, usage:"essai", version:4, fuseau:"Europe/Paris", plages:[b,privee,a,passee] };
const alice: Visiteur = { ...cycle, candidatId:randomUUID(), reservation:null, contactConnu:true, accueil:"entree" };
const autre: Visiteur = { ...alice, candidatId:randomUUID() };
const maintenant = new Date("2026-12-29T10:00:00Z");
const demande = { action:"reserver", version:4, destination:a.id } as const;

test("la vue ne contient que les plages libres à venir et la visite de la personne reconnue", () => {
  const vue = voirVisites(offre,agenda,alice,maintenant);
  expect(vue.libres).toEqual([a,b].map(({ id,debut,fin }) => ({ id,debut,fin })));
  expect(vue.visite).toBeNull();
  expect(JSON.stringify(vue)).not.toMatch(/Privé|secret|candidatId|organisationId|accueil/);
  const premier = simulerVisite(offre,agenda,alice,demande,maintenant);
  expect(premier.retour.succes).toBe(true);
  expect(premier.retour.vue.visite).toMatchObject({ id:a.id, accueil:"Rendez-vous à l’entrée du logement." });
  const doublon = simulerVisite(offre,premier.agenda,premier.visiteur,demande,maintenant);
  expect(doublon.agenda).toBe(premier.agenda);
  expect(doublon.retour.vue.visite).toEqual(premier.retour.vue.visite);
  const tiers = voirVisites(offre,premier.agenda,autre,maintenant);
  expect(tiers.visite).toBeNull();
  expect(JSON.stringify(tiers)).not.toContain(a.id);
  for (const destination of [a.id,privee.id,passee.id,randomUUID()]) {
    const rejet = simulerVisite(offre,premier.agenda,autre,{ ...demande, version:5, destination },maintenant);
    expect(rejet.retour.succes).toBe(false);
    expect(rejet.agenda).toBe(premier.agenda);
  }
});

test("la demande est limitée au créneau et au seul contact manquant", () => {
  const sans = { ...alice, contactConnu:false };
  const enrichie = { ...demande, contact:"visite@example.invalid" };
  const avecPiece = { ...enrichie, justificatif:"document" };
  for (const invalide of [demande,{ ...demande, contact:"invalide" },avecPiece]) {
    expect(simulerVisite(offre,agenda,sans,invalide,maintenant).retour.succes).toBe(false);
  }
  expect(simulerVisite(offre,agenda,alice,enrichie,maintenant).retour.succes).toBe(false);
  const resultat = simulerVisite(offre,agenda,sans,enrichie,maintenant);
  expect(resultat.retour.vue.contactConnu).toBe(true);
  expect(JSON.stringify(resultat.retour)).not.toContain(enrichie.contact);
});

test("déplacer remplace la visite d'un seul coup, puis annuler libère la nouvelle plage", () => {
  const initial = simulerVisite(offre,agenda,alice,demande,maintenant);
  const deplacer = { action:"deplacer", actuelle:a.id, destination:b.id, version:5 } as const;
  const annuler = { action:"annuler", actuelle:a.id, version:5 } as const;
  for (const commande of [deplacer,annuler]) {
    expect(simulerVisite(offre,initial.agenda,autre,commande,maintenant).agenda).toBe(initial.agenda);
  }
  const conflit = simulerVisite(offre,initial.agenda,initial.visiteur,{ ...deplacer, destination:privee.id },maintenant);
  expect(conflit.agenda).toBe(initial.agenda);
  expect(conflit.retour.vue.visite?.id).toBe(a.id);
  const nouvelle = simulerVisite(offre,initial.agenda,initial.visiteur,deplacer,maintenant);
  expect(nouvelle.retour.vue.visite?.id).toBe(b.id);
  expect(nouvelle.retour.vue.libres.map(p => p.id)).toEqual([a.id]);
  const fin = simulerVisite(offre,nouvelle.agenda,nouvelle.visiteur,{ ...annuler, actuelle:b.id, version:6 },maintenant);
  expect(fin.retour.vue.visite).toBeNull();
  expect(fin.retour.vue.libres.map(p => p.id)).toEqual([a.id,b.id]);
});

test("les comptes et les organisations restent séparés, même avec une référence connue. Q127 reste fermée", () => {
  const detour = { ...alice, reservation:{ candidatId:autre.candidatId, plageId:privee.id } };
  for (const personne of [detour, ...["organisationId","lotId","evenementVacanceId"].map(cle => ({ ...alice, [cle]:randomUUID() }))]) {
    expect(() => voirVisites(offre,agenda,personne,maintenant)).toThrow("dossier");
    expect(() => simulerVisite(offre,agenda,personne,demande,maintenant)).toThrow("dossier");
  }
  expect(() => simulerVisite(offre,{ ...agenda, usage:"reel" },alice,demande,maintenant)).toThrow("pas encore ouvertes");
});

test("sur téléphone, une place prise pendant le déplacement ne fait pas perdre l'ancienne visite", async () => {
  const monter = await ecranDomaine("03-mise-en-location","banc-visite.tsx");
  const navigateur = await chromium.launch({ executablePath:process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport:{ width:390, height:844 }, hasTouch:true });
    let planning = agenda;
    let personne = { ...alice, contactConnu:false };
    let panne = true;
    const actions: string[] = [];
    await page.exposeFunction("placesLibres",() => voirVisites(offre,planning,personne,maintenant));
    await page.exposeFunction("demanderVisite",(saisie: DemandeVisite) => {
      if (panne) { panne = false; throw new Error("Interruption"); }
      if (saisie.action === "deplacer") {
        const tiers = simulerVisite(offre,planning,autre,{ ...demande, destination:b.id, version:5 },maintenant);
        planning = tiers.agenda;
      }
      const operation = simulerVisite(offre,planning,personne,saisie,maintenant);
      planning = operation.agenda;
      personne = operation.visiteur;
      actions.push(saisie.action);
      return operation.retour;
    });
    await monter(page);
    const bouton = (name: string) => page.getByRole("button",{ name, exact:true });
    const choix = page.getByRole("radio");
    await choix.first().waitFor();
    expect(await choix.count()).toBe(2);
    expect(await page.locator("main input").count()).toBe(3);
    expect(await page.locator("main input[type=file]").count()).toBe(0);
    expect(await page.locator("main").innerText()).not.toMatch(/14:00|paiement|justificatif|pièce|Privé|secret/);
    await choix.first().check();
    const champ = page.getByLabel("Votre courriel pour la visite");
    await champ.fill("visite@example.invalid");
    if (process.env.CAPTURES_LOYERS) await page.screenshot({
      path:join(process.env.CAPTURES_LOYERS,"visite-390.png"), fullPage:true,
    });
    await bouton("Réserver").click();
    await page.getByText("Réponse interrompue", { exact:false }).waitFor();
    expect(await champ.inputValue()).toBe("visite@example.invalid");
    await bouton("Réserver").click();
    await bouton("Déplacer").click();
    expect(await champ.count()).toBe(0);
    await choix.check();
    await bouton("Confirmer le déplacement").click();
    await page.getByText("Votre visite est conservée", { exact:false }).waitFor();
    expect(await page.locator("main").innerText()).toContain("10:00");
    expect(personne.reservation?.plageId).toBe(a.id);
    await bouton("Déplacer").click();
    await page.getByText("Aucune place libre pour le moment.").waitFor();
    await bouton("Retour").click();
    await bouton("Annuler la visite").click();
    await bouton("Confirmer l’annulation").click();
    await bouton("Réserver").waitFor();
    expect(await champ.count()).toBe(0);
    expect(await choix.count()).toBe(1);
    expect(actions).toEqual(["reserver","deplacer","annuler"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally { await navigateur.close(); }
}, 90000);
