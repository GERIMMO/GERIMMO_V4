import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

const connexion = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(connexion);

describe.skipIf(!connexion)("promotions et garde de réservation en base fictive", () => {
  const db = new Client({ connectionString: connexion });
  beforeAll(async () => { await db.connect(); });
  afterAll(async () => { await db.end(); });

  it("livre un créneau distinct en simulation et protège les données du public", async () => {
    const r = await db.query("select actif,direct,validation,jour_1,jour_2 from public.marketing_promotions_reglages");
    expect(r.rows).toEqual([{ actif: false, direct: false, validation: true, jour_1: 3, jour_2: 7 }]);
    const droits = await db.query(`select
      has_table_privilege('anon','public.marketing_promotions','select') as public_lit,
      has_table_privilege('authenticated','public.marketing_promotions_inscriptions','select') as compte_lit,
      has_function_privilege('authenticated','public.reserver_promotion_facebook(uuid,integer,integer,text,boolean)','execute') as compte_reserve`);
    expect(droits.rows[0]).toEqual({ public_lit: false, compte_lit: false, compte_reserve: false });
    const taches = await db.query("select jobname,schedule from cron.job where jobname in ('marketing-declencheur','thira-promotions-declencheur') order by jobname");
    expect(taches.rows.find(t => t.jobname === "thira-promotions-declencheur")?.schedule).toBe("*/5 * * * *");
    expect(taches.rows.find(t => t.jobname === "marketing-declencheur")).toBeTruthy();
    const garde = await db.query("select cle from public.supervision_taches_arret where tache='thira-promotions-declencheur'");
    expect(garde.rows).toEqual([{ cle: "marketing" }]);
  });

  it("réserve la lecture et les compteurs à la supervision permanente avec second facteur", async () => {
    await db.query("begin");
    try {
      const superviseur = randomUUID(), proprietaire = randomUUID(), promotion = randomUUID();
      await db.query(`insert into auth.users (id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
        select id,'authenticated','authenticated',id::text || '@test.local','{}','{}' from unnest($1::uuid[]) as comptes(id)`, [[superviseur, proprietaire]]);
      await db.query("insert into public.memberships(account_id,organization_id,role,status) values($1,null,'super_admin','active')", [superviseur]);
      await db.query(`insert into public.marketing_promotions(id,jour,programmee_le,theme,titre,texte,texte_groupe,gabarit,variante_visuelle,gratuit)
        values($1,'2026-01-07','2026-01-07T05:00:00Z','thira','Exemple de promotion','Texte fictif à publier','Variante fictive','fonction',10,true)`, [promotion]);
      await db.query("insert into public.marketing_promotions_alertes(promotion_id,type) values($1,'groupe')", [promotion]);
      await db.query("insert into public.marketing_promotions_inscriptions(compte_id,promotion_id,audience) values($1,$2,'groupe')", [proprietaire, promotion]);

      for (const [sub, aal, autorise] of [[proprietaire, "aal2", false], [superviseur, "aal1", false], [superviseur, "aal2", true]] as const) {
        await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub, aal, role: "authenticated" })]);
        await db.query("set local role authenticated");
        const { rows } = await db.query(`select
          exists(select from public.marketing_promotions_reglages) as reglages,
          exists(select from public.marketing_promotions where id=$1) as publication,
          exists(select from public.marketing_promotions_alertes where promotion_id=$1) as alerte,
          exists(select from public.compter_inscriptions_promotions() where promotion_id=$1 and groupe=1) as compteur,
          has_table_privilege('public.marketing_promotions','update') as modifier`, [promotion]);
        expect(rows).toEqual([{ reglages: autorise, publication: autorise, alerte: autorise, compteur: autorise, modifier: false }]);
        await db.query("reset role");
      }
    } finally { await db.query("rollback"); }
  });

  it("refuse le mode simulation, exige l’approbation, puis réserve une seule fois", async () => {
    const id = randomUUID();
    await db.query("begin");
    try {
      const { rows: [{ version }] } = await db.query("update public.marketing_promotions_reglages set actif=true,direct=false,validation=true,jour_1=3,jour_2=7,heure_1='06:00' where singleton returning version");
      await db.query("update public.marketing_reglages set jours_semaine='{2,5}' where singleton");
      await db.query(`insert into public.marketing_promotions(id,jour,programmee_le,theme,titre,texte,texte_groupe,gabarit,variante_visuelle,gratuit)
        values($1,'2026-01-07','2026-01-07T05:00:00Z','thira','Exemple de promotion','Texte fictif à publier','Variante fictive', 'fonction',10,true)`, [id]);
      await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
      const reserver = async (versionReglages = version) => (await db.query("select public.reserver_promotion_facebook($1,1,$2,'Message fictif unique',false) as ok", [id, versionReglages])).rows[0]?.ok;
      expect(await reserver()).toBe(false);
      await db.query("update public.marketing_promotions_reglages set direct=true where singleton");
      expect(await reserver()).toBe(false);
      await db.query("update public.marketing_promotions set valide_le=now(),statut='prete' where id=$1",[id]);
      await db.query("update public.marketing_reglages set jours_semaine='{3,5}' where singleton");
      expect(await reserver()).toBe(false);
      await db.query("update public.marketing_reglages set jours_semaine='{2,5}' where singleton");
      expect(await reserver(version - 1)).toBe(false);
      expect(await reserver()).toBe(true);
      expect(await reserver()).toBe(false);
      const r = await db.query("select statut,tentatives,message_envoye from public.marketing_promotions where id=$1",[id]);
      expect(r.rows[0]).toEqual({ statut: "en_cours", tentatives: 1, message_envoye: "Message fictif unique" });
      await db.query("update public.marketing_promotions set statut='a_verifier' where id=$1", [id]);
      expect(await reserver()).toBe(false);
    } finally { await db.query("rollback"); }
  });
});
