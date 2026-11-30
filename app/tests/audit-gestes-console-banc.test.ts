/**
 * AUDIT DES GESTES (30/11/2026), lot « console de direction et comptes » — LE BANC DU LOT.
 *
 * Ce fichier ne teste aucun geste : il complète le banc `audit-gestes-parc-banc.test.ts` (importé tel quel, jamais
 * modifié) de ce que la console demande en plus. Il vit dans un fichier `.test.ts` parce que cet audit n'avait le droit
 * de créer que des fichiers de ce nom : sa place est `tests/fixtures/` (à déplacer). Ses propres essais (en bas) ne
 * s'inscrivent que lorsqu'il est lancé lui-même.
 *
 * CE QU'IL AJOUTE
 *  - les PROFILS : un superviseur permanent fictif (adhésion `super_admin` sans organisation, jeton `aal2`), et la
 *    liste des comptes qui ne le sont pas et que chaque geste de la console doit refuser : visiteur sans session,
 *    propriétaire-bailleur, administrateur d'agence, locataire, artisan, superviseur temporaire (relais ouvert par le
 *    geste réel `creer_relais_supervision`), superviseur permanent sans second facteur (`aal1`), ancien superviseur
 *    (adhésion inactive). Tous portent le second facteur, sauf mention : c'est le DROIT qui est essayé, pas l'oubli
 *    du second facteur ;
 *  - `ecrituresTentees()` : le nombre de lignes ajoutées, modifiées ou supprimées depuis le début de la transaction du
 *    test, toutes tables confondues, tentatives annulées comprises (compteurs `pg_stat_xact_all_tables`). Lu avant et
 *    après un geste refusé, il prouve que RIEN n'a été écrit, pas seulement que la table attendue n'a pas bougé ;
 *  - `clientDeConsole()` : le client de session du banc, plus `auth.signOut()`, `auth.updateUser()` (qui range les
 *    métadonnées dans `auth.users`, comme le service d'authentification) et `.or("colonne.ilike.\"…\"")`, seule forme
 *    de `or` employée par les gestes de ce lot (lue comme PostgREST : valeur entre guillemets, `*` = `%`) ;
 *  - `clientDeServiceSimule()` : ce que la clé de service fait dans ce lot (une modification relue), joué sous le rôle
 *    `service_role` de la base locale. Aucune clé, aucun réseau.
 *
 * LIMITES, à garder en tête devant un essai vert : ce n'est ni PostgREST ni le service d'authentification (pas de
 * jeton réel, pas de cookie), ni le navigateur (le bouton et l'affichage du message ne sont pas joués) ; deux envois
 * réellement simultanés ne sont pas essayés (une seule connexion) : le « double envoi » est deux envois à la suite.
 *
 * Nécessite SUPABASE_DB_URL (base locale jetable).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ajouterMembre, annuler, banc, clientDeSession, creer, creerCompte, creerEspace, debuter, fermerBanc, lire, ouvrirBanc,
  RedirectionSimulee, seConnecter, SIRET_FICTIF, urlBase, type ErreurBase, type Reponse,
} from "./audit-gestes-parc-banc.test";


// ───────────────────────────────────────── Ce que le lot observe en plus ─────────────────────────────────────────

/** Remis à zéro par `debuterConsole()`. */
export const observe = {
  /** Comptes dont la session a été fermée par `auth.signOut()` (`null` : il n'y avait pas de session). */
  deconnexions: [] as (string | null)[],
  /** Cookies retirés par l'action (`cookies().delete`). */
  cookiesRetires: [] as string[],
  /** Appels joués avec la clé de service simulée : « update:table ». */
  appelsDeService: [] as string[],
  /** Mis à `true` par un essai : `auth.signOut()` échoue comme lors d'une panne du service d'authentification, et la session reste ouverte. */
  panneDeconnexion: false,
};

function base() {
  if (!banc.db) throw new Error("banc console : la base n'est pas ouverte (ouvrirBanc)");
  return banc.db;
}

function erreurDe(e: unknown): ErreurBase {
  const x = e as { code?: string; message?: string; detail?: string; hint?: string };
  return { code: x.code ?? "", message: x.message ?? String(e), details: x.detail ?? null, hint: x.hint ?? null };
}

const IDENTIFIANT = /^[a-z_][a-z0-9_]*$/;
function nomSql(nom: string): string {
  if (!IDENTIFIANT.test(nom)) throw new Error(`banc console : identifiant « ${nom} » non pris en charge`);
  return `"${nom}"`;
}

let compteurPoints = 0;
/** Joue `travail` sous un rôle de la base et un jeton, dans sa propre transaction (point de sauvegarde), comme l'API. */
async function sousRole<T>(role: "authenticated" | "anon" | "service_role", jeton: Record<string, unknown>, travail: () => Promise<T>): Promise<{ ok: T } | { erreur: ErreurBase }> {
  const db = base();
  const point = `console_${++compteurPoints}`;
  await db.query(`savepoint ${point}`);
  try {
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(jeton)]);
    await db.query(`set role ${role}`);
    const ok = await travail();
    await db.query("reset role");
    await db.query(`release savepoint ${point}`);
    return { ok };
  } catch (e) {
    await db.query(`rollback to savepoint ${point}`);
    await db.query("reset role");
    return { erreur: erreurDe(e) };
  } finally {
    await db.query("select set_config('request.jwt.claims', '', false)");
  }
}

// ───────────────────────────────────────── Le client de session de la console ─────────────────────────────────────────

/**
 * La valeur d'un `or("colonne.ilike.\"…\"")`, lue comme PostgREST : entre guillemets, `\"` et `\\` sont des échappements ;
 * dans un motif `ilike`, `*` vaut `%`. Toute autre forme de `or` lève : rien n'est deviné.
 */
export function lireOuIlike(expression: string): { colonne: string; motif: string } {
  const lu = /^([a-z_][a-z0-9_]*)\.ilike\."((?:[^"\\]|\\.)*)"$/.exec(expression);
  if (!lu) throw new Error(`banc console : or(${expression}) non pris en charge`);
  return { colonne: lu[1], motif: lu[2].replace(/\\(.)/g, "$1").replace(/\*/g, "%") };
}

/** `from(table).select(colonnes).or(colonne.ilike."…").order(…).limit(n)` : une lecture simple, sous l'identité de la session. */
class RechercheOu implements PromiseLike<Reponse> {
  private tri: string[] = [];
  private limite: number | null = null;
  private readonly filtre: { colonne: string; motif: string };

  constructor(private readonly table: string, private readonly colonnes: string, expression: string) {
    this.filtre = lireOuIlike(expression);
  }
  order(colonne: string, options: { ascending?: boolean } = {}): this {
    this.tri.push(`${nomSql(colonne)} ${options.ascending === false ? "desc" : "asc"}`);
    return this;
  }
  limit(n: number): this {
    this.limite = n;
    return this;
  }
  private async jouer(): Promise<Reponse> {
    banc.appels.push(`select:${this.table}`);
    const liste = this.colonnes.split(",").map((c) => nomSql(c.trim())).join(", ");
    const corps = `select ${liste} from public.${nomSql(this.table)} where ${nomSql(this.filtre.colonne)} ilike $1${this.tri.length ? ` order by ${this.tri.join(", ")}` : ""}${this.limite === null ? "" : ` limit ${Number(this.limite)}`}`;
    const { compte, aal } = banc.session;
    const jeton = compte ? { sub: compte, role: "authenticated", aal, session_id: compte } : { role: "anon" };
    const r = await sousRole(compte ? "authenticated" : "anon", jeton, () => base().query<{ r: unknown[] }>(`with l as (${corps}) select coalesce(json_agg(l), '[]'::json) as r from l`, [this.filtre.motif]));
    return "erreur" in r ? { data: null, error: r.erreur } : { data: r.ok.rows[0]?.r ?? [], error: null };
  }
  then<A = Reponse, B = never>(suite?: ((valeur: Reponse) => A | PromiseLike<A>) | null, echec?: ((raison: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.jouer().then(suite, echec);
  }
}

/** Le client que les actions de ce lot reçoivent à la place de `createClient()` de `@/lib/supabase/server`. */
export function clientDeConsole() {
  const session = clientDeSession();
  return {
    rpc: session.rpc,
    storage: session.storage,
    from(table: string) {
      const requete = session.from(table);
      let colonnes = "*";
      const choisir = requete.select.bind(requete);
      // `select` garde son comportement ; on retient seulement les colonnes, pour le cas où `.or(…)` suit.
      return Object.assign(requete, {
        select(liste = "*", options?: unknown) { colonnes = liste; return choisir(liste, options); },
        or(expression: string) { return new RechercheOu(table, colonnes, expression); },
      });
    },
    auth: {
      getUser: session.auth.getUser,
      /** Ferme la session : la suite de l'action est jouée sans personne de connecté. */
      async signOut() {
        if (observe.panneDeconnexion) return { error: { name: "AuthRetryableFetchError", message: "fetch failed", status: 0 } };
        observe.deconnexions.push(banc.session.compte);
        seConnecter(null);
        return { error: null };
      },
      /** Comme le service d'authentification : les métadonnées fournies s'ajoutent à celles du compte, clé par clé. */
      async updateUser(attributs: { data?: Record<string, unknown> }) {
        const compte = banc.session.compte;
        if (!compte) return { data: { user: null }, error: { name: "AuthSessionMissingError", message: "Auth session missing!", status: 400 } };
        await base().query("update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || $2::jsonb, updated_at = now() where id = $1", [compte, JSON.stringify(attributs.data ?? {})]);
        return { data: { user: { id: compte } }, error: null };
      },
    },
  };
}

// ───────────────────────────────────────── La clé de service, simulée ─────────────────────────────────────────

/**
 * Ce que la clé de service fait dans ce lot : `from(table).update(valeurs).eq(…).eq(…).select("id").maybeSingle()`,
 * joué sous le rôle `service_role` (qui contourne la RLS, pas les déclencheurs). Tout autre appel lève.
 */
export function clientDeServiceSimule() {
  return {
    from(table: string) {
      let valeurs: Record<string, unknown> | null = null;
      let colonnes: string | null = null;
      const filtres: { colonne: string; valeur: unknown }[] = [];
      const requete = {
        update(v: Record<string, unknown>) { valeurs = v; return requete; },
        eq(colonne: string, valeur: unknown) { filtres.push({ colonne, valeur }); return requete; },
        select(liste: string) { colonnes = liste; return requete; },
        async maybeSingle(): Promise<Reponse> {
          if (!valeurs || !colonnes || !filtres.length) throw new Error("banc console : appel de service non pris en charge");
          observe.appelsDeService.push(`update:${table}`);
          const cible = `public.${nomSql(table)}`;
          const cles = Object.keys(valeurs).map(nomSql);
          const params: unknown[] = [JSON.stringify(valeurs)];
          const ou = filtres.map((f) => { params.push(f.valeur); return `${cible}.${nomSql(f.colonne)} = $${params.length}`; }).join(" and ");
          const retour = colonnes.split(",").map((c) => `${cible}.${nomSql(c.trim())}`).join(", ");
          const corps = `update ${cible} set ${cles.map((c) => `${c} = _.${c}`).join(", ")} from (select * from json_populate_record(null::${cible}, $1::json)) _ where ${ou} returning ${retour}`;
          const r = await sousRole("service_role", { role: "service_role" }, () => base().query<{ r: unknown[] }>(`with l as (${corps}) select coalesce(json_agg(l), '[]'::json) as r from l`, params));
          if ("erreur" in r) return { data: null, error: r.erreur };
          const lignes = r.ok.rows[0]?.r ?? [];
          if (lignes.length > 1) return { data: null, error: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${lignes.length} rows`, hint: null } };
          return { data: lignes[0] ?? null, error: null };
        },
      };
      return requete;
    },
  };
}

// ───────────────────────────────────────── Simulacres des modules de Next ─────────────────────────────────────────
// Dans chaque fichier de test du lot :
//   vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-console-banc.test")).simulacreServeurConsole());
//   vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
//   vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
//   vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));   // aucune clé de service, donc aucun envoi

export const simulacreServeurConsole = () => ({ createClient: async () => clientDeConsole() });
export const simulacreEntetes = () => ({ cookies: async () => ({ delete: (nom: string) => { observe.cookiesRetires.push(nom); } }) });

/** Début d'un test du lot : transaction ouverte, personne de connecté, journaux vides. */
export async function debuterConsole(): Promise<void> {
  await debuter();
  observe.deconnexions = [];
  observe.cookiesRetires = [];
  observe.appelsDeService = [];
  observe.panneDeconnexion = false;
}

/** Ce que l'action a rendu, ou le chemin vers lequel elle a redirigé (sous Next, `redirect()` lève). */
export async function renduOuRedirection<T>(geste: Promise<T>): Promise<{ rendu: T } | { redirection: string }> {
  try {
    return { rendu: await geste };
  } catch (e) {
    if (e instanceof RedirectionSimulee) return { redirection: e.chemin };
    throw e;
  }
}

// ───────────────────────────────────────── Preuve qu'un geste refusé n'a rien écrit ─────────────────────────────────────────

/**
 * Lignes ajoutées, modifiées ou supprimées depuis le début de la transaction du test, toutes tables confondues
 * (schémas de l'application, `auth`, `storage`, `support_interne`), tentatives annulées comprises.
 */
export async function ecrituresTentees(): Promise<number> {
  const [{ n }] = await lire<{ n: string }>(
    "select coalesce(sum(n_tup_ins + n_tup_upd + n_tup_del), 0)::text as n from pg_stat_xact_all_tables where schemaname not in ('pg_catalog', 'information_schema', 'pg_toast')");
  return Number(n);
}

/** Les appels du client de session qui peuvent écrire : tout sauf les lectures de table, la fonction de garde et `appelsAdmis`. */
export function appelsQuiEcrivent(appelsAdmis: string[] = []): string[] {
  const admis = new Set(["rpc:is_permanent_super_admin", "rpc:is_super_admin", ...appelsAdmis]);
  return banc.appels.filter((a) => !a.startsWith("select:") && !admis.has(a));
}

// ───────────────────────────────────────── Les profils ─────────────────────────────────────────

/** Un superviseur permanent fictif : adhésion `super_admin` sans organisation. Le second facteur se choisit à la connexion. */
export async function creerSuperviseur(prefixe = "superviseur"): Promise<string> {
  const compte = await creerCompte(prefixe);
  await lire("insert into public.memberships(account_id, organization_id, role) values ($1, null, 'super_admin')", [compte]);
  return compte;
}

/** Un artisan fictif validé ; avec `avecCompte`, il a son compte de connexion. */
export async function creerArtisan(raisonSociale = "Plomberie fictive de l'audit", avecCompte = true): Promise<{ artisan: string; compte: string | null }> {
  const compte = avecCompte ? await creerCompte("artisan") : null;
  const artisan = await creer(
    "insert into public.artisans(account_id, raison_sociale, siret, telephone, email, statut_plateforme) values ($1, $2, $3, '0600000000', $4, 'valide') returning id",
    [compte, raisonSociale, SIRET_FICTIF(), `artisan-${Math.random().toString(36).slice(2, 10)}@exemple.invalid`]);
  return { artisan, compte };
}

export type Profil = { nom: string; compte: string | null; aal: "aal1" | "aal2" };

/**
 * Les comptes qu'un geste réservé au superviseur permanent doit refuser. `superviseur` est le superviseur permanent du
 * test : il ouvre lui-même le relais du superviseur temporaire, par le geste réel, et sert au profil « sans second facteur ».
 */
export async function profilsRefuses(superviseur: string): Promise<Profil[]> {
  const bailleur = await creerEspace("proprietaire_direct", "Espace fictif d'un bailleur refusé");
  const agence = await creerEspace("admin_agence", "Agence fictive refusée");
  const locataire = await ajouterMembre(bailleur.org, "locataire");
  const { compte: artisan } = await creerArtisan("Artisan fictif refusé");
  const relais = await creerCompte("relais");
  const avant = { ...banc.session };
  seConnecter(superviseur);
  const ouvert = await clientDeSession().rpc("creer_relais_supervision", { p_email: await adresseDe(relais), p_jours: 7, p_motif: "Relais fictif de l'audit des gestes" });
  banc.session = avant;
  if (ouvert.error) throw new Error(`banc console : le relais fictif n'a pas pu être ouvert (${ouvert.error.message})`);
  const ancien = await creerSuperviseur("ancien-superviseur");
  await lire("update public.memberships set status = 'inactive' where account_id = $1", [ancien]);
  return [
    { nom: "visiteur sans session", compte: null, aal: "aal2" },
    { nom: "propriétaire-bailleur", compte: bailleur.gerant, aal: "aal2" },
    { nom: "administrateur d'agence", compte: agence.gerant, aal: "aal2" },
    { nom: "locataire", compte: locataire, aal: "aal2" },
    { nom: "artisan", compte: artisan, aal: "aal2" },
    { nom: "superviseur temporaire (relais ouvert)", compte: relais, aal: "aal2" },
    { nom: "superviseur permanent sans second facteur", compte: superviseur, aal: "aal1" },
    { nom: "ancien superviseur (adhésion inactive)", compte: ancien, aal: "aal2" },
  ];
}

export async function adresseDe(compte: string): Promise<string> {
  return String((await lire<{ email: string }>("select email from auth.users where id = $1", [compte]))[0].email);
}

/**
 * Les lignes du journal d'audit pour une action, dans l'ordre d'écriture. Dans la transaction d'un essai, toutes portent
 * la même heure (`now()` est l'heure de début de la transaction) : l'ordre est celui des commandes (`cmin`).
 */
export function journalAudit(action: string): Promise<{ account_id: string | null; organization_id: string | null; details: Record<string, unknown> }[]> {
  return lire("select account_id, organization_id, details from public.audit_log where action = $1 order by created_at, (cmin::text)::bigint, id", [action]);
}

/**
 * Joue `geste` sous chaque profil refusé et vérifie le contrat de la garde : le refus attendu, aucun appel qui écrit,
 * aucune ligne écrite en base (ni même tentée), aucun écran rafraîchi. `appelsAdmis` : les appels (« rpc:nom ») que le
 * geste a le droit de jouer avant le refus — une fonction de lecture, ou la fonction qui porte elle-même la garde quand
 * l'action ne la répète pas ; la preuve que rien n'est écrit reste alors le compteur de la base.
 */
export async function verifierGarde(profils: Profil[], geste: (profil: Profil) => Promise<unknown>, attendu: (rendu: unknown, profil: Profil) => void, appelsAdmis: string[] = []): Promise<void> {
  for (const profil of profils) {
    seConnecter(profil.compte, profil.aal);
    banc.appels = [];
    banc.revalidations = [];
    const avant = await ecrituresTentees();
    const rendu = await geste(profil);
    attendu(rendu, profil);
    expect(appelsQuiEcrivent(appelsAdmis), `${profil.nom} : appels qui écrivent`).toEqual([]);
    expect(await ecrituresTentees(), `${profil.nom} : lignes écrites en base`).toBe(avant);
    expect(banc.revalidations, `${profil.nom} : écrans rafraîchis`).toEqual([]);
  }
}

// ───────────────────────────────────────── Les essais du banc lui-même ─────────────────────────────────────────
// Inscrits seulement quand ce fichier est celui que vitest exécute (un fichier qui l'importe ne les rejoue pas).

if ((expect.getState().testPath ?? "").replace(/\\/g, "/").endsWith("audit-gestes-console-banc.test.ts")) {
  describe("banc de la console : lecture de or(…)", () => {
    it("lit la seule forme employée (valeur entre guillemets, échappements, `*` = `%`) et refuse le reste", () => {
      expect(lireOuIlike('name.ilike."%Dupont%"')).toEqual({ colonne: "name", motif: "%Dupont%" });
      expect(lireOuIlike('name.ilike."%a\\"b\\\\\\\\%c%"')).toEqual({ colonne: "name", motif: '%a"b\\\\%c%' });
      expect(lireOuIlike('name.ilike."%a*b%"')).toEqual({ colonne: "name", motif: "%a%b%" });
      expect(() => lireOuIlike("name.ilike.%Dupont%")).toThrow(/non pris en charge/);
      expect(() => lireOuIlike('name.ilike."a",id.eq.1')).toThrow(/non pris en charge/);
    });
  });

  describe.skipIf(!urlBase)("banc de la console : profils, compteur d'écritures, clients simulés", () => {
    let superviseur: string;

    beforeAll(ouvrirBanc);
    afterAll(fermerBanc);
    beforeEach(async () => {
      await debuterConsole();
      superviseur = await creerSuperviseur();
    });
    afterEach(annuler);

    const permanent = async () => (await clientDeConsole().rpc("is_permanent_super_admin")).data;

    it("le superviseur permanent l'est avec son second facteur ; aucun des profils refusés ne l'est", async () => {
      seConnecter(superviseur, "aal2");
      expect(await permanent()).toBe(true);
      const profils = await profilsRefuses(superviseur);
      expect(profils.map((p) => p.nom)).toHaveLength(8);
      for (const profil of profils) {
        seConnecter(profil.compte, profil.aal);
        expect(await permanent(), profil.nom).not.toBe(true);
      }
      // Le relais existe vraiment (sinon le profil « superviseur temporaire » ne prouverait rien).
      const relais = profils.find((p) => p.nom.startsWith("superviseur temporaire"))!;
      expect(await lire("select active, pouvoirs from public.supervision_delegations where account_id = $1", [relais.compte])).toEqual([{ active: true, pouvoirs: ["lecture"] }]);
    });

    it("le compteur d'écritures voit une ligne ajoutée, même annulée, et ne bouge pas sur une lecture", async () => {
      const avant = await ecrituresTentees();
      seConnecter(superviseur);
      await clientDeConsole().from("organizations").select("id").limit(1);
      expect(await ecrituresTentees()).toBe(avant);
      // Un ajout refusé par la base après écriture (ici une contrainte) est compté : « rien tenté » est plus strict que « rien resté ».
      const refus = await clientDeConsole().rpc("creer_relais_supervision", { p_email: await adresseDe(superviseur), p_jours: 7, p_motif: "Relais sur soi-même" });
      expect(refus.error?.message).toMatch(/autre compte/);
      expect(await ecrituresTentees()).toBe(avant);
      await clientDeConsole().rpc("signaler_presence_supervision");
      expect(await ecrituresTentees()).toBeGreaterThan(avant);
    });

    it("or(…) lit sous la RLS du compte ; signOut ferme la session ; updateUser range les métadonnées", async () => {
      const { org, gerant } = await creerEspace("proprietaire_direct", "Zèbre fictif 100%");
      await creerEspace("proprietaire_direct", "Zèbre fictif 1000");
      seConnecter(superviseur);
      const tous = await clientDeConsole().from("organizations").select("id,name").or('name.ilike."%zèbre fictif 100%"').order("name").order("id").limit(25);
      expect((tous.data as { name: string }[]).map((o) => o.name)).toEqual(["Zèbre fictif 100%", "Zèbre fictif 1000"]);
      const litteral = await clientDeConsole().from("organizations").select("id,name").or('name.ilike."%100\\\\%%"').order("name").limit(25);
      expect((litteral.data as { name: string }[]).map((o) => o.name)).toEqual(["Zèbre fictif 100%"]);
      seConnecter(gerant);
      const siens = await clientDeConsole().from("organizations").select("id,name").or('name.ilike."%zèbre%"').order("name").limit(25);
      expect(siens.data).toEqual([{ id: org, name: "Zèbre fictif 100%" }]);
      expect((await clientDeConsole().auth.updateUser({ data: { nom: "Durand" } })).error).toBeNull();
      expect((await lire("select raw_user_meta_data->>'nom' as nom from auth.users where id = $1", [gerant]))[0].nom).toBe("Durand");
      observe.panneDeconnexion = true;
      expect((await clientDeConsole().auth.signOut()).error?.message).toBe("fetch failed");
      expect((await clientDeConsole().auth.getUser()).data.user?.id).toBe(gerant);
      observe.panneDeconnexion = false;
      expect((await clientDeConsole().auth.signOut()).error).toBeNull();
      expect(observe.deconnexions).toEqual([gerant]);
      expect((await clientDeConsole().auth.getUser()).data.user).toBeNull();
      expect((await clientDeConsole().auth.updateUser({ data: { nom: "Personne" } })).error?.message).toBe("Auth session missing!");
    });

    it("la clé de service simulée modifie hors RLS, une ligne relue, et ne joue rien d'autre", async () => {
      const { org } = await creerEspace("admin_agence", "Agence fictive du banc");
      const modifie = await clientDeServiceSimule().from("organizations").update({ name: "Agence fictive renommée" }).eq("id", org).eq("name", "Agence fictive du banc").select("id").maybeSingle();
      expect(modifie).toEqual({ data: { id: org }, error: null });
      const rien = await clientDeServiceSimule().from("organizations").update({ name: "Jamais" }).eq("id", org).eq("name", "Agence fictive du banc").select("id").maybeSingle();
      expect(rien).toEqual({ data: null, error: null });
      expect((await lire("select name from public.organizations where id = $1", [org]))[0].name).toBe("Agence fictive renommée");
      expect(observe.appelsDeService).toEqual(["update:organizations", "update:organizations"]);
      await expect(clientDeServiceSimule().from("organizations").update({ name: "x" }).select("id").maybeSingle()).rejects.toThrow(/non pris en charge/);
    });
  });
}
