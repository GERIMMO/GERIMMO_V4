import { randomUUID } from "node:crypto";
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
