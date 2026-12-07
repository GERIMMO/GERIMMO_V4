/**
 * LES GARDE-FOUS DES E-MAILS ET DU STOCKAGE (mission Thira, phase 3, 06/12/2026 ; migration 20261207100000).
 *
 * Ce que ces tests tiennent :
 *  1. réglage de livraison : 50 e-mails par espace et par jour, 10 Mo par fichier ; personne ne lit ni n'écrit les
 *     tables directement ; chaque fonction n'est ouverte qu'au rôle qui en a besoin ;
 *  2. un e-mail est compté une seule fois (nouvel essai, reprise), jamais sans espace, jamais s'il est déjà traité par le
 *     journal des e-mails ; au-delà du plafond du jour : « plafond » ;
 *  3. un e-mail retenu est gardé une seule fois ; l'alerte du superviseur ne part qu'une fois par espace et par jour ;
 *  4. la reprise fait repartir les retenus du plus ancien, seulement sous le plafond, marque « transmis » ce que le
 *     journal a reçu, garde le reste, et marque « expiré » sans rien effacer au-delà de sept jours ;
 *  5. seul le superviseur permanent en double vérification règle les garde-fous, dans leurs bornes, geste journalisé ;
 *     la console lit les e-mails retenus par espace, sans adresse ni contenu ;
 *  6. le dépôt d'un fichier plus lourd que le réglage est refusé avant tout transfert, avec un message clair ;
 *  7. la migration se rejoue sans rien changer ; son retour garde ce qui serait perdu.
 *
 * Nécessite SUPABASE_DB_URL (base locale fictive). Chaque test dans une transaction annulée. Le dernier bloc rejoue du
 * DDL : le fichier tourne en série (FICHIERS_EN_SERIE de vitest.config.ts).
 */
import { existsSync, readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { verifierBaseDeTest } from "./garde-base";
import { clientSurPg } from "./fixtures/supabase-sur-pg";
import { chiffrerCourriel, identiteCourriel, type ChargeCourriel } from "../src/lib/reprise-courriels";
import { reprendreCourrielsPlafond } from "../src/lib/plafond-courriels";
import { limiteFichierReglee, reserverDepotDirect } from "../src/lib/depot-direct";
import { formaterMo, limiteFichierOctets, messageFichierTropGros } from "../src/lib/taille-fichiers";

const NOM = "20261207100000_garde_fous_courriels_fichiers";
const FONCTIONS = ["reserver_envoi_courriel", "garder_courriel_plafond", "courriels_plafond_a_reprendre", "finir_courriel_plafond",
  "taille_max_fichier_octets", "lire_garde_fous", "regler_garde_fous"];
const TABLES = ["garde_fous_reglage", "courriels_plafond_envois", "courriels_plafond_attente", "courriels_plafond_alertes"];
const MO = 1024 * 1024;
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

describe("garde-fous — manifeste, migration additive, taille des fichiers (sans base)", () => {
  it("la migration est au manifeste une seule fois, avec son retour listé, et le fichier tourne en série", () => {
    const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);
    expect(manifeste.filter((l) => l === `${NOM}.sql`)).toHaveLength(1);
    // Après la phase 2 dont elle dépend (la phase 4 la suit depuis le 07/12) : sa place, pas « la dernière ».
    expect(manifeste.indexOf(`${NOM}.sql`)).toBeGreaterThan(manifeste.indexOf("20261206200000_services_payants_reglage.sql"));
    expect(existsSync(`supabase/retours-arriere/${NOM}.retour.sql`)).toBe(true);
    expect(readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8")).toContain(`| \`${NOM}.retour.sql\` | \`${NOM}.sql\``);
    expect(readFileSync("tests/relais-migrations-manifeste.test.ts", "utf8")).toContain(`"${NOM}.sql",`);
    expect(readFileSync("vitest.config.ts", "utf8")).toContain('"tests/garde-fous-courriels-fichiers-base.test.ts"');
  });

  it("la migration est additive : quatre tables et sept fonctions nouvelles, aucune existante touchée", () => {
    const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").replace(/^\s*--.*$/gm, "");
    expect(sql).not.toMatch(/\b(drop|truncate|delete from)\b/i);
    expect(sql.match(/alter table public\.(\w+)/g)?.map((x) => x.split(".")[1]).every((t) => TABLES.includes(t))).toBe(true);
    expect(sql.match(/create table if not exists public\.(\w+)/g)?.map((x) => x.split(".")[1])).toEqual(TABLES);
    expect(sql.match(/create or replace function public\.(\w+)/g)?.map((x) => x.split(".")[1])).toEqual(FONCTIONS);
    for (const t of TABLES) expect(sql, t).toContain(`revoke all on public.${t} from public, anon, authenticated, service_role;`);
    expect(sql).toContain("plafond_courriels_jour integer not null default 50");
    expect(sql).toContain("taille_max_fichier_mo integer not null default 10");
    expect(sql.trim().endsWith("select public.fermer_fonctions_a_anon();")).toBe(true);
  });

  it("le message d'un fichier trop lourd dit son poids, la limite et quoi faire ; la limite reste dans ses bornes", () => {
    expect(formaterMo(10 * MO + 1)).toBe("10,1 Mo");
    expect(formaterMo(10 * MO)).toBe("10 Mo");
    expect(formaterMo(512 * 1024)).toBe("0,5 Mo");
    expect(messageFichierTropGros("scan.pdf", 12.34 * MO, 10 * MO)).toBe(
      "Le fichier « scan.pdf » pèse 12,4 Mo : la taille maximale est de 10 Mo par fichier. Réduisez-le avant de l’envoyer " +
      "(photo prise en qualité moyenne, scan en noir et blanc ou PDF compressé), ou découpez-le en plusieurs fichiers.");
    expect(messageFichierTropGros(null, 6 * MO, 5 * MO)).toMatch(/^Ce fichier pèse 6 Mo : la taille maximale est de 5 Mo/);
    expect(limiteFichierOctets(6 * MO)).toBe(6 * MO);
    expect(limiteFichierOctets(null)).toBe(10 * MO);
    expect(limiteFichierOctets("6")).toBe(10 * MO);
    expect(limiteFichierOctets(50 * MO)).toBe(10 * MO);
    expect(limiteFichierOctets(1 * MO)).toBe(4 * MO);
  });
});

describe.skipIf(!url)("garde-fous des e-mails et des fichiers (avec base)", () => {
  const db = new Client({ connectionString: url });
  const client = clientSurPg(db, { transactionnel: true }) as unknown as SupabaseClient;
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows as T[];
  const enService = async () => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true)");
  };
  const en = async (compte: string, aal = "aal2") => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: compte, role: "authenticated", aal })]);
    await db.query("set local role authenticated");
  };
  const enRole = async (role: "anon" | "service_role") => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role })]);
    await db.query(`set local role ${role}`);
  };
  const refus = async (sql: string, args: unknown[] = []) => {
    await db.query("savepoint refus");
    try { await db.query(sql, args); await db.query("release savepoint refus"); return ""; }
    catch (e) { await db.query("rollback to savepoint refus"); return (e as Error).message; }
  };
  async function compte(superviseur = false): Promise<string> {
    await enService();
    const c = String((await q<{ id: string }>(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
        'test-garde-fous-'||gen_random_uuid()||'@example.invalid', 'x', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '', '')
      returning id`))[0].id);
    if (superviseur) await db.query("insert into public.memberships (account_id, organization_id, role, status) values ($1, null, 'super_admin', 'active')", [c]);
    return c;
  }
  async function espace(nom = "Espace fictif plafond"): Promise<string> {
    await enService();
    return String((await q<{ id: string }>("insert into public.organizations (name, type, status) values ($1, 'proprietaire_direct', 'active') returning id", [nom]))[0].id);
  }
  const plafond = async (n: number) => { await enService(); await db.query("update public.garde_fous_reglage set plafond_courriels_jour = $1", [n]); };
  const reserver = async (id: string, org: string | null) =>
    (await q<{ r: string }>("select public.reserver_envoi_courriel($1, $2) r", [id, org]))[0].r;
  const charge = (org: string, n: number): ChargeCourriel => ({
    to: `locataire-${n}@example.invalid`, subject: `Quittance fictive ${n}`, html: "<p>Sans réseau</p>", cleIdempotence: randomUUID(),
    organisationId: org, contexteMetier: { type: "quittance", id: randomUUID(), automatique: true } as ChargeCourriel["contexteMetier"],
  });
  const garder = async (p: ChargeCourriel, avecContenu = true) => {
    const k = identiteCourriel(p);
    return (await q<{ g: boolean }>("select public.garder_courriel_plafond($1, $2, $3, $4) g",
      [k.id, p.organisationId, sha(k.contenu), avecContenu ? chiffrerCourriel(k.id, p) : null]))[0].g;
  };
  const attente = async (id: string) => (await q<{ etat: string; charge: boolean; tentatives: number }>(
    "select etat, charge_chiffree is not null charge, tentatives from public.courriels_plafond_attente where courrier_id = $1", [id]))[0];

  beforeAll(async () => { await db.connect(); vi.stubEnv("COURRIELS_CHIFFREMENT_CLE", "cd".repeat(32)); });
  afterAll(async () => { await db.end(); vi.unstubAllEnvs(); });
  beforeEach(async () => {
    await db.query("begin");
    await enService();
    // Chaque test part de la livraison, quel que soit l'état laissé sur le banc.
    await db.query("update public.garde_fous_reglage set plafond_courriels_jour = 50, taille_max_fichier_mo = 10, modifie_le = null, modifie_par = null");
  });
  afterEach(async () => { await db.query("rollback"); });

  it("livraison : 50 e-mails par jour et 10 Mo ; tables fermées à tous ; chaque fonction ouverte au seul rôle qui en a besoin", async () => {
    expect(await q("select plafond_courriels_jour, taille_max_fichier_mo from public.garde_fous_reglage")).toEqual([{ plafond_courriels_jour: 50, taille_max_fichier_mo: 10 }]);
    const ordinaire = await compte(), superviseur = await compte(true);
    for (const [libelle, entrer] of [["compte", () => en(ordinaire)], ["superviseur", () => en(superviseur)], ["visiteur", () => enRole("anon")], ["traitement", () => enRole("service_role")]] as const) {
      for (const t of TABLES) {
        await entrer();
        expect(await refus(`select * from public.${t}`), `${libelle} ${t}`).toMatch(/permission denied/);
      }
    }
    await enRole("anon");
    for (const f of ["taille_max_fichier_octets()", "lire_garde_fous()", "regler_garde_fous(50, 10)", "courriels_plafond_a_reprendre()"]) {
      expect(await refus(`select public.${f}`), f).toMatch(/permission denied/);
    }
    await en(ordinaire);
    expect((await q<{ t: number }>("select public.taille_max_fichier_octets() t"))[0].t).toBe(10 * MO);
    for (const f of [`reserver_envoi_courriel(repeat('a', 64), null)`, `garder_courriel_plafond(repeat('a', 64), null, repeat('b', 64), null)`,
      "courriels_plafond_a_reprendre()", `finir_courriel_plafond(repeat('a', 64), 'transmis')`]) {
      expect(await refus(`select public.${f}`), f).toMatch(/permission denied/);
    }
    expect(await refus("select public.lire_garde_fous()")).toMatch(/réservé à la supervision/);
    await enRole("service_role");
    expect(await refus("select public.lire_garde_fous()")).toMatch(/permission denied/);
    expect(await refus("select public.regler_garde_fous(50, 10)")).toMatch(/permission denied/);
    expect((await q<{ t: number }>("select public.taille_max_fichier_octets() t"))[0].t).toBe(10 * MO);
  });

  it("un e-mail est compté une seule fois, jamais sans espace ni s'il est déjà traité ; au-delà du plafond : « plafond »", async () => {
    const org = await espace(), autre = await espace("Autre espace fictif");
    await plafond(2);
    await enRole("service_role");
    const [a, b, c] = ["a", "b", "c"].map((x) => x.repeat(64));
    expect(await reserver(a, org)).toBe("ok");
    expect(await reserver(a, org)).toBe("ok");
    expect(await reserver(b, org)).toBe("ok");
    expect(await reserver(c, org)).toBe("plafond");
    expect(await reserver(c, org)).toBe("plafond");
    // Un autre espace a son propre plafond ; un e-mail de la plateforme (sans espace) n'est jamais compté.
    expect(await reserver(c, autre)).toBe("ok");
    expect(await reserver("d".repeat(64), null)).toBe("ok");
    // Déjà accepté par le journal des e-mails (envoyé avant le passage au plafond) : il ne repartira pas, rien à compter.
    await enService();
    await db.query("insert into public.courriels_durables (id, organization_id, empreinte, etat) values ($1, $2, $3, 'accepte')", ["e".repeat(64), org, "f".repeat(64)]);
    // Un compté la veille ne pèse pas sur aujourd'hui.
    await db.query("update public.courriels_plafond_envois set jour = jour - 1 where courrier_id = $1", [a]);
    await enRole("service_role");
    expect(await reserver("e".repeat(64), org)).toBe("ok");
    expect(await reserver("9".repeat(64), org)).toBe("ok");
    expect(await reserver("8".repeat(64), org)).toBe("plafond");
    await enService();
    expect((await q<{ n: number }>("select count(*)::int n from public.courriels_plafond_envois where organization_id = $1", [org]))[0].n).toBe(3);
    expect(await refus("select public.reserver_envoi_courriel('pas-un-identifiant', null)")).toMatch(/Référence du message requise/);
  });

  it("un e-mail retenu est gardé une fois ; l'alerte ne part qu'au premier dépassement du jour de l'espace", async () => {
    const org = await espace(), autre = await espace("Autre espace fictif");
    await enRole("service_role");
    const p1 = charge(org, 1), p2 = charge(org, 2), p3 = charge(autre, 3), sansContenu = charge(org, 4);
    expect(await garder(p1)).toBe(true);
    expect(await garder(p1)).toBe(false);
    expect(await garder(p2)).toBe(false);
    expect(await garder(p3)).toBe(true);
    expect(await garder(sansContenu, false)).toBe(false);
    await enService();
    expect(await attente(identiteCourriel(p1).id)).toEqual({ etat: "en_attente", charge: true, tentatives: 0 });
    expect(await attente(identiteCourriel(sansContenu).id)).toEqual({ etat: "a_renvoyer", charge: false, tentatives: 0 });
    expect((await q<{ n: number }>("select count(*)::int n from public.courriels_plafond_attente where organization_id = $1", [org]))[0].n).toBe(3);
    expect((await q<{ n: number }>("select count(*)::int n from public.courriels_plafond_alertes"))[0].n).toBeGreaterThanOrEqual(2);
    // L'action d'origine retente avec le contenu : il reprend sa place dans la file.
    await enRole("service_role");
    await garder(sansContenu);
    await enService();
    expect(await attente(identiteCourriel(sansContenu).id)).toEqual({ etat: "en_attente", charge: true, tentatives: 0 });
    // Même identifiant, autre contenu : refusé, comme le journal des e-mails.
    await enRole("service_role");
    const k = identiteCourriel(p1);
    expect(await refus("select public.garder_courriel_plafond($1, $2, $3, null)", [k.id, org, "0".repeat(64)])).toMatch(/incompatible/);
  });

  it("la reprise fait repartir les retenus du plus ancien, sous le plafond seulement, et ne perd rien", async () => {
    const org = await espace(), autre = await espace("Autre espace fictif");
    await plafond(1);
    await enRole("service_role");
    expect(await reserver("1".repeat(64), org)).toBe("ok");
    const [p1, p2, p3] = [charge(org, 1), charge(org, 2), charge(autre, 3)];
    for (const p of [p1, p2]) await garder(p);
    await enService();
    await db.query("update public.courriels_plafond_attente set cree_le = now() - interval '1 hour' where courrier_id = $1", [identiteCourriel(p1).id]);
    await enRole("service_role");
    await garder(p3);
    // L'espace est au plafond : seul l'autre espace repart. Le journal a reçu le message : « transmis », copie effacée.
    const envoyes: string[] = [];
    const recevoir = async (p: ChargeCourriel) => {
      envoyes.push(p.to);
      const k = identiteCourriel(p);
      await db.query("insert into public.courriels_durables (id, organization_id, empreinte, etat) values ($1, $2, $3, 'accepte')", [k.id, p.organisationId, sha(k.contenu)]);
      return { id: randomUUID() };
    };
    expect(await reprendreCourrielsPlafond(client, recevoir, async () => {})).toEqual({ traites: 1 });
    expect(envoyes).toEqual([p3.to]);
    await enService();
    expect(await attente(identiteCourriel(p3).id)).toEqual({ etat: "transmis", charge: false, tentatives: 0 });
    // Le superviseur relève le plafond : le plus ancien part ; un plafond encore atteint arrête l'espace ; rien n'est perdu.
    await plafond(3);
    await enRole("service_role");
    envoyes.length = 0;
    let premier = true;
    const unSeul = async (p: ChargeCourriel) => {
      if (premier) { premier = false; return recevoir(p); }
      envoyes.push(`retenu:${p.to}`);
      return { erreur: "plafond", plafond: true as const, recuperable: true };
    };
    expect(await reprendreCourrielsPlafond(client, unSeul, async () => {})).toEqual({ traites: 1 });
    expect(envoyes).toEqual([p1.to, `retenu:${p2.to}`]);
    await enService();
    expect(await attente(identiteCourriel(p1).id)).toMatchObject({ etat: "transmis", charge: false });
    expect(await attente(identiteCourriel(p2).id)).toEqual({ etat: "en_attente", charge: true, tentatives: 1 });
    // Aucun journal reçu (service indisponible) : il reste en attente pour un nouvel essai, avec son contenu.
    await db.query("update public.courriels_plafond_attente set reprendre_apres = now() where courrier_id = $1", [identiteCourriel(p2).id]);
    await enRole("service_role");
    expect(await reprendreCourrielsPlafond(client, async () => ({ erreur: "indisponible", recuperable: true }), async () => {})).toEqual({ traites: 1 });
    await enService();
    expect(await attente(identiteCourriel(p2).id)).toEqual({ etat: "en_attente", charge: true, tentatives: 2 });
    // Retenu plus de sept jours : « expiré », jamais renvoyé ni effacé.
    await db.query("update public.courriels_plafond_attente set reprendre_apres = now(), expire_le = now() - interval '1 second' where courrier_id = $1", [identiteCourriel(p2).id]);
    await enRole("service_role");
    const jamais = vi.fn();
    expect(await reprendreCourrielsPlafond(client, jamais, async () => {})).toEqual({ traites: 0 });
    expect(jamais).not.toHaveBeenCalled();
    await enService();
    expect(await attente(identiteCourriel(p2).id)).toMatchObject({ etat: "expire", charge: true });
  });

  it("seul le superviseur permanent en double vérification règle les garde-fous ; la console lit les retenus par espace", async () => {
    const ordinaire = await compte(), superviseur = await compte(true), org = await espace("Espace qui attend");
    await en(ordinaire);
    expect(await refus("select public.regler_garde_fous(80, 8)")).toMatch(/double vérification/);
    await en(superviseur, "aal1");
    expect(await refus("select public.regler_garde_fous(80, 8)")).toMatch(/double vérification/);
    await en(superviseur);
    expect(await refus("select public.regler_garde_fous(0, 8)")).toMatch(/entre 1 et 1 000/);
    expect(await refus("select public.regler_garde_fous(1001, 8)")).toMatch(/entre 1 et 1 000/);
    expect(await refus("select public.regler_garde_fous(80, 3)")).toMatch(/entre 4 et 10 Mo/);
    expect(await refus("select public.regler_garde_fous(80, 20)")).toMatch(/entre 4 et 10 Mo/);
    await db.query("select public.regler_garde_fous(80, 8)");
    await enService();
    expect(await q("select plafond_courriels_jour, taille_max_fichier_mo, modifie_par from public.garde_fous_reglage")).toEqual([{ plafond_courriels_jour: 80, taille_max_fichier_mo: 8, modifie_par: superviseur }]);
    const journal = await q<{ details: unknown }>("select details from public.supervision_operations where action = 'garde_fous' and auteur = $1", [superviseur]);
    expect(journal.map((j) => j.details)).toEqual([{ plafond_courriels_jour: 80, taille_max_fichier_mo: 8, precedent: { plafond_courriels_jour: 50, taille_max_fichier_mo: 10 } }]);
    // Deux e-mails retenus pour cet espace, dont un sans contenu : la console les compte, sans adresse ni contenu.
    await enRole("service_role");
    await garder(charge(org, 1));
    await garder(charge(org, 2), false);
    await en(superviseur);
    const lu = (await q<{ l: Record<string, unknown> }>("select public.lire_garde_fous() l"))[0].l;
    expect(lu).toMatchObject({ plafond_courriels_jour: 80, taille_max_fichier_mo: 8, en_attente: 1, a_renvoyer: 1 });
    expect(typeof lu.modifie_le).toBe("string");
    const espaces = lu.espaces as Record<string, unknown>[];
    expect(espaces.find((e) => e.id === org)).toMatchObject({ nom: "Espace qui attend", retenus: 2, envoyes_aujourdhui: 0 });
    expect(JSON.stringify(lu)).not.toMatch(/example\.invalid|Quittance fictive/);
  });

  it("un fichier plus lourd que le réglage est refusé avant tout transfert, avec un message clair", async () => {
    const ordinaire = await compte();
    await enService();
    await db.query("update public.garde_fous_reglage set taille_max_fichier_mo = 5");
    await en(ordinaire);
    expect(await limiteFichierReglee(client)).toBe(5 * MO);
    const r = await reserverDepotDirect(client, { nom: "bail-scanne.pdf", mime: "application/pdf", taille: 6 * MO, empreinte: "a".repeat(64) });
    expect(r).toEqual({ erreur: messageFichierTropGros("bail-scanne.pdf", 6 * MO, 5 * MO) });
    expect(r.erreur).toMatch(/pèse 6 Mo : la taille maximale est de 5 Mo/);
    await enService();
    expect((await q<{ n: number }>("select count(*)::int n from public.depots_temporaires where nom = 'bail-scanne.pdf'"))[0].n).toBe(0);
    // Lecture impossible du réglage : la valeur par défaut, jamais au-delà de 10 Mo.
    const panne = { rpc: async () => ({ data: null, error: { message: "refus" } }) } as unknown as SupabaseClient;
    expect(await limiteFichierReglee(panne)).toBe(10 * MO);
  });

  it("rejouer la migration ne change rien ; le retour garde les retenus et un réglage fait, retire tout sinon", async () => {
    const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
    const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
    const fonctions = async () => (await q<{ f: string }>(`select p.proname f from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = any($1) order by 1`, [FONCTIONS])).map((x) => x.f);
    const tables = async () => (await q<{ t: string }>("select c.relname t from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = any($1) order by 1", [TABLES])).map((x) => x.t);
    const org = await espace();

    await enService();
    await db.query("update public.garde_fous_reglage set plafond_courriels_jour = 70, modifie_le = now()");
    await enRole("service_role");
    const retenu = charge(org, 1);
    await garder(retenu);
    await db.query("reset role");
    await db.query(migration);
    await enService();
    expect((await q<{ p: number }>("select plafond_courriels_jour p from public.garde_fous_reglage"))[0].p).toBe(70);
    expect(await attente(identiteCourriel(retenu).id)).toMatchObject({ etat: "en_attente", charge: true });

    // Un e-mail retenu et un réglage fait : les fonctions partent, les tables restent.
    await db.query("reset role");
    await db.query(retour);
    expect(await fonctions()).toEqual([]);
    expect(await tables()).toEqual([...TABLES].sort());
    await db.query(retour);
    await db.query(migration);
    expect(await fonctions()).toEqual([...FONCTIONS].sort());

    // Tout remis et réglage d'origine : tout est retiré ; la marche avant repose la livraison.
    await enService();
    await db.query("update public.courriels_plafond_attente set etat = 'transmis', charge_chiffree = null");
    await db.query("update public.garde_fous_reglage set plafond_courriels_jour = 50, taille_max_fichier_mo = 10, modifie_le = null");
    await db.query("reset role");
    await db.query(retour);
    expect(await fonctions()).toEqual([]);
    expect(await tables()).toEqual([]);
    await db.query(migration);
    expect(await tables()).toEqual([...TABLES].sort());
    await enService();
    expect(await q("select plafond_courriels_jour, taille_max_fichier_mo from public.garde_fous_reglage")).toEqual([{ plafond_courriels_jour: 50, taille_max_fichier_mo: 10 }]);
  });
});
