/**
 * Thira (07/12/2026) — le journal parle de Thira, sans prix ni essai (migration 20261207400000).
 *
 * Mots du dirigeant, le 07/12 : « fais la modif de l'article sur le journal, enlève ces conditions et tout ce qui parle
 * de tarif pour l'instant, il faut travailler pour changer tout les mot gerimmo par thirahome » ; puis le choix
 * « Thira (Recommandé) » : le nom du site et du logo, des liens en www.thirahome.fr.
 *
 * Ce que prouve ce fichier :
 *  1. la migration est au manifeste, additive (deux tables de copie, des textes réécrits, aucune adresse d'article
 *     changée), avec son retour listé ; le fichier tourne en série ;
 *  2. l'article du lancement ne parle plus d'essai gratuit, de carte bancaire ni de prix, et s'appelle Thira ; son
 *     adresse, sa date de parution et son message Facebook déjà paru ne changent pas, rien n'est rediffusé ;
 *  3. l'article programmé perd l'essai gratuit et sa validation : il devra être revu avant de paraître ;
 *  4. ailleurs, « Gerimmo » devient « Thira » et gerimmo.app devient thirahome.fr dans les articles visibles ou à
 *     paraître ; les articles refusés ou archivés ne bougent pas ; les plans des sujets passent à Thira ;
 *  5. les textes d'origine sont gardés, dans des tables que personne ne lit ; rejouer la migration ne les écrase pas ;
 *     le retour arrière les remet, et rejouer le retour ne change plus rien.
 *
 * Nécessite SUPABASE_DB_URL (base locale fictive). Chaque test dans une transaction annulée, avec des articles fictifs.
 * Les tests rejouent du DDL : le fichier tourne en série (FICHIERS_EN_SERIE de vitest.config.ts).
 */
import { existsSync, readFileSync } from "node:fs";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
import { PHRASES_LANCEMENT } from "@/lib/lancement";

const NOM = "20261207400000_journal_thira";
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

/** Ce que le journal ne doit plus dire pendant le lancement : l'essai, la carte, un prix. */
const CONDITIONS = /essai gratuit|essayer gratuitement|carte bancaire|€|\btarifs?\b|par mois|premier prélèvement/i;

describe("journal Thira — manifeste, retour et migration additive (sans base)", () => {
  it("la migration est au manifeste une seule fois, avec son retour listé, et le fichier tourne en série", () => {
    const manifeste = readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);
    expect(manifeste.filter((l) => l === `${NOM}.sql`)).toHaveLength(1);
    // Juste après la phase 5 de Thira ; 20261209100000 (loyers du mois, 09/12) vient ensuite.
    expect(manifeste.indexOf(`${NOM}.sql`)).toBe(manifeste.indexOf("20261207300000_lancement_gratuit.sql") + 1);
    expect(existsSync(`supabase/retours-arriere/${NOM}.retour.sql`)).toBe(true);
    expect(readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8")).toContain(`| \`${NOM}.retour.sql\` | \`${NOM}.sql\``);
    expect(readFileSync("tests/relais-migrations-manifeste.test.ts", "utf8")).toContain(`"${NOM}.sql",`);
    expect(readFileSync("vitest.config.ts", "utf8")).toContain('"tests/journal-thira-base.test.ts"');
  });

  it("la migration est additive : deux tables de copie, des textes réécrits, aucune adresse ni aucun statut changé", () => {
    const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").replace(/^\s*--.*$/gm, "");
    expect(sql).not.toMatch(/\bdrop\s|\btruncate\b|\bdelete\s+from\b|\balter\s+table\s+public\.(publications|publication_veines)\b/i);
    expect(sql.match(/create table if not exists public\.(\w+)/g)).toEqual([
      "create table if not exists public.publications_textes_avant_thira",
      "create table if not exists public.publication_veines_avant_thira",
    ]);
    expect(sql.match(/update public\.(\w+)/g)).toEqual([
      "update public.publications",
      "update public.publications",
      "update public.publications",
      "update public.publication_veines",
    ]);
    // Ni l'adresse, ni le statut, ni la date de parution, ni les champs de Facebook déjà parus.
    // (Les conditions « where p.slug = … » les lisent sans les écrire.)
    expect(sql).not.toMatch(/(?<![.\w])(slug|statut|publie_le|facebook_post_id|facebook_publie_le|facebook_a_diffuser)\s*=/);
    expect(sql).not.toMatch(/'refusee'|'archivee'/);
    expect(sql.trim().endsWith("select public.fermer_fonctions_a_anon();")).toBe(true);
    const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8").replace(/^\s*--.*$/gm, "");
    expect(retour).not.toMatch(/\bdrop\s|\btruncate\b|\bdelete\s+from\b/i);
  });
});

describe.skipIf(!url)("journal Thira (avec base)", () => {
  const db = new Client({ connectionString: url });
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8");
  const retour = readFileSync(`supabase/retours-arriere/${NOM}.retour.sql`, "utf8");
  type Article = { id: string; slug: string; statut: string; titre: string; chapo: string; corps: string; seo_description: string | null; facebook_texte: string | null; facebook_post_id: string | null; facebook_a_diffuser: boolean; valide_le: string | null; publie_le: string | null };
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows as T[];
  const article = async (slug: string) => (await q<Article>("select * from public.publications where slug = $1", [slug]))[0];
  /** Les articles un à un : un seul client, une requête à la fois. */
  const articles = async (slugs: string[]) => {
    const tous: Record<string, Article> = {};
    for (const s of slugs) tous[s] = await article(s);
    return tous;
  };
  const textes = (a: Article) => [a.titre, a.chapo, a.corps, a.seo_description, a.facebook_texte].join(" ");

  const SUITE = " Le propriétaire retrouve le bail, les quittances et les incidents de chaque logement au même endroit, avec les dates utiles et les pièces jointes rangées par logement.";
  const LANCEMENT = {
    slug: "gerimmo-est-lance-gerez-votre-premier-logement",
    titre: "Gerimmo est lancé : gérez votre premier logement",
    chapo: "Gerimmo ouvre ses portes : essai gratuit de deux mois, sans carte bancaire.",
    corps: `## Un espace par logement\n\nGerimmo rassemble les baux, les quittances et les incidents.${SUITE}\n\n## Essai gratuit\n\nEssayez gratuitement pendant deux mois, sans carte bancaire, sur [gerimmo.app/inscription](https://www.gerimmo.app/inscription).`,
    seo: "Gerimmo : essai gratuit de deux mois, sans carte bancaire.",
    facebook: "Gerimmo est lancé ! Essai gratuit, sans carte bancaire : www.gerimmo.app/inscription",
  };
  const PROGRAMME = {
    slug: "2026-11-20-essayer-gerimmo",
    titre: "Vous suivez encore vos loyers dans un tableur ?",
    chapo: "Essayez Gerimmo avec un seul logement : essai gratuit, sans carte bancaire.",
    corps: `Essayez Gerimmo avec un seul logement : essai gratuit, sans carte bancaire.${SUITE}\n\nInscription sur www.gerimmo.app/inscription.`,
  };

  async function inserer(slug: string, statut: string, titre: string, chapo: string, corps: string, seo: string | null, facebook: string | null, facebookPostId: string | null = null) {
    await q(
      `insert into public.publications (periode, statut, titre, slug, chapo, corps, seo_description, facebook_texte, facebook_post_id, origine,
         programmee_pour, publie_le)
       values ('2026-11', $1, $2, $3, $4, $5, $6, $7, $8, 'manuel',
         case when $1 = 'programmee' then now() + interval '1 day' end,
         case when $1 = 'publiee' then timestamptz '2026-11-14 09:00:00+01' end)`,
      [statut, titre, slug, chapo, corps, seo, facebook, facebookPostId],
    );
  }

  beforeAll(async () => { await db.connect(); });
  afterAll(async () => { await db.end(); });
  beforeEach(async () => {
    await db.query("begin");
    await inserer(LANCEMENT.slug, "publiee", LANCEMENT.titre, LANCEMENT.chapo, LANCEMENT.corps, LANCEMENT.seo, LANCEMENT.facebook, "fb_fictif_lancement");
    await inserer(PROGRAMME.slug, "programmee", PROGRAMME.titre, PROGRAMME.chapo, PROGRAMME.corps, PROGRAMME.chapo, PROGRAMME.corps);
    // L'article programmé avait été validé : un texte changé doit perdre cette validation.
    await q("update public.publications set valide_le = now() where slug = $1", [PROGRAMME.slug]);
    await inserer("essai-thira-quittance-gerimmo", "publiee", "La quittance avec Gerimmo", "Dans Gerimmo, la quittance part en un geste.",
      `Dans Gerimmo, la quittance se prépare depuis le logement.${SUITE} Le modèle est aussi sur [www.gerimmo.app/outils](https://www.gerimmo.app/outils) et sur gerimmo.app/journal.`,
      "Gerimmo : la quittance en un geste.", "Gerimmo prépare la quittance : www.gerimmo.app/outils");
    await inserer("essai-thira-brouillon", "brouillon", "Brouillon Gerimmo", "Un brouillon qui cite Gerimmo.", "Corps court Gerimmo.", null, null);
    await inserer("essai-thira-refuse", "refusee", "Refusé : Gerimmo, essai gratuit", "Gerimmo, sans carte bancaire.", `Gerimmo.${SUITE}`, null, null);
    await inserer("essai-thira-archive", "archivee", "Archivé : Gerimmo", "Gerimmo d'avant.", `Gerimmo.${SUITE}`, null, null);
    await inserer("essai-thira-neutre", "publiee", "Réviser le loyer avec l'IRL", "La révision suit l'indice.", `La révision du loyer suit l'indice de référence.${SUITE}`, null, null);
    await q(
      `insert into public.publication_veines (cle, libelle, cadence, mois_declencheur, titre_gabarit, chapo_gabarit, plan_gabarit)
       values ('essai-thira', 'Sujet fictif', 'annuelle', '{1}', 'Titre', 'Chapô', $1)`,
      ["## Dans Gerimmo\n\nOuvrez le logement dans Gerimmo, puis la quittance."],
    );
  });
  afterEach(async () => { await db.query("rollback"); });

  it("l'article du lancement : nommé Thira, sans essai, carte bancaire ni prix ; même adresse, rien de rediffusé", async () => {
    await db.query(migration);
    const a = await article(LANCEMENT.slug);
    expect(a.titre).toBe("Thira est lancé : gérez votre premier logement");
    expect(textes(a)).not.toMatch(CONDITIONS);
    expect(textes(a)).not.toMatch(/gerimmo/i);
    expect(a.corps).toContain("https://www.thirahome.fr/inscription");
    expect(a.corps.trim().length).toBeGreaterThanOrEqual(200);
    expect(a.statut).toBe("publiee");
    expect(new Date(String(a.publie_le)).toISOString()).toBe("2026-11-14T08:00:00.000Z");
    expect(a.facebook_post_id).toBe("fb_fictif_lancement");
    expect(a.facebook_a_diffuser).toBe(false);
  });

  it("l'article programmé : sans essai, nommé Thira, même adresse, et sa validation tombe", async () => {
    await db.query(migration);
    const a = await article(PROGRAMME.slug);
    expect(a.statut).toBe("programmee");
    expect(a.titre).toBe(PROGRAMME.titre);
    expect(textes(a)).not.toMatch(CONDITIONS);
    expect(textes(a)).not.toMatch(/gerimmo/i);
    expect(a.chapo).toContain("Thira");
    // Le texte que l'outil propose désormais pour ce sujet (angle « essayer » de lib/phases-marketing.ts).
    const texte = "Pour essayer Thira, commencez avec un seul logement. Vous pourrez y rassembler les documents du bail et suivre les loyers attendus et reçus.";
    expect(a.chapo).toBe(texte);
    expect(a.corps).toBe(`${texte}\n\n${PHRASES_LANCEMENT[0]} Inscription sur www.thirahome.fr/inscription.`);
    expect(a.facebook_texte).toBe(a.corps);
    expect(a.valide_le).toBeNull();
    expect(a.facebook_a_diffuser).toBe(false);
  });

  it("ailleurs : Gerimmo devient Thira, gerimmo.app devient thirahome.fr ; refusés, archivés et articles neutres intacts", async () => {
    const avant = await articles(["essai-thira-refuse", "essai-thira-archive", "essai-thira-neutre"]);
    await db.query(migration);
    const quittance = await article("essai-thira-quittance-gerimmo");
    expect(quittance.titre).toBe("La quittance avec Thira");
    expect(quittance.corps).toContain("[www.thirahome.fr/outils](https://www.thirahome.fr/outils)");
    expect(quittance.corps).toContain("thirahome.fr/journal");
    expect(quittance.facebook_texte).toBe("Thira prépare la quittance : www.thirahome.fr/outils");
    expect(textes(quittance)).not.toMatch(/gerimmo/i);
    const brouillon = await article("essai-thira-brouillon");
    expect(brouillon.titre).toBe("Brouillon Thira");
    for (const [slug, a] of Object.entries(avant)) expect(await article(slug)).toEqual(a);
    const [veine] = await q<{ plan_gabarit: string }>("select plan_gabarit from public.publication_veines where cle = 'essai-thira'");
    expect(veine.plan_gabarit).toBe("## Dans Thira\n\nOuvrez le logement dans Thira, puis la quittance.");
    expect(await q("select cle from public.publication_veines where strpos(plan_gabarit, 'Gerimmo') > 0")).toEqual([]);
  });

  it("un article du lancement déjà corrigé à la main n'est pas réécrit : seul le nom change", async () => {
    await q("update public.publications set chapo = 'Gerimmo ouvre ses portes.', seo_description = null, facebook_texte = null, corps = $2 where slug = $1",
      [LANCEMENT.slug, `Gerimmo rassemble les baux.${SUITE}${SUITE}`]);
    await db.query(migration);
    const a = await article(LANCEMENT.slug);
    expect(a.titre).toBe("Thira est lancé : gérez votre premier logement");
    expect(a.chapo).toBe("Thira ouvre ses portes.");
    expect(a.corps).toBe(`Thira rassemble les baux.${SUITE}${SUITE}`);
  });

  it("les textes d'origine sont gardés dans des tables fermées ; rejouer ne les écrase pas ; le retour les remet", async () => {
    const origine = await articles([LANCEMENT.slug, PROGRAMME.slug, "essai-thira-quittance-gerimmo", "essai-thira-brouillon"]);
    await db.query(migration);
    const copies = await q<{ slug: string; titre: string; chapo: string }>(
      `select p.slug, c.titre, c.chapo from public.publications_textes_avant_thira c join public.publications p on p.id = c.publication_id where p.slug like any ($1)`,
      [["essai-thira-%", LANCEMENT.slug, PROGRAMME.slug]],
    );
    expect(copies.map((c) => c.slug).sort()).toEqual([PROGRAMME.slug, "essai-thira-brouillon", "essai-thira-quittance-gerimmo", LANCEMENT.slug].sort());
    expect(copies.find((c) => c.slug === LANCEMENT.slug)?.chapo).toBe(LANCEMENT.chapo);
    const [copieVeine] = await q<{ plan_gabarit: string }>("select plan_gabarit from public.publication_veines_avant_thira where cle = 'essai-thira'");
    expect(copieVeine.plan_gabarit).toContain("Dans Gerimmo");

    // Personne ne lit ni n'écrit les copies.
    for (const table of ["publications_textes_avant_thira", "publication_veines_avant_thira"]) {
      const [{ rls }] = await q<{ rls: boolean }>("select relrowsecurity as rls from pg_class where oid = $1::regclass", [`public.${table}`]);
      expect(rls).toBe(true);
      for (const role of ["anon", "authenticated", "service_role"]) {
        const [{ ok }] = await q<{ ok: boolean }>("select has_table_privilege($1, $2, 'select, insert, update, delete') as ok", [role, `public.${table}`]);
        expect(ok, `${role} sur ${table}`).toBe(false);
      }
    }

    // Rejouer : rien ne bouge, les copies restent les originaux.
    const apres = await articles(Object.keys(origine));
    await db.query(migration);
    for (const s of Object.keys(origine)) expect(textes(await article(s))).toBe(textes(apres[s]));
    expect((await q<{ chapo: string }>("select c.chapo from public.publications_textes_avant_thira c where c.publication_id = $1", [origine[LANCEMENT.slug].id]))[0].chapo).toBe(LANCEMENT.chapo);

    // Le retour remet les textes d'origine et le plan ; rejoué, il ne change plus rien ; la migration se rejoue ensuite.
    await db.query(retour);
    for (const s of Object.keys(origine)) {
      const a = await article(s);
      expect(textes(a)).toBe(textes(origine[s]));
      expect(a.slug).toBe(s);
    }
    expect((await q<{ plan_gabarit: string }>("select plan_gabarit from public.publication_veines where cle = 'essai-thira'"))[0].plan_gabarit).toContain("Dans Gerimmo");
    await db.query(retour);
    for (const s of Object.keys(origine)) expect(textes(await article(s))).toBe(textes(origine[s]));
    await db.query(migration);
    for (const s of Object.keys(origine)) expect(textes(await article(s))).toBe(textes(apres[s]));
  });

  it("le retour, joué sur une base où la migration n'a jamais tourné (sans tables de copie), ne fait rien et ne bloque pas", async () => {
    const avant = await articles([LANCEMENT.slug, PROGRAMME.slug]);
    // Le banc de la CI rejoue toute la chaîne des retours sur une base qui peut ne pas avoir cette migration.
    for (const table of ["publications_textes_avant_thira", "publication_veines_avant_thira"]) {
      if ((await q<{ t: string | null }>("select to_regclass($1)::text as t", [`public.${table}`]))[0].t)
        await db.query(`alter table public.${table} rename to ${table}_cache_essai`);
    }
    await db.query(retour);
    expect(await articles([LANCEMENT.slug, PROGRAMME.slug])).toEqual(avant);
  });
});
