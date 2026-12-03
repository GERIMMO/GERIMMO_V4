import { createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const api = process.env.POSTGREST_REEL_URL;
const base = process.env.SUPALOCAL_DB;
const signature = process.env.POSTGREST_REEL_JWT_SECRET;
if (process.env.CI && (!api || !base || !signature)) throw new Error("PostgREST réel et base fictive requis dans la CI.");
if (api && (new URL(api).protocol !== "http:" || new URL(api).hostname !== "127.0.0.1")) throw new Error("PostgREST local requis.");
if (base && (new URL(base).hostname !== "127.0.0.1" || !/^\/gerimmo_ci_[a-z_]+_api$/.test(new URL(base).pathname))) {
  throw new Error("Base API fictive locale requise.");
}

const banc = vi.hoisted(() => ({ client: null as SupabaseClient | null }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => banc.client }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/marque-organisation-serveur", () => ({ chargerMarque: async () => null }));
vi.mock("@/lib/documents/rendu", () => ({
  rendrePdf: async () => new TextEncoder().encode("%PDF-1.4\n% Notice fictive\n%%EOF"), copieDeTravail: vi.fn(),
}));

import { genererDocument } from "@/app/actions/documents-generes";
import { deposerNoticeBail } from "@/app/actions/annexe-bail";
import { joindrePhotoLigneEdl } from "@/app/actions/edl";

describe.skipIf(!api || !base || !signature)("Rattachements d’un agent sur PostgREST réel", () => {
  const org = randomUUID(), autreOrg = randomUUID(), agent = randomUUID(), collegue = randomUUID(), session = randomUUID();
  let db: Client;
  let bail: string, locataire: string, edl: string, ligne: string;
  let bailVoisin: string, documentDuCollegue: string, monDocument: string, documentAutreOrg: string;
  const inserer = async (sql: string, args: string[]) => (await db.query<{ id: string }>(sql, args)).rows[0].id;

  beforeAll(async () => {
    db = new Client({ connectionString: base });
    await db.connect();
    await db.query("begin");
    try {
      await db.query("select public.tache_systeme()");
      await db.query("insert into auth.users(id,email,aud,role,email_confirmed_at) values($1,$2,'authenticated','authenticated',now())", [agent, `${agent}@example.invalid`]);
      await db.query("insert into auth.sessions(id,user_id) values($1,$2)", [session, agent]);
      await db.query(`insert into public.organizations(id,name,status,type,address_line1,postal_code,city,email_contact)
        values($1,'Agence fictive M2','active','agence','2 rue de l’Essai','75001','Paris','agence@example.invalid')`, [org]);
      await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,'agent')", [agent, org]);
      const bien = await inserer("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'Immeuble fictif','immeuble','1 rue de l’Essai','75001','Paris') returning id", [org]);
      const lot = await inserer("insert into public.lots(organization_id,bien_id,nom) values($1,$2,'Lot fictif') returning id", [org, bien]);
      const mandant = await inserer("insert into public.persons(organization_id,nom,prenom) values($1,'Mandant','Fictif') returning id", [org]);
      await db.query("insert into public.detentions(organization_id,person_id,lot_id,quote_part) values($1,$2,$3,100)", [org, mandant, lot]);
      const mandat = await inserer("insert into public.mandats(organization_id,person_id,etat,date_debut,agent_account_id) values($1,$2,'brouillon',current_date,$3) returning id", [org, mandant, agent]);
      await db.query("insert into public.mandat_lignes(organization_id,mandat_id,lot_id,taux_honoraires) values($1,$2,$3,7)", [org, mandat, lot]);
      locataire = await inserer("insert into public.persons(organization_id,nom,prenom) values($1,'Locataire','Fictif') returning id", [org]);
      bail = await inserer("insert into public.baux(organization_id,lot_id,locataire_principal,type,date_debut,loyer_hc,etat) values($1,$2,$3,'nu',current_date,600,'brouillon') returning id", [org, lot, locataire]);
      edl = await inserer("insert into public.etats_des_lieux(organization_id,bail_id,type,date_edl) values($1,$2,'entree',current_date) returning id", [org, bail]);
      ligne = await inserer("insert into public.edl_lignes(organization_id,edl_id,categorie,libelle,ordre) values($1,$2,'general','Sols',0) returning id", [org, edl]);
      await db.query("insert into auth.users(id,email,aud,role,email_confirmed_at) values($1,$2,'authenticated','authenticated',now())", [collegue, `${collegue}@example.invalid`]);
      await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,'agent')", [collegue, org]);
      const lotVoisin = await inserer("insert into public.lots(organization_id,bien_id,nom) values($1,$2,'Lot du collègue') returning id", [org, bien]);
      await db.query("insert into public.detentions(organization_id,person_id,lot_id,quote_part) values($1,$2,$3,100)", [org, mandant, lotVoisin]);
      const mandatVoisin = await inserer("insert into public.mandats(organization_id,person_id,etat,date_debut,agent_account_id) values($1,$2,'brouillon',current_date,$3) returning id", [org, mandant, collegue]);
      await db.query("insert into public.mandat_lignes(organization_id,mandat_id,lot_id,taux_honoraires) values($1,$2,$3,7)", [org, mandatVoisin, lotVoisin]);
      bailVoisin = await inserer("insert into public.baux(organization_id,lot_id,type,date_debut,loyer_hc,etat) values($1,$2,'nu',current_date,600,'brouillon') returning id", [org, lotVoisin]);
      const document = (organisation: string, auteur: string, nom: string) => inserer(
        `insert into public.documents(organization_id,deposited_by,type,titre,storage_path,mime_type,taille_octets,empreinte)
         values($1,$2,'autre',$3,$4,'application/pdf',20,$5) returning id`,
        [organisation, auteur, nom, `${organisation}/${nom}.pdf`, randomUUID()],
      );
      await db.query("insert into public.organizations(id,name,status,type) values($1,'Autre agence fictive M2','active','agence')", [autreOrg]);
      documentDuCollegue = await document(org, collegue, "Pièce du collègue");
      monDocument = await document(org, agent, "Pièce de l’agent");
      documentAutreOrg = await document(autreOrg, collegue, "Pièce de l’autre agence");
      await db.query("insert into public.document_liens(organization_id,document_id,entite,entite_id) values($1,$2,'bail',$3)", [org, documentDuCollegue, bailVoisin]);
      await db.query("commit");
    } catch (error) {
      await db.query("rollback");
      throw error;
    }

    const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const corps = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: agent, session_id: session, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 600 })}`;
    const jeton = `${corps}.${createHmac("sha256", signature!).update(corps).digest("base64url")}`;
    banc.client = createClient(api!, "banc-fictif", {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${jeton}` }, fetch: async (ressource, init) => {
        const url = new URL(String(ressource));
        if (url.pathname.startsWith("/storage/v1/object/documents/")) {
          return Response.json({ Key: url.pathname.slice("/storage/v1/object/".length) });
        }
        expect(url.pathname).toMatch(/^\/rest\/v1\//);
        url.pathname = url.pathname.slice("/rest/v1".length);
        return fetch(url, init);
      } },
    });
    vi.spyOn(banc.client.auth, "getUser").mockResolvedValue({ data: { user: { id: agent, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" } }, error: null });
  });

  afterAll(async () => {
    if (!db) return;
    try {
      await db.query("begin");
      await db.query("select public.tache_systeme()");
      for (const table of ["edl_lignes", "etats_des_lieux", "documents", "baux", "mandat_lignes", "mandats", "detentions", "lots", "biens", "persons", "memberships", "audit_log"]) {
        await db.query(`delete from public.${table} where organization_id=$1`, [org]);
      }
      await db.query("delete from public.documents where organization_id=$1", [autreOrg]);
      await db.query("delete from public.organizations where id=any($1::uuid[])", [[org, autreOrg]]);
      await db.query("delete from auth.sessions where id=$1", [session]);
      await db.query("delete from auth.users where id=any($1::uuid[])", [[agent, collegue]]);
      await db.query("commit");
    } finally { await db.end(); }
  });

  async function liens(document: string) {
    const { data, error } = await banc.client!.from("document_liens").select("entite,entite_id").eq("document_id", document).order("entite");
    expect(error).toBeNull();
    return data;
  }

  it("range une notice dans le bail et la fiche du locataire, même après un second clic", async () => {
    const generer = () => genererDocument(org, "notice", bail, `/agence/${org}/baux/${bail}`);
    const resultat = await generer();
    expect(resultat.erreur).toBeUndefined();
    expect(resultat.documentId).toBeTruthy();
    expect(await generer()).toMatchObject({ documentId: resultat.documentId, succes: expect.stringContaining("rattaché à ce dossier") });
    expect(await liens(resultat.documentId!)).toEqual(expect.arrayContaining([{ entite: "bail", entite_id: bail }, { entite: "personne", entite_id: locataire }]));
    expect(await liens(resultat.documentId!)).toHaveLength(3);
  });

  it("rattache le PDF de notice déposé par l’agent à son brouillon, une seule fois", async () => {
    const form = new FormData();
    form.set("fichier", new File(["%PDF-1.4\n% Notice officielle fictive\n%%EOF"], "notice.pdf", { type: "application/pdf" }));
    const deposer = () => deposerNoticeBail(org, bail, {}, form);
    expect(await deposer()).toMatchObject({ succes: expect.stringContaining("Notice d’information déposée") });
    expect(await deposer()).toMatchObject({ succes: expect.stringContaining("rattachée à ce bail") });
    const { rows } = await db.query<{ id: string }>("select id from public.documents where organization_id=$1 and type='notice_information'", [org]);
    expect(rows).toHaveLength(1);
    expect(await liens(rows[0].id)).toEqual([
      { entite: "organisation", entite_id: org },
      { entite: "bail", entite_id: bail },
    ]);
  });

  it("refuse un bail hors portefeuille, une agence étrangère et une pièce de collègue", async () => {
    for (const [organisation, document, cible] of [
      [org, monDocument, bailVoisin],
      [autreOrg, documentAutreOrg, bail],
      [org, documentDuCollegue, bail],
    ]) {
      const { error } = await banc.client!.rpc("rattacher_liens_ged", {
        p_org: organisation, p_document: document, p_liens: [{ entite: "bail", entite_id: cible }],
      });
      expect(error, "le rattachement doit échouer sans ajouter de lien").toMatchObject({ code: "42501" });
    }
    expect((await db.query("select document_id,entite_id from public.document_liens where document_id=any($1::uuid[])", [[monDocument, documentAutreOrg, documentDuCollegue]])).rows)
      .toEqual([{ document_id: documentDuCollegue, entite_id: bailVoisin }]);
  });

  it("rattache la photo à l’élément d’état des lieux et aux documents du bail", async () => {
    const data = new FormData();
    data.set("photo", new File([Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)], "sols.jpg", { type: "image/jpeg" }));
    const joindre = () => joindrePhotoLigneEdl(org, bail, edl, ligne, data);
    expect(await joindre()).toEqual({ succes: "Photo ajoutée." });
    const { data: element, error } = await banc.client!.from("edl_lignes").select("photo_document_id").eq("id", ligne).single();
    expect(error).toBeNull();
    expect(element?.photo_document_id).toBeTruthy();
    expect(await joindre()).toEqual({ succes: "Photo remplacée." });
    expect((await banc.client!.from("edl_lignes").select("photo_document_id").eq("id", ligne).single()).data).toEqual(element);
    expect(await liens(element!.photo_document_id)).toEqual(expect.arrayContaining([{ entite: "bail", entite_id: bail }]));
    expect(await liens(element!.photo_document_id)).toHaveLength(2);
  });

  it("le retour retire la fonction et sa version uniquement, sans défaire les liens", async () => {
    const nom = "20261203123000_rattachements_documents_agent";
    const numero = nom.slice(0, 14);
    const fonction = "public.rattacher_liens_ged(uuid,uuid,jsonb)";
    const migration = await readFile(`supabase/migrations/${nom}.sql`, "utf8");
    const retour = await readFile(`supabase/retours-arriere/${nom}.retour.sql`, "utf8");
    const droits = async () => (await db.query(`select p.prosecdef, has_function_privilege('anon',p.oid,'execute') anonyme,
      has_function_privilege('authenticated',p.oid,'execute') connecte
      from pg_proc p where p.oid=to_regprocedure($1)`, [fonction])).rows;
    await db.query("begin");
    try {
      await db.query("select public.tache_systeme()");
      const doc = await inserer(`insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte)
        values($1,'autre','Témoin retour M2',$2,'application/pdf',20,'temoin-retour-m2') returning id`, [org, `${org}/temoin-retour-m2.pdf`]);
      await db.query("insert into public.document_liens(organization_id,document_id,entite,entite_id) values($1,$2,'bail',$3)", [org, doc, bail]);
      await db.query("insert into supabase_migrations.schema_migrations(version,name) values($1,$2) on conflict do nothing", [numero, nom]);
      expect(await droits()).toEqual([{ prosecdef: false, anonyme: false, connecte: true }]);
      await db.query(retour);
      await db.query(retour);
      expect(await droits()).toEqual([]);
      expect((await db.query("select version from supabase_migrations.schema_migrations where version=$1", [numero])).rows).toEqual([]);
      expect((await db.query("select entite_id from public.document_liens where document_id=$1", [doc])).rows).toEqual([{ entite_id: bail }]);
      await db.query(migration);
      await db.query(migration);
      expect(await droits()).toEqual([{ prosecdef: false, anonyme: false, connecte: true }]);
    } finally { await db.query("rollback"); }
  });
});
