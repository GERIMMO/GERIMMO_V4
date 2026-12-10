import { rendrePdf } from "@/lib/documents/rendu";
import { verifierAccesEspace } from "@/lib/espace";
import { ANNEE_2072_C, lire2072C } from "@/lib/fiscal-2072/complete";
import { document2072C } from "@/lib/fiscal-2072/document-complet";
import { lireSociete2072C } from "@/lib/fiscal-2072/lecture-complete";
import { estUuid } from "@/lib/identifiants";

const prive = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const refus = (message: string, status: number) => new Response(message, { status, headers: prive });

export async function POST(requete: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const { supabase, estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule
    || requete.headers.get("origin") !== new URL(requete.url).origin) return refus("Accès refusé.", 403);
  let formulaire: FormData;
  try { formulaire = await requete.formData(); } catch { return refus("Impossible de lire la saisie.", 400); }
  const entite = formulaire.get("entite");
  if (!estUuid(entite)) return refus("Choisissez la société.", 400);
  const societe = await lireSociete2072C(supabase, orgId, entite);
  if (!societe) return refus("Impossible de vérifier une SCI à l’IR pour cet exercice.", 404);
  const lecture = lire2072C(formulaire);
  if ("erreur" in lecture) return refus(lecture.erreur, 400);
  try {
    const pdf = await rendrePdf(document2072C(societe.nom, lecture.saisie));
    return new Response(new Uint8Array(pdf), { headers: { ...prive, "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="fiche-sci-2072c-revenus-${ANNEE_2072_C}.pdf"` } });
  } catch { return refus("Impossible de créer la fiche PDF. Réessayez depuis la page de calcul.", 503); }
}
