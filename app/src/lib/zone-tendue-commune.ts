import type { SupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { nomCommuneNormalise, type CommuneReseau } from "@/lib/reseau";
import { chargerCsvZonage, lireZonageCommunesCsv } from "@/lib/sources-territoire";

export function retrouverCommuneDuBien(communes: CommuneReseau[], codePostal: string, ville: string, selection?: string | null) {
  const nom = nomCommuneNormalise(ville);
  const correspondances = communes.filter(c => c.codes_postaux.includes(codePostal) && nomCommuneNormalise(c.nom) === nom);
  return correspondances.find(c => c.code === selection) ?? (correspondances.length === 1 ? correspondances[0] : null);
}

/** Service Public F32360 : le premier tableau de l’annexe du décret 2013-392
 * détermine ce zonage locatif. La catégorie touristique est fiscale. */
export function zoneTendueLocative(code: string, referentiel: ReturnType<typeof lireZonageCommunesCsv>): boolean | null {
  const classement = referentiel.get(code);
  return classement ? classement.zone === "1. Zone tendue" : null;
}

function chargerZonageLocatif() {
  // Le CSV ministériel dépasse 2 Mo. Le cache conserve la liste des codes
  // reconnus et la liste du premier tableau, sans y enregistrer les pannes.
  return unstable_cache(async () => {
    const referentiel = lireZonageCommunesCsv(await chargerCsvZonage());
    const communes = Array.from(referentiel.keys());
    return { communes, zoneTendue: communes.filter(code => zoneTendueLocative(code, referentiel)) };
  }, ["zonage-locatif-communes"], { revalidate: 86400 })();
}

export async function deduireZoneTendueBien(supabase: SupabaseClient, codePostal: string, ville: string, selection?: string | null) {
  const { data, error } = await supabase.from("reseau_communes").select("code,nom,codes_postaux,departement").contains("codes_postaux", [codePostal]);
  const commune = !error && data && retrouverCommuneDuBien(data, codePostal, ville, selection);
  if (!commune) return null;
  try {
    const referentiel = await chargerZonageLocatif();
    return referentiel.communes.includes(commune.code) ? referentiel.zoneTendue.includes(commune.code) : null;
  } catch {
    return null;
  }
}
