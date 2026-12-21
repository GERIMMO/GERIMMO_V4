import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
// Installer la session du banc avant tout import du client serveur.
import { avecBase, nouveauCompte, session } from "./banc-signature";
import { verifierComplement } from "@/domaines/01-location/entree";
import { exemplaireEntree, rendreExemplaire } from "@/socle/exemplaire-entree";
import {
  demanderComplement, figerEntree, lireEntree, signerEntree, type DemandeEntree, type SourceEntree,
} from "@/socle/entree-logement";
import { assemblerEcran } from "./navigateur";
import { bailDeTest, url } from "./banc-paiement";

async function situation(pool: Pool, anciennete = 0) {
  const bailleur = randomUUID();
  session.compte = bailleur;
  const c = await bailDeTest(pool, bailleur);
  const locataire = await nouveauCompte(pool, c.organisationId, "locataire");
  const { rows: [b] } = await pool.query(
    `select lot_id,locataire_principal,(public.aujourdhui_paris()-$2::int)::text as entree,
      public.aujourdhui_paris()::text as jour,(public.aujourdhui_paris()-27)::text as debut
      from public.baux where id=$1`, [c.bailId, anciennete]);
  await pool.query("update public.persons set account_id=$1 where id=$2", [locataire, b.locataire_principal]);
  const visiteId = randomUUID();
  const elements = ["Sol", "Murs", "Plafond", "Radiateur"].map(element => ({
    id: randomUUID(), element, etat: "bon", observation: "Marque <test>", photo: null,
  }));
  const chauffage = elements[3].id;
  const grille = {
    pieces: [{ id: randomUUID(), nom: "Séjour", elements }],
    compteurs: [{ id: randomUUID(), designation: "Eau (m³)", index: "10,25" }],
    cles: [{ id: randomUUID(), designation: "Entrée", quantite: "2" }],
  };
  const dossier: Awaited<ReturnType<SourceEntree["dossier"]>> = {
    lotId: b.lot_id, domicileBailleur: "2 rue du Test", etablieLe: b.entree, remiseClesLe: b.entree,
    contradictoireSurPlace: true, releves: ["Eau (m³)"], chauffage: [chauffage],
    visite: {
      ...c, visiteId, auteurId: bailleur, type: "entree", signee: false, equipements: ["Radiateur"],
      cleCopie: randomBytes(32).toString("base64"),
      saisie: { visiteId, revision: randomUUID(), precedente: null, grille },
    },
  };
  type Preuve = NonNullable<Awaited<ReturnType<SourceEntree["preuve"]>>>;
  const preuves = new Map<string, Preuve>();
  const source: SourceEntree = {
    dossier: async () => dossier,
    preuve: async (_, id) => preuves.get(id) ?? null,
    premierMois: async (_, lot, org) => lot === b.lot_id && org === c.organisationId ? { du: b.debut, au: b.jour } : null,
  };
  const lire = () => lireEntree(pool, c);
  const figer = () => figerEntree(pool, c, source);
  const copie = () => exemplaireEntree(pool, c);
  const signer = (id: string) => signerEntree(pool, c, source, id);
  const demander = (d: DemandeEntree) => demanderComplement(pool, c, source, d);
  function attester(empreinte: string) {
    const p: Preuve = {
      ...c, preuveId: randomUUID(), compteId: session.compte, empreinte, identiteVerifiee: true,
      integriteVerifiee: true, consentement: true, horodatage: new Date().toISOString(),
      attestation: Buffer.from("Preuve fictive du banc"),
    };
    preuves.set(p.preuveId, p);
    return p;
  }
  async function signerLesDeux() {
    const sha = await figer();
    await signer(attester(sha).preuveId);
    session.compte = locataire;
    await signer(attester(sha).preuveId);
    return sha;
  }
  const demande = { id: randomUUID(), element: elements[0].id, observation: "Rayure près de la fenêtre" };
  return { c, bailleur, locataire, source, attester, figer, lire, signer, signerLesDeux, copie, grille, dossier,
    demander, demande, chauffage, jour: b.jour };
}

test("à l’édition, une photo distante ou non conforme interdit la création du fichier", () => {
  for (const photo of [
    "https://example.invalid/photo.jpg", "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/jpeg;base64,JVBERi0=", 'data:image/jpeg;base64,/9j/AAAA/9k=" autre="',
  ]) {
    const ligne = { id: "sol", element: "Sol", observation: "", etat: "bon", photo };
    expect(() => rendreExemplaire({
      empreinte: "test", etablieLe: "2026-03-01", adresse: "Test", domicile: "Test",
      grille: { pieces: [{ id: "piece", nom: "Séjour", elements: [ligne] }], compteurs: [], cles: [] },
      role: "locataire", signe: true, remisLe: "2026-03-01T10:00:00Z", demandes: [],
      parties: [{ nom: "Test", role: "locataire", signeLe: "2026-03-01T10:00:00Z" }],
    })).toThrow("Photo du constat invalide");
  }
});

test("les dix jours calendaires partent de l'établissement, y compris en février bissextile", () => {
  expect(() => verifierComplement("2024-02-20", "2024-03-01", false, null)).not.toThrow();
  expect(() => verifierComplement("2024-02-20", "2024-03-02", false, null)).toThrow("Délai");
  expect(() => verifierComplement("2024-02-20", "2024-02-19", false, null)).toThrow("antérieure");
});

test("premier et dernier jour de chauffe attestés, chauffage uniquement et pas le lendemain", () => {
  const periode = { du: "2025-11-15", au: "2025-12-14" };
  const verifier = (jour: string, chauffage = true) => verifierComplement("2025-06-01", jour, chauffage, periode);
  expect(() => verifier(periode.du)).not.toThrow();
  expect(() => verifier(periode.au)).not.toThrow();
  expect(() => verifier("2025-11-14")).toThrow("Délai");
  expect(() => verifier("2025-12-15")).toThrow("Délai");
  expect(() => verifier(periode.du, false)).toThrow("Délai");
  expect(() => verifierComplement("2025-06-01", periode.du, true, null)).toThrow("vérifier");
});

test.skipIf(!url)("entrée SQL, constat figé, dernière preuve en double et un exemplaire par partie sans sortie", () => avecBase(async pool => {
  const b = await situation(pool);
  const sha = await b.figer();
  expect(await b.figer()).toBe(sha);
  b.grille.pieces[0].nom = "Autre";
  await expect(b.figer()).rejects.toThrow("figé");
  expect((await b.lire()).grille.pieces[0].nom).toBe("Séjour");
  session.compte = b.locataire;
  await b.signer(b.attester(sha).preuveId);
  await expect(b.copie()).rejects.toThrow("manquantes");
  await expect(b.demander(b.demande)).rejects.toThrow("après signature");
  session.compte = b.bailleur;
  const p = b.attester(sha);
  await Promise.all([b.signer(p.preuveId), b.signer(p.preuveId)]);
  const copie = await b.copie();
  expect(copie).toContain(sha);
  expect(copie).toContain("Marque &lt;test&gt;");
  expect(copie).toContain("10,25");
  expect(copie).toContain("2 clé(s)");
  await expect(b.signer(b.attester(sha).preuveId)).rejects.toThrow("indisponible");
  await expect(b.demander(b.demande)).rejects.toThrow("locataire");
  session.compte = b.locataire;
  expect(await b.copie()).toBe(copie);
  expect((await pool.query("select 1 from socle.signatures_entree where bail_id=$1 and remis_le is not null",
    [b.c.bailId])).rowCount).toBe(2);
  expect((await pool.query("select 1 from socle.evenements where organization_id=$1", [b.c.organisationId])).rowCount).toBe(0);
}));

test.skipIf(!url)("entrée SQL, la présence, la remise et les relevés sont contrôlés avant la première preuve", () => avecBase(async pool => {
  const b = await situation(pool);
  b.dossier.contradictoireSurPlace = false;
  await expect(b.figer()).rejects.toThrow("présence");
  b.dossier.contradictoireSurPlace = true;
  b.dossier.remiseClesLe = "2024-01-02";
  await expect(b.figer()).rejects.toThrow("clés");
  b.dossier.remiseClesLe = b.jour;
  b.grille.cles[0].quantite = "0";
  await expect(b.figer()).rejects.toThrow("clés");
  b.grille.cles[0].quantite = "2";
  b.grille.compteurs[0].index = "";
  await expect(b.figer()).rejects.toThrow("relevés");
  b.grille.compteurs[0].index = "0";
  b.grille.pieces[0].elements[1].etat = "";
  await expect(b.figer()).rejects.toThrow("description");
  b.grille.pieces[0].elements[1].etat = "bon";
  b.dossier.visite.type = "sortie";
  await expect(b.figer()).rejects.toThrow("Accès");
  expect((await pool.query("select 1 from socle.constats_entree where bail_id=$1", [b.c.bailId])).rowCount).toBe(0);
}));

test.skipIf(!url)("entrée SQL, preuve incomplète, réutilisée par un tiers ou liée à une autre version", () => avecBase(async pool => {
  const b = await situation(pool);
  const sha = await b.figer();
  for (const modif of [
    { consentement: false }, { identiteVerifiee: false }, { integriteVerifiee: false }, { attestation: Buffer.alloc(0) },
    { compteId: b.locataire }, { empreinte: "autre" }, { organisationId: randomUUID() }, { bailId: randomUUID() },
    { horodatage: "2001-01-01T00:00:00Z" }, { horodatage: "2099-12-31T23:59:59Z" },
  ]) {
    const p = b.attester(sha);
    Object.assign(p, modif);
    await expect(b.signer(p.preuveId)).rejects.toThrow("Preuve");
  }
  await expect(b.signer(randomUUID())).rejects.toThrow("Preuve");
  expect((await b.lire()).signe).toBe(false);
  await b.signer(b.attester(sha).preuveId);
  expect((await b.lire()).signe).toBe(true);
}));

test.skipIf(!url)("entrée SQL, complément daté à J+10, reprise sans jamais modifier le constat initial", () => avecBase(async pool => {
  const b = await situation(pool, 10);
  const sha = await b.signerLesDeux();
  const copie = await b.copie();
  await Promise.all([b.demander(b.demande), b.demander(b.demande)]);
  await expect(b.demander({ ...b.demande, observation: "Autre texte" })).rejects.toThrow("contradictoire");
  session.compte = b.bailleur;
  const vue = await b.lire();
  expect(vue.demandes).toEqual([{ element: b.demande.element, observation: b.demande.observation, date: expect.any(String) }]);
  expect(new Date(vue.demandes[0].date).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })).toBe(b.jour);
  expect(vue.empreinte).toBe(sha);
  expect(await b.copie()).toBe(copie);
}));

test.skipIf(!url)("entrée SQL, à J+11, seule une ligne de chauffage attestée bénéficie de la période supplémentaire", () => avecBase(async pool => {
  const b = await situation(pool, 11);
  await b.signerLesDeux();
  await expect(b.demander(b.demande)).rejects.toThrow("Délai");
  await expect(b.demander({ ...b.demande, element: randomUUID() })).rejects.toThrow("Précisez");
  const d = { ...b.demande, element: b.chauffage };
  await b.demander(d);
  b.source.premierMois = async () => null;
  await b.demander(d);
  await expect(b.demander({ ...d, id: randomUUID() })).rejects.toThrow("vérifier");
  expect((await b.lire()).demandes).toHaveLength(1);
}));

test.skipIf(!url)("entrée SQL, R4, seul le bon compte actif accède aux photos et aux exemplaires", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.signerLesDeux();
  const autre = await situation(pool);
  for (const compte of [autre.bailleur, autre.locataire, await nouveauCompte(pool, b.c.organisationId, "garant"), ""]) {
    session.compte = compte;
    await expect(b.lire()).rejects.toThrow("Accès");
    await expect(b.copie()).rejects.toThrow("Accès");
    await expect(b.signer(randomUUID())).rejects.toThrow("Accès");
    await expect(b.demander(b.demande)).rejects.toThrow("Accès");
  }
  session.compte = b.locataire;
  await pool.query("update public.persons set account_id=null where organization_id=$1 and account_id=$2",
    [b.c.organisationId, b.locataire]);
  await expect(b.copie()).rejects.toThrow("Parties");
}));

test.skipIf(!url)("entrée SQL, le dernier colocataire débloque la remise à trois sans inclure le garant", () => avecBase(async pool => {
  const b = await situation(pool);
  const { organisationId, bailId } = b.c;
  const personne = randomUUID();
  const colocataire = await nouveauCompte(pool, organisationId, "locataire");
  await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Test','Colocataire')",
    [personne, organisationId, colocataire]);
  await pool.query("insert into public.bail_personnes(organization_id,bail_id,person_id,role) values ($1,$2,$3,'colocataire')",
    [organisationId, bailId, personne]);
  const sha = await b.signerLesDeux();
  await expect(b.copie()).rejects.toThrow("manquantes");
  session.compte = colocataire;
  await b.signer(b.attester(sha).preuveId);
  const copie = await b.copie();
  expect(copie).toContain("Colocataire Test");
  for (const partie of [b.locataire, b.bailleur]) {
    session.compte = partie;
    expect(await b.copie()).toBe(copie);
  }
  session.compte = await nouveauCompte(pool, organisationId, "garant");
  await expect(b.copie()).rejects.toThrow("Accès");
}));

test.skipIf(!url)("entrée SQL, RLS sans droits clients et retour interdit après dépôt", () => avecBase(async pool => {
  const b = await situation(pool);
  for (const table of ["socle.constats_entree", "socle.signatures_entree", "socle.complements_entree"]) {
    for (const role of ["anon", "authenticated", "service_role"]) {
      const { rows } = await pool.query(`select relrowsecurity and not
        has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class where oid=$2::regclass`, [role, table]);
      expect(rows).toEqual([{ isole: true }]);
    }
  }
  await b.figer();
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221110906_socle_entree_logement.retour.sql", "utf8"))).rejects.toThrow("Retour refusé");
  expect((await b.lire()).signe).toBe(false);
}));

test.skipIf(!url)("entrée SQL, le locataire relit, signe, télécharge et reprend sa demande sur téléphone", () => avecBase(async pool => {
  const b = await situation(pool);
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const afficher = await assemblerEcran("banc-entree.tsx");
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    // Image fictive du banc. Elle doit survivre à la remise sans lien externe.
    await page.setContent("<h1>Photo du radiateur</h1>");
    const photo = await page.locator("h1").screenshot({ type: "jpeg" });
    Object.assign(b.grille.pieces[0].elements[3], { photo: "data:image/jpeg;base64," + photo.toString("base64") });
    const sha = await b.figer();
    await b.signer(b.attester(sha).preuveId);
    session.compte = b.locataire;
    await page.exposeFunction("lire", b.lire);
    await page.exposeFunction("signer", async (s: string) => {
      await b.signer(b.attester(s).preuveId);
      return b.lire();
    });
    let perdu = true;
    await page.exposeFunction("demander", async (d: DemandeEntree) => {
      await b.demander(d);
      if (perdu) { perdu = false; throw new Error("Réponse perdue sur le banc"); }
      return b.lire();
    });
    await page.exposeFunction("telecharger", b.copie);
    const bouton = (name: string) => page.getByRole("button", { name, exact: true });
    await afficher(page);
    await page.getByRole("img", { name: /Radiateur/ }).waitFor();
    expect(await bouton("Signer").isDisabled()).toBe(true);
    await page.getByRole("checkbox").check();
    await bouton("Signer").click();
    await page.getByText("Aucune demande pour le moment.").waitFor();
    const [download] = await Promise.all([page.waitForEvent("download"), bouton("Télécharger mon exemplaire").click()]);
    const texte = readFileSync(await download.path(), "utf8");
    expect(texte).toBe(await b.copie());
    expect(texte).toContain(photo.toString("base64"));
    await page.getByRole("combobox").selectOption(b.demande.element);
    await page.getByRole("textbox").fill(b.demande.observation);
    await bouton("Demander un complément").click();
    await page.getByRole("alert").waitFor();
    await bouton("Demander un complément").click();
    await page.getByText(/Sol · Rayure près de la fenêtre/).waitFor();
    for (const width of [1366, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    session.compte = b.bailleur;
    await afficher(page);
    await page.getByText(/Sol · Rayure près de la fenêtre/).waitFor();
    expect(await bouton("Demander un complément").count()).toBe(0);
    expect((await b.lire()).demandes).toHaveLength(1);
    expect(await b.copie()).toBe(texte);
  } finally { await navigateur.close(); }
}), 30_000);
