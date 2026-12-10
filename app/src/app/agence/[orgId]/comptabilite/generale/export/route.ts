import { calculerBalance, csvBalanceComptable, decrireFec, fabriquerFec } from "@/lib/comptabilite-generale";
import { verifierAccesEspace } from "@/lib/espace";
import { estUuid } from "@/lib/identifiants";
import { csvDossierExercice } from "@/lib/etats-comptables";
import { lireExerciceComptable, lireRetraitements } from "@/lib/lecture-comptabilite-generale";

const entetes = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const refus = (message: string, status: number) => new Response(message, {
  status, headers: { ...entetes, "Content-Type": "text/plain; charset=utf-8" },
});

export async function GET(req: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const query = new URL(req.url).searchParams;
  const id = query.get("exercice");
  const format = query.get("format");
  const formatFec = format === "fec" || format === "fec-description";
  if (!estUuid(orgId) || !estUuid(id) || (!formatFec && format !== "balance" && format !== "dossier")) return refus("Export invalide.", 400);
  const { supabase, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (traverseeLectureSeule || (role !== "proprietaire_direct" && role !== "admin_agence")) return refus("Accès refusé.", 403);
  const lecture = await lireExerciceComptable(supabase, orgId, id);
  if (!lecture) return refus("Exercice introuvable.", 404);
  if ("erreur" in lecture) return refus(lecture.erreur!, 503);
  const { exercice, ecritures } = lecture;
  if (formatFec) {
    if (!exercice.clos_le) return refus("Clôturez l’exercice avant d’exporter le fichier des écritures.", 409);
    try {
      const fichier = format === "fec" ? fabriquerFec(exercice, ecritures) : decrireFec(exercice);
      return new Response(fichier.contenu, {
        headers: { ...entetes, "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="${fichier.nom}"` },
      });
    } catch { return refus("Le fichier des écritures n’a pas pu être produit. Vérifiez le journal et l’ordre de validation.", 409); }
  }
  const balance = calculerBalance(ecritures);
  const dossier = format === "dossier" ? await lireRetraitements(supabase, orgId, exercice) : null;
  if (dossier?.erreur) return refus("Les retraitements fiscaux n’ont pas pu être lus.", 503);
  return new Response(dossier ? csvDossierExercice(balance, dossier.valeur, exercice.regime) : csvBalanceComptable(balance), {
    headers: { ...entetes, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${format}-${exercice.fin}.csv"` },
  });
}
