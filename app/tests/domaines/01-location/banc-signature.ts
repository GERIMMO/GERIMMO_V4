import { createHash, randomUUID } from "node:crypto";
import type { Activation } from "@/socle/activation-bail";
import type { Pool } from "pg";
import { expect, vi } from "vitest";
import { texteMentionCaution } from "@/lib/mention-caution";
import { figerBail, mesInvitations, repondreInvitation, type SourceSignature } from "@/socle/signature-bail";
import { bailDeTest, poolDeTest } from "./banc-paiement";

const session = vi.hoisted(() => ({ compte: "" }));
export { session };
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({
    data: { user: session.compte ? { id: session.compte } : null }, error: null,
  }) } }),
}));

export type Preuve = NonNullable<Awaited<ReturnType<SourceSignature["preuve"]>>>;
export const pdf = (texte: string) => Buffer.from("%PDF-1.7 " + texte);

export async function nouveauCompte(pool: Pool, organisationId: string, role: "garant" | "locataire") {
  const id = randomUUID();
  await pool.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
    values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}')`, [id, id + "@test.invalid"]);
  await pool.query("insert into public.memberships(account_id,organization_id,role) values ($1,$2,$3)", [id, organisationId, role]);
  return id;
}

export async function banc(pool: Pool, avecCaution = false) {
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

export async function avecBase(action: (pool: Pool) => Promise<void>) {
  const pool = poolDeTest();
  try { await action(pool); } finally { await pool.end(); session.compte = ""; }
}

export async function preparer(pool: Pool, caution = false) {
  const b = await banc(pool, caution);
  const { organisationId, bailId } = b.cible;
  const { rows: [bien] } = await pool.query(`with membre as materialized (
    select set_config('request.jwt.claim.sub',$2,true),
      set_config('request.jwt.claims',json_build_object('sub',$2::text,'role','authenticated')::text,true))
    select public.creer_bien_avec_lot($1,'9 rue du Test','appartement'::public.bien_type,
      '9 rue du Test',null,'75011','Paris',1985,false,42,2) as id from membre`, [organisationId,b.proprietaire]);
  const { rows: [lot] } = await pool.query("select id,bien_id from public.lots where bien_id=$1", [bien.id]);
  await pool.query("delete from public.detentions where lot_id=$1", [lot.id]);
  await pool.query(`insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut)
    select $1,$2,id,100,'2024-01-01' from public.persons where organization_id=$1 and account_id=$3`,
  [organisationId,lot.id,b.proprietaire]);
  await pool.query(`insert into public.diagnostics(organization_id,lot_id,type,date_realisation,date_expiration)
    values ($1,$2,'dpe',current_date,current_date+365)`, [organisationId,lot.id]);
  await pool.query(`insert into public.diagnostics(organization_id,bien_id,type,date_realisation,date_expiration)
    values ($1,$2,'erp',current_date,current_date+180)`, [organisationId,lot.bien_id]);
  await pool.query("update public.lots set etat='disponible' where id=$1", [lot.id]);
  await pool.query(`update public.baux set lot_id=$2,date_debut='2090-04-16',date_fin='2093-04-15',jour_echeance=5 where id=$1`,
    [bailId,lot.id]);

  // Le banc fournit deux sessions indépendantes. Le dépôt du PDF fictif est
  // réalisé par le propriétaire de test via la fonction historique sous RLS.
  // Aucun circuit électronique réel ou déclaré de production sur cette copie.
  const activation: Activation = {
    copieSignee: async (_, piece) => ({
      ...piece, signatureVerifiee: true, pdf: pdf(piece.documentId + " signé"),
    }),
    activer: vi.fn<Activation["activer"]>(async (db, version, contenu) => {
      const { rows: [doc] } = await db.query(
        `insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte,deposited_by)
          values ($1,'bail','Bail signé',$1::uuid::text||'/'||gen_random_uuid()||'.pdf','application/pdf',$2,$3,$4)
          returning id`, [organisationId,contenu.length,createHash("sha256").update(contenu).digest("hex"),b.proprietaire]);
      await db.query(`select set_config('request.jwt.claim.sub',$1,true),
        set_config('request.jwt.claims',json_build_object('sub',$1::text,'role','authenticated')::text,true)`,
      [b.proprietaire]);
      await db.query("set local role authenticated");
      await db.query("select public.activer_bail_papier($1,$2,$3)", [version.organisationId,version.bailId,doc.id]);
      await db.query("reset role");
    }),
  };
  const version = await b.figer();
  async function invitation(compte: string, documentId?: string) {
    const { p } = await b.inviter(compte, documentId);
    return { p, signer: (id = p.preuveId) => repondreInvitation(pool,b.source,p,id,activation) };
  }
  return { ...b, lot: lot.id, version, activation, invitation };
}
