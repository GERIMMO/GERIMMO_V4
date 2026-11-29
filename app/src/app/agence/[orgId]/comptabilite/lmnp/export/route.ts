// LMNP AU RÉEL — export CSV pour le comptable (29/11/2026). Propriétaire direct seul ; mêmes chiffres que l'écran.
import { lireAnneeExercice } from "@/lib/annee-exercice";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis } from "@/lib/ged";
import { calculerLmnp } from "@/lib/lmnp/calcul";
import { csvLmnp } from "@/lib/lmnp/export";
import { lireDetenteurs } from "@/lib/lmnp/lecture";

const entetes = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(req: Request, ctx: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await ctx.params;
  const { supabase, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || traverseeLectureSeule) return new Response("Accès refusé.", { status: 403, headers: entetes });
  const params = new URL(req.url).searchParams;
  const anneeCourante = Number(aujourdhuiParis().slice(0, 4));
  const demandee = lireAnneeExercice(params.get("annee"));
  const annee = demandee !== null && demandee >= 2000 && demandee <= anneeCourante ? demandee : anneeCourante;
  const convention = params.get("jours") === "360" ? "annee_360" : "jours_exacts";
  const detenteurs = await lireDetenteurs(supabase, orgId);
  const personne = detenteurs?.find(d => d.id === params.get("personne")) ?? null;
  if (!personne) return new Response("Propriétaire introuvable.", { status: 404, headers: entetes });
  const calcul = await calculerLmnp(supabase, orgId, personne, annee, convention);
  if (calcul.etat === "societe") return new Response("Une société ne relève pas du LMNP : aucun export.", { status: 409, headers: entetes });
  if (calcul.etat !== "ok") return new Response(`${calcul.message} Aucun export n'est disponible.`, { status: 503, headers: entetes });
  return new Response(csvLmnp(calcul, { personne: personne.nom, annee, convention }), {
    headers: { ...entetes, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="lmnp-${annee}.csv"` },
  });
}
