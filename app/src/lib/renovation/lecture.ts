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
import { normaliserNumeroDpe } from "./ademe";
import { normaliserQualiteBailleur } from "@/lib/qualite-bailleur";
import { estClasseDpe, gelLoyersDepuis, prefiltreMaPrimeRenovAmpleur, signatureDuBail, situationBail, statutDecence, termeNecessaire, territoireDuCodePostal, validiteDpe, veille, type Bailleur, type Critere, type Reponse, type SituationBail, type StatutDecence, type ValiditeDpe } from "./regles";
import type { ClasseDpe, Territoire } from "./parametres";

type LotLu = { id: string; nom: string; bien_id: string; etat: string; meuble: boolean | null };
type BienLu = { id: string; nom: string; type: string | null; postal_code: string | null; annee_construction: number | null };
export type BailLu = { id: string; lot_id: string; type: string | null; date_debut: string | null; date_conclusion_prevue: string | null; meuble_etudiant: boolean | null };
type DpeLu = { id: string; lot_id: string | null; classe_dpe: string | null; numero_dpe?: string | null; date_realisation: string; date_expiration: string | null; created_at: string };

export type LogementRenovation = {
  lotId: string; bienId: string; nom: string; meuble: boolean;
  territoire: Territoire | null; anneeConstruction: number | null;
  /** `null` : aucun DPE enregistré. `autresClasses` : classes d'autres DPE encore en vigueur pour ce logement, si elles diffèrent. */
  /** `numero` : le numéro du DPE retenu, s'il est enregistré (décision du dirigeant du 29/11) ; il sert à le vérifier auprès de l'ADEME. */
  dpe: { classe: ClasseDpe | null; numero: string | null; realiseLe: string; validite: ValiditeDpe; autresClasses: string[] } | null;
  decence: StatutDecence | null;
  /**
   * Les baux actifs du logement, du plus récent au plus ancien (au plus `BAUX_PAR_LOGEMENT`), quand sa classe a une échéance
   * de décence et que son DPE n'est pas périmé ; vide sinon. « indisponible » : le terme du bail n'a pas pu être lu (l'écran
   * le dit, sans rien déduire). `autresBaux` : les baux actifs plus anciens, non détaillés (colocation à baux individuels).
   */
  baux: BailRenovation[];
  autresBaux: number;
  gelLoyersDepuis: string | null;
  maPrimeRenov: { verdict: Reponse; criteres: Critere[] };
};

export type BailRenovation = { id: string; debut: string | null; signature: string | null; etudiant: boolean; situation: SituationBail | { etat: "indisponible" } };

/** Baux détaillés par logement ; au-delà, l'écran renvoie à la fiche (et la base n'est pas interrogée pour eux). */
export const BAUX_PAR_LOGEMENT = 4;

/**
 * La date de l'échéance de décence à appliquer aux baux d'un logement, ou `null` : classe sans échéance, ou DPE périmé (sa
 * classe ne vaut plus ; l'écran demande d'abord un nouveau DPE — relecture du 29/11).
 */
export function seuilDesBaux(l: Pick<LogementRenovation, "decence" | "dpe">): string | null {
  if (!l.dpe || l.dpe.validite.valable === false) return null;
  return l.decence?.etat === "interdit" ? l.decence.depuis : l.decence?.etat === "echeance" ? l.decence.le : null;
}

/** Les baux actifs détaillés d'un logement : les plus récents d'abord (ce sont eux qui ont le plus de chances d'être concernés). */
function bauxRetenus(lotId: string, baux: BailLu[]): { retenus: BailLu[]; autres: number } {
  const duLot = baux.filter(b => b.lot_id === lotId).sort((a, b) => (b.date_debut ?? "").localeCompare(a.date_debut ?? "") || a.id.localeCompare(b.id));
  return { retenus: duLot.slice(0, BAUX_PAR_LOGEMENT), autres: Math.max(0, duLot.length - BAUX_PAR_LOGEMENT) };
}

/** Les baux dont il faut demander le terme à la base, avec la date à lui passer (la veille de l'échéance). */
export function termesADemander(logements: LogementRenovation[], baux: BailLu[]): { bailId: string; date: string }[] {
  return logements.flatMap(l => {
    const seuil = seuilDesBaux(l);
    if (!seuil) return [];
    return bauxRetenus(l.lotId, baux).retenus.filter(b => termeNecessaire({ debut: b.date_debut, conclusion: b.date_conclusion_prevue, seuil })).map(b => ({ bailId: b.id, date: veille(seuil) }));
  });
}

/**
 * Rattache à chaque logement ses baux actifs et leur situation ; pur. `termes` : par bail, le terme rendu par la base
 * (`null` : non calculable), absent de la table quand la lecture a échoué.
 */
export function rattacherBaux(logements: LogementRenovation[], baux: BailLu[], termes: Map<string, string | null>, jour: string): LogementRenovation[] {
  return logements.map(l => {
    const seuil = seuilDesBaux(l);
    if (!seuil) return l;
    const { retenus, autres } = bauxRetenus(l.lotId, baux);
    return {
      ...l,
      autresBaux: autres,
      baux: retenus.map(b => {
        // Même règle que la base (`terme_bail_calcule`) : étudiant seulement si le bail est meublé (relecture du 29/11 : la
        // case peut rester cochée sur un bail nu, que la base traite alors sur trois ans).
        const etudiant = Boolean(b.meuble_etudiant) && (b.type === "meuble" || (b.type === "colocation" && l.meuble));
        const commun = { id: b.id, debut: b.date_debut, signature: signatureDuBail(b.date_conclusion_prevue, b.date_debut), etudiant };
        const aDemander = termeNecessaire({ debut: b.date_debut, conclusion: b.date_conclusion_prevue, seuil });
        if (aDemander && !termes.has(b.id)) return { ...commun, situation: { etat: "indisponible" as const } };
        return { ...commun, situation: situationBail({ debut: b.date_debut, conclusion: b.date_conclusion_prevue, seuil, premierTerme: termes.get(b.id) ?? null, reconductible: !etudiant, jour }) };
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
      dpe: d ? { classe, numero: normaliserNumeroDpe(d.numero_dpe), realiseLe: d.date_realisation, validite: validiteDpe(d.date_realisation, d.date_expiration, jour), autresClasses } : null,
      decence: classe && territoire ? statutDecence(classe, territoire, jour) : null,
      baux: [], autresBaux: 0,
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

const APPELS_SIMULTANES = 8;

export async function lireParcRenovation(db: SupabaseClient, orgId: string, jour: string): Promise<ParcRenovation> {
  const [lots, biens, dpe, detentions, baux] = await Promise.all([
    lireToutesLesPages<LotLu>((debut, fin) => db.from("lots").select("id,nom,bien_id,etat,meuble", { count: "exact" }).eq("organization_id", orgId).neq("etat", "archive").order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<BienLu>((debut, fin) => db.from("biens").select("id,nom,type,postal_code,annee_construction", { count: "exact" }).eq("organization_id", orgId).is("archived_at", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<DpeLu>((debut, fin) => db.from("diagnostics").select("id,lot_id,classe_dpe,numero_dpe,date_realisation,date_expiration,created_at", { count: "exact" }).eq("organization_id", orgId).eq("type", "dpe").is("archived_at", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<{ id: string; person_id: string }>((debut, fin) => db.from("detentions").select("id,person_id", { count: "exact" }).eq("organization_id", orgId).is("date_fin", null).order("id").range(debut, fin), l => l.id),
    lireToutesLesPages<BailLu>((debut, fin) => db.from("baux").select("id,lot_id,type,date_debut,date_conclusion_prevue,meuble_etudiant", { count: "exact" }).eq("organization_id", orgId).eq("etat", "actif").order("id").range(debut, fin), l => l.id),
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
  const demandes = termesADemander(logements, baux.lignes);
  // Par paquets : un grand parc ne lance pas des dizaines d'appels à la fois (relecture du 29/11).
  for (let i = 0; i < demandes.length; i += APPELS_SIMULTANES) {
    await Promise.all(demandes.slice(i, i + APPELS_SIMULTANES).map(async ({ bailId, date }) => {
      try {
        const { data, error } = await db.rpc("terme_bail", { p_bail: bailId, p_date: date });
        if (error) console.error(`[renovation] terme du bail ${bailId} illisible : ${error.message}`);
        else termes.set(bailId, typeof data === "string" ? data.slice(0, 10) : null);
      } catch (e) {
        console.error(`[renovation] terme du bail ${bailId} illisible : ${e instanceof Error ? e.message : "erreur inconnue"}`);
      }
    }));
  }
  return { logements: rattacherBaux(logements, baux.lignes, termes, jour), bailleur };
}
