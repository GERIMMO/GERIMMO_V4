import { randomInt } from "node:crypto";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const DB_URL = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(DB_URL);

const APPEL = "select public.traiter_inscription_artisan_atomique($1,$2,$3,$4,$5)";

async function compte(db: Client, superAdmin = false) {
  const { rows: [utilisateur] } = await db.query(
    `insert into auth.users (id, aud, role, email, encrypted_password,
       email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values (gen_random_uuid(), 'authenticated', 'authenticated',
       'supervision-' || gen_random_uuid() || '@test.local', 'x', now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now()) returning id`
  );
  if (superAdmin) await db.query(
    "insert into public.memberships (account_id, organization_id, role) values ($1,null,'super_admin')",
    [utilisateur.id]
  );
  return utilisateur.id as string;
}

async function fiche(db: Client, siretVerifie = false, assurance = true) {
  const { rows: [artisan] } = await db.query(
    `insert into public.artisans (raison_sociale, siret, telephone, siret_etat)
     values ('Artisan recette supervision', $1, '0600000000', $2) returning id`,
    [String(randomInt(10_000_000_000_000, 100_000_000_000_000)), siretVerifie ? "verifie" : "non_verifie"]
  );
  // Décision du 27/09 : une validation exige une décennale ET une RC pro en cours.
  if (assurance) {
    await piece(db, artisan.id, "rc_pro");
    await piece(db, artisan.id, "decennale");
  }
  return artisan.id as string;
}

async function piece(db: Client, artisan: string, type: "rc_pro" | "decennale" | "kbis" | "urssaf", expireLe = "2099-12-31") {
  await db.query(
    `insert into public.artisan_pieces (artisan_id, type, storage_path, mime_type, taille_octets, empreinte, expire_le)
     values ($1::uuid, $2::public.artisan_piece_type, 'artisans/' || $1::text || '/' || gen_random_uuid() || '.pdf', 'application/pdf', 100, gen_random_uuid()::text, $3::date)`,
    [artisan, type, expireLe]
  );
}

async function constaterRegistre(db: Client, artisan: string) {
  await db.query(`select public.consigner_siret_registre_artisan(id,siret,statut_plateforme)
    from public.artisans where id=$1`, [artisan]);
}

async function completerDossier(db: Client, artisan: string) {
  await constaterRegistre(db, artisan);
  await piece(db, artisan, "kbis");
  await piece(db, artisan, "urssaf");
}

async function agir(db: Client, utilisateur: string) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims',
    json_build_object('sub',$1::text,'role','authenticated','aal','aal2')::text,true)`, [utilisateur]);
  await db.query("set local role authenticated");
}

async function essai(db: Client, params: unknown[]) {
  await db.query("savepoint essai");
  try {
    const resultat = await db.query(APPEL, params);
    await db.query("release savepoint essai");
    return resultat;
  } catch (erreur) {
    await db.query("rollback to savepoint essai");
    throw erreur;
  }
}

describe.skipIf(!DB_URL)("Supervision artisan — décisions atomiques", () => {
  let db: Client;
  let sa: string;
  let autre: string;
  let artisan: string;

  beforeAll(async () => {
    db = new Client({ connectionString: DB_URL });
    await db.connect();
    await db.query("begin");
    sa = await compte(db, true);
    autre = await compte(db);
  });
  beforeEach(async () => {
    await db.query("savepoint cas");
    artisan = await fiche(db);
  });
  afterEach(async () => { await db.query("rollback to savepoint cas"); });
  afterAll(async () => {
    await db?.query("rollback");
    await db?.end();
  });

  it("refuse un compte ordinaire et n’accorde aucun accès anonyme", async () => {
    const { rows: [acces] } = await db.query(`select has_function_privilege('anon',
      'public.traiter_inscription_artisan_atomique(uuid,text,text,boolean,boolean)', 'execute') as autorise`);
    expect(acces.autorise).toBe(false);
    await agir(db, autre);
    await expect(essai(db, [artisan, "verifier_siret", null, true, false])).rejects.toThrow(/réservé à la supervision/);
    await db.query("reset role");
    const { rows: [a] } = await db.query("select siret_etat from public.artisans where id=$1", [artisan]);
    expect(a.siret_etat).toBe("non_verifie");
    const { rows } = await db.query("select id from public.audit_log where details->>'artisan_id'=$1", [artisan]);
    expect(rows).toHaveLength(0);
  });

  it("rejette une opération étrangère à la file et une inscription inexistante", async () => {
    await agir(db, sa);
    await expect(essai(db, [artisan, "blacklist_globale", "Motif", true, true])).rejects.toThrow(/décision proposée/);
    await expect(essai(db, [artisan, null, null, true, true])).rejects.toThrow(/décision proposée/);
    await expect(essai(db, [crypto.randomUUID(), "validation", null, false, true])).rejects.toThrow(/introuvable/);
  });

  it("exige un constat explicite de SIRET et laisse l’inscription en attente", async () => {
    await agir(db, sa);
    await expect(essai(db, [artisan, "verifier_siret", null, null, false])).rejects.toThrow(/Confirmez avoir vérifié/);
    await db.query(APPEL, [artisan, "verifier_siret", null, true, false]);
    const { rows: [a] } = await db.query("select siret_etat, statut_plateforme, visibilite from public.artisans where id=$1", [artisan]);
    expect(a).toEqual({ siret_etat: "verifie", statut_plateforme: "en_attente", visibilite: "privee" });
    const { rows: traces } = await db.query("select details from public.audit_log where details->>'artisan_id'=$1", [artisan]);
    expect(traces.map((r) => r.details.operation_demandee)).toEqual(["verifier_siret"]);
  });

  it("exige le registre, le Kbis non échu, l’URSSAF et la relecture avant de journaliser la validation", async () => {
    await agir(db, sa);
    await expect(essai(db, [artisan, "validation", null, false, true])).rejects.toThrow(/Vérifiez d’abord le SIRET/);
    await db.query(APPEL, [artisan, "verifier_siret", null, true, false]);
    await expect(essai(db, [artisan, "validation", null, false, null])).rejects.toThrow(/Confirmez avoir relu/);
    await expect(essai(db, [artisan, "validation", null, false, true])).rejects.toThrow(/Annuaire des Entreprises/);
    await db.query("reset role");
    const { rows: [droits] } = await db.query(`select has_function_privilege('authenticated',
      'public.consigner_siret_registre_artisan(uuid,text,public.artisan_statut_plateforme)', 'execute') as accessible`);
    expect(droits.accessible).toBe(false);
    await constaterRegistre(db, artisan);
    await piece(db, artisan, "kbis", "2020-01-01");
    await agir(db, sa);
    await expect(essai(db, [artisan, "validation", null, false, true])).rejects.toThrow(/Kbis/);
    await db.query("reset role");
    await db.query("update public.artisan_pieces set retiree_le=now() where artisan_id=$1 and type='kbis'", [artisan]);
    await piece(db, artisan, "kbis");
    await agir(db, sa);
    await expect(essai(db, [artisan, "validation", null, false, true])).rejects.toThrow(/URSSAF/);
    await db.query("reset role");
    await piece(db, artisan, "urssaf");
    await agir(db, sa);
    await db.query(APPEL, [artisan, "validation", null, false, true]);
    const { rows: [a] } = await db.query("select statut_plateforme, visibilite from public.artisans where id=$1", [artisan]);
    expect(a).toEqual({ statut_plateforme: "valide", visibilite: "privee" });
    const { rows: decisions } = await db.query("select decision from public.artisan_validations where artisan_id=$1", [artisan]);
    expect(decisions.map((r) => r.decision)).toEqual(["validation"]);
  });

  it("refuse une validation sans les deux assurances en cours (décision du 27/09)", async () => {
    const sansAssurance = await fiche(db, true, false);
    await agir(db, sa);
    await expect(essai(db, [sansAssurance, "validation", null, false, true])).rejects.toThrow(/il manque la décennale et la RC pro/);
    await db.query("reset role");
    await piece(db, sansAssurance, "rc_pro");
    await agir(db, sa);
    // La RC pro seule ne suffit plus.
    await expect(essai(db, [sansAssurance, "validation", null, false, true])).rejects.toThrow(/il manque la décennale/);
    await db.query("reset role");
    await piece(db, sansAssurance, "decennale", "2020-01-01");
    await agir(db, sa);
    // Une décennale échue ne compte pas.
    await expect(essai(db, [sansAssurance, "validation", null, false, true])).rejects.toThrow(/il manque la décennale/);
    await db.query("reset role");
    await piece(db, sansAssurance, "decennale");
    await completerDossier(db, sansAssurance);
    await agir(db, sa);
    await db.query(APPEL, [sansAssurance, "validation", null, false, true]);
    const { rows: [a] } = await db.query("select statut_plateforme from public.artisans where id=$1", [sansAssurance]);
    expect(a.statut_plateforme).toBe("valide");
  });

  it("suspend une validation avec motif, la remet à examiner et le trace (audit console 27/09)", async () => {
    await completerDossier(db, artisan);
    await agir(db, sa);
    await db.query(APPEL, [artisan, "verifier_siret", null, true, false]);
    await expect(essai(db, [artisan, "suspension", "Pièces échues", false, false])).rejects.toThrow(/déjà changé d’état/);
    await db.query(APPEL, [artisan, "validation", null, false, true]);
    await expect(essai(db, [artisan, "suspension", "  ", false, false])).rejects.toThrow(/motif objectif/);
    await db.query(APPEL, [artisan, "suspension", "Décennale échue", false, false]);
    // Le motif est une colonne interne, fermée à la lecture directe de tout client, supervision comprise
    // (20261014842000) : on vérifie ce que la fonction a écrit avec les droits du propriétaire de la base.
    await db.query("reset role");
    const { rows: [a] } = await db.query("select statut_plateforme, statut_motif from public.artisans where id=$1", [artisan]);
    await agir(db, sa);
    expect(a).toEqual({ statut_plateforme: "en_attente", statut_motif: "Décennale échue" });
    // now() est identique dans toute la transaction : created_at ne départage pas ces décisions.
    const { rows: decisions } = await db.query("select decision from public.artisan_validations where artisan_id=$1", [artisan]);
    expect(decisions.map((r) => r.decision).sort()).toEqual(["suspension", "validation"]);
    const { rows: traces } = await db.query("select details->>'operation_demandee' as op from public.audit_log where details->>'artisan_id'=$1 order by created_at", [artisan]);
    expect(traces.map((r) => r.op)).toContain("suspension");
  });

  it("motive le refus, empêche une décision périmée et permet son réexamen explicite", async () => {
    await agir(db, sa);
    await expect(essai(db, [artisan, "refus", "   ", false, false])).rejects.toThrow(/motif objectif/);
    await expect(essai(db, [artisan, "remise_en_attente", null, false, false])).rejects.toThrow(/déjà changé d’état/);
    await db.query(APPEL, [artisan, "refus", "  Justificatif illisible  ", false, false]);
    await expect(essai(db, [artisan, "validation", null, false, true])).rejects.toThrow(/déjà changé d’état/);
    // Lu comme l'écran de la supervision le lit (20261014842000) : par sa fonction, jamais par la table.
    const { rows: refus } = await db.query("select statut_plateforme, statut_motif from public.decisions_artisans_supervision(0, 500) where id=$1", [artisan]);
    expect(refus).toEqual([{ statut_plateforme: "refuse", statut_motif: "Justificatif illisible" }]);
    await db.query(APPEL, [artisan, "remise_en_attente", null, false, false]);
    const { rows: [a] } = await db.query("select statut_plateforme, siret_etat from public.artisans where id=$1", [artisan]);
    expect(a).toEqual({ statut_plateforme: "en_attente", siret_etat: "non_verifie" });
    const { rows: decisions } = await db.query("select decision, motif from public.artisan_validations where artisan_id=$1 order by decision", [artisan]);
    expect(decisions).toHaveLength(2);
    expect(decisions).toContainEqual({ decision: "refus", motif: "Justificatif illisible" });
    expect(decisions).toContainEqual({ decision: "remise_en_attente", motif: null });
  });
});

// Les deux sessions doivent voir le même décor : ces seuls comptes et fiches
// sont validés dans une base de test puis supprimés par leurs identifiants.
// Aucun dossier applicatif existant n'est utilisé ni modifié.
describe.skipIf(!DB_URL)("Supervision artisan — deux examens simultanés", () => {
  let semeur: Client;
  let premiere: Client;
  let seconde: Client;
  let sa: string | undefined;
  const artisans: string[] = [];

  beforeAll(async () => {
    semeur = new Client({ connectionString: DB_URL });
    premiere = new Client({ connectionString: DB_URL });
    seconde = new Client({ connectionString: DB_URL });
    await Promise.all([semeur.connect(), premiere.connect(), seconde.connect()]);
    sa = await compte(semeur, true);
  });
  afterEach(async () => {
    await Promise.all([premiere.query("rollback"), seconde.query("rollback")]);
  });
  afterAll(async () => {
    await Promise.all([premiere?.query("rollback"), seconde?.query("rollback")]);
    if (semeur && sa) {
      await semeur.query("delete from public.artisans where id=any($1::uuid[])", [artisans]);
      await semeur.query("delete from public.audit_log where account_id=$1", [sa]);
      await semeur.query("delete from auth.users where id=$1", [sa]);
    }
    await Promise.all([premiere?.end(), seconde?.end(), semeur?.end()]);
  });

  it.each([
    ["validation", "refus", "valide"],
    ["refus", "validation", "refuse"],
    ["refus", "verifier_siret", "refuse"],
  ])("%s déjà en cours bloque puis rejette %s", async (operationA, operationB, statutFinal) => {
    const artisan = await fiche(semeur, true);
    artisans.push(artisan);
    await completerDossier(semeur, artisan);
    await Promise.all([premiere.query("begin"), seconde.query("begin")]);
    await Promise.all([agir(premiere, sa!), agir(seconde, sa!)]);
    await seconde.query("set local statement_timeout = '8s'");
    const { rows: [session] } = await seconde.query("select pg_backend_pid() as pid");

    await premiere.query(APPEL, [artisan, operationA, operationA === "refus" ? "Pièce illisible" : null, true, true]);
    const suite = seconde.query(APPEL, [artisan, operationB, operationB === "refus" ? "Autre décision" : null, true, true])
      .then(() => ({ erreur: null }), (erreur: Error) => ({ erreur: erreur.message }));

    let attendLeVerrou = false;
    for (let i = 0; i < 100; i++) {
      const { rows: [activite] } = await semeur.query(
        "select wait_event_type from pg_stat_activity where pid=$1", [session.pid]
      );
      if (activite?.wait_event_type === "Lock") { attendLeVerrou = true; break; }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(attendLeVerrou, "le second examen doit attendre la décision déjà verrouillée").toBe(true);
    await premiere.query("commit");
    expect((await suite).erreur).toMatch(/déjà changé d’état/);
    await seconde.query("rollback");

    const { rows: [a] } = await semeur.query("select statut_plateforme from public.artisans where id=$1", [artisan]);
    expect(a.statut_plateforme).toBe(statutFinal);
    const { rows: decisions } = await semeur.query("select decision from public.artisan_validations where artisan_id=$1", [artisan]);
    expect(decisions.map((r) => r.decision)).toEqual([operationA]);
    const { rows: traces } = await semeur.query("select details from public.audit_log where details->>'artisan_id'=$1", [artisan]);
    expect(traces.map((r) => r.details.operation_demandee)).toEqual([operationA]);
  });
});
