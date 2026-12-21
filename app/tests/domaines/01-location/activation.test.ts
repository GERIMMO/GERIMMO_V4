import { createHash, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect, test, vi } from "vitest";
import { avecBase, banc, pdf, session } from "./banc-signature";
import { mesExemplaires, type Activation } from "@/socle/activation-bail";
import { repondreInvitation } from "@/socle/signature-bail";
import { url } from "./banc-paiement";

async function preparer(pool: Pool, caution = false) {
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
  await pool.query(`update public.baux set lot_id=$2,date_debut='2090-04-16',jour_echeance=5 where id=$1`,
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
