import "server-only";
import { Pool } from "pg";
import { demarrerHorlogeLocale } from "./echeances";

// Les pièces et les comptes de R4 sont fictifs. Ne jamais utiliser un accès
// privilégié dans une prévisualisation, même si on y recopie la configuration.
export function adresseDuBanc(env: NodeJS.ProcessEnv = process.env) {
  if (env.VERCEL || env.VERCEL_ENV || env.VERCEL_TARGET_ENV || env.GERIMMO_MODE === "commercial"
    || env.GERIMMO_PARCOURS_LOCAL !== "1" || env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321"
    || !/^http:\/\/(?:127\.0\.0\.1|localhost):\d{2,5}$/.test(env.NEXT_PUBLIC_SITE_URL ?? "")) return null;
  const url = env.SOCLE_TEST_DB ?? "";
  if (env.SUPALOCAL_DB !== url) return null;
  return /^postgresql:\/\/postgres@127\.0\.0\.1:\d{2,5}\/gerimmo_ci_socle$/.test(url) ? url : null;
}

let local: Pool | undefined;
export function baseDuBanc() {
  const connectionString = adresseDuBanc();
  if (!connectionString) throw new Error("Parcours indisponible.");
  if (!local) {
    local = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 3000 });
    demarrerHorlogeLocale(local);
  }
  return local;
}
