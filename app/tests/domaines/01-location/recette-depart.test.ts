import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { chromium, type Page } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, nouveauCompte, session } from "./banc-signature";
import { url } from "./banc-paiement";
import { situation } from "./banc-constat";
import { bancDepart } from "./banc-depart";
import { bancRestitution } from "./banc-reglement";
import { observations } from "./banc-occupation";
import { assemblerEcran } from "./navigateur";
import { enregistrerNotification, suivreOccupation } from "@/socle/notification-conge";
import { traiterUneLivraison } from "@/socle/evenements";
import { ajouterMois } from "@/lib/delai-conge-bailleur";
import type { NotificationConge } from "@/domaines/01-location/notification";

type Entree = Awaited<ReturnType<typeof situation>>;

async function preparerColocation(pool: Pool) {
  const b = await situation(pool, 300);
  const { organisationId, bailId } = b.c;
  const compteA = await nouveauCompte(pool, organisationId, "locataire");
  const a = randomUUID();
  await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Test','A')",
    [a, organisationId, compteA]);
  await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
    [organisationId, bailId, a]);
  const { rows: [personnes] } = await pool.query(
    `select b.locataire_principal as principal, p.id as bailleur from public.baux b join public.persons p
      on p.organization_id=b.organization_id and p.account_id=$2 where b.id=$1`, [bailId, b.bailleur]);
  const empreinte = await b.signerLesDeux();
  session.compte = compteA;
  await b.signer(b.attester(empreinte).preuveId);
  expect(await b.copie()).toContain("A Test");
  session.compte = b.bailleur;
  return { b, a, compteA, principal: personnes.principal as string, proprietaire: personnes.bailleur as string };
}

async function donnerConge(
  pool: Pool, b: Entree, proprietaire: string, auteurId: string, sortantId: string, depart: string,
) {
  const c = { ...b.c, congeId: randomUUID() };
  const acteId = randomUUID();
  const recueLe = ajouterMois(depart, -3);
  const n: NotificationConge = {
    ...c, acteId, lotId: b.dossier.lotId, signeLe: recueLe, signatureVerifiee: true, auteur: "locataire",
    sortantId, auteurId, regime: "nu", reduction: null,
    receptions: [{ personneId: proprietaire, compteId: b.bailleur, mode: "recepisse", presentation: null, remise: {
      ...c, acteId, auteurId, destinataireId: b.bailleur, mode: "recepisse", recueLe, preuveId: randomUUID(), verifiee: true,
    } }],
  };
  const notifier = () => enregistrerNotification(pool, c, async () => n);
  const id = await notifier();
  expect(id).toBeTruthy();
  expect(await notifier()).toBe(id);
  await suivreOccupation(pool, c, async () => ({ ...c, dernierJourOccupe: depart, remplacement: null }));
}

async function verifierLargeurs(page: Page) {
  for (const width of [1366, 768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
}

async function telecharger(page: Page, name: string) {
  const [fichier] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("button", { name, exact: true }).click(),
  ]);
  return readFileSync(await fichier.path(), "utf8");
}

test.skipIf(!url)("recette départ SQL, R9 et R10, congés, sortie mobile, clés, panne et reprise entre deux organisations", () => avecBase(async pool => {
  const autre = await bancRestitution(pool);
  await autre.livrer();
  await autre.etablir();
  const temoin = await autre.telecharger();
  const { b, a, compteA, principal, proprietaire } = await preparerColocation(pool);
  const { organisationId, bailId } = b.c;
  const occupation = observations(pool, { ...b.c, lotId: b.dossier.lotId }, b.jour);

  // A part seul. Le bail continue pour B qui rendra les dernières clés.
  const departA = ajouterMois(b.jour, -2);
  await donnerConge(pool, b, proprietaire, compteA, a, departA);
  expect(await occupation.enregistrer(occupation.preuve(a, departA))).toBeNull();
  await pool.query(`update public.bail_personnes set date_depart=$4
    where organization_id=$1 and bail_id=$2 and person_id=$3`, [organisationId, bailId, a, departA]);
  await donnerConge(pool, b, proprietaire, b.locataire, principal, b.jour);
  expect(await occupation.faits()).toEqual([]);
  const sortie = await bancDepart(pool, true, b);
  const r = await bancRestitution(pool, false, sortie);
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const mobile = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    mobile.setDefaultTimeout(5000);
    const afficherSortie = await assemblerEcran("banc-sortie.tsx");
    await mobile.exposeFunction("lire", sortie.lire);
    await mobile.exposeFunction("telecharger", sortie.copie);
    await mobile.exposeFunction("signer", async (empreinte: string) => {
      if ((await sortie.lire()).empreinte !== empreinte) throw new Error("Autre version");
      const [id, bis] = await Promise.all([r.terminer(), r.terminer()]);
      if (!id || id !== bis) throw new Error("Sortie incohérente");
      return sortie.lire();
    });
    await afficherSortie(mobile);
    await mobile.getByText(/Rayure près du mur/).waitFor();
    await verifierLargeurs(mobile);
    await mobile.getByRole("checkbox").check();
    await mobile.getByRole("button", { name: "Signer", exact: true }).click();
    await mobile.getByText(/Exemplaire remis/).waitFor();
    expect(await telecharger(mobile, "Télécharger mon exemplaire")).toBe(await sortie.copie());
    const faits = await sortie.faits();
    expect(faits.filter(f => f.type === "conge.enregistre")).toHaveLength(2);
    const signatures = faits.filter(f => f.type === "edl_sortie.signe");
    expect(signatures).toHaveLength(1);
    expect(faits).toHaveLength(3);

    // Simuler la panne après une écriture dans la transaction de livraison
    // de 00. Aucun dossier partiel ne doit survivre.
    const evenement = signatures[0].id;
    const nombreDossiers = async () => (await pool.query(
      "select 1 from socle.restitutions_depot where organization_id=$1 and bail_id=$2", [organisationId, bailId])).rowCount;
    let insertionEffectuee = false;
    const panne = await traiterUneLivraison(pool, organisationId, "01", "edl_sortie.signe", async (db, fait) => {
      const ajout = await db.query(`insert into socle.restitutions_depot(organization_id,bail_id,edl_id,sortie_id)
        values ($1,$2,$3,$4)`, [organisationId, bailId, fait.donnees.edl_id, fait.id]);
      insertionEffectuee = ajout.rowCount === 1;
      throw new Error("Panne fictive · 5 rue du Départ");
    });
    expect(insertionEffectuee).toBe(true);
    expect(panne).toBe("echec");
    expect(await nombreDossiers()).toBe(0);
    expect(await r.livrer()).toBe("vide");
    expect(await occupation.faits()).toEqual([]);

    // La vacance n'attend pas la reprise. La même preuve de clés sert
    // également au calcul du délai de restitution, sans seconde saisie.
    session.compte = b.bailleur;
    const cles = occupation.preuve(null);
    const departB = occupation.preuve(principal);
    expect(await occupation.enregistrer(departB)).toBeNull();
    const [vacance, bis] = await Promise.all([occupation.enregistrer(cles), occupation.enregistrer(cles)]);
    expect(vacance).toBeTruthy();
    expect(bis).toBe(vacance);
    expect(await occupation.faits()).toHaveLength(1);
    expect(await nombreDossiers()).toBe(0);
    r.archive.suivi.dossier.remise = { ...b.c, lotId: cles.lotId, le: cles.le,
      preuveId: cles.preuveId, definitiveVerifiee: cles.verifie };

    await pool.query("select socle.reprendre($1,$2,'01','RECETTE-44')", [organisationId, evenement]);
    expect(await r.livrer()).toBe("succes");
    expect(await r.livrer()).toBe("vide");
    expect(await nombreDossiers()).toBe(1);
    const { rows: journal } = await pool.query(
      "select * from socle.journal where organization_id=$1 and evenement_id=$2 and domaine='01' order by numero",
      [organisationId, evenement]);
    expect(journal.map(l => l.etat)).toEqual(["attente", "echec", "reprise", "succes"]);
    expect(JSON.stringify(journal)).toContain("RECETTE-44");
    expect(JSON.stringify(journal)).not.toContain("rue du Départ");
    const remise = r.archive.suivi.dossier.remise;
    r.archive.suivi.dossier.remise = null;
    await expect(r.etablir()).rejects.toThrow("incomplet");
    await expect(r.telecharger()).rejects.toThrow("indisponible");
    r.archive.suivi.dossier.remise = remise;

    const dossier = await r.etablir();
    expect(await r.etablir()).toBe(dossier);
    expect((await r.lire())?.calcul.premier.duCentimes).toBe(71000);
    expect((await sortie.faits()).some(f => f.type === "depot.restitue")).toBe(false);
    const preuve = r.attestation(dossier);
    const reglement = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    reglement.setDefaultTimeout(5000);
    const afficherDepot = await assemblerEcran("banc-restitution.tsx");
    await reglement.exposeFunction("lire", r.lire);
    await reglement.exposeFunction("telecharger", r.telecharger);
    await reglement.exposeFunction("constater", async () => {
      await r.verser(preuve);
      return r.lire();
    });
    await afficherDepot(reglement);
    await reglement.getByText(/Retenue validée 90,00/).waitFor();
    await reglement.getByRole("button", { name: "Enregistrer le règlement" }).click();
    await reglement.getByText("Restitution réglée.").waitFor();
    expect(await r.verser(preuve)).toBeTruthy();
    session.compte = b.locataire;
    await afficherDepot(reglement);
    await reglement.getByText(/710,00/).waitFor();
    await verifierLargeurs(reglement);
    const decompte = await telecharger(reglement, "Télécharger le décompte");
    expect(decompte).toContain("Dépôt reçu 800,00");
    expect(decompte).toContain("Retenue 90,00");
    expect(decompte).toContain("Solde initial 710,00");
    expect(decompte).not.toContain("null");
    expect(await telecharger(reglement, "Télécharger le justificatif 1")).toContain("Devis fictif du sol");
    expect(await nombreDossiers()).toBe(1);
    expect((await sortie.faits()).map(f => f.type).sort()).toEqual([
      "conge.enregistre", "conge.enregistre", "depot.restitue", "edl_sortie.signe", "lot.vacant",
    ]);

    // Le compte actif change avant un nouveau téléchargement. Les pages
    // déjà ouvertes ne donnent aucun droit au prochain appel du serveur.
    for (const compte of [compteA, autre.b.locataire, autre.b.bailleur]) {
      session.compte = compte;
      await expect(sortie.copie()).rejects.toThrow("Accès");
      await expect(r.telecharger(r.documentId)).rejects.toThrow("Accès");
      await expect(r.verser(preuve)).rejects.toThrow("Accès");
    }
    await reglement.getByRole("button", { name: "Télécharger le justificatif 1" }).click();
    await reglement.getByRole("alert").waitFor();
    expect(await autre.telecharger()).toBe(temoin);
  } finally { await navigateur.close(); }
}), 60_000);
