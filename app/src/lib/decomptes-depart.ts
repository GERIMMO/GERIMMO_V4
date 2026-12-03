import type { SupabaseClient } from "@supabase/supabase-js";
import { lireToutEnReponse } from "./lecture-complete";

type Decompte = { bail_id: string; document_id: string };
type Terme = { bail_id?: string; statut: string };
type Lien = { id: string; entite_id: string; document_id: string };
type Document = { id: string; created_at: string; titre: string | null };

/** Le gérant cherche uniquement dans les pièces de ses baux, sous la RLS de la GED. */
export async function lireDocumentsDecompteDepart(supabase: SupabaseClient, orgId: string, baux: readonly string[]) {
  const ids = [...new Set(baux)];
  const trouves = new Map<string, Document>();
  // Les identifiants sont dans le filtre GET de PostgREST : rester loin de sa limite d’URL.
  for (let debut = 0; debut < ids.length; debut += 100) {
    const { data: liens } = await lireToutEnReponse<Lien>((de, a) => supabase.from("document_liens")
      .select("id, entite_id, document_id", { count: "exact" })
      .eq("organization_id", orgId).eq("entite", "bail").in("entite_id", ids.slice(debut, debut + 100))
      .order("id").range(de, a), l => l.id);
    const docIds = [...new Set((liens ?? []).map(l => l.document_id))];
    const documents = new Map<string, Document>();
    for (let i = 0; i < docIds.length; i += 100) {
      const { data, error } = await supabase.from("documents").select("id,titre,created_at")
        .eq("organization_id", orgId).eq("type", "courrier").eq("mime_type", "application/pdf")
        .is("purged_at", null).not("storage_path", "is", null).in("id", docIds.slice(i, i + 100));
      if (!error) for (const doc of (data ?? []) as Document[]) {
        if (doc.titre?.startsWith("Décompte de restitution — ")) documents.set(doc.id, doc);
      }
    }
    for (const l of liens ?? []) {
      const doc = documents.get(l.document_id);
      const precedant = trouves.get(l.entite_id);
      if (doc && (!precedant || doc.created_at > precedant.created_at || (doc.created_at === precedant.created_at && doc.id > precedant.id))) {
        trouves.set(l.entite_id, doc);
      }
    }
  }
  return new Map([...trouves].map(([bailId, doc]) => [bailId, doc.id]));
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
