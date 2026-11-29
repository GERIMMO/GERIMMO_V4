// RÉNOVATION ÉNERGÉTIQUE ET AIDES — lecture du parc (29/11/2026). Logements non archivés, leur bien (code postal, année de
// construction) et leur DPE retenu : parmi les DPE non archivés, le premier par date d'établissement, comme le bail, la révision
// du loyer et le pilotage (lib/pilotage-proprietaire, lib/avertissement-dpe). Lectures complètes, par pages : une lecture en
// échec ou coupée ne produit aucune liste (jamais un parc partiel présenté comme entier).

import type { SupabaseClient } from "@supabase/supabase-js";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { lireParIdentifiants } from "@/lib/lectures-fiscales";
import { estSociete } from "@/lib/profil-fiscal";
import { estBienHabitation } from "@/lib/parc";
import { normaliserQualiteBailleur } from "@/lib/qualite-bailleur";
import { estClasseDpe, gelLoyersDepuis, prefiltreMaPrimeRenovAmpleur, statutDecence, territoireDuCodePostal, validiteDpe, type Bailleur, type Critere, type Reponse, type StatutDecence, type ValiditeDpe } from "./regles";
import type { ClasseDpe, Territoire } from "./parametres";

type LotLu = { id: string; nom: string; bien_id: string; etat: string; meuble: boolean | null };
type BienLu = { id: string; nom: string; type: string | null; postal_code: string | null; annee_construction: number | null };
type DpeLu = { id: string; lot_id: string | null; classe_dpe: string | null; date_realisation: string; date_expiration: string | null; created_at: string };

export type LogementRenovation = {
  lotId: string; bienId: string; nom: string; meuble: boolean;
  territoire: Territoire | null; anneeConstruction: number | null;
  /** `null` : aucun DPE enregistré. `autresClasses` : classes d'autres DPE encore en vigueur pour ce logement, si elles diffèrent. */
  dpe: { classe: ClasseDpe | null; realiseLe: string; validite: ValiditeDpe; autresClasses: string[] } | null;
  decence: StatutDecence | null;
  gelLoyersDepuis: string | null;
  maPrimeRenov: { verdict: Reponse; criteres: Critere[] };
};

export type ParcRenovation = { logements: LogementRenovation[]; bailleur: Bailleur } | { erreur: string };

const parDateEtablissement = (a: DpeLu, b: DpeLu) => b.date_realisation.localeCompare(a.date_realisation) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);

/**
 * Assemble les logements à partir des lignes lues ; pur, pour être testé sans base. Seuls les biens d'habitation (appartement,
 * maison, immeuble) : la décence, le gel du loyer et ces aides ne concernent ni un parking, ni un local (relecture du 29/11).
 */
export function assemblerParcRenovation(lots: LotLu[], biens: BienLu[], dpe: DpeLu[], bailleur: Bailleur, jour: string): LogementRenovation[] {
  const parBien = new Map(biens.filter(b => estBienHabitation(b.type)).map(b => [b.id, b]));
  const parLot = new Map<string, DpeLu[]>();
  for (const d of [...dpe].sort(parDateEtablissement)) if (d.lot_id) parLot.set(d.lot_id, [...(parLot.get(d.lot_id) ?? []), d]);
  return lots.filter(l => parBien.has(l.bien_id)).map(lot => {
    const bien = parBien.get(lot.bien_id)!, enVigueur = parLot.get(lot.id) ?? [], d = enVigueur[0] ?? null;
    const territoire = territoireDuCodePostal(bien.postal_code);
    const classe = d && estClasseDpe(d.classe_dpe) ? d.classe_dpe : null;
    const anneeConstruction = Number.isInteger(bien.annee_construction) ? bien.annee_construction : null;
    const autresClasses = [...new Set(enVigueur.slice(1).map(x => x.classe_dpe).filter((c): c is string => Boolean(c) && c !== d?.classe_dpe))];
    return {
      lotId: lot.id, bienId: bien.id, meuble: Boolean(lot.meuble),
      // Essai navigateur du 29/11 : un logement qui porte le nom de son bien s'écrivait deux fois (« Studio du Rhône — Studio du Rhône »).
      nom: !lot.nom.trim() || lot.nom === "Lot unique" || lot.nom.trim() === bien.nom.trim() ? bien.nom : `${bien.nom} — ${lot.nom}`,
      territoire, anneeConstruction,
      dpe: d ? { classe, realiseLe: d.date_realisation, validite: validiteDpe(d.date_realisation, d.date_expiration, jour), autresClasses } : null,
      decence: classe && territoire ? statutDecence(classe, territoire, jour) : null,
      gelLoyersDepuis: classe && territoire ? gelLoyersDepuis(classe, territoire) : null,
      maPrimeRenov: prefiltreMaPrimeRenovAmpleur({ classe, territoire, anneeConstruction, bailleur, anneeDuJour: Number(jour.slice(0, 4)) }),
    };
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/** Le bailleur de l'espace d'après ses détenteurs actuels : une société si l'un l'est ; inconnu sans détenteur ou sans qualité. */
export function bailleurDe(qualites: (string | null)[]): Bailleur {
  if (qualites.some(q => estSociete(q))) return "societe";
  if (!qualites.length || qualites.some(q => normaliserQualiteBailleur(q) === null)) return "inconnu";
  return "physique";
}

export async function lireParcRenovation(db: SupabaseClient, orgId: string, jour: string): Promise<ParcRenovation> {
  const [lots, biens, dpe, detentions] = await Promise.all([
    lireToutesLesPages<LotLu>((debut, fin) => db.from("lots").select("id,nom,bien_id,etat,meuble", { count: "exact" }).eq("organization_id", orgId).neq("etat", "archive").order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<BienLu>((debut, fin) => db.from("biens").select("id,nom,type,postal_code,annee_construction", { count: "exact" }).eq("organization_id", orgId).is("archived_at", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<DpeLu>((debut, fin) => db.from("diagnostics").select("id,lot_id,classe_dpe,date_realisation,date_expiration,created_at", { count: "exact" }).eq("organization_id", orgId).eq("type", "dpe").is("archived_at", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<{ id: string; person_id: string }>((debut, fin) => db.from("detentions").select("id,person_id", { count: "exact" }).eq("organization_id", orgId).is("date_fin", null).order("id").range(debut, fin), l => l.id),
  ]);
  if (lots.echec || biens.echec || dpe.echec || detentions.echec) return { erreur: "Vos logements ou leurs diagnostics n’ont pas pu être lus en entier. Aucune liste partielle n’est affichée : rechargez la page dans un instant." };
  const ids = [...new Set(detentions.lignes.map(d => d.person_id))];
  const personnes = await lireParIdentifiants<{ id: string; qualite: string | null }>(ids, paquet => db.from("persons").select("id,qualite").eq("organization_id", orgId).in("id", paquet));
  if (personnes.error || personnes.tronquee) return { erreur: "Les propriétaires n’ont pas pu être lus. Rechargez la page dans un instant." };
  if ((personnes.data ?? []).length !== ids.length) return { erreur: "Les propriétaires n’ont pas pu être lus. Rechargez la page dans un instant." };
  const bailleur = bailleurDe((personnes.data ?? []).map(p => p.qualite));
  return { logements: assemblerParcRenovation(lots.lignes, biens.lignes, dpe.lignes, bailleur, jour), bailleur };
}
