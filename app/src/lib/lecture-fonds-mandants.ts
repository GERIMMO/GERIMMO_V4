import type { SupabaseClient } from "@supabase/supabase-js";
import type { MandatFonds, MouvementFonds } from "@/lib/fonds-mandants";
import { lireToutesLesPages } from "@/lib/lecture-complete";

export function lireMouvementsFonds(db: SupabaseClient, orgId: string, compte: string, avant: string) {
  return lireToutesLesPages<MouvementFonds>((a, b) => db.from("mouvements_mandants")
    .select("id,date_mouvement,mandat_id,mandant_person_id,type,sens,montant,tva,appartient_a,piece,annule_mouvement", { count: "exact" })
    .eq("organization_id", orgId).eq("compte_fonds_id", compte).lt("date_mouvement", avant)
    .order("date_mouvement").order("id").range(a, b), e => e.id);
}

export function lireMandatsFonds(db: SupabaseClient, orgId: string) {
  return lireToutesLesPages<MandatFonds>((a, b) => db.from("mandats")
    .select("id,person_id,date_debut,mandant:persons!mandats_person_meme_org_fk(nom,prenom)", { count: "exact" })
    .eq("organization_id", orgId).in("etat", ["actif", "preavis", "resilie"])
    .order("date_debut").order("id").range(a, b).overrideTypes<MandatFonds[]>(), m => m.id);
}
