import "server-only";
import { verifierAccesEspace } from "@/lib/espace";
import { clientDeService } from "@/lib/supabase/service";
import type { SignatureLisible } from "./presentation-signatures";

/** Lecture d'affichage uniquement. Aucun appel au prestataire ni geste de signature.
 * La supervision ne reçoit que l'état et les références GED déjà consultables.
 * Les signataires, téléphones, secrets et URL de signature ne sont jamais sélectionnés.
 *
 * Pour une liste de documents, `signesDeposes` donne aussi ceux qui sont le PDF signé déposé d'un bail
 * (`baux.document_signe`) : un bail signé hors signature électronique n'a pas de circuit, mais c'est le même fait que
 * la fiche du bail annonce (audit visuel du 15/12/2026 : « Bail signé déposé — le bail est actif » d'un côté,
 * « À vérifier » dans les documents de l'autre).
 */
export async function lirePresentationSignatures(orgId: string, filtre: { baux: string[] } | { documents: string[] }) {
  const vide = (erreur: boolean) => ({ circuits: [] as SignatureLisible[], signesDeposes: [] as string[], erreur });
  const ids = [...new Set("baux" in filtre ? filtre.baux : filtre.documents)];
  if (!ids.length) return vide(false);
  if (ids.length > 1000 || ids.some(id => !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))) return vide(true);
  const acces = await verifierAccesEspace(orgId);
  let db = acces.supabase;
  if (acces.traverseeLectureSeule) {
    // Le contrôle de session/MFA et la trace de traversée précèdent cette lecture bornée.
    const droit = await db.rpc("is_super_admin");
    if (droit.error || droit.data !== true) return vide(true);
    const service = clientDeService();
    if (!service) return vide(true);
    db = service;
  }
  let q = db.from("bail_signature_circuits")
    .select("bail_id,modele,etat,document_id,document_signe,created_at")
    .eq("organization_id", orgId);
  q = "baux" in filtre ? q.eq("modele", "bail").in("bail_id", ids)
    : q.or(`document_id.in.(${ids.join(",")}),document_signe.in.(${ids.join(",")})`);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(1000);
  // Le plafond PostgREST peut tronquer la réponse à 1 000 lignes même si
  // une limite supérieure est demandée. À cette borne, l'état reste inconnu.
  const incomplet = Boolean(error) || (data?.length ?? 0) >= 1000;
  if (incomplet) return vide(true);
  if ("baux" in filtre) return { circuits: (data ?? []) as SignatureLisible[], signesDeposes: [] as string[], erreur: false };
  const deposes = await db.from("baux").select("document_signe").eq("organization_id", orgId).in("document_signe", ids).limit(1000);
  // Même borne que pour les circuits : une réponse tronquée laisse l'état inconnu.
  if (deposes.error || (deposes.data?.length ?? 0) >= 1000) return vide(true);
  const signesDeposes = [...new Set(((deposes.data ?? []) as { document_signe: string | null }[])
    .map(b => b.document_signe).filter((id): id is string => Boolean(id)))];
  return { circuits: (data ?? []) as SignatureLisible[], signesDeposes, erreur: false };
}
