import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { chromium, type Page } from "@playwright/test";
import type { Pool } from "pg";
import { expect, test, vi } from "vitest";
import type { Saisie } from "@/domaines/01-location/loyers";
import { lireMaPiece, payerLoyer, voirLoyers, voirMesLoyers } from "@/socle/loyers";
import { archiverPiece } from "@/socle/archives-loyer";
import { reprendreRemise } from "@/socle/remise-loyer";
import { traiterLoyers } from "@/socle/traitement-loyer";
import { dansTransaction } from "@/socle/transaction";
import { bailDeTest, poolDeTest, url } from "./banc-paiement";
import { assemblerEcran } from "./navigateur";

// Chaque fenêtre a sa session fictive. Les droits, les écritures, le journal
// et les documents sont réellement lus et contrôlés sur le PostgreSQL jetable.
const session = await vi.hoisted(async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  return new AsyncLocalStorage<string>();
});
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({
    data: { user: session.getStore() ? { id: session.getStore() } : null }, error: null,
  }) } }),
}));

type Bail = Awaited<ReturnType<typeof bailDeTest>>;

async function preparer(pool: Pool) {
  const proprio = randomUUID(), autre = randomUUID(), locataire = randomUUID(), garant = randomUUID();
  const bail = await bailDeTest(pool, proprio);
  const etranger = await bailDeTest(pool, autre);
  const { organisationId, bailId } = bail;
  const { rows: [b] } = await pool.query("select locataire_principal from public.baux where id=$1", [bailId]);
  const personne = b.locataire_principal;
  for (const id of [locataire, garant]) {
    await pool.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
      values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}')`, [id, id + "@test.invalid"]);
  }
  await pool.query(`insert into public.memberships(account_id,organization_id,role)
    values ($1,$2,'locataire'),($3,$2,'garant')`, [locataire, organisationId, garant]);
  await pool.query("update public.persons set account_id=$1, email='locataire@test.invalid' where id=$2", [locataire, personne]);
  const caution = randomUUID();
  await pool.query(`insert into public.persons(id,organization_id,account_id,nom,prenom)
    values ($1,$2,$3,'Test','Caution')`, [caution, organisationId, garant]);
  await pool.query(`insert into public.bail_personnes(organization_id,bail_id,person_id,role,garant_de)
    values ($1,$2,$3,'garant',$4)`, [organisationId, bailId, caution, personne]);
  await pool.query(`update public.organizations set address_line1='1 rue de Test', postal_code='75001', city='Paris'
    where id=$1`, [organisationId]);
  return { proprio, locataire, garant, autre, bail, etranger, personne };
}

async function verifierRls(pool: Pool, compte: string, bail: Bail) {
  await dansTransaction(pool, async (db) => {
    await db.query(`select set_config('request.jwt.claim.sub',$1,true),
      set_config('request.jwt.claims',json_build_object('sub',$1::text,'role','authenticated')::text,true)`, [compte]);
    await db.query("set local role authenticated");
    for (const table of ["appels_loyer", "encaissements", "quittances"]) {
      const lignes = await db.query(`select 1 from public.${table} where organization_id=$1 and bail_id=$2`,
        [bail.organisationId, bail.bailId]);
      expect(lignes.rowCount).toBe(0);
    }
    await db.query("savepoint tentative");
    await expect(db.query(`insert into public.encaissements(organization_id,bail_id,cle_envoi,montant,date_paiement,mode)
      values ($1,$2,$3,1,'2024-01-19','virement')`, [bail.organisationId, bail.bailId, randomUUID()]))
      .rejects.toMatchObject({ code: "42501" });
    await db.query("rollback to tentative");
  });
}

async function telecharger(page: Page, nom: string) {
  const [fichier] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("button", { name: nom }).click(),
  ]);
  return readFile(await fichier.path(), "utf8");
}

// R2 sur un second bail. Un autre consommateur retient le premier fait.
// La quittance doit donc être finalisée avant le reçu sans altérer celui-ci.
async function verifierInversion(pool: Pool, bail: Bail, commandes: Saisie[]) {
  const org = bail.organisationId;
  await pool.query(`update public.organizations set address_line1='2 rue de Test', postal_code='75001', city='Paris'
    where id=$1`, [org]);
  // Les deux organisations peuvent employer les mêmes clés sans se confondre.
  await payerLoyer(pool, bail, commandes[0]);
  await payerLoyer(pool, bail, commandes[2]);
  const remettreUneFois = vi.fn();
  const traiter = () => traiterLoyers(pool, org, { remettreUneFois });
  const lire = async () => (await pool.query(`select contenu from socle.archives_loyer
    where organization_id=$1 order by quittance_id nulls last`, [org])).rows;
  await dansTransaction(pool, async (db) => {
    const verrou = await db.query(`select l.evenement_id from socle.livraisons l
      join socle.evenements e on e.id=l.evenement_id and e.organization_id=l.organization_id
      where l.organization_id=$1 and e.cle=$2 and l.domaine='01' for update of l`, [org, commandes[0].cle]);
    expect(verrou.rowCount).toBe(1);
    expect(await traiter()).toBe("succes");
    const pieces = await lire();
    expect(pieces).toHaveLength(1);
    expect(pieces[0].contenu).toContain("Total reçu · 900,00 €");
  });
  expect(await traiter()).toBe("succes");
  expect(await traiter()).toBe("vide");
  const pieces = await lire();
  expect(pieces).toHaveLength(2);
  expect(pieces[1].contenu).toContain("300,00 €");
  expect(pieces[1].contenu).toContain("600,00 €");
  expect(remettreUneFois).not.toHaveBeenCalled();
}

test.skipIf(!url)("recette SQL, R1 à R4 du double clic aux pièces et au journal", async () => {
  const pool = poolDeTest();
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const { bail, etranger, proprio, autre, garant, locataire, personne } = await preparer(pool);
    const org = bail.organisationId;
    const proprietaire = await navigateur.newPage({ viewport: { width: 1366, height: 844 }, locale: "fr-FR" });
    const occupant = await navigateur.newPage({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
    proprietaire.setDefaultTimeout(10_000);
    occupant.setDefaultTimeout(10_000);
    const montrerBailleur = await assemblerEcran("banc-loyers.tsx");
    const montrerLocataire = await assemblerEcran("banc-mes-loyers.tsx");
    const commandes: Saisie[] = [];
    let doubleEnvoi: Awaited<ReturnType<typeof payerLoyer>>[] = [];
    let interrompre!: () => void;
    const attente = new Promise<void>((fin) => { interrompre = fin; });
    const remises = new Map<string, string>();
    const fournisseur = {
      async remettreUneFois(cle: string, _adresse: string, texte: string) {
        if (remises.has(cle)) return;
        remises.set(cle, texte);
        throw new Error("Perte de réponse du fournisseur fictif");
      },
    };
    const livrer = () => traiterLoyers(pool, org, fournisseur);
    await proprietaire.exposeFunction("consulter", () => session.run(proprio, () => voirLoyers(pool, bail)));
    await proprietaire.exposeFunction("enregistrer", (saisie: Saisie) => session.run(proprio, async () => {
      commandes.push(saisie);
      const payer = () => payerLoyer(pool, bail, saisie);
      if (commandes.length === 1) {
        // Deux requêtes identiques passent réellement par la transaction de 05.
        doubleEnvoi = await Promise.all([payer(), payer()]);
        await livrer();
        await attente;
        throw new Error("Réponse interrompue après écriture");
      }
      const resultat = await payer();
      await livrer();
      return resultat;
    }));
    await occupant.exposeFunction("consulter", () => session.run(locataire, () => voirMesLoyers(pool, bail)));
    await occupant.exposeFunction("telecharger", (id: string) => session.run(locataire, () => lireMaPiece(pool, bail, id)));
    // L'accord daté est une donnée du scénario. Aucun envoi ni changement de profil externe.
    await occupant.exposeFunction("modifier", () => { throw new Error("Hors scénario"); });
    const compter = async () => (await pool.query(`select
      (select count(*)::int from public.encaissements where organization_id=$1) paiements,
      (select count(*)::int from socle.evenements where organization_id=$1 and type='loyer.recu') faits,
      (select count(*)::int from socle.archives_loyer where organization_id=$1 and quittance_id is null) recus,
      (select count(*)::int from socle.archives_loyer where organization_id=$1 and quittance_id is not null) quittances,
      (select count(*)::int from socle.evenements where organization_id=$1 and type='quittance.emise') emissions`, [org])).rows[0];

    await montrerBailleur(proprietaire);
    const montant = proprietaire.getByLabel("Montant reçu");
    const envoyer = proprietaire.getByRole("button", { name: "Enregistrer le paiement" });
    await montant.fill("300,00");
    await proprietaire.getByLabel("Date du paiement").fill("2024-01-08");
    await envoyer.dblclick();
    interrompre();
    await proprietaire.getByText(/Réponse interrompue/).waitFor();
    // Contrôler hors du gestionnaire d'envoi, avant que la reprise ne puisse
    // masquer l'échec d'une des deux commandes ou l'absence de livraison.
    expect(doubleEnvoi).toHaveLength(2);
    expect(doubleEnvoi[0]).toEqual(doubleEnvoi[1]);
    expect(doubleEnvoi[0]).toMatchObject({ recuCentimes: 30000 });
    expect(await compter()).toEqual({ paiements: 1, faits: 1, recus: 1, quittances: 0, emissions: 0 });
    await proprietaire.getByRole("button", { name: "Réessayer" }).click();
    await proprietaire.getByText("Reste dû 600,00 €").waitFor();
    expect(commandes).toHaveLength(2);
    expect(commandes[0]).toEqual(commandes[1]);
    expect(await compter()).toEqual({ paiements: 1, faits: 1, recus: 1, quittances: 0, emissions: 0 });
    await montrerLocataire(occupant);
    await occupant.getByText("Reste dû 600,00 €").waitFor();
    expect(await occupant.getByText("Télécharger la quittance").count()).toBe(0);
    const recu = await telecharger(occupant, "Télécharger le reçu");
    expect(recu).toContain("300,00 €");

    await pool.query(`insert into public.consentements_documents_locataire
      (organization_id,person_id,adresse_email,quittances_electroniques,quittances_modifie_le,account_id)
      values ($1,$2,'locataire@test.invalid',true,now(),$3)`, [org, personne, locataire]);
    await montant.fill("600,00");
    await proprietaire.getByLabel("Date du paiement").fill("2024-01-15");
    await envoyer.click();
    await proprietaire.getByText("Soldé").waitFor();
    await proprietaire.getByText("Voir la répartition").click();
    await proprietaire.locator("details").getByText("600,00 €").waitFor();
    await montrerLocataire(occupant);
    await occupant.getByText("Quittance gratuite · 900,00 €").waitFor();
    const texte = await telecharger(occupant, "Télécharger la quittance");
    expect(texte).toContain("Loyer hors charges · 800,00 €");
    expect(texte).toContain("Charges · 100,00 €");
    expect(texte).toContain("Total reçu · 900,00 €");
    expect(await telecharger(occupant, "Télécharger le reçu")).toBe(recu);

    const archives = (await pool.query(`select document_id, etat from socle.archives_loyer
      where organization_id=$1 order by quittance_id nulls last`, [org])).rows;
    expect(archives.map((d) => d.etat)).toEqual(["echec", "papier"]);
    // Rejouer la finalisation en commençant par le solde. Le fournisseur
    // a accepté la pièce avant de tomber en panne. Seul 00 peut relancer.
    for (const archive of archives) expect(await archiverPiece(pool, org, archive.document_id)).toBe("deja_archive");
    const finale = archives[0].document_id;
    expect(await livrer()).toBe("vide");
    expect(remises.get(finale)).toBe(texte);
    await reprendreRemise(pool, org, finale, "TEST-12");
    expect(await livrer()).toBe("vide");
    expect(remises.size).toBe(1);
    expect(await telecharger(occupant, "Télécharger la quittance")).toBe(texte);
    const journal = await pool.query(`select etat,ticket from socle.journal_archives_loyer
      where organization_id=$1 and document_id=$2 order by numero`, [org, finale]);
    expect(journal.rows.map((r) => r.etat)).toEqual(["attente", "en_cours", "echec", "reprise", "en_cours", "remis"]);
    expect(journal.rows[3].ticket).toBe("TEST-12");
    const succes = await pool.query(`select evenement_id from socle.journal
      where organization_id=$1 and domaine='01' and etat='succes'`, [org]);
    expect(succes.rowCount).toBe(2);

    for (const tiers of [garant, autre]) {
      await verifierRls(pool, tiers, bail);
      await session.run(tiers, async () => {
        await expect(voirLoyers(pool, bail)).rejects.toThrow("Accès refusé");
        await expect(voirMesLoyers(pool, bail)).rejects.toThrow("Accès refusé");
        await expect(lireMaPiece(pool, bail, finale)).rejects.toThrow("Accès refusé");
        await expect(payerLoyer(pool, bail, { ...commandes[0], cle: randomUUID() })).rejects.toThrow("Accès refusé");
      });
    }
    // Une session révoquée après l'affichage ne doit pas télécharger la
    // quittance, même si le document est toujours proposé sur l'ancien écran.
    await pool.query(`update public.memberships set status='inactive'
      where account_id=$1 and organization_id=$2`, [locataire, org]);
    await occupant.getByRole("button", { name: "Télécharger la quittance" }).click();
    await occupant.getByText("Document indisponible. Réessayez.").waitFor();
    await session.run(proprio, async () => {
      await expect(voirLoyers(pool, { ...bail, bailId: etranger.bailId })).rejects.toThrow("Accès refusé");
      expect((await voirLoyers(pool, bail)).appels[0].couvert).toBe(90000);
    });
    expect(commandes).toHaveLength(3);
    await session.run(autre, () => verifierInversion(pool, etranger, commandes));
    expect(await compter()).toEqual({ paiements: 2, faits: 2, recus: 1, quittances: 1, emissions: 1 });
  } finally {
    await navigateur.close();
    await pool.end();
  }
}, 90_000);
