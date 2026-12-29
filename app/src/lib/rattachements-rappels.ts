import type { SupabaseClient } from "@supabase/supabase-js";
import { estUuid } from "./identifiants";
import { lireToutesLesPages } from "./lecture-complete";
import { libelleLot } from "./parc";

type RattachementRappel = { type: "bien" | "lot"; id: string };
export type LienRattachementRappel = { href: string; libelle: string };
export type CibleRappel = RattachementRappel & LienRattachementRappel;
type Bien = { id: string; nom: string };
type Lot = { id: string; nom: string; bien_id: string };

export function lireChoixRattachement(valeur: string): RattachementRappel | null {
  const [type, id, ...reste] = valeur.split(":");
  return (type === "bien" || type === "lot") && estUuid(id) && reste.length === 0 ? { type, id: id.toLowerCase() } : null;
}

export function valeurRattachement(cible: RattachementRappel): string {
  return `${cible.type}:${cible.id}`;
}

export function libelleRattachement(cible: CibleRappel): string {
  return `${cible.type === "bien" ? "Bien" : "Lot"} — ${cible.libelle}`;
}

export function rattachementDeRappel(details: Record<string, unknown> | null): RattachementRappel | null {
  const rattachement = details?.rattachement_rappel;
  if (!rattachement || typeof rattachement !== "object" || !("type" in rattachement) || !("id" in rattachement)) return null;
  const { type, id } = rattachement;
  return (type === "bien" || type === "lot") && estUuid(id) ? { type, id: id.toLowerCase() } : null;
}

function biensAccessibles(supabase: SupabaseClient, orgId: string, options?: { count: "exact" }) {
  return supabase.from("biens").select("id, nom", options)
    .eq("organization_id", orgId).is("archived_at", null);
}

function lotsAccessibles(supabase: SupabaseClient, orgId: string, options?: { count: "exact" }) {
  return supabase.from("lots").select("id, nom, bien_id", options)
    .eq("organization_id", orgId).neq("etat", "archive");
}

/** Un UUID proposé par le navigateur ne vaut que s'il désigne une cible accessible dans cet espace. */
export async function verifierRattachementRappel(supabase: SupabaseClient, orgId: string, choix: RattachementRappel) {
  let bienId = choix.id;
  if (choix.type === "lot") {
    const { data, error } = await lotsAccessibles(supabase, orgId).eq("id", choix.id).maybeSingle();
    if (error || !data) return { accessible: false, erreur: Boolean(error) };
    bienId = data.bien_id;
  }
  const { data, error } = await biensAccessibles(supabase, orgId).eq("id", bienId).maybeSingle();
  return { accessible: Boolean(data) && !error, erreur: Boolean(error) };
}

/** Noms et URL lus dans le parc courant, jamais dans le JSON d'une alerte. */
export async function chargerCiblesRappels(supabase: SupabaseClient, orgId: string, base: string): Promise<CibleRappel[] | null> {
  const [biens, lots] = await Promise.all([
    lireToutesLesPages<Bien>((debut, fin) => biensAccessibles(supabase, orgId, { count: "exact" }).order("id").range(debut, fin), (b) => b.id),
    lireToutesLesPages<Lot>((debut, fin) => lotsAccessibles(supabase, orgId, { count: "exact" }).order("id").range(debut, fin), (l) => l.id),
  ]);
  if (!biens.lignes || !lots.lignes) return null;
  const biensParId = new Map(biens.lignes.map((b) => [b.id, b]));
  const cibles: CibleRappel[] = biens.lignes.map((b) => ({
    type: "bien", id: b.id, href: `${base}/parc/${b.id}`, libelle: b.nom,
  }));
  for (const lot of lots.lignes) {
    const bien = biensParId.get(lot.bien_id);
    if (bien) cibles.push({
      type: "lot", id: lot.id, href: `${base}/parc/${bien.id}/lots/${lot.id}`, libelle: libelleLot(lot.nom, bien.nom),
    });
  }
  return cibles.sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
}

export function lierRattachementRappel(
  details: Record<string, unknown> | null,
  cibles: ReadonlyMap<string, CibleRappel>,
): LienRattachementRappel | undefined {
  const choix = rattachementDeRappel(details);
  const cible = choix && cibles.get(valeurRattachement(choix));
  if (cible) return { href: cible.href, libelle: libelleRattachement(cible) };
}
