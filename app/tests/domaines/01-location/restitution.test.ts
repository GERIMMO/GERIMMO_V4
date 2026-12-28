import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, nouveauCompte, session } from "./banc-signature";
import { bancRestitution } from "./banc-reglement";
import { url } from "./banc-paiement";
import { assemblerEcran } from "./navigateur";

test.skipIf(!url)("restitution SQL, R10, 800 moins 90, un seul fait après paiement de 710 euros", () => avecBase(async pool => {
  const r = await bancRestitution(pool, false);
  expect(await r.livrer()).toBe("vide");
  await r.terminer();
  expect(await r.b.faits()).toMatchObject([{ type: "edl_sortie.signe" }]);
  expect((await Promise.all([r.livrer(), r.livrer()])).sort()).toEqual(["succes", "vide"]);
  expect(await r.lire()).toBeNull();
  session.compte = r.b.bailleur;
  await expect(r.verser(randomUUID())).rejects.toThrow("Décompte");
  const [un, deux] = await Promise.all([r.etablir(), r.etablir()]);
  expect(un).toBe(deux);
  expect(await r.lire()).toMatchObject({
    paye: false, termine: false, calcul: { decompte: { depotRecuCentimes: 80000, degradationsCentimes: 9000 },
      premier: { duCentimes: 71000 } },
  });
  expect(await r.b.faits()).toHaveLength(1);
  const preuve = r.attestation(un);
  const [id, bis] = await Promise.all([r.verser(preuve), r.verser(preuve)]);
  expect(id).toBeTruthy();
  expect(bis).toBe(id);
  expect(await r.verser(preuve)).toBe(id);
  await expect(r.verser(r.attestation(un))).rejects.toThrow("soldé");
  const faits = await r.b.faits();
  expect(faits).toHaveLength(2);
  expect(faits).toContainEqual({ id, type: "depot.restitue", cle: un,
    donnees: { restitution_id: un, bail_id: r.cible.bailId } });
  const { rows } = await pool.query("select domaine from socle.livraisons where evenement_id=$1 order by domaine", [id]);
  expect(rows.map(l => l.domaine)).toEqual(["02", "05"]);
  expect((await pool.query("select 1 from socle.reglements_depot where restitution_id=$1", [un])).rowCount).toBe(1);
  session.compte = r.b.locataire;
  const vue = await r.lire();
  expect(vue).toMatchObject({ paye: true, termine: true, calcul: { premier: { regleLe: r.b.jour } } });
  expect(JSON.stringify(vue)).not.toContain(preuve);
  expect(await r.telecharger()).not.toContain(preuve);
  expect(await r.telecharger(r.documentId)).toBe("Devis fictif du sol · 120 euros");
}));

test.skipIf(!url)("restitution SQL, décompte à zéro conservé sans créer de faux paiement", () => avecBase(async pool => {
  const r = await bancRestitution(pool);
  r.archive.suivi.dossier.depotRecuCentimes = 9000;
  await r.livrer();
  const id = await r.etablir();
  expect(await r.lire()).toMatchObject({ termine: true, paye: false, calcul: { premier: { duCentimes: 0 } } });
  await expect(r.verser(r.attestation(id, { principalCentimes: 0 }))).rejects.toThrow("Preuve");
  await expect(r.verser(r.attestation(id))).rejects.toThrow("Solde");
  session.compte = r.b.locataire;
  expect(await r.telecharger()).toContain("Solde initial 0,00");
  expect(await r.b.faits()).toHaveLength(1);
  expect((await pool.query("select 1 from socle.reglements_depot where restitution_id=$1", [id])).rowCount).toBe(0);
}));

test.skipIf(!url)("restitution SQL, refus du mauvais constat et des documents absents ou remplacés", () => avecBase(async pool => {
  const r = await bancRestitution(pool);
  await r.livrer();
  const original = structuredClone(r.archive);
  for (const modif of [{ entreeId: randomUUID() }, { edlId: randomUUID() }, { lotId: randomUUID() },
    { ecarts: [r.b.grille.pieces[0].elements[1].id] }]) {
    r.archive.suivi.dossier = { ...original.suivi.dossier, ...modif };
    await expect(r.etablir()).rejects.toThrow("constats");
  }
  r.archive.suivi.dossier = original.suivi.dossier;
  r.archive.pieces = [];
  await expect(r.etablir()).rejects.toThrow("Justificatif");
  r.archive.pieces = [{ ...original.pieces[0], communicable: false }];
  await expect(r.etablir()).rejects.toThrow("Justificatif");
  expect(await r.lire()).toBeNull();
  r.archive.pieces = original.pieces;
  await r.etablir();
  const copie = await r.telecharger();
  r.archive.pieces[0].texte = "Remplacement";
  await expect(r.etablir()).rejects.toThrow("figé");
  expect(await r.telecharger(r.documentId)).toContain("Devis fictif");
  expect(await r.telecharger()).toBe(copie);
}));

test.skipIf(!url)("restitution SQL, preuve effective du bon montant, du même bail et des bons bénéficiaires", () => avecBase(async pool => {
  const r = await bancRestitution(pool);
  await r.livrer();
  const id = await r.etablir();
  await expect(r.verser(randomUUID())).rejects.toThrow("Preuve");
  for (const modif of [
    { organisationId: randomUUID() }, { bailId: randomUUID() }, { lotId: randomUUID() }, { edlId: randomUUID() },
    { restitutionId: randomUUID() }, { principalCentimes: 71001 }, { majorationCentimes: 1 }, { le: "2099-12-31" },
    { le: "2020-01-01" }, { beneficiaires: [randomUUID()] }, { reglementEffectifVerifie: false },
  ]) await expect(r.verser(r.attestation(id, modif))).rejects.toThrow();
  expect((await pool.query("select 1 from socle.reglements_depot where restitution_id=$1", [id])).rowCount).toBe(0);
  expect(await r.b.faits()).toHaveLength(1);
  expect(await r.verser(r.attestation(id))).toBeTruthy();
}));

test.skipIf(!url)("restitution SQL, différer le fait jusqu’au règlement du reliquat de charges", () => avecBase(async pool => {
  const r = await bancRestitution(pool);
  await r.livrer();
  const suivi = r.archive.suivi;
  suivi.collectif = true;
  const piece = { ...r.cible, documentId: randomUUID(), verifie: true };
  suivi.provision = { ...piece, montantCentimes: 16000, valideePar: r.b.bailleur, approbation: null };
  r.archive.pieces.push({ ...piece, texte: "Arrêté provisoire", communicable: true });
  const id = await r.etablir();
  const versement = r.attestation(id, { principalCentimes: 55000 });
  expect(await r.verser(versement)).toBeNull();
  expect(await r.b.faits()).toHaveLength(1);
  const comptes = { ...piece, documentId: randomUUID() };
  const charges = { ...piece, documentId: randomUUID(), ligneId: "charges", montantCentimes: 3500, valideePar: r.b.bailleur };
  suivi.provision.approbation = { ...comptes, le: r.b.jour, retenue: charges };
  r.archive.pieces.push({ ...comptes, texte: "Approbation", communicable: true },
    { ...charges, texte: "Charges définitives", communicable: true });
  expect(await r.etablir()).toBe(id);
  expect(await r.lire()).toMatchObject({ termine: false, calcul: { second: { duCentimes: 12500 } } });
  expect(await r.b.faits()).toHaveLength(1);
  const final = r.attestation(id, { terme: "regularisation", principalCentimes: 12500 });
  expect(await r.verser(final)).toBeTruthy();
  expect(await r.lire()).toMatchObject({ termine: true, paye: true });
  expect(await r.b.faits()).toHaveLength(2);
}));

test.skipIf(!url)("restitution SQL, R4, aucune pièce ou opération pour un autre bail ou un rôle révoqué", () => avecBase(async pool => {
  const r = await bancRestitution(pool);
  await r.livrer();
  const id = await r.etablir();
  const preuve = r.attestation(id);
  const autre = await bancRestitution(pool);
  for (const compte of [autre.b.bailleur, autre.b.locataire, await nouveauCompte(pool, r.cible.organisationId, "garant"), ""]) {
    session.compte = compte;
    await expect(r.etablir()).rejects.toThrow("Accès");
    await expect(r.verser(preuve)).rejects.toThrow("Accès");
    await expect(r.lire()).rejects.toThrow("Accès");
    await expect(r.telecharger()).rejects.toThrow("Accès");
    await expect(r.telecharger(r.documentId)).rejects.toThrow("Accès");
  }
  session.compte = r.b.locataire;
  await expect(r.telecharger(autre.documentId)).rejects.toThrow("Justificatif");
  await expect(r.verser(preuve)).rejects.toThrow("Accès");
  await expect(r.etablir()).rejects.toThrow("Accès");
  await pool.query("update public.persons set account_id=null where organization_id=$1 and account_id=$2",
    [r.cible.organisationId, r.b.locataire]);
  await expect(r.telecharger(r.documentId)).rejects.toThrow("Parties");
  expect(await r.b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("restitution SQL, un événement rattaché à un autre bail échoue sans dossier ni donnée privée dans le journal", () => avecBase(async pool => {
  const r = await bancRestitution(pool, false);
  const faux = randomUUID();
  const { rows: [fait] } = await pool.query("select socle.emettre($1,'edl_sortie.signe',$2,$3) as id",
    [r.cible.organisationId, faux, { edl_id: faux, bail_id: randomUUID() }]);
  expect(await r.livrer()).toBe("echec");
  const { rows } = await pool.query("select * from socle.journal where evenement_id=$1 and domaine='01' order by numero", [fait.id]);
  expect(rows.map(l => l.etat)).toEqual(["attente", "echec"]);
  expect(JSON.stringify(rows)).not.toContain("Sortie indisponible");
  expect(JSON.stringify(rows)).not.toContain("rue du Départ");
  expect((await pool.query("select 1 from socle.restitutions_depot where organization_id=$1",
    [r.cible.organisationId])).rowCount).toBe(0);
  await r.terminer();
  expect(await r.livrer()).toBe("succes");
  expect(await r.livrer()).toBe("vide");
}));

test.skipIf(!url)("restitution SQL, RLS sans droits clients et retour interdit dès la livraison", () => avecBase(async pool => {
  const r = await bancRestitution(pool);
  for (const table of ["socle.restitutions_depot", "socle.reglements_depot"]) {
    for (const role of ["anon", "authenticated", "service_role"]) {
      const { rows } = await pool.query(`select relrowsecurity and not
        has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class where oid=$2::regclass`, [role, table]);
      expect(rows).toEqual([{ isole: true }]);
    }
  }
  await r.livrer();
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221141352_socle_restitution_depot.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
  expect(await r.lire()).toBeNull();
}));

test.skipIf(!url)("restitution SQL, le bailleur reprend après une réponse perdue, le locataire télécharge sur mobile", () => avecBase(async pool => {
  const r = await bancRestitution(pool);
  await r.livrer();
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const afficher = await assemblerEcran("banc-restitution.tsx");
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    await page.exposeFunction("lire", r.lire);
    await page.exposeFunction("telecharger", r.telecharger);
    let preuve = "";
    let perdu = true;
    await page.exposeFunction("constater", async () => {
      await r.verser(preuve);
      if (perdu) { perdu = false; throw new Error("Réponse perdue sur le banc"); }
      return r.lire();
    });
    await afficher(page);
    await page.getByText("Aucun décompte disponible pour le moment.").waitFor();
    const id = await r.etablir();
    preuve = r.attestation(id);
    const bouton = (name: string) => page.getByRole("button", { name, exact: true });
    await afficher(page);
    await page.getByText(/Retenue validée 90,00/).waitFor();
    await bouton("Enregistrer le règlement").click();
    await page.getByRole("alert").waitFor();
    await bouton("Enregistrer le règlement").click();
    await page.getByText("Restitution réglée.").waitFor();
    session.compte = r.b.locataire;
    await afficher(page);
    await page.getByText(/710,00/).waitFor();
    expect(await bouton("Enregistrer le règlement").count()).toBe(0);
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    const lireFichier = async (nom: string) => {
      const [fichier] = await Promise.all([page.waitForEvent("download"), bouton(nom).click()]);
      return readFileSync(await fichier.path(), "utf8");
    };
    expect(await lireFichier("Télécharger le décompte")).toBe(await r.telecharger());
    expect(await lireFichier("Télécharger le justificatif 1")).toBe("Devis fictif du sol · 120 euros");
    expect(await r.b.faits()).toHaveLength(2);
  } finally { await navigateur.close(); }
}), 30_000);
