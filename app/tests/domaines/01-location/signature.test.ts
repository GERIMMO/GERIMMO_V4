import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { expect, test, vi } from "vitest";
import { texteMentionCaution } from "@/lib/mention-caution";
import { figerBail, mesInvitations, repondreInvitation, type SourceSignature } from "@/socle/signature-bail";
import { bailDeTest, poolDeTest, url } from "./banc-paiement";

const session = vi.hoisted(() => ({ compte: "" }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({
    data: { user: session.compte ? { id: session.compte } : null }, error: null,
  }) } }),
}));

type Preuve = NonNullable<Awaited<ReturnType<SourceSignature["preuve"]>>>;
const pdf = (texte: string) => Buffer.from("%PDF-1.7 " + texte);

async function nouveauCompte(pool: Pool, organisationId: string, role: "garant" | "locataire") {
  const id = randomUUID();
  await pool.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
    values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}')`, [id, id + "@test.invalid"]);
  await pool.query("insert into public.memberships(account_id,organization_id,role) values ($1,$2,$3)", [id, organisationId, role]);
  return id;
}

async function banc(pool: Pool, avecCaution = false) {
  const proprietaire = randomUUID();
  const actif = await bailDeTest(pool, proprietaire);
  const cible = { ...actif, bailId: randomUUID() };
  const { organisationId, bailId } = cible;
  const { rows: [b] } = await pool.query(`insert into public.baux
    (id,organization_id,lot_id,type,etat,locataire_principal,loyer_hc,charges,date_debut)
    select $1,organization_id,lot_id,'nu','brouillon',locataire_principal,800,100,'2027-01-01'
    from public.baux where id=$2 returning locataire_principal`, [bailId, actif.bailId]);
  const { rows: [titulaire] } = await pool.query("select id from public.persons where organization_id=$1 and account_id=$2",
    [organisationId, proprietaire]);
  const locataire = await nouveauCompte(pool, organisationId, "locataire");
  await pool.query("update public.persons set account_id=$2 where id=$1", [b.locataire_principal, locataire]);
  const garantId = randomUUID();
  const garant = avecCaution ? await nouveauCompte(pool, organisationId, "garant") : "";
  if (avecCaution) {
    await pool.query("insert into public.persons(id,organization_id,account_id,nom,prenom) values ($1,$2,$3,'Test','Caution')",
      [garantId, organisationId, garant]);
    await pool.query(`insert into public.bail_personnes(organization_id,bail_id,person_id,role,garant_de)
      values ($1,$2,$3,'garant',$4)`, [organisationId,bailId,garantId,b.locataire_principal]);
  }
  const mention = texteMentionCaution({ caution: "Caution Test", locataires: "Locataire Test",
    plafond: "mille euros (1 000,00 €)", solidaire: true });
  const dossier: Awaited<ReturnType<SourceSignature["dossier"]>> = {
    ...cible, revision: "v1", bail: { ...cible, pdf: pdf("bail"), documentId: randomUUID() }, blocages: [],
    actes: avecCaution ? [{ ...cible, pdf: pdf("caution"), documentId: randomUUID(), mention,
      garantId, locataireId: b.locataire_principal }] : [],
  };
  const t = { ...cible, personneId: titulaire.id, nom: "Bailleur Test", adresse: "5 rue du Test" };
  const pouvoir = { ...cible, compteId: proprietaire, signataireId: titulaire.id, preuveId: randomUUID(),
    titulaires: [titulaire.id], nature: "identite" as const, acte: "signer_bail" as const,
    etat: "verifiee" as "verifiee" | "revoquee" };
  const preuves = new Map<string, Preuve>();
  const source: SourceSignature = {
    dossier: async () => dossier,
    pouvoir: async () => ({ ...cible, qualite: "Personne physique", version: dossier.revision,
      titulaires: [t], representant: null, preuve: { ...pouvoir, version: dossier.revision } }),
    preuve: async (_, id) => preuves.get(id) ?? null,
  };
  session.compte = proprietaire;
  function figer() { return figerBail(pool, source, cible); }
  async function inviter(compte: string, documentId = dossier.bail.documentId) {
    session.compte = compte;
    const invitation = (await mesInvitations(pool, source, cible)).find(i => i.documentId === documentId)!;
    expect(invitation).toBeDefined();
    const p: Preuve = {
      ...cible, ...invitation, preuveId: randomUUID(), compteId: compte, horodatage: new Date().toISOString(),
      role: compte === proprietaire ? "proprietaire_direct" : compte === garant ? "garant" : "locataire",
      personneId: compte === proprietaire ? titulaire.id : compte === garant ? garantId : b.locataire_principal,
      decision: "signature", consentement: true, identiteVerifiee: true, integriteVerifiee: true,
      attestation: Buffer.from("attestation du banc"), mention: compte === garant ? mention : undefined,
    };
    preuves.set(p.preuveId, p);
    const repondre = () => repondreInvitation(pool, source, { ...cible, ...invitation }, p.preuveId);
    return { p, repondre };
  }
  return { cible, source, dossier, proprietaire, locataire, garant, pouvoir, figer, inviter };
}

async function avecBase(action: (pool: Pool) => Promise<void>) {
  const pool = poolDeTest();
  try { await action(pool); } finally { await pool.end(); session.compte = ""; }
}

test.skipIf(!url)("signature SQL, double invitation, pouvoirs relus et double dernière preuve", () => avecBase(async pool => {
  const b = await banc(pool);
  const [v1,v2] = await Promise.all([b.figer(), b.figer()]);
  expect(v1).toBe(v2);
  const bailleur = await b.inviter(b.proprietaire);
  b.pouvoir.etat = "revoquee";
  await expect(bailleur.repondre()).rejects.toThrow("Signature bloquée");
  b.pouvoir.etat = "verifiee";
  expect(await bailleur.repondre()).toEqual({ etat: "en_attente", reprise: false });
  const locataire = await b.inviter(b.locataire);
  const resultats = await Promise.all([locataire.repondre(), locataire.repondre()]);
  expect(resultats.map(r => r.etat)).toEqual(["complet","complet"]);
  expect(resultats.filter(r => r.reprise)).toHaveLength(1);
  const { rows } = await pool.query("select pouvoir_id,attestation from socle.preuves_bail where version_id=$1", [v1]);
  expect(rows).toHaveLength(2);
  expect(rows.some(r => r.pouvoir_id === b.pouvoir.preuveId)).toBe(true);
  expect(rows.every(r => r.attestation.equals(locataire.p.attestation))).toBe(true);
}));

test.skipIf(!url)("signature SQL, droits retirés après affichage et bail modifié en base", () => avecBase(async pool => {
  const b = await banc(pool);
  const version = await b.figer();
  const proprio = await b.inviter(b.proprietaire);
  await pool.query("update public.memberships set status='inactive' where account_id=$1 and organization_id=$2",
    [b.proprietaire, b.cible.organisationId]);
  await expect(proprio.repondre()).rejects.toThrow("Accès refusé");
  const locataire = await b.inviter(b.locataire);
  await pool.query("update public.baux set loyer_hc=850 where id=$1", [b.cible.bailId]);
  await expect(locataire.repondre()).rejects.toThrow("Nouvelle version");
  expect((await pool.query("select * from socle.preuves_bail where version_id=$1", [version])).rowCount).toBe(0);
}));

test.skipIf(!url)("signature SQL, un refus est définitif pour la version et ne signe pas le bail", () => avecBase(async pool => {
  const b = await banc(pool);
  await b.figer();
  const proprio = await b.inviter(b.proprietaire);
  const locataire = await b.inviter(b.locataire);
  locataire.p.decision = "refus";
  locataire.p.consentement = false;
  expect((await locataire.repondre()).etat).toBe("refuse");
  session.compte = b.proprietaire;
  await expect(proprio.repondre()).rejects.toThrow("indisponible");
  expect(await mesInvitations(pool, b.source, b.cible)).toEqual([]);
  expect((await pool.query("select etat from public.baux where id=$1", [b.cible.bailId])).rows[0].etat).toBe("brouillon");
}));

test.skipIf(!url)("signature SQL, document modifié puis nouvelle version, aucune invitation réutilisable", () => avecBase(async pool => {
  const b = await banc(pool);
  const v1 = await b.figer();
  const ancienne = await b.inviter(b.locataire);
  b.dossier.bail.pdf = pdf("nouveau loyer");
  expect(await mesInvitations(pool, b.source, b.cible)).toEqual([]);
  await expect(ancienne.repondre()).rejects.toThrow("Nouvelle version");
  session.compte = b.proprietaire;
  await expect(b.figer()).rejects.toThrow("Nouvelle version");
  b.dossier.revision = "v2";
  expect(await b.figer()).not.toBe(v1);
  session.compte = b.locataire;
  await expect(ancienne.repondre()).rejects.toThrow("indisponible");
  const { rows: [ancienneVersion] } = await pool.query("select documents,invalidee_le from socle.versions_bail where version_id=$1", [v1]);
  expect(ancienneVersion.invalidee_le).toBeTruthy();
  expect(Buffer.from(ancienneVersion.documents[0].contenu, "base64")).toEqual(pdf("bail"));
}));

test.skipIf(!url)("signature SQL, aucune preuve partielle ou mal rattachée, reprise après une panne", () => avecBase(async pool => {
  const b = await banc(pool);
  b.dossier.blocages = ["Diagnostic"];
  await expect(b.figer()).rejects.toThrow("incomplet");
  b.dossier.blocages = [];
  const version = await b.figer();
  const invite = await b.inviter(b.locataire);
  const original = { ...invite.p };
  const variations: Partial<Preuve>[] = [
    { consentement: false }, { identiteVerifiee: false }, { integriteVerifiee: false }, { attestation: Buffer.alloc(0) },
    { horodatage: "inconnu" }, { horodatage: "2001-01-01T00:00:00Z" }, { horodatage: "2200-01-01T00:00:00Z" },
    { versionId: randomUUID() }, { personneId: randomUUID() }, { compteId: randomUUID() }, { empreinte: "autre" },
    { invitationId: randomUUID() }, { role: "garant" }, { organisationId: randomUUID() }, { bailId: randomUUID() },
  ];
  for (const champs of variations) {
    Object.assign(invite.p, original, champs);
    await expect(invite.repondre()).rejects.toThrow("Preuve incomplète");
  }
  Object.assign(invite.p, original);
  const relire = b.source.preuve;
  b.source.preuve = async () => { throw new Error("Indisponible"); };
  await expect(invite.repondre()).rejects.toThrow("Indisponible");
  expect((await pool.query("select * from socle.preuves_bail where version_id=$1", [version])).rowCount).toBe(0);
  b.source.preuve = relire;
  expect((await invite.repondre()).etat).toBe("en_attente");
}));

test.skipIf(!url)("signature SQL, R4, usurpation, accès direct et retour avec preuves refusés", () => avecBase(async pool => {
  const b = await banc(pool);
  const version = await b.figer();
  const invite = await b.inviter(b.locataire);
  await expect(b.figer()).rejects.toThrow("Accès refusé");
  session.compte = b.proprietaire;
  await expect(invite.repondre()).rejects.toThrow("indisponible");
  session.compte = randomUUID();
  await expect(invite.repondre()).rejects.toThrow("Accès refusé");
  session.compte = b.locataire;
  await expect(mesInvitations(pool, b.source, { ...b.cible, organisationId: randomUUID() })).rejects.toThrow("Accès refusé");
  await invite.repondre();
  for (const role of ["anon", "authenticated", "service_role"]) {
    const { rows } = await pool.query(`select relrowsecurity and not
      has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole from pg_class where oid in
      ('socle.versions_bail'::regclass,'socle.invitations_bail'::regclass,'socle.preuves_bail'::regclass)`, [role]);
    expect(rows).toEqual([{ isole: true }, { isole: true }, { isole: true }]);
  }
  const retour = readFileSync("supabase/retours-arriere/20261221061722_socle_signatures_bail.retour.sql", "utf8");
  await expect(pool.query(retour)).rejects.toThrow("Retour refusé");
  expect((await pool.query("select 1 from socle.preuves_bail where version_id=$1", [version])).rowCount).toBe(1);
}));

test.skipIf(!url)("signature SQL, la caution signe son seul acte et la mention est relue", () => avecBase(async pool => {
  const b = await banc(pool, true);
  await b.figer();
  const acte = b.dossier.actes[0];
  const garant = await b.inviter(b.garant, acte.documentId);
  expect((await mesInvitations(pool, b.source, b.cible)).map(i => i.documentId)).toEqual([acte.documentId]);
  garant.p.mention = "OK";
  await expect(garant.repondre()).rejects.toThrow("Mention incomplète");
  garant.p.mention = acte.mention;
  expect((await garant.repondre()).etat).toBe("en_attente");
  await (await b.inviter(b.locataire)).repondre();
  expect((await (await b.inviter(b.proprietaire)).repondre()).etat).toBe("en_attente");
  const invitation = await b.inviter(b.proprietaire, acte.documentId);
  b.pouvoir.etat = "revoquee";
  await expect(invitation.repondre()).rejects.toThrow("Signature bloquée");
  b.pouvoir.etat = "verifiee";
  expect((await invitation.repondre()).etat).toBe("complet");
}));
