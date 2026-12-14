// FICHE 2044 PRÉREMPLIE (PDF) — 29/11/2026. Les mêmes lectures et le même calcul que l'écran « Préparer ma déclaration »
// (lib/fiscal-2044/donnees), refaits bien par bien ; la route refuse tout ce que l'écran n'affiche pas comme complet.
import { rendrePdf } from "@/lib/documents/rendu";
import { verifierAccesEspace } from "@/lib/espace";
import { estUuid } from "@/lib/identifiants";
import { lireAnneeExercice } from "@/lib/annee-exercice";
import { aujourdhuiParis } from "@/lib/ged";
import { preparerFiche2044 } from "@/lib/fiscal-2044/preparer";
import { documentFiche2044 } from "@/lib/fiscal-2044/document";

const entetes = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const refus = (message: string, status: number) => new Response(message, { status, headers: { ...entetes, "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(req: Request, ctx: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await ctx.params;
  const { supabase, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || traverseeLectureSeule) return refus("Accès refusé.", 403);
  const params = new URL(req.url).searchParams;
  const annee = lireAnneeExercice(params.get("annee"));
  const courante = Number(aujourdhuiParis().slice(0, 4));
  if (annee === null || annee > courante) return refus("Année invalide.", 400);
  const entite = params.get("entite") || undefined;
  if (entite && !estUuid(entite)) return refus("Propriétaire invalide.", 400);
  // « foyer=oui » : le propriétaire a confirmé que les détenteurs de l'espace forment un seul foyer fiscal (une seule 2044).
  const foyer = !entite && params.get("foyer") === "oui";

  const resultat = await preparerFiche2044(supabase, orgId, annee, entite, foyer);
  if ("erreur" in resultat) return refus(resultat.erreur, resultat.status);
  const { fiche, millesime, proprietaires, recap } = resultat;
  try {
    const pdf = await rendrePdf(documentFiche2044(fiche, { millesime, proprietaires, recap, jour: aujourdhuiParis() }));
    return new Response(new Uint8Array(pdf), { headers: { ...entetes, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="fiche-2044-revenus-${annee}.pdf"` } });
  } catch {
    return refus("Le PDF n’a pas pu être préparé. Réessayez dans un instant.", 503);
  }
}
