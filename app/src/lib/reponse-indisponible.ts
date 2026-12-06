import { NextResponse } from "next/server";
import { isAuthRetryableFetchError, AuthUnknownError } from "@supabase/supabase-js";
import { MARQUE } from "./marque";

// Audit des écrans du 05/12/2026, T-01 (n° 10 des points à décider, accord du dirigeant le 05/12 : « Ok pour le plan »).
// Pendant une panne, chaque rôle était renvoyé à la connexion comme si sa session avait expiré : la personne retapait
// son mot de passe, puis lisait enfin « le service ne répond pas ». Une panne se dit désormais comme une panne, sur une
// page qui ne dépend ni de la base ni du service de connexion : rien à charger, rien à lire.

/**
 * Vrai quand le service de connexion n'a pas répondu (réseau coupé, erreur 5xx, réponse illisible), faux quand il a
 * répondu « pas de session » ou « session refusée ». Seul le second cas renvoie à la connexion.
 */
export function serviceDeConnexionMuet(erreur: unknown): boolean {
  return isAuthRetryableFetchError(erreur) || erreur instanceof AuthUnknownError;
}

const PAGE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${MARQUE.nom} est momentanément indisponible</title>
<style>
:root{color-scheme:light dark;--fond:#f7f6f3;--carte:#fff;--texte:#1c1b19;--doux:#55524c;--bord:#e2dfd8;--action:#1f4d3a;--sur-action:#fff}
@media (prefers-color-scheme:dark){:root{--fond:#161614;--carte:#1f1f1c;--texte:#f2f0ea;--doux:#c3bfb6;--bord:#3a3934;--action:#8fc7a9;--sur-action:#0f1f17}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:var(--fond);color:var(--texte);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:30rem;width:100%;background:var(--carte);border:1px solid var(--bord);border-radius:12px;padding:28px 24px}
.marque{margin:0 0 16px;font-weight:600;letter-spacing:.01em;color:var(--doux)}
h1{margin:0 0 12px;font-size:1.35rem;line-height:1.3}
p{margin:0 0 12px}
a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin-top:8px;padding:10px 20px;border-radius:8px;background:var(--action);color:var(--sur-action);font-weight:600;text-decoration:none}
a:focus-visible{outline:3px solid var(--texte);outline-offset:3px}
</style>
</head>
<body>
<main>
<p class="marque">${MARQUE.nom}</p>
<h1>${MARQUE.nom} est momentanément indisponible</h1>
<p>Le service ne répond pas pour l’instant. Votre session n’a pas été fermée et vos données sont conservées.</p>
<p>Réessayez dans un instant.</p>
<a href="">Réessayer</a>
</main>
</body>
</html>
`;

/**
 * Page « momentanément indisponible » (503). Les cookies déjà posés sur `response` (session renouvelée) sont repris :
 * une panne ne doit pas faire perdre une session valide. Le lien « Réessayer » recharge l'adresse courante (href vide) :
 * aucune donnée de la requête n'est recopiée dans la page.
 */
export function reponseIndisponible(response: NextResponse, retryAfter: number): NextResponse {
  const indisponible = new NextResponse(PAGE, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Retry-After": String(retryAfter),
    },
  });
  response.cookies.getAll().forEach((c) => indisponible.cookies.set(c));
  return indisponible;
}
