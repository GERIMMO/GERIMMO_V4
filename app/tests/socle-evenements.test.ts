import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { expect, test } from "vitest";
import { traiterUneLivraison } from "@/socle/evenements";

const contrats = readFileSync("../docs/EVENEMENTS.md", "utf8")
  .split("\n").filter(ligne => /^\|[a-z_]+\./.test(ligne))
  .map(ligne => ligne.split("|").slice(1, 5));

test("les treize faits ont des destinataires uniques et un émetteur connu", () => {
  expect(new Set(contrats.map(([type]) => type)).size).toBe(13);
  for (const [, source, cibles] of contrats) {
    const liste = cibles.split(",");
    expect(new Set(liste).size).toBe(liste.length);
    for (const numero of [source, ...liste]) expect(numero).toMatch(/^(0[1-9]|1[0-2])$/);
  }
});

// Base jetable dédiée, jamais la base des autres suites de parcours.
const url = process.env.SOCLE_TEST_DB;
test.skipIf(!url)("contrat SQL, concurrence, isolation et reprise manuelle", async () => {
  const cible = new URL(url!);
  expect(cible.hostname).toBe("127.0.0.1");
  expect(cible.pathname).toBe("/gerimmo_ci_socle");
  expect(cible.search).toBe("");
  const pool = new Pool({ connectionString: url });
  const a = randomUUID(), b = randomUUID();
  try {
    await pool.query("insert into public.organizations(id,name) values ($1,'Test A'),($2,'Test B')", [a,b]);
    for (const role of ["anon", "authenticated", "service_role"]) {
      expect((await pool.query("select has_schema_privilege($1,'socle','usage') as acces", [role])).rows[0].acces).toBe(false);
    }
    const emit = async (org: string, type: string, data: object) =>
      (await pool.query("select socle.emettre($1,$2,'test',$3) as id", [org,type,data])).rows[0].id;
    for (const [type, source, cibles, champs] of contrats) {
      const data = Object.fromEntries(champs.split(",").map(k => [k,randomUUID()]));
      // Avant la première émission, aucun doublon ne peut masquer un défaut de validation.
      await expect(emit(a, type, { ...data, hors_contrat: randomUUID() })).rejects.toThrow("Objet hors contrat");
      const refus = await pool.query(
        "select id from socle.evenements where organization_id = $1 and type = $2", [a, type],
      );
      expect(refus.rows).toHaveLength(0);
      const ids = await Promise.all([emit(a,type,data), emit(a,type,data)]);
      expect(ids[0]).toBe(ids[1]);
      const resultat = await pool.query(`select emetteur,domaine from socle.evenements e
        join socle.livraisons l on l.evenement_id=e.id where e.id=$1 order by domaine`, [ids[0]]);
      expect(resultat.rows).toEqual(cibles.split(",").map(domaine => ({ emetteur: source, domaine })));
    }
    await expect(emit(a,"lot.vacant",{})).rejects.toThrow();
    await expect(emit(a,"lot.vacant",{lot_id:randomUUID()})).rejects.toThrow();
    await expect(emit(a,"inconnu",{})).rejects.toThrow();
    const id = await emit(b,"lot.vacant",{lot_id:randomUUID()});
    const reprise = (org: string) => pool.query("select socle.reprendre($1,$2,'03','T-42')",[org,id]);
    const traiter = (action: Parameters<typeof traiterUneLivraison>[4]) =>
      traiterUneLivraison(pool,b,"03","lot.vacant",action);
    expect(await traiter(async db => {
      await db.query("update public.organizations set name='Annulé' where id=$1",[b]);
      await db.query("select 1/0");
    })).toBe("echec");
    expect((await pool.query("select name from public.organizations where id=$1",[b])).rows[0].name).toBe("Test B");
    await expect(reprise(a)).rejects.toThrow();
    await reprise(b);
    let effets = 0;
    expect(await traiter(async (_, fait) => {
      if (fait.id !== id || await traiter(async () => { effets++; }) !== "vide") throw Error("Doublon");
      effets++;
    })).toBe("succes");
    expect(await traiter(async () => { effets++; })).toBe("vide");
    expect(effets).toBe(1);
    await expect(reprise(b)).rejects.toThrow();
    const journal = await pool.query("select etat from socle.journal where evenement_id=$1 and domaine='03' order by numero",[id]);
    expect(journal.rows.map(r => r.etat)).toEqual(["attente","echec","reprise","succes"]);

    // Retour sur le banc jetable, après l'arrêt des traitements. Aucune purge.
    const nom = "20261219232435_socle_etats_journal";
    const instantane = async () => (await pool.query(
      `select j.numero, j.etat, j.ticket, l.tentatives, l.etat as livraison
       from socle.journal j join socle.livraisons l using (organization_id, evenement_id, domaine)
       where j.organization_id = $1 order by j.numero`, [b],
    )).rows;
    const avant = await instantane();
    const etatInconnu = () => pool.query(
      "insert into socle.journal(organization_id, evenement_id, domaine, etat) values ($1,$2,'03','autre')",
      [b, id],
    );
    const erreur = { code: "23514", constraint: "journal_etat_connu" };
    await expect(etatInconnu()).rejects.toMatchObject(erreur);
    const db = await pool.connect();
    try {
      await db.query("begin");
      await db.query(readFileSync(`supabase/retours-arriere/${nom}.retour.sql`, "utf8"));
      const controle = await db.query(
        "select 1 from pg_constraint where conrelid='socle.journal'::regclass and conname='journal_etat_connu'",
      );
      expect(controle.rows).toHaveLength(0);
      await db.query(readFileSync(`supabase/migrations/${nom}.sql`, "utf8"));
      await db.query("commit");
    } catch (erreur) {
      await db.query("rollback");
      throw erreur;
    } finally {
      db.release();
    }
    await expect(etatInconnu()).rejects.toMatchObject(erreur);
    expect(await instantane()).toEqual(avant);
    expect(await traiter(async () => { effets++; })).toBe("vide");
    expect(effets).toBe(1);
  } finally {
    await pool.end();
  }
});
