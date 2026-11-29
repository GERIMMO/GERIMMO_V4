// RÉNOVATION ÉNERGÉTIQUE ET AIDES — lecture du parc (29/11/2026). Logements non archivés, leur bien (code postal, année de
// construction) et leur DPE retenu : parmi les DPE non archivés, le premier par date d'établissement, comme le bail, la révision
// du loyer et le pilotage (lib/pilotage-proprietaire, lib/avertissement-dpe). Lectures complètes, par pages : une lecture en
// échec ou coupée ne produit aucune liste (jamais un parc partiel présenté comme entier).
//
// Baux en cours (29/11, suite) : pour un logement dont la classe a une échéance de décence, le début de chaque bail actif et
// son terme calculé par la base (`terme_bail`), pour dire si le bail est déjà daté d'après l'échéance ou quand il le sera.

import type { SupabaseClient } from "@supabase/supabase-js";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { lireParIdentifiants } from "@/lib/lectures-fiscales";
import { estSociete } from "@/lib/profil-fiscal";
import { estBienHabitation } from "@/lib/parc";
import { normaliserQualiteBailleur } from "@/lib/qualite-bailleur";
import { estClasseDpe, gelLoyersDepuis, prefiltreMaPrimeRenovAmpleur, situationBail, statutDecence, territoireDuCodePostal, validiteDpe, veille, type Bailleur, type Critere, type Reponse, type SituationBail, type StatutDecence, type ValiditeDpe } from "./regles";
import type { ClasseDpe, Territoire } from "./parametres";

type LotLu = { id: string; nom: string; bien_id: string; etat: string; meuble: boolean | null };
type BienLu = { id: string; nom: string; type: string | null; postal_code: string | null; annee_construction: number | null };
export type BailLu = { id: string; lot_id: string; date_debut: string | null; meuble_etudiant: boolean | null };
type DpeLu = { id: string; lot_id: string | null; classe_dpe: string | null; date_realisation: string; date_expiration: string | null; created_at: string };

export type LogementRenovation = {
  lotId: string; bienId: string; nom: string; meuble: boolean;
  territoire: Territoire | null; anneeConstruction: number | null;
  /** `null` : aucun DPE enregistré. `autresClasses` : classes d'autres DPE encore en vigueur pour ce logement, si elles diffèrent. */
  dpe: { classe: ClasseDpe | null; realiseLe: string; validite: ValiditeDpe; autresClasses: string[] } | null;
  decence: StatutDecence | null;
  /**
   * Les baux actifs du logement, du plus ancien au plus récent, quand sa classe a une échéance de décence ; vide sinon.
   * « indisponible » : le terme du bail n'a pas pu être lu (l'écran le dit, sans rien déduire).
   */
  baux: BailRenovation[];
  gelLoyersDepuis: string | null;
  maPrimeRenov: { verdict: Reponse; criteres: Critere[] };
};

export type BailRenovation = { id: string; debut: string | null; situation: SituationBail | { etat: "indisponible" } };

/** La date de l'échéance de décence d'un logement (passée ou à venir), ou `null` si sa classe n'en a pas. */
export const seuilDecence = (d: StatutDecence | null): string | null => (d?.etat === "interdit" ? d.depuis : d?.etat === "echeance" ? d.le : null);

/** Les baux dont il faut demander le terme à la base, avec la date à lui passer : ceux qui ont commencé avant l'échéance. */
export function termesADemander(logements: LogementRenovation[], baux: BailLu[]): { bailId: string; date: string }[] {
  const seuils = new Map(logements.map(l => [l.lotId, seuilDecence(l.decence)]));
  return baux.flatMap(b => {
    const seuil = seuils.get(b.lot_id);
    return seuil && b.date_debut && b.date_debut < seuil ? [{ bailId: b.id, date: veille(seuil) }] : [];
  });
}

/**
 * Rattache à chaque logement ses baux actifs et leur situation ; pur. `termes` : par bail, le terme rendu par la base
 * (`null` : non calculable), absent de la table quand la lecture a échoué.
 */
export function rattacherBaux(logements: LogementRenovation[], baux: BailLu[], termes: Map<string, string | null>, jour: string): LogementRenovation[] {
  return logements.map(l => {
    const seuil = seuilDecence(l.decence);
    if (!seuil) return l;
    const duLot = baux.filter(b => b.lot_id === l.lotId).sort((a, b) => (a.date_debut ?? "").localeCompare(b.date_debut ?? "") || a.id.localeCompare(b.id));
    return {
      ...l,
      baux: duLot.map(b => {
        const aDemander = Boolean(b.date_debut) && b.date_debut! < seuil;
        if (aDemander && !termes.has(b.id)) return { id: b.id, debut: b.date_debut, situation: { etat: "indisponible" as const } };
        return { id: b.id, debut: b.date_debut, situation: situationBail({ debut: b.date_debut, seuil, premierTerme: termes.get(b.id) ?? null, reconductible: !b.meuble_etudiant, jour }) };
      }),
    };
  });
}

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
      baux: [],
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
  const [lots, biens, dpe, detentions, baux] = await Promise.all([
    lireToutesLesPages<LotLu>((debut, fin) => db.from("lots").select("id,nom,bien_id,etat,meuble", { count: "exact" }).eq("organization_id", orgId).neq("etat", "archive").order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<BienLu>((debut, fin) => db.from("biens").select("id,nom,type,postal_code,annee_construction", { count: "exact" }).eq("organization_id", orgId).is("archived_at", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<DpeLu>((debut, fin) => db.from("diagnostics").select("id,lot_id,classe_dpe,date_realisation,date_expiration,created_at", { count: "exact" }).eq("organization_id", orgId).eq("type", "dpe").is("archived_at", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<{ id: string; person_id: string }>((debut, fin) => db.from("detentions").select("id,person_id", { count: "exact" }).eq("organization_id", orgId).is("date_fin", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<BailLu>((debut, fin) => db.from("baux").select("id,lot_id,date_debut,meuble_etudiant", { count: "exact" }).eq("organization_id", orgId).eq("etat", "actif").order("id").range(debut, fin), l => l.id),
  ]);
  if (lots.echec || biens.echec || dpe.echec || detentions.echec || baux.echec) return { erreur: "Vos logements ou leurs diagnostics n’ont pas pu être lus en entier. Aucune liste partielle n’est affichée : rechargez la page dans un instant." };
  const ids = [...new Set(detentions.lignes.map(d => d.person_id))];
  const personnes = await lireParIdentifiants<{ id: string; qualite: string | null }>(ids, paquet => db.from("persons").select("id,qualite").eq("organization_id", orgId).in("id", paquet));
  if (personnes.error || personnes.tronquee) return { erreur: "Les propriétaires n’ont pas pu être lus. Rechargez la page dans un instant." };
  if ((personnes.data ?? []).length !== ids.length) return { erreur: "Les propriétaires n’ont pas pu être lus. Rechargez la page dans un instant." };
  const bailleur = bailleurDe((personnes.data ?? []).map(p => p.qualite));
  const logements = assemblerParcRenovation(lots.lignes, biens.lignes, dpe.lignes, bailleur, jour);
  // Le terme de chaque bail antérieur à l'échéance, par la fonction de la base (celle du congé du bailleur). Un terme
  // illisible n'empêche pas l'écran : le bail est dit « indisponible », rien n'est déduit.
  const termes = new Map<string, string | null>();
  await Promise.all(termesADemander(logements, baux.lignes).map(async ({ bailId, date }) => {
    try {
      const { data, error } = await db.rpc("terme_bail", { p_bail: bailId, p_date: date });
      if (!error) termes.set(bailId, typeof data === "string" ? data.slice(0, 10) : null);
    } catch { /* terme illisible : le bail reste « indisponible » */ }
  }));
  return { logements: rattacherBaux(logements, baux.lignes, termes, jour), bailleur };
}
