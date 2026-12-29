import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { disponibilites, preparerPlage, type AgendaVisites, type DemandePlage } from "@/domaines/03-mise-en-location/disponibilites";
import { ecranDomaine } from "../../socle/navigateur";
import { cycle } from "./exemple-annonce";

const offre = { ...cycle, etat:"ouverte" } as const;
const libre = { id:randomUUID(), debut:"2027-01-05T09:00:00.000Z", fin:"2027-01-05T09:30:00.000Z", etat:"libre" } as const;
const reservee = { id:randomUUID(), debut:"2027-01-05T11:00:00.000Z", fin:"2027-01-05T11:30:00.000Z",
  etat:"reservee", nom:"Privé", contact:"secret@example.invalid" } as const;
const agenda: AgendaVisites = { ...cycle, usage:"essai", version:4, fuseau:"Europe/Paris", plages:[reservee,libre] };
const maintenant = new Date("2026-12-29T10:00:00Z");
const ajouter = { action:"ajouter", version:4, debut:"2027-01-05T10:00", fin:"2027-01-05T10:30" } as const;
const retirer = { action:"retirer", version:4, id:libre.id } as const;
const annuler = { action:"annuler", version:4, id:reservee.id } as const;

test("le planning reprend les créneaux triés, sans contact, sans créer de seconde plage identique", () => {
  const vue = disponibilites(offre, agenda);
  expect(vue.plages.map(p => p.id)).toEqual([libre.id,reservee.id]);
  expect(JSON.stringify(vue)).not.toMatch(/Privé|secret|organisationId/);
  expect(preparerPlage(offre,agenda,ajouter,maintenant)).toEqual({ action:"connue", id:libre.id, version:4 });
  expect(preparerPlage(offre,agenda,retirer,maintenant)).toEqual(retirer);
  expect(preparerPlage(offre,agenda,annuler,maintenant)).toEqual({ ...annuler, prevenirVisiteur:true });
  expect(() => preparerPlage(offre,agenda,{ ...retirer, id:reservee.id },maintenant)).toThrow("réservée");
  expect(() => preparerPlage(offre,agenda,{ ...annuler, id:libre.id },maintenant)).toThrow("réservée");
  expect(() => preparerPlage(offre,agenda,{ ...annuler, id:randomUUID() },maintenant)).toThrow("proposée");
});

test("l'heure locale dépend du logement, une fin inversée et une heure inexistante ou ambiguë sont refusées", () => {
  const ete = { ...ajouter, debut:"2027-07-01T10:00", fin:"2027-07-01T10:30" };
  expect(preparerPlage(offre,agenda,ete,maintenant)).toEqual({ action:"ajouter", version:4,
    debut:"2027-07-01T08:00:00.000Z", fin:"2027-07-01T08:30:00.000Z" });
  expect(preparerPlage(offre,{ ...agenda, fuseau:"Indian/Reunion" },ete,maintenant))
    .toMatchObject({ debut:"2027-07-01T06:00:00.000Z" });
  for (const debut of ["2027-02-29T14:00","2027-03-28T02:30","2027-10-31T02:30","2027-01-01T24:00",""]) {
    expect(() => preparerPlage(offre,agenda,{ ...ete, debut },maintenant)).toThrow("ambiguïté");
  }
  for (const fin of [ajouter.debut,"2027-01-05T09:59"]) {
    expect(() => preparerPlage(offre,agenda,{ ...ajouter, fin },maintenant)).toThrow("après le début");
  }
  expect(() => preparerPlage(offre,agenda,{ ...ajouter, debut:"2026-11-01T10:00" },maintenant)).toThrow("à venir");
  expect(() => preparerPlage(offre,agenda,{ ...ajouter, fin:"2027-01-05T11:00" },maintenant)).toThrow("chevauche");
});

test("Q127 ferme les visites réelles, une plage périmée ou d'un autre dossier reste inaccessible", () => {
  for (const cle of ["organisationId","lotId","evenementVacanceId"] as const) {
    const autre = { ...agenda, [cle]:randomUUID() };
    expect(() => disponibilites(offre,autre)).toThrow("planning");
    expect(() => preparerPlage(offre,autre,retirer,maintenant)).toThrow("planning");
  }
  const reel = { ...agenda, usage:"reel" } as const;
  expect(() => disponibilites(offre,reel)).toThrow("pas encore ouvertes");
  expect(() => preparerPlage(offre,reel,annuler,maintenant)).toThrow("pas encore ouvertes");
  expect(() => preparerPlage(offre,{ ...agenda, version:5 },annuler,maintenant)).toThrow("changé");
  expect(() => disponibilites({ ...offre, etat:"cloturee" },agenda)).toThrow("Actualisez");
  expect(() => disponibilites(offre,{ ...agenda, plages:[libre,libre] })).toThrow("Vérifiez");
});

test("propriétaire sur téléphone, erreur puis reprise, retrait libre et confirmation de l'annulation", async () => {
  const monter = await ecranDomaine("03-mise-en-location","banc-disponibilites.tsx");
  const navigateur = await chromium.launch({ executablePath:process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport:{ width:390, height:844 }, hasTouch:true, timezoneId:"America/New_York" });
    let planning = agenda;
    let panne = true;
    const actions: string[] = [];
    await page.exposeFunction("mesPlages",() => disponibilites(offre,planning));
    await page.exposeFunction("modifierPlage",(demande: DemandePlage) => {
      const commande = preparerPlage(offre,planning,demande,maintenant);
      if (panne) { panne = false; throw new Error("Panne fictive"); }
      actions.push(commande.action);
      const plages = [...planning.plages];
      if (commande.action === "retirer") plages.splice(plages.findIndex(p => p.id === commande.id),1);
      if (commande.action === "annuler") {
        const i = plages.findIndex(p => p.id === commande.id);
        plages[i] = { ...plages[i], etat:"libre" };
      }
      if (commande.action === "ajouter") plages.push({ id:randomUUID(), debut:commande.debut, fin:commande.fin, etat:"libre" });
      planning = { ...planning, version:planning.version+1, plages };
      return { vue:disponibilites(offre,planning), succes:true, message:"Planning actualisé." };
    });
    await monter(page);
    const bouton = (name: string) => page.getByRole("button",{ name, exact:true });
    await bouton("Ajouter une disponibilité").click();
    expect(await page.locator("main").innerText()).toContain("10:00");
    await page.getByLabel("Début").fill("2027-01-06T14:00");
    await page.getByLabel("Fin").fill("2027-01-06T13:00");
    await bouton("Enregistrer").click();
    await page.getByText("La fin doit être après le début.").waitFor();
    expect(actions).toEqual([]);
    await page.getByLabel("Fin").fill("2027-01-06T14:30");
    await bouton("Enregistrer").click();
    await page.getByText("Impossible de vérifier", { exact:false }).waitFor();
    expect(await page.getByLabel("Début").inputValue()).toBe("2027-01-06T14:00");
    expect(await page.getByLabel("Fin").inputValue()).toBe("2027-01-06T14:30");
    await bouton("Enregistrer").click();
    await page.getByText("14:30", { exact:false }).waitFor();
    await bouton("Ajouter une disponibilité").waitFor();
    await bouton("Retirer").first().click();
    await page.getByText("10:00", { exact:false }).waitFor({ state:"detached" });
    await bouton("Annuler la visite").click();
    await bouton("Garder la visite").click();
    expect(actions).toEqual(["ajouter","retirer"]);
    await bouton("Annuler la visite").click();
    await bouton("Confirmer l’annulation").waitFor();
    if (process.env.CAPTURES_LOYERS) await page.screenshot({
      path:join(process.env.CAPTURES_LOYERS,"plages-390.png"), fullPage:true,
    });
    await bouton("Confirmer l’annulation").click();
    await page.getByRole("heading", { name:"Visite réservée" }).waitFor({ state:"detached" });
    await bouton("Annuler la visite").waitFor({ state:"detached" });
    expect(await page.getByRole("heading", { name:"Disponible" }).count()).toBe(2);
    expect(await bouton("Retirer").count()).toBe(2);
    expect(actions).toEqual(["ajouter","retirer","annuler"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally { await navigateur.close(); }
}, 90000);
