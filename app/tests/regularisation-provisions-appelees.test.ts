/**
 * LE DOCUMENT DE RÉGULARISATION DIT « PROVISIONS APPELÉES », PAS « VERSÉES » — audit « droit visible » du 01/12/2026, défaut 2.
 *
 * Le défaut : les trois courriers de charges du catalogue (régularisation, décompte annuel, consultation des justificatifs)
 * imprimaient « Provisions versées » au-dessus de `regularisations_charges.provisions`. Or cette valeur est la somme des
 * provisions APPELÉES sur l'exercice (`provisions_charges_annee` : somme de `appels_loyer.charges`), réglées ou non. Pour un
 * locataire qui n'a pas payé un terme, le document affirmait qu'il avait versé ce qu'il doit encore. Le décompte guidé par
 * les fournitures (lib/regularisation-fournitures.ts) disait déjà juste : « Provisions appelées sur l'exercice », et « Les
 * éventuels loyers ou provisions impayés restent suivis séparément dans le compte locataire. »
 *
 * Tient :
 *  1. le libellé est « Provisions appelées sur l'exercice », dans les trois courriers ; « versées » n'y figure plus ;
 *  2. le courrier dit que ces provisions sont celles des termes de l'exercice, réglés ou non, et que les impayés restent
 *     suivis à part (même phrase que le décompte guidé) ;
 *  3. avec base : un terme réglé et un terme impayé sur l'exercice — la valeur enregistrée par la vraie régularisation est
 *     la somme des DEUX provisions appelées (pas celle du seul terme réglé), le terme impayé reste dû, et le courrier
 *     produit depuis cette ligne l'imprime sous le libellé « appelées ».
 *
 * La partie avec base nécessite SUPABASE_DB_URL ; transaction annulée à la fin de chaque test, aucun DDL.
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
import { contexte } from "./fixtures/contexte-document";
import { baseSimulee } from "./fixtures/base-simulee";

vi.mock("@/lib/documents/modeles/communs", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  chargerContexteBail: vi.fn(),
  signatureOrganisation: vi.fn(async () => null),
  chargerDetenteursLot: vi.fn(async () => []),
  chargerDetenteursBien: vi.fn(async () => []),
}));
import { chargerContexteBail, type ContexteBail } from "@/lib/documents/modeles/communs";
import { assemblerComplementGestion } from "@/lib/documents/modeles/catalogue-gestion";
import type { Assemblage } from "@/lib/documents/modeles";

type Ligne = Record<string, unknown>;
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

function succes(r: Assemblage) {
  if ("erreur" in r) throw new Error(r.erreur);
  return r;
}
const texteDe = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/[  ]/g, " ").replace(/\s+/g, " ").replace(/ ([.,])/g, "$1");
const lignesDe = (html: string) => [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => c[1].replace(/<[^>]+>/g, "").replace(/[  ]/g, " ").trim()).join("|"));

let ctx: ContexteBail;
beforeEach(() => {
  ctx = contexte();
  ctx.bail.etat = "actif";
  vi.mocked(chargerContexteBail).mockImplementation(async () => ctx);
});

const organisation = { id: "org", type: "proprietaire_direct", name: "Parc de Jeanne Fictive", address_line1: "12 rue des Essais", postal_code: "69003", city: "Lyon", telephone: null, email_contact: "docs@exemple.invalid" };
const regularisation = (sur: Ligne = {}): Record<string, Ligne[]> => ({
  organizations: [organisation],
  regularisations_charges: [{ organization_id: "org", id: "reg", bail_id: "b1", annee: 2025, provisions: 100, charges_reelles: 80, ecart: 20, tardive: false, etalement_12_mois: null,
    justificatif_document: "doc", note: null, date_emission: "2026-11-24", created_at: "2026-11-24T03:18:41.476691+00:00", quote_part_colocation: null, ...sur }],
});
const CODES = ["regularisation_charges", "decompte_charges", "consultation_charges"] as const;
const courrier = async (code: (typeof CODES)[number], tables = regularisation()) =>
  succes(await assemblerComplementGestion(code, baseSimulee(tables).client, "org", "reg", { consultation: "Sur rendez-vous", detail_depenses: "Eau froide : 80 €" })).document.html;

const LIBELLE = "Provisions appelées sur l’exercice";
const PHRASE = "Les provisions appelées sont celles des termes de l’exercice, réglés ou non. Les éventuels loyers ou provisions impayés restent suivis séparément dans le compte locataire.";

describe("le libellé dit ce que la valeur est : des provisions appelées", () => {
  it.each(CODES)("%s : « Provisions appelées sur l'exercice », jamais « versées »", async (code) => {
    const html = await courrier(code);
    expect(lignesDe(html)).toContain(`${LIBELLE}|Charges réelles|Écart enregistré`);
    expect(lignesDe(html)).toContain("100,00 €|80,00 €|20,00 €");
    const texte = texteDe(html);
    expect(texte).not.toMatch(/versées/i);
    expect(texte).toContain(PHRASE);
  });

  it("même formulation que le décompte guidé par les fournitures (une seule façon de le dire)", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("src/lib/regularisation-fournitures.ts", "utf8")).toContain("Provisions appelées sur l’exercice");
    expect(readFileSync("src/lib/regularisation-fournitures.ts", "utf8")).toContain("Les éventuels loyers ou provisions impayés restent suivis séparément dans le compte locataire.");
  });

  it("les deux rappels du gestionnaire sur la répartition des charges disent aussi « appelées » : c'est ce que le décompte déduit", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["src/components/charges-communes-lot.tsx", "src/lib/export-repartition-fourniture.ts"]) {
      const s = readFileSync(f, "utf8");
      expect(s, f).not.toContain("provisions déjà versées");
      expect(s, f).toContain("Les provisions appelées sur l’exercice");
    }
  });
});

describe.skipIf(!url)("avec base : un terme réglé, un terme impayé — la valeur imprimée est celle des provisions appelées", () => {
  let db: Client, org: string, proprietaire: string, bail: string, annee: number;

  async function utilisateur() {
    const id = randomUUID();
    await db.query(`insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
      values($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2,'x',now(),'{}','{}',now(),now())`, [id, `${id}@test.local`]);
    return id;
  }
  async function agir(id: string) {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
  }

  beforeAll(async () => { db = new Client({ connectionString: url }); await db.connect(); });
  beforeEach(async () => {
    await db.query("begin"); await db.query("reset role");
    annee = Number((await db.query("select extract(year from public.aujourdhui_paris())::int - 1 a")).rows[0].a);
    proprietaire = await utilisateur();
    org = (await db.query("insert into organizations(name,type,status,essai_fin) values('TEST provisions appelées','proprietaire_direct','essai',public.aujourdhui_paris()+30) returning id")).rows[0].id;
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')", [proprietaire, org]);
    const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city,zone_tendue) values($1,'TEST Bien','appartement','1 rue fictive','69003','Lyon',false) returning id", [org])).rows[0].id;
    const lot = (await db.query("insert into lots(organization_id,bien_id,nom,etat) values($1,$2,'TEST Appartement','loue') returning id", [org, bien])).rows[0].id;
    const personne = (await db.query("insert into persons(organization_id,nom,prenom) values($1,'TEST Locataire','Awa') returning id", [org])).rows[0].id;
    // Entré le 1er novembre de l'an dernier : deux termes sur l'exercice (novembre et décembre), 450 € de loyer et 50 € de provisions.
    bail = (await db.query(`insert into baux(organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,depot_garantie,jour_echeance,zone_tendue)
      values($1,$2,$3,'nu','actif',make_date($4,11,1),450,50,450,1,false) returning id`, [org, lot, personne, annee])).rows[0].id;
    await db.query("select public.generer_appels_loyer_interne($1)", [bail]);
    // Le terme de novembre est réglé ; celui de décembre ne l'est pas.
    await db.query(`insert into encaissements(organization_id,bail_id,montant,date_paiement,mode)
      select $1,$2,a.montant_du,a.date_echeance,'virement' from appels_loyer a where a.bail_id=$2 and a.periode=make_date($3,11,1)`, [org, bail, annee]);
  });
  afterEach(async () => { await db.query("rollback"); });
  afterAll(async () => { await db?.end(); });

  it("la régularisation enregistre 100 € de provisions (deux termes appelés), alors que 50 € seulement ont été réglés ; le terme impayé reste dû", async () => {
    const termes = (await db.query<{ periode: string; charges: string; montant_du: string }>(
      "select periode::text, charges::numeric(12,2)::text, montant_du::numeric(12,2)::text from appels_loyer where bail_id=$1 and extract(year from periode)=$2 order by periode", [bail, annee])).rows;
    expect(termes).toEqual([
      { periode: `${annee}-11-01`, charges: "50.00", montant_du: "500.00" },
      { periode: `${annee}-12-01`, charges: "50.00", montant_du: "500.00" },
    ]);
    const regle = (await db.query<{ total: string }>("select coalesce(sum(montant),0)::numeric(12,2)::text total from encaissements where bail_id=$1", [bail])).rows[0].total;
    expect(regle).toBe("500.00");

    await agir(proprietaire);
    await db.query(
      `select public.regulariser_charges_avec_justificatif($1,$2,$3,null,$4::uuid::text||'/decompte-'||gen_random_uuid()||'.pdf','application/pdf',10,gen_random_uuid()::text)`,
      [bail, annee, 600, org]);
    await db.query("reset role");
    const { rows: [r] } = await db.query<Ligne>(
      `select id, organization_id, bail_id, annee, provisions::float8 provisions, charges_reelles::float8 charges_reelles, ecart::float8 ecart, tardive,
         etalement_12_mois, justificatif_document, note, date_emission::text date_emission, created_at::text created_at, quote_part_colocation
       from regularisations_charges where bail_id=$1 and annee=$2`, [bail, annee]);
    // La valeur enregistrée : les provisions APPELÉES (2 × 50 €), pas les provisions réglées (50 €).
    expect(r.provisions).toBe(100);
    // Le terme de décembre reste dû, suivi à part (la dette du bail compte au moins son loyer et ses provisions).
    const dette = (await db.query<{ impayes: string }>("select impayes::numeric(12,2)::text impayes from public.montants_reels_bail($1)", [bail])).rows[0];
    expect(Number(dette.impayes)).toBeGreaterThanOrEqual(500);

    // Le courrier produit depuis cette ligne : 100 € sous « Provisions appelées sur l'exercice », jamais « versées ».
    ctx.bail.id = String(r.bail_id);
    const html = succes(await assemblerComplementGestion("regularisation_charges", baseSimulee({ organizations: [{ ...organisation, id: org }], regularisations_charges: [r] }).client,
      org, String(r.id), { consultation: "Sur rendez-vous", detail_depenses: "Eau froide" })).document.html;
    const entete = lignesDe(html).findIndex((l) => l.startsWith(LIBELLE));
    expect(entete).toBeGreaterThanOrEqual(0);
    expect(lignesDe(html)[entete + 1].split("|")[0]).toBe("100,00 €");
    expect(texteDe(html)).not.toMatch(/versées/i);
    expect(texteDe(html)).toContain(PHRASE);
  });
});
