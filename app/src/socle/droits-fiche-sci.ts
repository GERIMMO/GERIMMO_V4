import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { controlerDroitsSci, type Registre } from "@/domaines/06-sci/droits";
import { ANNEE_2072_C } from "@/lib/fiscal-2072/complete";

// Le pilote PostgreSQL peut livrer le bigint en texte. Seule sa forme
// décimale entière est admise. Le domaine vérifie ensuite les bornes de la fiche.
function capital(valeur: unknown) {
  if (typeof valeur === "number") return valeur;
  return typeof valeur === "string" && /^[1-9]\d{0,8}$/.test(valeur) ? Number(valeur) : NaN;
}

// La page et le PDF vérifient d'abord le rôle et la SCI. Conserver le client de
// l'utilisateur et demander uniquement la dernière version de l'année de la fiche.
export async function lireDroitsFiche(db: SupabaseClient, org: string, sci: string) {
  const champs = "id,organization_id,person_id,annee,version,total_parts,associes";
  const [simple, detail] = await Promise.all([
    db.from("sci_associes_exercices").select(champs)
      .eq("organization_id", org).eq("person_id", sci).eq("annee", ANNEE_2072_C)
      .order("version", { ascending: false }).limit(1).maybeSingle(),
    db.from("sci_droits_exercices").select("id,organization_id,person_id,annee,version,total_parts,associes,demembrements,cessions,justification")
      .eq("organization_id", org).eq("person_id", sci).eq("annee", ANNEE_2072_C)
      .order("version", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (simple.error || detail.error) throw new Error("Lecture des droits indisponible.");
  const lignes: Registre[] = [];
  if (simple.data) lignes.push({ ...simple.data, nature: "simple", total_parts: capital(simple.data.total_parts) });
  if (detail.data) lignes.push({ ...detail.data, nature: "detail", total_parts: capital(detail.data.total_parts) });
  // Un mauvais dossier ne doit jamais rouvrir le formulaire en saisie libre.
  if (lignes.some(r => r.person_id !== sci || r.annee !== ANNEE_2072_C)) {
    throw new Error("Dossier à vérifier.");
  }
  return controlerDroitsSci(org, sci, ANNEE_2072_C, lignes);
}
