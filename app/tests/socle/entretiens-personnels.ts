import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { chromium } from "@playwright/test";
import { expect } from "vitest";
import { nouveauCompte, session } from "./banc-intervention";
import { consultationTest } from "./banc-artisans";
import { missionTest } from "./banc-missions";
import { ecranDomaine } from "./navigateur";
import { lireEspace } from "@/socle/interventions/lecture";
import { executer, type Commande } from "@/socle/interventions/commandes";
import { voirEntretien } from "@/socle/entretiens-personnels";
import { factureExemple } from "@/socle/recette-exemples";
import { noterCauseDifferente } from "@/socle/imputations";
import { dansTransaction } from "@/socle/transaction";
import { livrerSuivi } from "@/socle/suivi-incidents";

const choix = { geste: "choisir", artisan: "Atelier personnel fictif", enMonNom: true } as const;
const date = { geste: "dater", rendezVous: "2027-01-15T13:45" } as const;
const pdf = Buffer.from(factureExemple(40),"base64");
const fin = { geste: "clore", partager: true, fichier: new File([new Uint8Array(pdf)],"travaux.pdf") } as const;
const locataire = { imputation: "locataire", justification: "Entretien courant fictif" } as const;
const bailleur = { imputation: "bailleur", justification: "Cause différente constatée" } as const;

async function preparer(pool: Pool) {
  const b = await consultationTest(pool,false);
  const dossier = b.dossier;
  session.compte = b.bailleur;
  await executer(pool,{ action: "qualifier", dossier, decision: locataire });
  session.compte = b.locataire;
  const agir = (geste: Extract<Commande,{action:"entretien"}>["geste"]) => {
    const operation = { choisir: choix, dater: date, clore: fin, diagnostic: { geste: "diagnostic" } as const };
    return executer(pool,{ ...operation[geste], action: "entretien", dossier });
  };
  const ouvrir = (role: "locataire" | "bailleur") => executer(pool,{ action: "preuveEntretien", dossier, role });
  return { ...b, agir, ouvrir };
}

export async function verifierDroitsEntretien(pool: Pool) {
  const autre = await preparer(pool);
  const b = await preparer(pool);
  const { agir, ouvrir, dossier } = b;
  await expect(agir("dater")).rejects.toThrow();
  await Promise.all([agir("choisir"),agir("choisir")]);
  await expect(ouvrir("locataire")).rejects.toThrow("refusé");
  await Promise.all([agir("dater"),agir("dater")]);
  await expect(executer(pool,{ action: "entretien", dossier, ...fin,
    fichier: new File(["%PDF-1.4 incomplet"],"piece.pdf",{ type: "application/pdf" }) })).rejects.toThrow();
  expect(await voirEntretien(pool,dossier,"locataire")).toMatchObject({ etape: "travaux", artisan: choix.artisan });
  const colocataire = await nouveauCompte(pool,b.org,"locataire");
  const personne = randomUUID();
  await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Essai','Colocataire')",
    [personne,b.org,colocataire]);
  session.compte = colocataire;
  await expect(voirEntretien(pool,dossier,"locataire")).rejects.toThrow("refusé");
  await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
    [b.org,b.bailId,personne]);
  expect(await voirEntretien(pool,dossier,"locataire")).toBeNull();
  session.compte = b.bailleur;
  const vue = async () => {
    const resultat = await lireEspace(pool,{ role: "bailleur", organisationId: b.org });
    if (resultat.role !== "bailleur") throw new Error("Espace attendu");
    return resultat;
  };
  expect((await vue()).dossiers[0].entretien).toBeNull();
  await expect(ouvrir("bailleur")).rejects.toThrow("refusé");
  await expect(agir("clore")).rejects.toThrow("refusé");
  session.compte = b.locataire;
  await Promise.all([agir("clore"),agir("clore")]);
  await expect(executer(pool,{ action: "entretien", dossier, ...fin,
    fichier: new File([new Uint8Array(b.piece.contenu)],"piece.png") })).rejects.toThrow("autre preuve");
  for (const compte of [autre.locataire,autre.bailleur,colocataire]) {
    session.compte = compte;
    await expect(agir("choisir")).rejects.toThrow("refusé");
    await expect(ouvrir("locataire")).rejects.toThrow("refusé");
    await expect(ouvrir("bailleur")).rejects.toThrow("refusé");
  }
  session.compte = b.bailleur;
  const ecran = await vue();
  expect(ecran.dossiers[0]).toMatchObject({ repere: { clos: true, action: null },
    entretien: { etape: "resolu", preuve: "facture" } });
  for (const prive of [choix.artisan,date.rendezVous,pdf.toString("base64"),"travaux.pdf"]) {
    expect(JSON.stringify(ecran)).not.toContain(prive);
  }
  expect(await ouvrir("bailleur")).toBe("data:application/pdf;base64,"+pdf.toString("base64"));
  await expect(executer(pool,{ action: "cloture", dossier, choix: { geste: "rouvrir", numero: 1 } })).rejects.toThrow();
  expect((await pool.query("select clos_par from socle.clotures_incidents where organization_id=$1",[b.org])).rows)
    .toEqual([{ clos_par: b.locataire }]);
  expect((await pool.query("select type from socle.evenements where organization_id=$1 and type like 'facture.%'",[b.org])).rows).toEqual([]);
  // Le droit est relu à l'ouverture du document, même si la page est restée ouverte.
  session.compte = b.locataire;
  expect(await ouvrir("locataire")).toBe("data:application/pdf;base64,"+pdf.toString("base64"));
  await pool.query("update public.persons set account_id=null where organization_id=$1 and account_id=$2",[b.org,b.locataire]);
  await expect(ouvrir("locataire")).rejects.toThrow("refusé");
  const schema = "20261226145505_socle_entretiens_personnels";
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("savepoint avant");
    await expect(db.query(readFileSync(`supabase/retours-arriere/${schema}.retour.sql`,"utf8"))).rejects.toThrow("Corriger en avant");
    await db.query("rollback to avant");
    await db.query(readFileSync(`supabase/migrations/${schema}.sql`,"utf8"));
    expect((await db.query("select relrowsecurity from pg_class where oid='socle.entretiens_personnels'::regclass"))
      .rows[0].relrowsecurity).toBe(true);
    for (const role of ["anon","authenticated","service_role"]) {
      const droits = await db.query(
        "select has_table_privilege($1,'socle.entretiens_personnels','select, insert, update, delete') acces",[role]);
      expect(droits.rows[0].acces).toBe(false);
    }
    await db.query("set local role authenticated");
    await expect(db.query("select * from socle.entretiens_personnels")).rejects.toMatchObject({ code: "42501" });
  } finally { await db.query("rollback"); db.release(); }
}

export async function verifierInversions(pool: Pool) {
  const b = await preparer(pool);
  const dossier = b.dossier;
  await b.agir("choisir");
  await b.agir("dater");
  const reviser = () => executer(pool,{ action: "reviser", dossier, decision: bailleur });
  session.compte = b.bailleur;
  await expect(reviser()).rejects.toThrow("Réexamen");
  session.compte = b.locataire;
  await b.agir("diagnostic");
  await b.agir("diagnostic");
  await expect(reviser()).rejects.toThrow("refusé");
  session.compte = b.bailleur;
  // La décision et les événements sont persistants même si la livraison
  // échoue. La seconde tentative reprend sans créer un autre dossier.
  await expect(executer(pool,{ action: "reviser", dossier, decision: bailleur },async () => {
    throw new Error("Panne de livraison");
  })).rejects.toThrow("Panne de livraison");
  await reviser();
  const vue = await lireEspace(pool,{ role: "bailleur", organisationId: b.org });
  if (vue.role !== "bailleur") throw new Error("Espace attendu");
  expect(vue.dossiers).toHaveLength(2);
  const [suite,ancien] = vue.dossiers;
  expect(ancien.entretien).toEqual({ etape: "transmis" });
  expect(suite.dossier.incidentId).not.toBe(dossier.incidentId);
  expect(suite).toMatchObject({ entretien: null, decision: { initiale: bailleur }, offres: [], mission: null });
  expect(JSON.stringify(vue)).not.toContain(choix.artisan);
  const faits = (await pool.query(
    "select type from socle.evenements where organization_id=$1 and type like 'incident.%' order by type",[b.org])).rows;
  expect(faits.map(f => f.type)).toEqual(["incident.qualifie","incident.qualifie","incident.rattache",
    "incident.rattache","incident.signale","incident.signale"]);
  session.compte = b.locataire;
  await expect(b.agir("clore")).rejects.toThrow("refusé");
  await expect(executer(pool,{ action: "entretien", dossier: suite.dossier, ...choix })).rejects.toThrow("refusé");

  // Sens inverse, avec deux offres et une mission déjà acceptée par l'artisan.
  const { b: initial, a, autre, mission, repondre } = await missionTest(pool);
  await repondre({ accepte: true });
  await livrerSuivi(pool,initial.org,"artisan.choisi");
  await livrerSuivi(pool,initial.org,"intervention.acceptee");
  const depart = await initial.missions();
  await dansTransaction(pool,db => noterCauseDifferente(db,initial.dossier,mission.interventionId));
  session.compte = initial.bailleur;
  await executer(pool,{ action: "reviser", dossier: initial.dossier, decision: locataire });
  session.compte = initial.locataire;
  await executer(pool,{ action: "entretien", dossier: initial.dossier, ...choix });
  const ecran = await lireEspace(pool,{ role: "locataire", organisationId: initial.org });
  expect(ecran).toMatchObject({ dossiers: [{ entretien: { etape: "date", artisan: choix.artisan } }] });
  await expect(initial.comparer()).rejects.toThrow("refusé");
  for (const offre of [a,autre]) {
    expect(JSON.stringify(ecran)).not.toContain(offre.devisId);
    await expect(initial.choisir(offre.choix)).rejects.toThrow("refusé");
  }
  expect(await initial.missions()).toEqual(depart);
}

export async function verifierEcranEntretien(pool: Pool) {
  const b = await preparer(pool);
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const afficher = await ecranDomaine("09-rendez-vous","banc-parcours.tsx","/essai/mon-entretien");
    async function ouvrir(role: "locataire" | "bailleur") {
      const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(5000);
      await page.exposeFunction("espace",() => {
        session.compte = b[role];
        return lireEspace(pool,{ role, organisationId: b.org });
      });
      await page.exposeFunction("transmettre",(c: Commande) => {
        session.compte = b[role];
        if ("fichier" in c) c.fichier = new File([Uint8Array.from(c.fichier as unknown as number[])],"essai.png");
        return executer(pool,c);
      });
      await afficher(page);
      await page.getByText("Interventions d’essai").waitFor();
      return page;
    }
    const occupant = await ouvrir("locataire");
    const region = occupant.getByRole("region",{ name: "Entretien à la charge du locataire" });
    await region.getByLabel("Nom de mon artisan").fill(choix.artisan);
    await region.getByRole("checkbox").check();
    await region.getByRole("button",{ name: "Confirmer mon artisan" }).click();
    await region.getByLabel("Date et heure convenues",{ exact: false }).fill(date.rendezVous);
    await region.getByRole("button",{ name: "Enregistrer le rendez-vous" }).click();
    await region.getByText(/15\/01\/2027/).waitFor();
    await occupant.reload();
    await region.getByText(/15\/01\/2027/).waitFor();
    // Le même champ sert aussi à l'attestation. La preuve reste lisible sur mobile.
    const nom = "Photo" + "B".repeat(90) + "2027.png";
    await region.locator('input[type="file"]').setInputFiles({ name: nom, mimeType: "image/png", buffer: b.piece.contenu });
    const libelle = region.getByText(nom, { exact: true });
    await libelle.waitFor();
    expect(await libelle.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    expect(await occupant.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await region.getByRole("checkbox").check();
    await region.getByRole("button",{ name: "Partager et clore le dossier" }).click();
    await region.getByText(/clos le dossier/).waitFor();
    expect(await region.innerText()).not.toContain("13:45");
    expect(await region.innerText()).not.toContain(choix.artisan);
    const proprietaire = await ouvrir("bailleur");
    await proprietaire.getByRole("button",{ name: "Consulter la preuve" }).click();
    const image = proprietaire.getByAltText("Résultat de l’entretien");
    expect(await image.getAttribute("src")).toMatch(/^data:image\/jpeg;base64,/);
    const affiche = await proprietaire.locator("body").innerText();
    expect(affiche).not.toContain(choix.artisan);
    expect(affiche).not.toContain("13:45");
  } finally { await navigateur.close(); }
}
