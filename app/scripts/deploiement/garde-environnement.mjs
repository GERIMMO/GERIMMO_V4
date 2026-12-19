import { estOrigineProductionAdmise } from "../origines-production.mjs";

// Même contrôle à la construction et au démarrage du serveur. Aucun secret
// n'est affiché. La préproduction initiale n'utilise aucun service externe.
export function verifierEnvironnement(env = process.env) {
  const isole = env.GERIMMO_PREPRODUCTION_VALIDEE === "1";
  const cible = env.VERCEL_ENV;
  const suspendre = (motif) => { throw new Error(`Construction suspendue : ${motif}`); };
  if (cible === "production") {
    if (isole) suspendre("le réglage de préproduction ne doit pas être posé en production.");
    if (env.GERIMMO_MODE !== 'commercial' || env.VERCEL !== '1' || !estOrigineProductionAdmise(env.NEXT_PUBLIC_SITE_URL)
      || env.GERIMMO_PILOTE_LIMITE === 'true' || env.GERIMMO_PAIEMENTS_DESACTIVES === '1') suspendre('configuration commerciale incohérente : publication refusée avant remplacement du site.');
    if (!/^[a-f0-9]{64}$/i.test(env.COURRIELS_CHIFFREMENT_CLE ?? '')) suspendre('clé de conservation des courriels requise.');
    return;
  }
  if (!isole) {
    if (cible === "preview" || (env.VERCEL === "1" && cible !== "production")) {
      suspendre("les prévisualisations Gerimmo doivent disposer de services isolés avant leur réouverture. La production et le banc local restent disponibles.");
    }
    return;
  }
  // Un aperçu de branche exige les mêmes contrôles que la préproduction dédiée.
  const recette = env.VERCEL_TARGET_ENV === "recette"
    && env.VERCEL_GIT_COMMIT_REF?.startsWith("socle")
    && env.GERIMMO_PREVIEW_PROJECT_REF === "tzvlzfmmsaxyeekoslqm";
  const branche = (recette || env.VERCEL_TARGET_ENV === "preview") && env.VERCEL === "1"
    && env.VERCEL_GIT_REPO_SLUG?.toLowerCase() === "gerimmo_v4"
    && env.VERCEL_GIT_REPO_OWNER?.toLowerCase() === "gerimmo"
    && env.VERCEL_GIT_COMMIT_REF && env.VERCEL_GIT_COMMIT_REF !== "main"
    && env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_");
  if (cible !== "preview" || (!branche && env.VERCEL_TARGET_ENV !== "preproduction")) {
    suspendre("la préproduction doit utiliser son environnement Vercel dédié.");
  }
  // La référence de recette est validée séparément de l'URL publique.
  // La production et l'ancienne branche supprimée sont toujours refusées.
  const ref = branche ? env.GERIMMO_PREVIEW_PROJECT_REF : "hlkbvmfybxwqathchsdz";
  if (!/^[a-z]{20}$/.test(ref ?? "") || ref === "rddlxunppddzpsaatdaz"
    || (branche && ref === "hlkbvmfybxwqathchsdz")
    || env.NEXT_PUBLIC_SUPABASE_URL !== `https://${ref}.supabase.co`) {
    suspendre("la base Supabase n'est pas la base isolée autorisée.");
  }
  const hote = env.VERCEL_URL ?? "";
  // Vercel attribue l'hôte lors du déploiement, après l'enregistrement des
  // variables. Une URL explicitement différente reste une erreur ; l'absence
  // permet à next.config de publier l'origine vérifiée dans le bundle.
  const adresse = `https://${hote}`;
  if (!/^gerimmo-v4-[a-z0-9-]+\.vercel\.app$/.test(hote) || (env.NEXT_PUBLIC_SITE_URL && env.NEXT_PUBLIC_SITE_URL !== adresse)) {
    suspendre("l'adresse du site doit être celle de ce déploiement de préproduction.");
  }
  const interdites = Object.entries(env).filter(([nom, valeur]) => valeur && (
    /^(STRIPE_|ZOHO_|YOUTRUST_|AR24_|RESEND_|META_|OPENAI_|OPEN_AI_)/.test(nom)
    || ["GITHUB_AGENT_TOKEN", "VERCEL_TOKEN", "CRON_SECRET", "SUPABASE_DB_URL", "SUPABASE_SERVICE_ROLE_KEY"].includes(nom)
    || (["GERIMMO_CODEX_ENABLED", "GERIMMO_RELAIS_EMAILS"].includes(nom) && !["0", "false"].includes(valeur))
  ));
  if (interdites.length) suspendre("des accès ou automatismes externes sont encore configurés dans l'environnement isolé.");
  return adresse;
}
