import type { SupabaseClient } from "@supabase/supabase-js";
type Decompte = { bail_id: string; document_id: string };
type Terme = { bail_id?: string; statut: string };

/** Le gérant cherche uniquement dans les pièces de ses baux, sous la RLS de la GED. */
export async function lireDocumentsDecompteDepart(supabase: SupabaseClient, orgId: string, baux: readonly string[]) {
  const ids = [...new Set(baux)];
  const documents = new Map<string, string>();
  for (let debut = 0; debut < ids.length; debut += 100) {
    const { data, error } = await supabase.rpc("pdf_decomptes_depart_finalises", {
      p_org: orgId, p_baux: ids.slice(debut, debut + 100), p_locataire: false,
    });
    if (!error) for (const doc of (data ?? []) as Decompte[]) documents.set(doc.bail_id, doc.document_id);
  }
  return documents;
}

/** Ne transmet aucun identifiant de document lorsque la lecture n’est pas autorisée ou a échoué. */
export async function marquerDecomptesDepart<T extends Terme>(supabase: SupabaseClient, orgId: string, termes: T[], locataire = false): Promise<(T & { decompte_document_id?: string })[]> {
  const baux = [...new Set(termes.flatMap(l => l.statut === "au_decompte" && l.bail_id ? [l.bail_id] : []))];
  if (!baux.length) return termes;
  let documents: Map<string, string>;
  if (locataire) {
    const { data, error } = await supabase.rpc("mes_decomptes_depart_locataire", { p_org: orgId, p_baux: baux });
    documents = new Map(error ? [] : ((data ?? []) as Decompte[]).map(d => [d.bail_id, d.document_id]));
  } else {
    documents = await lireDocumentsDecompteDepart(supabase, orgId, baux);
  }
  return termes.map(l => l.statut === "au_decompte" && l.bail_id
    ? { ...l, decompte_document_id: documents.get(l.bail_id) }
    : l);
}
