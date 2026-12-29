"use server";

import { verifierGerant } from "@/lib/ged-acces";
import { aujourdhuiParis } from "@/lib/ged";
import { estUuid } from "@/lib/identifiants";
import { codePostalDuLogement } from "@/lib/indice-revision";
import { SOURCE_PARUTIONS_IRL, dateContratValide, indicePubliePourLeBail, lireParutionsIrl, serieIrlDuBail } from "@/lib/irl-reference-bail";
import { chargerSerieIrl } from "@/lib/outils/irl-insee";
import type { ZoneIrl } from "@/lib/outils/irl-logement";

export type RetourReferenceIrlBail =
  | { erreur: string }
  | { indice: NonNullable<ReturnType<typeof indicePubliePourLeBail>>; provisoire: boolean; zone: ZoneIrl };

async function chargerParutionsIrl() {
  try {
    const reponse = await fetch(SOURCE_PARUTIONS_IRL, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) });
    return reponse.ok ? lireParutionsIrl(await reponse.text()) : [];
  } catch {
    return [];
  }
}

export async function chercherReferenceIrlBail(orgId: string, bailId: string, dateContrat: string): Promise<RetourReferenceIrlBail> {
  if (!estUuid(orgId) || !estUuid(bailId)) return { erreur: "Accès refusé." };
  const { supabase, user } = await verifierGerant(orgId);
  if (!user) return { erreur: "Accès refusé." };
  const { data: bail, error } = await supabase.from("baux")
    .select("id, etat, lot:lots!baux_lot_meme_org_fk(bien:biens!lots_bien_id_fkey(postal_code))")
    .eq("id", bailId).eq("organization_id", orgId).maybeSingle();
  if (error || !bail || bail.etat !== "brouillon") return { erreur: "Le brouillon du bail n’a pas pu être vérifié." };

  const zone = serieIrlDuBail(codePostalDuLogement(bail.lot));
  if (!zone) return { erreur: "La série IRL du logement n’a pas pu être identifiée. Vérifiez son code postal." };
  const jour = aujourdhuiParis();
  if (dateContrat && !dateContratValide(dateContrat)) return { erreur: "Renseignez une date de contrat valide." };
  const provisoire = !dateContrat || dateContrat > jour;
  const [serie, parutions] = await Promise.all([chargerSerieIrl(zone), chargerParutionsIrl()]);
  const disponible = serie && indicePubliePourLeBail(serie, parutions, provisoire ? jour : dateContrat);
  if (!disponible) return { erreur: "L’indice publié à cette date n’a pas pu être vérifié. Réessayez ou renseignez-le à partir de l’Insee." };
  return { indice: disponible, provisoire, zone };
}
