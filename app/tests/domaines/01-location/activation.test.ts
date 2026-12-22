import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { avecBase, banc, nouveauCompte, pdf, preparer, session } from "./banc-signature";
import { mesExemplaires } from "@/socle/activation-bail";
import { url } from "./banc-paiement";

for (const dernier of ["locataire","proprietaire"] as const) {
  test.skipIf(!url)("activation SQL, R5, dernière preuve en double du " + dernier, () => avecBase(async pool => {
    const b = await preparer(pool);
    const premier = await b.invitation(dernier === "locataire" ? b.proprietaire : b.locataire);
    expect(await premier.signer()).toEqual({ etat: "en_attente", reprise: false });
    expect(await mesExemplaires(pool, b.cible)).toEqual([]);
    const fin = await b.invitation(b[dernier]);
    const resultats = await Promise.all([fin.signer(),fin.signer()]);
    expect(resultats.map(r => r.etat)).toEqual(["actif","actif"]);
    expect(resultats.map(r => r.reprise).sort()).toEqual([false,true]);
    expect(b.activation.activer).toHaveBeenCalledOnce();
    await expect(fin.signer(randomUUID())).rejects.toThrow("Invitation indisponible");
    const { organisationId, bailId } = b.cible;
    expect((await pool.query("select type,donnees from socle.evenements where organization_id=$1", [organisationId])).rows)
      .toEqual([{ type: "bail.signe", donnees: { bail_id: bailId, lot_id: b.lot } }]);
    expect((await pool.query(`select periode::text,date_echeance::text,montant_du::int,loyer_hc::int,charges::int,prorata
      from public.appels_loyer where bail_id=$1`, [bailId])).rows).toEqual([{
      periode: "2090-04-01", date_echeance: "2090-04-16", montant_du: 450, loyer_hc: 400, charges: 50, prorata: true,
    }]);
    for (const compte of [b.locataire,b.proprietaire]) {
      session.compte = compte;
      expect(await mesExemplaires(pool,b.cible)).toEqual([
        { nature: "bail", pdf: pdf(b.dossier.bail.documentId + " signé") },
      ]);
    }
  }));
}

test.skipIf(!url)("activation SQL, une reconduction sans départ garde le lot loué", () => avecBase(async pool => {
  const b = await preparer(pool);
  await (await b.invitation(b.locataire)).signer();
  const fin = await b.invitation(b.proprietaire);
  await fin.signer();
  // La décision de reconduire est donnée. Lire le dossier sur la nouvelle
  // période et rejouer le dernier accusé sans clore ni recréer le bail.
  await pool.query("update public.baux set date_fin='2096-04-15' where id=$1", [b.cible.bailId]);
  expect(await fin.signer()).toEqual({ etat: "actif", reprise: true });
  const lot = await pool.query(`select b.etat as bail,l.etat as lot,b.date_fin::text
    from public.baux b join public.lots l on l.id=b.lot_id where b.id=$1`, [b.cible.bailId]);
  expect(lot.rows).toEqual([{ bail: "actif", lot: "loue", date_fin: "2096-04-15" }]);
  expect((await pool.query("select type from socle.evenements where organization_id=$1", [b.cible.organisationId])).rows)
    .toEqual([{ type: "bail.signe" }]);
}));

test.skipIf(!url)("activation SQL, R4, consentement et exemplaires par partie", () => avecBase(async pool => {
  const b = await preparer(pool,true);
  const acte = b.dossier.actes[0].documentId;
  await (await b.invitation(b.proprietaire)).signer();
  await (await b.invitation(b.proprietaire,acte)).signer();
  await (await b.invitation(b.locataire)).signer();
  expect(b.activation.activer).not.toHaveBeenCalled();
  const fin = await b.invitation(b.garant,acte);
  await fin.signer();
  for (const compte of [b.garant,b.proprietaire,b.locataire]) {
    session.compte = compte;
    const copies = await mesExemplaires(pool,b.cible);
    expect(copies.map(c => c.nature)).toEqual(compte === b.locataire ? ["bail"] : ["bail","caution"]);
    if (compte !== b.locataire) expect(copies[1].pdf).toEqual(pdf(acte + " signé"));
  }
  await expect(fin.signer()).rejects.toThrow("Invitation indisponible");
  const autre = await banc(pool);
  expect(await mesExemplaires(pool,b.cible)).toEqual([]);
  session.compte = b.locataire;
  expect(await mesExemplaires(pool,{ ...b.cible, organisationId: autre.cible.organisationId })).toEqual([]);
  session.compte = await nouveauCompte(pool,b.cible.organisationId,"locataire");
  expect(await mesExemplaires(pool,b.cible)).toEqual([]);
  for (const role of ["anon","authenticated","service_role"]) {
    const { rows } = await pool.query(`select relrowsecurity and not
      has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class
      where oid='socle.archives_bail'::regclass`, [role]);
    expect(rows).toEqual([{ isole: true }]);
  }
  const retour = readFileSync("supabase/retours-arriere/20261221063453_socle_activation_bail.retour.sql", "utf8");
  await expect(pool.query(retour)).rejects.toThrow("Retour refusé");
}));

test.skipIf(!url)("activation SQL, panne après dépôt, preuve étrangère et reprise", () => avecBase(async pool => {
  const b = await preparer(pool);
  await (await b.invitation(b.proprietaire)).signer();
  const fin = await b.invitation(b.locataire);
  b.pouvoir.etat = "revoquee";
  await expect(fin.signer()).rejects.toThrow("Signature bloquée");
  b.pouvoir.etat = "verifiee";
  const copie = b.activation.copieSignee;
  b.activation.copieSignee = async (...args) => ({ ...await copie(...args), versionId: randomUUID() });
  await expect(fin.signer()).rejects.toThrow("Copie signée indisponible");
  b.activation.copieSignee = copie;
  const depot = b.activation.activer;
  b.activation.activer = async (...args) => { await depot(...args); throw new Error("Indisponible"); };
  await expect(fin.signer()).rejects.toThrow("Indisponible");
  expect((await pool.query("select etat,document_signe from public.baux where id=$1",[b.cible.bailId])).rows)
    .toEqual([{ etat: "brouillon", document_signe: null }]);
  expect((await pool.query("select id from socle.evenements where organization_id=$1",[b.cible.organisationId])).rowCount).toBe(0);
  expect((await pool.query("select id from public.appels_loyer where bail_id=$1",[b.cible.bailId])).rowCount).toBe(0);
  expect(await mesExemplaires(pool,b.cible)).toEqual([]);
  b.activation.activer = depot;
  expect((await fin.signer()).etat).toBe("actif");
  const suivis = await pool.query(`select domaine from socle.livraisons where organization_id=$1 order by domaine`,
    [b.cible.organisationId]);
  expect(suivis.rows.map(r => r.domaine)).toEqual(["02","03","04","05","06","11"]);
}));

test.skipIf(!url)("activation SQL, refus et appel déjà établi ne déclenchent aucun second appel", () => avecBase(async pool => {
  const b = await preparer(pool);
  const refus = await b.invitation(b.locataire);
  refus.p.decision = "refus";
  refus.p.consentement = false;
  expect((await refus.signer()).etat).toBe("refuse");
  expect((await refus.signer()).etat).toBe("refuse");
  expect(b.activation.activer).not.toHaveBeenCalled();
  expect(await mesExemplaires(pool,b.cible)).toEqual([]);
  const autre = await preparer(pool);
  await (await autre.invitation(autre.proprietaire)).signer();
  const fin = await autre.invitation(autre.locataire);
  const activer = autre.activation.activer;
  autre.activation.activer = async (...args) => {
    await activer(...args);
    // Un autre mécanisme a déjà calculé ce terme, avec une somme différente.
    await args[0].query(`insert into public.appels_loyer
      (organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      values ($1,$2,'2090-04-01','2090-04-16',800,100,900)`, [autre.cible.organisationId,autre.cible.bailId]);
  };
  await expect(fin.signer()).rejects.toThrow("Appel existant différent");
  expect((await pool.query("select id from socle.evenements where organization_id=any($1::uuid[])",
    [[b.cible.organisationId,autre.cible.organisationId]])).rowCount).toBe(0);
}));
