import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { avecBase, nouveauCompte, session } from "./banc-signature";
import { bancDepart } from "./banc-depart";
import { url } from "./banc-paiement";
import { assemblerEcran } from "./navigateur";
import { comparerConstats } from "@/domaines/01-location/sortie";
import { rendreSortie } from "@/socle/exemplaire-sortie";

test("les repères résistent à une inversion, une suppression et un ajout sans confondre deux clés", () => {
  const cle = { id: "a", designation: "Porte", quantite: "1" };
  const entree = { pieces: [], compteurs: [], cles: [cle, { ...cle, id: "b" }, { ...cle, id: "c" }] };
  const sortie = { ...entree, cles: [{ ...cle, id: "c" }, { ...cle, quantite: "0" }, { ...cle, id: "d" }] };
  expect(comparerConstats(entree, sortie)).toMatchObject([
    { id: "a", evolution: "Différence à examiner", entree: { detail: "1 clé(s)" }, sortie: { detail: "0 clé(s)" } },
    { id: "b", evolution: "Non repris à la sortie", sortie: null },
    { id: "c", evolution: "Inchangé" }, { id: "d", evolution: "Ajout à la sortie", entree: null },
  ]);
  sortie.cles[0].designation = "Autre porte";
  expect(() => comparerConstats(entree, sortie)).toThrow("contradictoire");
});

test.skipIf(!url)("sortie SQL, dernière preuve en double, un fait, deux livraisons, deux exemplaires", () => avecBase(async pool => {
  const b = await bancDepart(pool);
  const copieEntree = await b.entree.copie();
  const sha = await b.figer();
  expect(await b.figer()).toBe(sha);
  b.grille.pieces[0].elements[0].observation = "Autre";
  await expect(b.figer()).rejects.toThrow("figée");
  const vue = await b.lire();
  expect(vue.entree).toEqual({ date: b.entree.dossier.etablieLe, empreinte: (await b.entree.lire()).empreinte });
  expect(vue.comparaison[0]).toMatchObject({ rubrique: "Séjour · Sol", entree: { detail: "Bon · Marque <test>" },
    sortie: { detail: "Usagé · Rayure près du mur <test>" }, evolution: "Différence à examiner" });
  expect(vue.comparaison[4]).toMatchObject({ entree: { detail: "10,25" }, sortie: { detail: "21" } });
  const premier = b.attester(sha).preuveId;
  expect(await b.signer(premier)).toBeNull();
  expect(await b.signer(premier)).toBeNull();
  expect(await b.faits()).toEqual([]);
  await expect(b.copie()).rejects.toThrow("manquantes");
  session.compte = b.locataire;
  const dernier = b.attester(sha).preuveId;
  const [un, deux] = await Promise.all([b.signer(dernier), b.signer(dernier)]);
  expect(un).toBeTruthy();
  expect(deux).toBe(un);
  await expect(b.signer(b.attester(sha).preuveId)).rejects.toThrow("indisponible");
  expect(await b.faits()).toEqual([{ id: un, type: "edl_sortie.signe", cle: b.visiteId,
    donnees: { edl_id: b.visiteId, bail_id: b.c.bailId } }]);
  const { rows } = await pool.query("select domaine from socle.livraisons where evenement_id=$1 order by domaine", [un]);
  expect(rows.map(r => r.domaine)).toEqual(["01", "11"]);
  const copie = await b.copie();
  expect(copie).toContain(sha);
  expect(copie).toContain("Rayure près du mur &lt;test&gt;");
  expect(copie).toContain("5 rue du Départ");
  expect(copie).toContain(b.entree.dossier.etablieLe);
  session.compte = b.bailleur;
  expect(await b.copie()).toBe(copie);
  expect(await b.entree.copie()).toBe(copieEntree);
  expect((await pool.query("select 1 from socle.signatures_sortie where bail_id=$1 and remis_le is not null",
    [b.c.bailId])).rowCount).toBe(2);
}));

test.skipIf(!url)("sortie SQL, une entrée incomplète ne devient jamais une absence déclarée", () => avecBase(async pool => {
  const b = await bancDepart(pool, false);
  await b.entree.figer();
  await expect(b.figer()).rejects.toThrow("Entrée");
  b.dossier.absenceEntreeConfirmee = false;
  await expect(b.figer()).rejects.toThrow("Entrée");
  expect(await b.faits()).toEqual([]);
}));

test.skipIf(!url)("sortie SQL, sans entrée confirmée, aucune comparaison fictive", () => avecBase(async pool => {
  const b = await bancDepart(pool, false);
  b.dossier.absenceEntreeConfirmee = false;
  await expect(b.figer()).rejects.toThrow("Entrée");
  b.dossier.absenceEntreeConfirmee = true;
  b.grille.cles[0].quantite = "0";
  const sha = await b.figer();
  expect((await b.lire()).comparaison.every(l => l.entree === null && l.evolution === "Sans entrée")).toBe(true);
  await b.signer(b.attester(sha).preuveId);
  session.compte = b.locataire;
  await b.signer(b.attester(sha).preuveId);
  expect(await b.copie()).toContain("Sans état des lieux d’entrée");
  expect(await b.copie()).toContain("0 clé(s)");
}));

test.skipIf(!url)("sortie SQL, aucun constat sans présence, adresse vérifiée, restitution et grille complète", () => avecBase(async pool => {
  const b = await bancDepart(pool);
  const d = b.dossier;
  d.contradictoireSurPlace = false;
  await expect(b.figer()).rejects.toThrow("présence");
  d.contradictoireSurPlace = true;
  d.restitutionLe = "2024-01-02";
  await expect(b.figer()).rejects.toThrow("restitution");
  d.restitutionLe = b.jour;
  d.adresses[0].adresse = " ";
  await expect(b.figer()).rejects.toThrow("Adresse");
  d.adresses[0] = { compteId: b.bailleur, adresse: "5 rue du Test" };
  await expect(b.figer()).rejects.toThrow("Adresse");
  d.adresses[0].compteId = b.locataire;
  d.visite.type = "entree";
  await expect(b.figer()).rejects.toThrow("Accès");
  d.visite.type = "sortie";
  b.grille.compteurs[0].index = "";
  await expect(b.figer()).rejects.toThrow("relevés");
  b.grille.compteurs[0].index = "0";
  b.grille.cles[0].quantite = "";
  await expect(b.figer()).rejects.toThrow("clés");
  expect(await b.faits()).toEqual([]);
}));

test.skipIf(!url)("sortie SQL, preuve de l’entrée, du mauvais compte ou sans accord refusée puis reprise", () => avecBase(async pool => {
  const b = await bancDepart(pool);
  const sha = await b.figer();
  for (const modif of [
    { consentement: false }, { identiteVerifiee: false }, { integriteVerifiee: false }, { attestation: Buffer.alloc(0) },
    { compteId: b.locataire }, { empreinte: (await b.entree.lire()).empreinte }, { organisationId: randomUUID() },
    { bailId: randomUUID() }, { horodatage: "2001-01-01T00:00:00Z" }, { horodatage: "2099-12-31T23:59:59Z" },
  ]) {
    const p = b.attester(sha);
    Object.assign(p, modif);
    await expect(b.signer(p.preuveId)).rejects.toThrow("Preuve");
  }
  expect((await b.lire()).signe).toBe(false);
  session.compte = b.locataire;
  await b.signer(b.attester(sha).preuveId);
  session.compte = b.bailleur;
  const preuve = b.attester(sha);
  const initial = b.source.preuve;
  b.source.preuve = async () => { throw new Error("Panne du prestataire fictif"); };
  await expect(b.signer(preuve.preuveId)).rejects.toThrow("Panne");
  expect(await b.faits()).toEqual([]);
  b.source.preuve = initial;
  expect(await b.signer(preuve.preuveId)).toBeTruthy();
  expect(await b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("sortie SQL, si le journal refuse la clé, la dernière preuve et les remises sont annulées", () => avecBase(async pool => {
  const b = await bancDepart(pool);
  const sha = await b.figer();
  await b.signer(b.attester(sha).preuveId);
  // Simuler une anomalie d'import avec une clé déjà utilisée pour un autre bail.
  await pool.query("select socle.emettre($1,'edl_sortie.signe',$2,$3)",
    [b.c.organisationId, b.visiteId, { edl_id: b.visiteId, bail_id: randomUUID() }]);
  const avant = await b.faits();
  session.compte = b.locataire;
  await expect(b.signer(b.attester(sha).preuveId)).rejects.toThrow();
  expect(await b.lire()).toMatchObject({ signe: false, remisLe: null });
  expect(await b.faits()).toEqual(avant);
  session.compte = b.bailleur;
  expect(await b.lire()).toMatchObject({ signe: true, remisLe: null });
  await expect(b.copie()).rejects.toThrow("manquantes");
}));

test.skipIf(!url)("sortie SQL, R4, preuves et exemplaires réservés aux parties toujours habilitées", () => avecBase(async pool => {
  const b = await bancDepart(pool);
  b.dossier.visite.organisationId = randomUUID();
  await expect(b.figer()).rejects.toThrow("Accès");
  b.dossier.visite.organisationId = b.c.organisationId;
  const sha = await b.figer();
  await b.signer(b.attester(sha).preuveId);
  session.compte = b.locataire;
  await b.signer(b.attester(sha).preuveId);
  const autre = await bancDepart(pool);
  for (const compte of [autre.bailleur, autre.locataire, await nouveauCompte(pool, b.c.organisationId, "garant"), ""]) {
    session.compte = compte;
    await expect(b.figer()).rejects.toThrow("Accès");
    await expect(b.lire()).rejects.toThrow("Accès");
    await expect(b.copie()).rejects.toThrow("Accès");
    await expect(b.signer(randomUUID())).rejects.toThrow("Accès");
  }
  session.compte = b.locataire;
  await pool.query("update public.persons set account_id=null where organization_id=$1 and account_id=$2",
    [b.c.organisationId, b.locataire]);
  await expect(b.copie()).rejects.toThrow("Parties");
  expect(await b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("sortie SQL, tous les signataires sont requis, les adresses restent privées entre colocataires", () => avecBase(async pool => {
  const b = await bancDepart(pool, false);
  const { organisationId, bailId } = b.c;
  const personne = randomUUID();
  const colocataire = await nouveauCompte(pool, organisationId, "locataire");
  await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Test','Colocataire')",
    [personne, organisationId, colocataire]);
  await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
    [organisationId, bailId, personne]);
  await expect(b.figer()).rejects.toThrow("Adresses");
  b.dossier.adresses.push({ compteId: colocataire, adresse: "3 avenue des Tests" });
  const sha = await b.figer();
  await b.signer(b.attester(sha).preuveId);
  session.compte = b.locataire;
  await b.signer(b.attester(sha).preuveId);
  await expect(b.copie()).rejects.toThrow("manquantes");
  expect(await b.faits()).toEqual([]);
  session.compte = colocataire;
  expect(JSON.stringify(await b.lire())).not.toContain("5 rue du Départ");
  await b.signer(b.attester(sha).preuveId);
  expect(await b.copie()).toContain("3 avenue des Tests");
  expect(await b.copie()).not.toContain("5 rue du Départ");
  session.compte = b.locataire;
  expect(await b.copie()).not.toContain("3 avenue des Tests");
  session.compte = b.bailleur;
  expect(await b.copie()).toContain("3 avenue des Tests");
  expect(await b.copie()).toContain("5 rue du Départ");
  expect(await b.faits()).toHaveLength(1);
}));

test.skipIf(!url)("sortie SQL, RLS sans droits clients et retour interdit après dépôt", () => avecBase(async pool => {
  const b = await bancDepart(pool);
  for (const table of ["socle.constats_sortie", "socle.signatures_sortie"]) {
    for (const role of ["anon", "authenticated", "service_role"]) {
      const { rows } = await pool.query(`select relrowsecurity and not
        has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class where oid=$2::regclass`, [role, table]);
      expect(rows).toEqual([{ isole: true }]);
    }
  }
  await b.figer();
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221133554_socle_sortie_logement.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
  expect((await b.lire()).signe).toBe(false);
}));

test.skipIf(!url)("sortie SQL, comparaison sur téléphone, signature reprise et téléchargement après perte de réponse", () => avecBase(async pool => {
  const b = await bancDepart(pool);
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const afficher = await assemblerEcran("banc-sortie.tsx");
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    await page.setContent("<h1>Image fictive de la sortie</h1>");
    const photo = await page.locator("h1").screenshot({ type: "jpeg" });
    Object.assign(b.grille.pieces[0].elements[0], { photo: "data:image/jpeg;base64," + photo.toString("base64") });
    const sha = await b.figer();
    await b.signer(b.attester(sha).preuveId);
    session.compte = b.locataire;
    await page.exposeFunction("lire", b.lire);
    const preuve = b.attester(sha);
    let perdu = true;
    await page.exposeFunction("signer", async (s: string) => {
      if (s !== preuve.empreinte) throw new Error("Autre version");
      await b.signer(preuve.preuveId);
      if (perdu) { perdu = false; throw new Error("Réponse perdue sur le banc"); }
      return b.lire();
    });
    await page.exposeFunction("telecharger", b.copie);
    const bouton = (name: string) => page.getByRole("button", { name, exact: true });
    await afficher(page);
    await page.getByRole("img", { name: /Sortie · Séjour · Sol/ }).waitFor();
    await page.getByText("Usagé · Rayure près du mur <test>").waitFor();
    await page.getByText("Bon · Marque <test>").first().waitFor();
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    expect(await bouton("Signer").isDisabled()).toBe(true);
    await page.getByRole("checkbox").check();
    await bouton("Signer").click();
    await page.getByRole("alert").waitFor();
    await bouton("Signer").click();
    await page.getByRole("status").waitFor();
    const [download] = await Promise.all([page.waitForEvent("download"), bouton("Télécharger mon exemplaire").click()]);
    const texte = readFileSync(await download.path(), "utf8");
    expect(texte).toBe(await b.copie());
    expect(texte).toContain(photo.toString("base64"));
    expect(await b.faits()).toHaveLength(1);
    const vue = await b.lire();
    vue.comparaison[0].sortie!.photo = "https://example.invalid/photo.jpg";
    expect(() => rendreSortie(vue)).toThrow("Photo");
    session.compte = b.bailleur;
    await afficher(page);
    await page.getByText(/Exemplaire remis/).waitFor();
    expect(await bouton("Signer").count()).toBe(0);
  } finally { await navigateur.close(); }
}), 30_000);
