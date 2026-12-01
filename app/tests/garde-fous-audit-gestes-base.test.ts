import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

/**
 * Garde-fous de l'audit des gestes du 30/11/2026, côté base (migration 20261130140000).
 *
 * L'audit a joué les actions serveur pour de vrai et figé leurs défauts (tests/audit-gestes-defauts-*.test.ts). Cinq
 * tiennent à la base elle-même ; ce fichier les fixe SANS passer par l'application, en SQL direct :
 *  - P-1 : une fiche d'informations pratiques est rangée sous l'espace de son bien (clé étrangère (bien, espace)), même
 *    pour une écriture directe sous le rôle `authenticated` ; le locataire ne lit que la fiche de l'espace de son bien ;
 *  - D1 : un encaissement du dépôt de garantie se retire avant la finalisation du décompte de restitution, plus après ;
 *  - P-2 : `rouvrir_detention` n'écrit sa trace que si la détention a réellement été rouverte ;
 *  - C-1 et C-2 : le superviseur qui remplace le bilan d'une fermeture de compte laisse une ligne à son nom, et le refus
 *    de la veille est levé ; la programmation et la relecture automatique n'écrivent pas cette ligne ;
 *  - le retour arrière remet l'ancien comportement (les cinq défauts) et retire sa version du registre ; il se rejoue,
 *    et la migration se rejoue, y compris après le retour.
 * Écrit pour une base où la migration est appliquée. Tout est joué dans une transaction annulée à la fin. Fichier en
 * série : le retour et le rejeu posent une clé étrangère vers `biens` et réécrivent quatre fonctions.
 */
const MIGRATION = readFileSync("supabase/migrations/20261130140000_garde_fous_audit_gestes.sql", "utf8");
const RETOUR = readFileSync("supabase/retours-arriere/20261130140000_garde_fous_audit_gestes.retour.sql", "utf8");

const REFUS_DEPOT = /Décompte de restitution finalisé : l'encaissement du dépôt de ce bail ne se retire plus/;
const CLE_ETRANGERE = /bien_infos_pratiques_bien_meme_org_fk/;

describe.skipIf(!url)("Garde-fous de l'audit des gestes (20261130140000)", () => {
  let db: Client;
  let gerantA: string, gerantB: string, locataireB: string, superviseur: string, titulaire: string;
  let orgA: string, orgB: string, orgTitulaire: string;
  let bienA: string, lotA: string, bienB: string, bailA: string;

  const admin = async () => { await db.query("reset role"); await db.query("select set_config('request.jwt.claims','',true)"); };
  const as = async (id: string, aal: "aal1" | "aal2" = "aal2") => {
    await admin();
    await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, role: "authenticated", aal })]);
    await db.query("set local role authenticated");
  };
  /** Le message du refus, ou "" si la base a accepté. L'instruction refusée est annulée, la transaction continue. */
  const refus = async (sql: string, params?: unknown[]) => {
    await db.query("savepoint refus");
    try { await (params ? db.query(sql, params) : db.query(sql)); return ""; }
    catch (e) { await db.query("rollback to savepoint refus"); return (e as Error).message; }
    finally { await db.query("release savepoint refus"); }
  };
  const lignes = async <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as T[];
  const un = async (sql: string, params: unknown[] = []) => String((await db.query(sql, params)).rows[0].id);
  const compte = () => un(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current) values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated','test-garde-fous-'||gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`);
  const espace = (nom: string, type = "proprietaire_direct") => un("insert into public.organizations(name,status,type) values($1,'active',$2) returning id", [nom, type]);
  const logement = async (org: string, nom: string) => {
    const bien = await un("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city,annee_construction) values($1,$2,'appartement','1 rue du Test','75011','Paris',1990) returning id", [org, nom]);
    const lot = await un("insert into public.lots(organization_id,bien_id,nom,etat) values($1,$2,'Lot 1','loue') returning id", [org, bien]);
    return { bien, lot };
  };
  const bail = async (org: string, lot: string, compteLocataire: string | null) => {
    const personne = await un("insert into public.persons(organization_id,account_id,nom,prenom) values($1,$2,'TEST','Locataire') returning id", [org, compteLocataire]);
    return un("insert into public.baux(organization_id,lot_id,type,etat,loyer_hc,charges,depot_garantie,date_debut,jour_echeance,locataire_principal) values($1,$2,'nu','actif',780,60,780,'2026-01-01',5,$3) returning id", [org, lot, personne]);
  };

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
    gerantA = await compte(); gerantB = await compte(); locataireB = await compte(); superviseur = await compte(); titulaire = await compte();
    orgA = await espace("TEST GARDE-FOUS A"); orgB = await espace("TEST GARDE-FOUS B"); orgTitulaire = await espace("TEST GARDE-FOUS À FERMER");
    await db.query(
      "insert into public.memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$4,'proprietaire_direct'),($5,$4,'locataire'),($6,$7,'proprietaire_direct'),($8,null,'super_admin')",
      [gerantA, orgA, gerantB, orgB, locataireB, titulaire, orgTitulaire, superviseur]);
    ({ bien: bienA, lot: lotA } = await logement(orgA, "TEST bien A"));
    const chezB = await logement(orgB, "TEST bien B");
    bienB = chezB.bien;
    bailA = await bail(orgA, lotA, null);
    await bail(orgB, chezB.lot, locataireB);
  });
  beforeEach(async () => { await admin(); await db.query("savepoint scenario"); });
  afterEach(async () => { await db.query("rollback to savepoint scenario"); });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  // ─────────────────────────────── P-1 : informations pratiques ───────────────────────────────

  const POSER = "insert into public.bien_infos_pratiques(bien_id,organization_id,gardien) values($1,$2,$3)";
  const lireLocataire = (org: string) => lignes<{ gardien: string | null }>("select gardien from public.mes_infos_pratiques_locataire($1)", [org]);
  /** Une fiche rangée sous un autre espace que celui de son bien, posée hors contrôle des clés étrangères (état d'avant la migration). */
  const poserFicheMalRangee = async (texte: string) => {
    await admin();
    await db.query("set local session_replication_role = replica");
    await db.query(POSER, [bienB, orgA, texte]);
    await db.query("set local session_replication_role = origin");
  };

  it("P-1 — écriture directe : la fiche du bien d'un autre espace est refusée par la clé étrangère, la sienne passe", async () => {
    await as(gerantA);
    // Le gérant de A écrit SOUS SON espace (la politique d'écriture l'admet) pour le bien de B : c'est la clé étrangère qui refuse.
    expect(await refus(POSER, [bienB, orgA, "Texte posé par l'espace A"])).toMatch(CLE_ETRANGERE);
    // Même refus par la forme que l'application envoie (une fiche par bien : ajout, ou mise à jour si elle existe).
    expect(await refus(`${POSER} on conflict (bien_id) do update set gardien = excluded.gardien`, [bienB, orgA, "Texte posé par l'espace A"])).toMatch(CLE_ETRANGERE);
    // Et sous l'espace de B, où il n'a aucun droit : la politique de la table refuse, comme avant.
    expect(await refus(POSER, [bienB, orgB, "Texte posé par l'espace A"])).toMatch(/row-level security/);
    await admin();
    expect(await lignes("select 1 from public.bien_infos_pratiques where bien_id=$1", [bienB])).toEqual([]);
    // Sa propre fiche passe ; elle ne se déplace pas ensuite vers un autre espace.
    await as(gerantA);
    expect(await refus(POSER, [bienA, orgA, "M. Gardien, escalier A"])).toBe("");
    expect(await refus("update public.bien_infos_pratiques set organization_id=$2 where bien_id=$1", [bienA, orgB])).not.toBe("");
    // Le gérant de B enregistre la sienne sans être gêné.
    await as(gerantB);
    expect(await refus(`${POSER} on conflict (bien_id) do update set gardien = excluded.gardien`, [bienB, orgB, "Mme Vrai, loge au rez-de-chaussée"])).toBe("");
    await admin();
    expect(await lignes("select bien_id, organization_id, gardien from public.bien_infos_pratiques where bien_id = any($1) order by gardien", [[bienA, bienB]])).toEqual([
      { bien_id: bienA, organization_id: orgA, gardien: "M. Gardien, escalier A" },
      { bien_id: bienB, organization_id: orgB, gardien: "Mme Vrai, loge au rez-de-chaussée" },
    ]);
  });

  it("P-1 — le rôle propriétaire de la base non plus ne range pas une fiche sous un autre espace que celui du bien", async () => {
    expect(await refus(POSER, [bienB, orgA, "Écriture de maintenance"])).toMatch(CLE_ETRANGERE);
    expect(await refus(POSER, [bienB, orgB, "Écriture de maintenance"])).toBe("");
  });

  it("P-1 — lecture du locataire : seulement la fiche rangée sous l'espace de son bien", async () => {
    // Une fiche mal rangée (posée avant la migration, ou par une voie qui échapperait à la clé) n'est pas lue.
    await poserFicheMalRangee("Texte posé par l'espace A");
    expect(await lignes("select organization_id from public.bien_infos_pratiques where bien_id=$1", [bienB])).toEqual([{ organization_id: orgA }]);
    await as(locataireB);
    expect(await lireLocataire(orgB)).toEqual([]);
    // La fiche de son gérant, elle, se lit.
    await admin();
    await db.query("delete from public.bien_infos_pratiques where bien_id=$1", [bienB]);
    await db.query(POSER, [bienB, orgB, "Mme Vrai, loge au rez-de-chaussée"]);
    await as(locataireB);
    expect(await lireLocataire(orgB)).toEqual([{ gardien: "Mme Vrai, loge au rez-de-chaussée" }]);
    // Un espace où il n'est pas locataire ne lui rend rien ; le gérant d'un autre espace non plus.
    expect(await lireLocataire(orgA)).toEqual([]);
    await as(gerantA);
    expect(await lireLocataire(orgB)).toEqual([]);
  });

  // ─────────────────────────────── D1 : dépôt de garantie ───────────────────────────────

  const ENCAISSER = "select public.encaisser_depot($1,$2,'2026-01-05','virement') as cumul";
  const RETIRER = "select public.supprimer_encaissement_depot($1,$2)";
  const encaissements = () => lignes<{ id: string; montant: number }>("select id, montant::float8 as montant from public.depot_encaissements where bail_id=$1 order by created_at, id", [bailA]);
  const soldeDepotAuJournal = async () => (await lignes<{ solde: number }>(
    "select coalesce(sum(case when sens='recette' then montant else -montant end),0)::float8 as solde from public.ecritures where bail_id=$1 and categorie='depot_garantie'", [bailA]))[0].solde;
  const retraitsTraces = async () => (await lignes<{ n: number }>("select count(*)::int as n from public.audit_log where organization_id=$1 and action='suppression_encaissement_depot'", [orgA]))[0].n;
  /** Dépôt de 780 € encaissé, restitution démarrée puis finalisée par les vraies fonctions, sous l'identité du gérant. */
  const decompteFinalise = async () => {
    await as(gerantA);
    await db.query(ENCAISSER, [bailA, 780]);
    const restitution = await un("select public.demarrer_restitution($1,(now() at time zone 'Europe/Paris')::date,true) as id", [bailA]);
    expect((await lignes<{ solde: number }>("select public.finaliser_decompte($1)::float8 as solde", [restitution]))[0].solde).toBe(780);
    return (await encaissements())[0].id;
  };

  it("D1 — avant la finalisation du décompte, un encaissement du dépôt se retire (sans restitution, puis restitution en cours)", async () => {
    await as(gerantA);
    await db.query(ENCAISSER, [bailA, 300]);
    expect(await refus(RETIRER, [(await encaissements())[0].id, "Saisi par erreur"])).toBe("");
    expect(await encaissements()).toEqual([]);
    // Restitution démarrée, pas finalisée : le retrait reste permis (la finalisation exigera des montants réarrêtés).
    await db.query(ENCAISSER, [bailA, 780]);
    await db.query("select public.demarrer_restitution($1,(now() at time zone 'Europe/Paris')::date,true)", [bailA]);
    expect(await refus(RETIRER, [(await encaissements())[0].id, "Mauvais montant"])).toBe("");
    expect(await encaissements()).toEqual([]);
    await admin();
    expect(await soldeDepotAuJournal()).toBe(0);
    expect(await retraitsTraces()).toBe(2);
  });

  it("D1 — après la finalisation du décompte, le retrait est refusé : rien n'est retiré, contre-passé ni tracé", async () => {
    const encaissement = await decompteFinalise();
    await admin();
    const ecrituresAvant = (await lignes<{ n: number }>("select count(*)::int as n from public.ecritures where bail_id=$1", [bailA]))[0].n;
    // Le dépôt reçu (+780) et sa restitution (−780) : le dépôt est soldé au journal.
    expect(await soldeDepotAuJournal()).toBe(0);
    await as(gerantA);
    expect(await refus(RETIRER, [encaissement, "Saisi par erreur"])).toMatch(REFUS_DEPOT);
    // Sans motif, c'est encore le décompte figé qui est dit (la garde passe avant tout le reste).
    expect(await refus(RETIRER, [encaissement, null])).toMatch(REFUS_DEPOT);
    // La suppression directe de la ligne, elle, était déjà fermée aux comptes (motif exigé par un déclencheur).
    expect(await refus("delete from public.depot_encaissements where id=$1", [encaissement])).toMatch(/Motif obligatoire/);
    await admin();
    expect(await encaissements()).toEqual([{ id: encaissement, montant: 780 }]);
    expect(await soldeDepotAuJournal()).toBe(0);
    expect((await lignes<{ n: number }>("select count(*)::int as n from public.ecritures where bail_id=$1", [bailA]))[0].n).toBe(ecrituresAvant);
    expect(await retraitsTraces()).toBe(0);
  });

  it("D1 — la garde ne dit rien à qui n'a pas accès : l'encaissement d'un autre espace reste « introuvable »", async () => {
    const encaissement = await decompteFinalise();
    await as(gerantB);
    expect(await refus(RETIRER, [encaissement, "Curiosité"])).toMatch(/Encaissement de dépôt introuvable/);
    await as(gerantA);
    expect(await refus(RETIRER, ["00000000-0000-4000-8000-000000000000", "Inconnu"])).toMatch(/Encaissement de dépôt introuvable/);
  });

  // ─────────────────────────────── P-2 : détention rouverte ───────────────────────────────

  const ROUVRIR = "select public.rouvrir_detention($1)";
  const tracesReouverture = () => lignes<{ account_id: string; details: unknown }>(
    "select account_id, details from public.audit_log where organization_id=$1 and action='detention_rouverte' order by created_at, id", [orgA]);
  const detention = async (dateFin: string | null) => {
    const personne = await un("insert into public.persons(organization_id,nom,prenom) values($1,'TEST','Détenteur') returning id", [orgA]);
    return un("insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut,date_fin) values($1,$2,$3,50,current_date-30,$4::date) returning id", [orgA, lotA, personne, dateFin]);
  };

  it("P-2 — rouvrir_detention : une trace par réouverture réelle, aucune quand rien ne change", async () => {
    const close = await detention(new Date().toISOString().slice(0, 10));
    const ouverte = await detention(null);
    await as(gerantA);
    // Une détention qui n'était pas close : la fonction ne change rien, ne lève pas, et n'écrit rien.
    expect(await refus(ROUVRIR, [ouverte])).toBe("");
    await admin();
    expect(await tracesReouverture()).toEqual([]);
    // Une détention close : rouverte, une trace au nom du gérant.
    await as(gerantA);
    expect(await refus(ROUVRIR, [close])).toBe("");
    await admin();
    expect(await lignes("select date_fin from public.detentions where id=$1", [close])).toEqual([{ date_fin: null }]);
    expect(await tracesReouverture()).toEqual([{ account_id: gerantA, details: { detention_id: close, lot_id: lotA } }]);
    // Le même envoi une seconde fois : toujours une seule trace.
    await as(gerantA);
    expect(await refus(ROUVRIR, [close])).toBe("");
    await admin();
    expect(await tracesReouverture()).toHaveLength(1);
    // Les refus d'avant restent : détention d'un autre espace, détention inconnue.
    await as(gerantB);
    expect(await refus(ROUVRIR, [close])).toMatch(/Accès refusé/);
    expect(await refus(ROUVRIR, ["00000000-0000-4000-8000-000000000000"])).toMatch(/Détention introuvable/);
    await admin();
    expect(await tracesReouverture()).toHaveLength(1);
  });

  // ─────────────────────────────── C-1 et C-2 : nouveau bilan d'une fermeture de compte ───────────────────────────────

  const SIMULER = "select public.simuler_fermeture_compte($1,$2) as bilan";
  const tracesBilan = () => lignes<{ account_id: string | null; organization_id: string | null; details: Record<string, unknown> }>(
    "select account_id, organization_id, details from public.audit_log where action='fermeture_bilan_enregistre' and details->>'compte'=$1 order by created_at, id", [titulaire]);
  const ligneFermeture = async (id: string) => (await lignes<{ derniere_erreur: string | null; espaces: number }>(
    "select derniere_erreur, jsonb_array_length(bilan_simulation->'organisations_effacees') as espaces from public.fermetures_comptes where id=$1", [id]))[0];
  /**
   * Fermeture programmée pour un bailleur (un espace) ; il devient ensuite seul responsable d'une agence, et la tâche de
   * nuit refuse (« Bilan changé depuis la programmation ») : la console propose alors « Enregistrer le nouveau bilan ».
   */
  const bilanChange = async () => {
    await admin();
    const fermeture = String((await lignes<{ id: string }>("select (public.programmer_fermeture_compte($1,'super_admin',null,null,$2))->>'id' as id", [titulaire, superviseur]))[0].id);
    const agence = await espace("TEST GARDE-FOUS AGENCE REPRISE", "agence");
    await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,'admin_agence')", [titulaire, agence]);
    await db.query("update public.fermetures_comptes set effacement_prevu_le=(now() at time zone 'Europe/Paris')::date-1 where id=$1", [fermeture]);
    await db.query("insert into public.tech_log(account_id,evenement,details) values(null,'tache_sauvegarde','{\"echecs\":\"0\"}')");
    const nuit = (await lignes<{ r: { etat: string } }>("select public.executer_fermeture_compte($1) as r", [fermeture]))[0].r;
    expect(nuit.etat).toBe("bilan_change");
    return { fermeture, agence };
  };

  it("C-1, C-2 — le superviseur qui enregistre le nouveau bilan laisse une ligne à son nom, et le refus de la veille est levé", async () => {
    const { fermeture, agence } = await bilanChange();
    // La programmation a laissé sa propre trace, pas celle d'un nouveau bilan.
    expect(await tracesBilan()).toEqual([]);
    expect((await ligneFermeture(fermeture)).derniere_erreur).toMatch(/^Bilan changé depuis la programmation/);
    expect((await ligneFermeture(fermeture)).espaces).toBe(1);
    // Une simple simulation (sans fermeture) n'enregistre rien et ne trace rien.
    await as(superviseur);
    await db.query(SIMULER, [titulaire, null]);
    await admin();
    expect(await tracesBilan()).toEqual([]);
    expect((await ligneFermeture(fermeture)).derniere_erreur).toMatch(/^Bilan changé/);
    // « Enregistrer le nouveau bilan ».
    await as(superviseur);
    await db.query(SIMULER, [titulaire, fermeture]);
    await admin();
    const traces = await tracesBilan();
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ account_id: superviseur, organization_id: null });
    expect(Object.keys(traces[0].details).sort()).toEqual(["artisan_apres", "artisan_avant", "compte", "espaces_apres", "espaces_avant", "fermeture_id"]);
    expect(traces[0].details).toMatchObject({ fermeture_id: fermeture, compte: titulaire, espaces_avant: [orgTitulaire], artisan_avant: null, artisan_apres: null });
    expect([...(traces[0].details.espaces_apres as string[])].sort()).toEqual([orgTitulaire, agence].sort());
    // Identifiants seulement : aucun nom d'espace dans la trace.
    expect(JSON.stringify(traces[0].details)).not.toMatch(/GARDE-FOUS/);
    expect(await ligneFermeture(fermeture)).toEqual({ derniere_erreur: null, espaces: 2 });
    // La ligne est rangée avec les preuves d'effacement gardées 36 mois (même préfixe que « fermeture_gelee »).
    expect((await lignes("select public.action_audit_controle_interne('fermeture_bilan_enregistre') as gardee"))[0]).toEqual({ gardee: true });
  });

  it("C-1 — ni la programmation par un superviseur connecté, ni la relecture sans personne connectée, ni un refus n'écrivent cette ligne", async () => {
    // Programmation sous la session du superviseur (sur la demande déposée par le compte) : la fonction enregistre le
    // premier bilan, tracé « fermeture_programmee ».
    const demande = await un(
      "insert into public.retours_utilisateurs(auteur_id,cle_envoi,nature,titre,description) values($1,gen_random_uuid(),'question','Données personnelles — Fermer mon compte','Je souhaite fermer mon compte Gerimmo.') returning id", [titulaire]);
    await as(superviseur);
    const fermeture = String((await lignes<{ id: string }>("select (public.programmer_fermeture_compte($1,'super_admin',null,$2))->>'id' as id", [titulaire, demande]))[0].id);
    await admin();
    expect(await tracesBilan()).toEqual([]);
    expect((await lignes<{ n: number }>("select count(*)::int as n from public.audit_log where action='fermeture_programmee' and details->>'fermeture_id'=$1", [fermeture]))[0].n).toBe(1);
    // Relecture sans personne connectée (tâche de nuit d'un compte inactif, maintenance) : le bilan est remplacé, sans ligne.
    await db.query(SIMULER, [titulaire, fermeture]);
    expect(await tracesBilan()).toEqual([]);
    // Sans second facteur, le superviseur est refusé : rien n'est enregistré ni tracé.
    await as(superviseur, "aal1");
    expect(await refus(SIMULER, [titulaire, fermeture])).toMatch(/Accès refusé/);
    await as(gerantA);
    expect(await refus(SIMULER, [titulaire, fermeture])).toMatch(/Accès refusé/);
    await admin();
    expect(await tracesBilan()).toEqual([]);
    // Le superviseur en double vérification, lui, remplace le bilan déjà enregistré : une ligne.
    await as(superviseur);
    await db.query(SIMULER, [titulaire, fermeture]);
    await admin();
    expect(await tracesBilan()).toHaveLength(1);
  });

  // ─────────────────────────────── Retour arrière, rejeu, forme ───────────────────────────────

  it("le retour remet l'ancien comportement et retire sa version du registre ; il se rejoue ; la migration se rejoue", async () => {
    const encaissement = await decompteFinalise();
    const close = await detention(null);
    const { fermeture } = await bilanChange();
    await admin();
    // Le registre local nomme les versions par leur fichier : on y pose la version telle que la production l'enregistre.
    const registre = "select version from supabase_migrations.schema_migrations where version like '20261130140000%' or version like '20261130120000%' order by 1";
    await db.query("delete from supabase_migrations.schema_migrations where version like '20261130140000%'");
    await db.query("insert into supabase_migrations.schema_migrations(version) values('20261130140000')");
    const avant = (await lignes<{ version: string }>(registre)).map((x) => x.version);
    expect(avant).toContain("20261130140000");
    expect(avant.length).toBeGreaterThan(1);

    await db.query(RETOUR); await db.query(RETOUR);
    // Sa version, et elle seule, a quitté le registre.
    expect((await lignes<{ version: string }>(registre)).map((x) => x.version)).toEqual(avant.filter((v) => v !== "20261130140000"));
    expect(await lignes("select 1 from pg_constraint where conname='bien_infos_pratiques_bien_meme_org_fk'")).toEqual([]);
    expect(await lignes("select 1 from pg_indexes where schemaname='public' and indexname='bien_infos_pratiques_bien_org_idx'")).toEqual([]);
    // P-1 revient : le gérant de A range sous son espace la fiche du bien de B, et le locataire de B la lit.
    await as(gerantA);
    expect(await refus(POSER, [bienB, orgA, "Texte posé par l'espace A"])).toBe("");
    await as(locataireB);
    expect(await lireLocataire(orgB)).toEqual([{ gardien: "Texte posé par l'espace A" }]);
    // D1 revient : l'encaissement se retire après le décompte finalisé, et le dépôt passe à −780 € au journal.
    await as(gerantA);
    expect(await refus(RETIRER, [encaissement, "Saisi par erreur"])).toBe("");
    await admin();
    expect(await soldeDepotAuJournal()).toBe(-780);
    // P-2 revient : « rouvrir » une détention déjà ouverte écrit une trace.
    await as(gerantA);
    expect(await refus(ROUVRIR, [close])).toBe("");
    await admin();
    expect(await tracesReouverture()).toHaveLength(1);
    // C-1 et C-2 reviennent : pas de ligne pour le nouveau bilan, et le refus reste sur la fermeture.
    await as(superviseur);
    await db.query(SIMULER, [titulaire, fermeture]);
    await admin();
    expect(await tracesBilan()).toEqual([]);
    expect((await ligneFermeture(fermeture)).derniere_erreur).toMatch(/^Bilan changé/);

    // Rejouée sur une base qui porte une fiche mal rangée, la migration s'arrête en le disant, sans rien réécrire.
    expect(await refus(MIGRATION)).toMatch(/Migration arrêtée : 1 fiche\(s\) d'informations pratiques sont rangées sous un autre espace/);
    expect(await lignes("select organization_id from public.bien_infos_pratiques where bien_id=$1", [bienB])).toEqual([{ organization_id: orgA }]);
    // La fiche retirée (décision prise), la migration passe, puis se rejoue sans erreur.
    await db.query("delete from public.bien_infos_pratiques where bien_id=$1", [bienB]);
    await db.query(MIGRATION); await db.query(MIGRATION);
    await as(gerantA);
    expect(await refus(POSER, [bienB, orgA, "Texte posé par l'espace A"])).toMatch(CLE_ETRANGERE);
    expect(await refus(ROUVRIR, [close])).toBe("");
    await admin();
    expect(await tracesReouverture()).toHaveLength(1);
    await as(superviseur);
    await db.query(SIMULER, [titulaire, fermeture]);
    await admin();
    expect(await tracesBilan()).toHaveLength(1);
    expect((await ligneFermeture(fermeture)).derniere_erreur).toBeNull();
  });

  it("la migration rejouée remet la garde du dépôt (essai séparé : un retrait d'avant ne se rejoue pas)", async () => {
    const encaissement = await decompteFinalise();
    await admin();
    await db.query(RETOUR);
    await db.query(MIGRATION);
    await as(gerantA);
    expect(await refus(RETIRER, [encaissement, "Saisi par erreur"])).toMatch(REFUS_DEPOT);
    await admin();
    expect(await soldeDepotAuJournal()).toBe(0);
  });

  it("forme : fonctions fermées au rôle anonyme, chemin de recherche vide, mode d'exécution inchangé ; contrainte validée et index couvrant", async () => {
    const fonctions = await lignes(
      `select p.proname as nom, p.prosecdef as definisseur, p.proconfig as reglages,
              has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as connecte
         from pg_proc p where p.pronamespace='public'::regnamespace
          and p.proname in ('mes_infos_pratiques_locataire','supprimer_encaissement_depot','rouvrir_detention','simuler_fermeture_compte') order by 1`);
    const attendue = (nom: string, definisseur: boolean) => ({ nom, definisseur, reglages: ['search_path=""'], anon: false, connecte: true });
    expect(fonctions).toEqual([
      attendue("mes_infos_pratiques_locataire", true),
      attendue("rouvrir_detention", true),
      attendue("simuler_fermeture_compte", true),
      // Fonction de l'appelant : la politique de suppression de `depot_encaissements` continue de s'appliquer.
      attendue("supprimer_encaissement_depot", false),
    ]);
    expect(await lignes("select convalidated as validee, pg_get_constraintdef(oid) as definition from pg_constraint where conrelid='public.bien_infos_pratiques'::regclass and conname='bien_infos_pratiques_bien_meme_org_fk'"))
      .toEqual([{ validee: true, definition: "FOREIGN KEY (bien_id, organization_id) REFERENCES biens(id, organization_id) ON DELETE CASCADE" }]);
    expect(await lignes("select indexdef from pg_indexes where schemaname='public' and indexname='bien_infos_pratiques_bien_org_idx'"))
      .toEqual([{ indexdef: "CREATE INDEX bien_infos_pratiques_bien_org_idx ON public.bien_infos_pratiques USING btree (bien_id, organization_id)" }]);
    // La fiche suit son bien quand il est supprimé (comme la clé simple déjà en place).
    const seul = await un("insert into public.biens(organization_id,nom,type,address_line1,postal_code,city,annee_construction) values($1,'TEST bien sans lot','appartement','2 rue du Test','75011','Paris',1990) returning id", [orgA]);
    await db.query(POSER, [seul, orgA, "À supprimer avec le bien"]);
    await db.query("delete from public.biens where id=$1", [seul]);
    expect(await lignes("select 1 from public.bien_infos_pratiques where bien_id=$1", [seul])).toEqual([]);
  });
});
