// Le compteur des pages vues du site public (mission Thira, phase 4, 06/12/2026).
//
// Le navigateur envoie l'adresse de la page publique affichée (src/components/mesure-audience.tsx). La route n'en garde
// que le nom court d'une page publique connue (lib/activite.ts, `pageVisitee`) et ajoute une vue au compteur du jour :
// ni adresse IP, ni cookie, ni identifiant de visiteur ou de compte. Toute autre adresse est ignorée.
//
// Sans session : la route est dans la liste des chemins exemptés de session (`src/proxy.ts`). Elle porte la clé de
// service pour appeler la seule fonction `noter_visite`, qui n'écrit qu'un compteur et ne lit rien (exception documentée
// dans lib/supabase/service.ts). Elle répond toujours 204 : un compteur ne fait jamais échouer une page.
import { clientDeService } from "@/lib/supabase/service";
import { pageVisitee } from "@/lib/activite";

export const dynamic = "force-dynamic";

const VIDE = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  // Un autre site ne compte pas à notre place (les navigateurs envoient cet en-tête ; un envoi sans lui reste borné à la
  // liste des pages publiques).
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return VIDE();
  let corps = "";
  try { corps = (await request.text()).slice(0, 200); } catch { return VIDE(); }
  const page = pageVisitee(corps);
  if (!page) return VIDE();
  try {
    await clientDeService()?.rpc("noter_visite", { p_page: page });
  } catch {
    // Compteur indisponible : la page vue est perdue, rien d'autre.
  }
  return VIDE();
}
