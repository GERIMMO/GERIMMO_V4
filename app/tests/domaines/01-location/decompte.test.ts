import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect,test } from "vitest";
import { chromium } from "@playwright/test";
import { assemblerEcran } from "./navigateur";
import { avecBase, nouveauCompte, session } from "./banc-signature";
import { bailDeTest, url } from "./banc-paiement";
import { traiterUneLivraison } from "@/socle/evenements";
import { daterDecompte, type DonneesDecompte } from "@/domaines/01-location/decompte";
import { communiquerDecompte, lireMonJustificatif, livrerFacture, voirMonDecompte } from "@/socle/decompte-charges";

async function situation(pool: Pool) {
  const compte = randomUUID();
  session.compte = compte;
  const bail = await bailDeTest(pool,compte);
  const c = { ...bail, exercice:2024 };
  const { organisationId,bailId } = c;
  const locataire = await nouveauCompte(pool,organisationId,"locataire");
  const { rows:[b] } = await pool.query(
    `select lot_id,locataire_principal,public.aujourdhui_paris()::text as jour from public.baux where id=$1`,[bailId]);
  await pool.query("update public.persons set account_id=$1 where id=$2",[locataire,b.locataire_principal]);
  const lotId = b.lot_id;
  const factureId = randomUUID(), interventionId = randomUUID(), posteId = randomUUID(), documentId = randomUUID();
  const periode = { du:"2024-01-01", au:"2024-12-31" };
  const copie = { documentId, texte:"Copie fictive du poste eau", communicable:true };
  const justificatif = { ...periode,lotId,organisationId,factureId,posteId,documentId,montantCentimes:120000,verifie:true };
  const dossier: DonneesDecompte = {
    ...c,lotId,mode:"provision",occupations:[{ du:"2024-01-01",au:"2024-07-01" }],
    provisionsAppeleesCentimes:25000,provisionsVerseesCentimes:25000,
    factures:[{
      detail:{
        ...periode,organisationId,lotId,factureId,interventionId,totalCentimes:125000,
        postes:[
          { posteId,libelle:"Eau collective",montantCentimes:120000,nature:"recuperable",fondsTravaux:false,justificatif },
          { posteId:randomUUID(),libelle:"Travaux",montantCentimes:5000,nature:"non_recuperable",fondsTravaux:false,justificatif:null },
        ],
      },
      ventilations:[{ posteId,copie,repartition:"commune",cle:{ part:1,total:2 } }],
    }],
  };
  async function emettre(cle: string = factureId, intervention: string = interventionId) {
    const { rows:[evt] } = await pool.query("select socle.emettre($1,'facture.validee',$2,$3) as id",
      [organisationId,cle,{ facture_id:factureId,intervention_id:intervention }]);
    return evt.id as string;
  }
  const livrer = () => livrerFacture(pool,organisationId);
  const envoyer = () => communiquerDecompte(pool,c,async () => dossier);
  const lire = () => voirMonDecompte(pool,c);
  const piece = (id: string) => lireMonJustificatif(pool,c,id);
  const deposer = async () => { await emettre(); expect(await livrer()).toBe("succes"); };
  return { c,compte,locataire,dossier,justificatif,copie,jour:b.jour,emettre,livrer,envoyer,lire,piece,deposer };
}

test.skipIf(!url)("décompte SQL, R8, première remise et reprise figent la même ventilation sans appel", () => avecBase(async pool => {
  const b = await situation(pool);
  await expect(b.envoyer()).rejects.toThrow("Référence");
  await b.deposer();
  const [un,deux] = await Promise.all([b.envoyer(),b.envoyer()]);
  expect(un).toEqual(deux);
  expect(un).toMatchObject({
    exercice:2024, envoyeLe:b.jour, joursOccupes:183, joursExercice:366,partCentimes:30000,
    provisionsVerseesCentimes:25000, ecartCentimes:5000, complementProposableCentimes:null,
    lignes:[{ libelle:"Eau collective",partCentimes:30000,repartition:{ methode:"commune",part:1,total:2 } }],
    exclus:[{ libelle:"Travaux" }],
  });
  const texte = b.copie.texte;
  b.dossier.factures = [];
  b.copie.texte = "Changement ultérieur";
  expect(await b.envoyer()).toEqual(un);
  session.compte = b.locataire;
  expect(await b.lire()).toEqual(un);
  expect(JSON.stringify(un)).not.toContain(texte);
  expect(await b.piece(b.copie.documentId)).toBe(texte);
  expect((await pool.query("select 1 from socle.decomptes_charges where bail_id=$1",[b.c.bailId])).rowCount).toBe(1);
  expect((await pool.query("select 1 from public.appels_loyer where bail_id=$1",[b.c.bailId])).rowCount).toBe(1);
}));

test.skipIf(!url)("décompte SQL, R11, projection unique même pour deux annonces concurrentes et aucune charge déduite des UUID", () => avecBase(async pool => {
  const b = await situation(pool);
  const id = await b.emettre();
  expect(await b.emettre()).toBe(id);
  const deux = await b.emettre(randomUUID());
  expect(await Promise.all([b.livrer(),b.livrer()])).toEqual(["succes","succes"]);
  expect(await b.livrer()).toBe("vide");
  const { rows } = await pool.query("select * from socle.references_facture where organization_id=$1",[b.c.organisationId]);
  expect(rows).toHaveLength(1);
  expect([id,deux]).toContain(rows[0].evenement_id);
  expect(Object.keys(rows[0]).sort()).toEqual(["evenement_id","facture_id","intervention_id","organization_id"]);
  await b.emettre(randomUUID(),randomUUID());
  expect(await b.livrer()).toBe("echec");
  expect((await pool.query("select * from socle.references_facture where organization_id=$1",[b.c.organisationId])).rows).toEqual(rows);
  session.compte = b.locataire;
  expect(await b.lire()).toBeNull();
}));

test.skipIf(!url)("décompte SQL, échec et reprise manuelle de la livraison sans fuite dans le journal", () => avecBase(async pool => {
  const b = await situation(pool);
  const org = b.c.organisationId;
  const id = await b.emettre();
  expect(await traiterUneLivraison(pool,org,"01","facture.validee",async () => {
    throw new Error("Détail confidentiel fictif");
  })).toBe("echec");
  expect(await b.livrer()).toBe("vide");
  await pool.query("select socle.reprendre($1,$2,'01','reprise-test')",[org,id]);
  expect(await b.livrer()).toBe("succes");
  const { rows } = await pool.query("select * from socle.journal where evenement_id=$1 and domaine='01' order by numero",[id]);
  expect(rows.map(r => r.etat)).toEqual(["attente","echec","reprise","succes"]);
  expect(JSON.stringify(rows)).not.toContain("confidentiel");
}));

test.skipIf(!url)("décompte SQL, un mois entier avant toute proposition et six mois de consultation", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.deposer();
  const detail = await b.envoyer();
  const au = (jour: string) => daterDecompte(detail,"2024-01-31",jour);
  expect(au("2024-02-28").complementProposableCentimes).toBeNull();
  expect(au("2024-02-29").complementProposableCentimes).toBe(5000);
  expect(au("2024-07-31").piecesDisponibles).toBe(true);
  expect(au("2024-08-01").piecesDisponibles).toBe(false);
  expect(daterDecompte(detail,"2024-12-16","2025-01-15").complementProposableCentimes).toBeNull();
  expect(daterDecompte(detail,"2024-12-16","2025-01-16").complementProposableCentimes).toBe(5000);
  expect(() => au("2024-01-30")).toThrow("future");
  session.compte = b.locataire;
  await pool.query(`update socle.decomptes_charges set envoye_le=clock_timestamp()-interval '5 months' where bail_id=$1`,[b.c.bailId]);
  expect(await b.piece(b.copie.documentId)).toBe(b.copie.texte);
  await pool.query(`update socle.decomptes_charges set envoye_le=clock_timestamp()-interval '7 months' where bail_id=$1`,[b.c.bailId]);
  expect(await b.lire()).toMatchObject({ piecesDisponibles:false, complementProposableCentimes:5000 });
  await expect(b.piece(b.copie.documentId)).rejects.toThrow("indisponible");
}));

test.skipIf(!url)("décompte SQL, R4, ni garant, ni autre bail, ni nouvel occupant, ni adhésion retirée", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.deposer();
  await b.envoyer();
  const autre = await situation(pool);
  await expect(b.envoyer()).rejects.toThrow("Accès refusé");
  await expect(b.lire()).rejects.toThrow("Accès refusé");
  session.compte = await nouveauCompte(pool,b.c.organisationId,"garant");
  await expect(b.piece(b.copie.documentId)).rejects.toThrow("Accès refusé");
  session.compte = b.locataire;
  await expect(b.envoyer()).rejects.toThrow("Accès refusé");
  await expect(autre.lire()).rejects.toThrow("Accès refusé");
  await expect(b.piece(randomUUID())).rejects.toThrow("indisponible");
  const nouveau = await nouveauCompte(pool,b.c.organisationId,"locataire");
  await pool.query("update public.persons set account_id=$2 where account_id=$1",[b.locataire,nouveau]);
  await expect(b.piece(b.copie.documentId)).rejects.toThrow("Accès refusé");
  session.compte = nouveau;
  await expect(b.piece(b.copie.documentId)).rejects.toThrow("Accès refusé");
  await pool.query("update public.persons set account_id=$2 where account_id=$1",[nouveau,b.locataire]);
  session.compte = b.locataire;
  expect(await b.piece(b.copie.documentId)).toBe(b.copie.texte);
  await pool.query("delete from public.memberships where account_id=$1 and organization_id=$2",[b.locataire,b.c.organisationId]);
  await expect(b.piece(b.copie.documentId)).rejects.toThrow("Accès refusé");
}));

test.skipIf(!url)("décompte SQL, justificatifs manquants, lot incohérent et erreur de source empêchent la remise", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.deposer();
  await expect(communiquerDecompte(pool,b.c,async () => { throw new Error("Panne"); })).rejects.toThrow("Panne");
  const piece = b.copie;
  piece.communicable = false;
  await expect(b.envoyer()).rejects.toThrow("Copie");
  piece.communicable = true;
  b.justificatif.verifie = false;
  await expect(b.envoyer()).rejects.toThrow("justifier");
  b.justificatif.verifie = true;
  await expect(communiquerDecompte(pool,b.c,async () => ({ ...b.dossier,lotId:randomUUID() }))).rejects.toThrow("Accès refusé");
  await expect(communiquerDecompte(pool,b.c,async () => ({ ...b.dossier,factures:[...b.dossier.factures,...b.dossier.factures] })))
    .rejects.toThrow("déjà utilisée");
  expect((await pool.query("select 1 from socle.decomptes_charges where bail_id=$1",[b.c.bailId])).rowCount).toBe(0);
  expect(await b.envoyer()).toMatchObject({ ecartCentimes:5000 });
}));

test.skipIf(!url)("décompte SQL, la mesure reste individuelle et le bail détermine le régime et l'exercice", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.deposer();
  const source = async () => b.dossier;
  await expect(communiquerDecompte(pool,{ ...b.c,exercice:Number(b.jour.slice(0,4)) },source)).rejects.toThrow("Exercice");
  b.dossier.mode = "forfait";
  await expect(b.envoyer()).rejects.toThrow("Accès refusé");
  b.dossier.mode = "provision";
  const f = b.dossier.factures[0];
  const repartition = { posteId:b.justificatif.posteId, copie:b.copie, repartition:"mesuree" as const, bailId:b.c.bailId };
  f.ventilations = [repartition];
  await expect(b.envoyer()).rejects.toThrow("Décompte indisponible");
  f.detail.au = b.justificatif.au = "2024-07-01";
  repartition.bailId = randomUUID();
  await expect(b.envoyer()).rejects.toThrow("Accès refusé");
  repartition.bailId = b.c.bailId;
  expect(await b.envoyer()).toMatchObject({
    lignes:[{ partCentimes:120000, repartition:{ methode:"mesuree",du:"2024-01-01",au:"2024-07-01" } }],
    partCentimes:120000, ecartCentimes:95000, complementProposableCentimes:null,
  });
}));

test.skipIf(!url)("décompte SQL, une organisation distincte peut recevoir les mêmes UUID sans accéder aux pièces", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.deposer();
  await b.envoyer();
  const autre = await situation(pool);
  const annonce = { facture_id:b.justificatif.factureId, intervention_id:b.dossier.factures[0].detail.interventionId };
  await pool.query("select socle.emettre($1,'facture.validee',$2,$3)",[autre.c.organisationId,annonce.facture_id,annonce]);
  expect(await autre.livrer()).toBe("succes");
  expect((await pool.query("select 1 from socle.references_facture where facture_id=$1",[annonce.facture_id])).rowCount).toBe(2);
  autre.dossier.factures = b.dossier.factures;
  await expect(autre.envoyer()).rejects.toThrow("Accès refusé");
  session.compte = autre.locataire;
  await expect(b.piece(b.copie.documentId)).rejects.toThrow("Accès refusé");
  expect(await autre.lire()).toBeNull();
}));

test.skipIf(!url)("décompte SQL, isolation des deux tables et refus du retour après livraison", () => avecBase(async pool => {
  const b = await situation(pool);
  await b.deposer();
  for (const table of ["socle.references_facture","socle.decomptes_charges"]) {
    for (const role of ["anon","authenticated","service_role"]) {
      const { rows } = await pool.query(`select relrowsecurity and not
        has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class where oid=$2::regclass`,[role,table]);
      expect(rows).toEqual([{ isole:true }]);
    }
  }
  await expect(pool.query(readFileSync("supabase/retours-arriere/20261221103017_socle_decompte_charges.retour.sql","utf8"))).rejects.toThrow("Retour refusé");
  await expect(b.envoyer()).resolves.toMatchObject({ ecartCentimes:5000 });
}));

test.skipIf(!url)("décompte SQL, lecture et justificatif sur téléphone, tablette et ordinateur", () => avecBase(async pool => {
  const b = await situation(pool);
  const afficher = await assemblerEcran("banc-decompte.tsx");
  const navigateur = await chromium.launch({ executablePath:process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const page = await navigateur.newPage({ viewport:{ width:390, height:844 } });
    page.setDefaultTimeout(5000);
    await page.exposeFunction("lire",b.lire);
    await page.exposeFunction("consulter",b.piece);
    session.compte = b.locataire;
    await afficher(page);
    await page.getByText("Aucun décompte communiqué pour cet exercice.").waitFor();
    session.compte = b.compte;
    await b.deposer();
    await b.envoyer();
    session.compte = b.locataire;
    await afficher(page);
    await page.getByText(/183 jours d’occupation sur 366/).waitFor();
    await page.getByText(/Complément · 50/).waitFor();
    await page.getByText(/Travaux · À la charge du propriétaire/).waitFor();
    expect(await page.getByText(b.copie.texte).count()).toBe(0);
    await page.getByRole("button",{ name:"Consulter le justificatif" }).click();
    await page.getByText(b.copie.texte).waitFor();
    for (const width of [1366,768,390]) {
      await page.setViewportSize({ width, height:844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole("button",{ name:"Fermer le justificatif" }).click();
    session.compte = "";
    await page.getByRole("button",{ name:"Consulter le justificatif" }).click();
    await page.getByRole("alert").waitFor();
    expect(await page.getByText(b.copie.texte).count()).toBe(0);
  } finally { await navigateur.close(); }
}), 30_000);
