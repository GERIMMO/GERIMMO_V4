// RÉNOVATION ÉNERGÉTIQUE ET AIDES — lecture du parc (29/11/2026). Logements non archivés, leur bien (code postal, année de
// construction) et leur DPE retenu : parmi les DPE non archivés, le premier par date d'établissement, comme le bail, la révision
// du loyer et le pilotage (lib/pilotage-proprietaire, lib/avertissement-dpe). Lectures complètes, par pages : une lecture en
// échec ou coupée ne produit aucune liste (jamais un parc partiel présenté comme entier).

import type { SupabaseClient } from "@supabase/supabase-js";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { lireParIdentifiants } from "@/lib/lectures-fiscales";
import { estSociete } from "@/lib/profil-fiscal";
import { estClasseDpe, gelLoyersDepuis, prefiltreMaPrimeRenovAmpleur, statutDecence, territoireDuCodePostal, validiteDpe, type Critere, type Reponse, type StatutDecence, type ValiditeDpe } from "./regles";
import type { ClasseDpe, Territoire } from "./parametres";

type LotLu = { id: string; nom: string; bien_id: string; etat: string; meuble: boolean | null };
type BienLu = { id: string; nom: string; postal_code: string | null; annee_construction: number | null };
type DpeLu = { id: string; lot_id: string | null; classe_dpe: string | null; date_realisation: string; date_expiration: string | null; created_at: string };

export type LogementRenovation = {
  lotId: string; bienId: string; nom: string; meuble: boolean;
  territoire: Territoire | null; anneeConstruction: number | null;
  /** `null` : aucun DPE enregistré, ou DPE sans classe. */
  dpe: { classe: ClasseDpe | null; realiseLe: string; validite: ValiditeDpe } | null;
  decence: StatutDecence | null;
  gelLoyersDepuis: string | null;
  maPrimeRenov: { verdict: Reponse; criteres: Critere[] };
};

export type ParcRenovation = { logements: LogementRenovation[]; societe: boolean } | { erreur: string };

const parDateEtablissement = (a: DpeLu, b: DpeLu) => b.date_realisation.localeCompare(a.date_realisation) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);

/** Assemble les logements à partir des lignes lues ; pur, pour être testé sans base. */
export function assemblerParcRenovation(lots: LotLu[], biens: BienLu[], dpe: DpeLu[], societe: boolean, jour: string): LogementRenovation[] {
  const parBien = new Map(biens.map(b => [b.id, b]));
  const retenus = new Map<string, DpeLu>();
  for (const d of [...dpe].sort(parDateEtablissement)) if (d.lot_id && !retenus.has(d.lot_id)) retenus.set(d.lot_id, d);
  return lots.filter(l => parBien.has(l.bien_id)).map(lot => {
    const bien = parBien.get(lot.bien_id)!, d = retenus.get(lot.id) ?? null;
    const territoire = territoireDuCodePostal(bien.postal_code);
    const classe = d && estClasseDpe(d.classe_dpe) ? d.classe_dpe : null;
    const anneeConstruction = Number.isInteger(bien.annee_construction) ? bien.annee_construction : null;
    return {
      lotId: lot.id, bienId: bien.id, meuble: Boolean(lot.meuble),
      nom: !lot.nom.trim() || lot.nom === "Lot unique" ? bien.nom : `${bien.nom} — ${lot.nom}`,
      territoire, anneeConstruction,
      dpe: d ? { classe, realiseLe: d.date_realisation, validite: validiteDpe(d.date_realisation, d.date_expiration, jour) } : null,
      decence: classe && territoire ? statutDecence(classe, territoire, jour) : null,
      gelLoyersDepuis: classe && territoire ? gelLoyersDepuis(classe, territoire) : null,
      maPrimeRenov: prefiltreMaPrimeRenovAmpleur({ classe, territoire, anneeConstruction, societe, anneeDuJour: Number(jour.slice(0, 4)) }),
    };
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export async function lireParcRenovation(db: SupabaseClient, orgId: string, jour: string): Promise<ParcRenovation> {
  const [lots, biens, dpe, detentions] = await Promise.all([
    lireToutesLesPages<LotLu>((debut, fin) => db.from("lots").select("id,nom,bien_id,etat,meuble", { count: "exact" }).eq("organization_id", orgId).neq("etat", "archive").order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<BienLu>((debut, fin) => db.from("biens").select("id,nom,postal_code,annee_construction", { count: "exact" }).eq("organization_id", orgId).is("archived_at", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<DpeLu>((debut, fin) => db.from("diagnostics").select("id,lot_id,classe_dpe,date_realisation,date_expiration,created_at", { count: "exact" }).eq("organization_id", orgId).eq("type", "dpe").is("archived_at", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<{ id: string; person_id: string }>((debut, fin) => db.from("detentions").select("id,person_id", { count: "exact" }).eq("organization_id", orgId).is("date_fin", null).order("id").range(debut, fin), l => l.id),
  ]);
  if (lots.echec || biens.echec || dpe.echec || detentions.echec) return { erreur: "Vos logements ou leurs diagnostics n’ont pas pu être lus en entier. Aucune liste partielle n’est affichée : rechargez la page dans un instant." };
  const ids = [...new Set(detentions.lignes.map(d => d.person_id))];
  const personnes = await lireParIdentifiants<{ id: string; qualite: string | null }>(ids, paquet => db.from("persons").select("id,qualite").eq("organization_id", orgId).in("id", paquet));
  if (personnes.error || personnes.tronquee) return { erreur: "Les propriétaires n’ont pas pu être lus. Rechargez la page dans un instant." };
  const societe = (personnes.data ?? []).some(p => estSociete(p.qualite));
  return { logements: assemblerParcRenovation(lots.lignes, biens.lignes, dpe.lignes, societe, jour), societe };
}
