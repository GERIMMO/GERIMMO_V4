import { test } from "node:test";
import assert from "node:assert/strict";
import { verifierEnvironnement } from "./verifier-environnement.mjs";

test("la production Vercel et les bancs locaux restent constructibles", () => {
  for (const env of [{}, { NODE_ENV: "production" }, { CI: "true" }]) {
    assert.doesNotThrow(() => verifierEnvironnement(env));
  }
  for (const origine of ["https://www.gerimmo.app", "https://www.thirahome.fr"]) {
    assert.doesNotThrow(() => verifierEnvironnement({ ...production, NEXT_PUBLIC_SITE_URL: origine }));
    assert.throws(() => verifierEnvironnement({ ...production, NEXT_PUBLIC_SITE_URL: origine, GERIMMO_PAIEMENTS_DESACTIVES: "1" }), /Construction suspendue/);
  }
});

const production = {
  VERCEL: "1", VERCEL_ENV: "production", GERIMMO_MODE: "commercial", COURRIELS_CHIFFREMENT_CLE: "a".repeat(64),
};

test("la production refuse les autres adresses et les variantes des origines admises", () => {
  for (const origine of [
    "https://www.thirahome.fr.evil.test", "http://www.thirahome.fr", "https://www.thirahome.fr/",
    "https://thirahome.fr", "https://www.thirahome.com", "https://gerimmo-v4-gerimmo.vercel.app",
    "https://www.thirahome.fr:443", "https://www.thirahome.fr?x=1", " https://www.thirahome.fr", "",
  ]) {
    assert.throws(() => verifierEnvironnement({ ...production, NEXT_PUBLIC_SITE_URL: origine }), /Construction suspendue/);
  }
});

test("une prévisualisation est refusée même si son URL de site indique la production", () => {
  for (const env of [
    { VERCEL_ENV: "preview" },
    { VERCEL: "1", VERCEL_ENV: "preview", NEXT_PUBLIC_SITE_URL: "https://www.gerimmo.app" },
    { VERCEL: "1", VERCEL_ENV: "preview", NEXT_PUBLIC_VERCEL_ENV: "production" },
    { VERCEL: "1", VERCEL_ENV: "" },
    { VERCEL: "1" },
    { VERCEL: "1", VERCEL_ENV: "development" },
  ]) {
    assert.throws(() => verifierEnvironnement(env), /Construction suspendue/);
  }
});

const preproduction = {
  VERCEL:"1", VERCEL_ENV:"preview", VERCEL_TARGET_ENV:"preproduction", GERIMMO_PREPRODUCTION_VALIDEE:"1",
  NEXT_PUBLIC_SUPABASE_URL:"https://hlkbvmfybxwqathchsdz.supabase.co", VERCEL_URL:"gerimmo-v4-verification-gerimmo.vercel.app",
  NEXT_PUBLIC_SITE_URL:"https://gerimmo-v4-verification-gerimmo.vercel.app",
};
test("seul l'environnement dédié, sans service externe, est autorisé",()=>{
  assert.doesNotThrow(()=>verifierEnvironnement(preproduction));
  for(const modification of [
    {NEXT_PUBLIC_SUPABASE_URL:"https://rddlxunppddzpsaatdaz.supabase.co"},
    {NEXT_PUBLIC_SITE_URL:"https://www.gerimmo.app"}, {VERCEL_TARGET_ENV:"preview"},
    {VERCEL_ENV:"production"}, {VERCEL_URL:"gerimmo-v4.vercel.app"},
    {STRIPE_SECRET_KEY:"valeur-de-test-unitaire"}, {RESEND_API_KEY:"valeur-de-test-unitaire"},
    {ZOHO_SIGN_REFRESH_TOKEN:"valeur-de-test-unitaire"}, {META_FACEBOOK_PAGE_ACCESS_TOKEN:"valeur-de-test-unitaire"},
    {OPENAI_API_KEY:"valeur-de-test-unitaire"}, {CRON_SECRET:"valeur-de-test-unitaire"},
    {SUPABASE_SERVICE_ROLE_KEY:"valeur-de-test-unitaire"}, {GERIMMO_CODEX_ENABLED:"true"},
  ]) assert.throws(()=>verifierEnvironnement({...preproduction,...modification}),/Construction suspendue/);
});
test("une mauvaise configuration ne révèle jamais les valeurs privées",()=>{
  try { verifierEnvironnement({...preproduction,RESEND_API_KEY:"ne-jamais-afficher"});assert.fail("doit refuser"); }
  catch(e) { assert.match(e.message,/Construction suspendue/);assert.doesNotMatch(e.message,/ne-jamais-afficher/); }
});

test("le premier déploiement dérive son origine sans dépendre du domaine de production", () => {
  const env = { ...preproduction, NEXT_PUBLIC_SITE_URL: undefined, VERCEL_PROJECT_PRODUCTION_URL: "www.gerimmo.app" };
  assert.equal(verifierEnvironnement(env), `https://${env.VERCEL_URL}`);
  for (const hote of ["", "www.gerimmo.app", "gerimmo-v4-x.vercel.app.evil.test", "gerimmo-v4-x.vercel.app/path"]) {
    assert.throws(() => verifierEnvironnement({ ...env, VERCEL_URL: hote }), /Construction suspendue/);
  }
});

test("la production sans configuration commerciale explicite est refusée",()=>{assert.throws(()=>verifierEnvironnement({VERCEL:"1",VERCEL_ENV:"production"}),/Construction suspendue/);});

test("chaque branche du dépôt exige le projet de test et refuse les accès réels", () => {
  const branche = {
    ...preproduction, VERCEL_TARGET_ENV: "preview", VERCEL_GIT_COMMIT_REF: "socle",
    VERCEL_GIT_REPO_OWNER: "GERIMMO", VERCEL_GIT_REPO_SLUG: "GERIMMO_V4",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fictive",
    GERIMMO_PREVIEW_PROJECT_REF: "a".repeat(20),
    NEXT_PUBLIC_SUPABASE_URL: "https://aaaaaaaaaaaaaaaaaaaa.supabase.co",
  };
  assert.doesNotThrow(() => verifierEnvironnement(branche));
  for (const modification of [
    { GERIMMO_PREVIEW_PROJECT_REF: "rddlxunppddzpsaatdaz", NEXT_PUBLIC_SUPABASE_URL: "https://rddlxunppddzpsaatdaz.supabase.co" },
    { GERIMMO_PREVIEW_PROJECT_REF: "" }, { META_GRAPH_API_VERSION: "test" },
    { VERCEL_GIT_COMMIT_REF: "main" }, { VERCEL_GIT_REPO_OWNER: "fork" },
    { NEXT_PUBLIC_SUPABASE_URL: "https://autre.supabase.co" }, { SUPABASE_DB_URL: "interdit" },
    { GERIMMO_PREPRODUCTION_VALIDEE: "" }, { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" },
  ]) assert.throws(() => verifierEnvironnement({ ...branche, ...modification }), /Construction suspendue/);
});

test("recette est limitée aux branches socle et à Tira Tests", () => {
  const env = {
    ...preproduction, VERCEL_TARGET_ENV: "recette", VERCEL_GIT_COMMIT_REF: "socle",
    VERCEL_GIT_REPO_OWNER: "GERIMMO", VERCEL_GIT_REPO_SLUG: "GERIMMO_V4",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fictive",
    GERIMMO_PREVIEW_PROJECT_REF: "tzvlzfmmsaxyeekoslqm",
    NEXT_PUBLIC_SUPABASE_URL: "https://tzvlzfmmsaxyeekoslqm.supabase.co",
  };
  assert.doesNotThrow(() => verifierEnvironnement(env));
  assert.doesNotThrow(() => verifierEnvironnement({ ...env, VERCEL_GIT_COMMIT_REF: "socle-01-bail" }));
  for (const modification of [
    { VERCEL_GIT_COMMIT_REF: "main" }, { VERCEL_GIT_COMMIT_REF: "autre" },
    { GERIMMO_PREVIEW_PROJECT_REF: "a".repeat(20), NEXT_PUBLIC_SUPABASE_URL: "https://aaaaaaaaaaaaaaaaaaaa.supabase.co" },
    { SUPABASE_SERVICE_ROLE_KEY: "interdit" }, { VERCEL_ENV: "production" },
  ]) assert.throws(() => verifierEnvironnement({ ...env, ...modification }), /Construction suspendue/);
});
