import { verifierAccesEspace } from "@/lib/espace";
import { csvFonds } from "@/lib/fonds-mandants";
import { aujourdhuiParis } from "@/lib/ged";
import { estUuid } from "@/lib/identifiants";
import { lireMandatsFonds, lireMouvementsFonds } from "@/lib/lecture-fonds-mandants";
import { MOIS_BANCAIRE, moisSuivant } from "@/lib/rapprochement-bancaire";

const entetes = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const refus = (message: string, status: number) => new Response(message, { status, headers: entetes });

export async function GET(req: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const query = new URL(req.url).searchParams;
  const compte = query.get("compte");
  const mois = `${query.get("mois")}-01`;
  if (!estUuid(orgId) || !estUuid(compte) || !MOIS_BANCAIRE.test(mois) || mois > aujourdhuiParis()) return refus("Export invalide.", 400);
  const { supabase, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (estProprietaire || traverseeLectureSeule || role !== "admin_agence") return refus("Accès refusé.", 403);
  const { data, error } = await supabase.from("comptes_fonds_mandants").select("debut_suivi")
    .eq("organization_id", orgId).eq("id", compte).maybeSingle();
  if (error) return refus("Le compte n’a pas pu être lu.", 503);
  if (!data || mois < data.debut_suivi) return refus("Compte ou mois introuvable.", 404);
  const [mouvements, mandats] = await Promise.all([lireMouvementsFonds(supabase, orgId, compte, moisSuivant(mois)), lireMandatsFonds(supabase, orgId)]);
  if (!mouvements.lignes || !mandats.lignes) return refus("Le journal n’a pas pu être lu intégralement.", 503);
  return new Response(csvFonds(mouvements.lignes, mandats.lignes, mois), {
    headers: { ...entetes, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="fonds-mandants-${mois.slice(0, 7)}.csv"` },
  });
}
