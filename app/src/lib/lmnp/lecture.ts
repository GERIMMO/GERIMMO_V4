// LMNP AU RÉEL — lecture des données d'un détenteur (29/11/2026).
//
// Lit, sous les droits de l'utilisateur (RLS), ce que `recapitulatif.ts` assemble : lots détenus, périodes meublées
// confirmées, appels de loyer, écritures, registre des immobilisations. Toute lecture en échec ou incomplète empêche
// le calcul : aucun montant n'est affiché sur des données partielles (même règle que l'aide à la 2044, X12).

import type { SupabaseClient } from "@supabase/supabase-js";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { lireParIdentifiants } from "@/lib/lectures-fiscales";
import type { NatureImmobilisation } from "./amortissements";
import type { AppelLmnp, EcritureLmnp, ImmobilisationRattachee, LotLmnp, PeriodeMeublee } from "./recapitulatif";

export type DetenteurLmnp = { id: string; nom: string; qualite: string | null };

export type LigneRegistre = ImmobilisationRattachee & { acquisLe: string; personId: string };

export type LectureLmnp =
  | { ok: true; lots: LotLmnp[]; lotsParBien: Map<string, number>; periodesParAnnee: Map<number, Map<string, PeriodeMeublee[]>>; appels: AppelLmnp[]; ecritures: EcritureLmnp[]; registre: LigneRegistre[] }
  | { ok: false; message: string };

/** Les détenteurs d'un lot de l'espace, pour le choix de la personne qui exerce la location meublée. */
export async function lireDetenteurs(supabase: SupabaseClient, orgId: string): Promise<DetenteurLmnp[] | null> {
  const { data, error } = await supabase.from("detentions").select("person_id").eq("organization_id", orgId).limit(1000);
  if (error || !data || data.length >= 1000) return null;
  const ids = [...new Set(data.map(d => d.person_id as string))];
  const personnes = await lireParIdentifiants(ids, paquet => supabase.from("persons").select("id, nom, qualite").eq("organization_id", orgId).in("id", paquet));
  if (personnes.error || personnes.tronquee) return null;
  return (personnes.data ?? []).map(p => ({ id: p.id as string, nom: p.nom as string, qualite: (p.qualite as string | null) ?? null }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export async function lireDonneesLmnp(supabase: SupabaseClient, orgId: string, personId: string, debut: number, fin: number): Promise<LectureLmnp> {
  const echec = (quoi: string): LectureLmnp => ({ ok: false, message: `Impossible de lire ${quoi}. Rechargez la page ; aucun montant n'est calculé sur des données incomplètes.` });
  const debutDate = `${debut}-01-01`, finDate = `${fin}-12-31`;

  const { data: detentions, error: erreurDetentions } = await supabase.from("detentions")
    .select("lot_id, quote_part, date_debut, date_fin").eq("organization_id", orgId).eq("person_id", personId).limit(1000);
  if (erreurDetentions || !detentions || detentions.length >= 1000) return echec("les détentions");
  const lotIds = [...new Set(detentions.map(d => d.lot_id as string))];

  const { data: lotsRows, error: erreurLots } = await supabase.from("lots").select("id, nom, bien_id, meuble").eq("organization_id", orgId).limit(1000);
  if (erreurLots || !lotsRows || lotsRows.length >= 1000) return echec("les logements");
  const lotsParBien = new Map<string, number>();
  for (const l of lotsRows) lotsParBien.set(l.bien_id, (lotsParBien.get(l.bien_id) ?? 0) + 1);
  const infos = new Map(lotsRows.map(l => [l.id as string, l]));

  const [exercices, baux, registre] = await Promise.all([
    lireParIdentifiants(lotIds, paquet => supabase.from("fiscal_exercices_lots").select("lot_id, annee, version, periodes")
      .eq("organization_id", orgId).in("lot_id", paquet).gte("annee", debut).lte("annee", fin).order("version", { ascending: false })),
    lireParIdentifiants(lotIds, paquet => supabase.from("baux").select("id, lot_id, date_fin").eq("organization_id", orgId).in("lot_id", paquet)),
    lireToutesLesPages<Record<string, unknown>>((a, b) => supabase.from("lmnp_immobilisations")
      .select("id, person_id, lot_id, nature, libelle, valeur_cents, acquis_le, mise_en_service, duree_annees, sortie_le", { count: "exact" })
      .eq("organization_id", orgId).eq("person_id", personId).is("retiree_le", null).order("id").range(a, b), l => String(l.id)),
  ]);
  if (exercices.error || exercices.tronquee) return echec("les régimes fiscaux confirmés");
  if (baux.error || baux.tronquee) return echec("les baux");
  if (registre.echec) return echec("le registre des immobilisations");

  // Dernière version confirmée par lot et par année : seules ses périodes « meublé » comptent.
  const periodesParAnnee = new Map<number, Map<string, PeriodeMeublee[]>>();
  for (const x of exercices.data ?? []) {
    const parLot = periodesParAnnee.get(x.annee) ?? new Map<string, PeriodeMeublee[]>();
    if (parLot.has(x.lot_id)) continue;
    const periodes = (Array.isArray(x.periodes) ? x.periodes : []) as { debut: string; fin: string; regime: string }[];
    parLot.set(x.lot_id, periodes.filter(p => p.regime === "meuble").map(p => ({ debut: p.debut, fin: p.fin })));
    periodesParAnnee.set(x.annee, parLot);
  }

  const lotDuBail = new Map((baux.data ?? []).map(b => [b.id as string, { lot: b.lot_id as string, fin: b.date_fin as string | null }]));
  const appelsLus = await lireParIdentifiants([...lotDuBail.keys()], paquet => supabase.from("appels_loyer")
    .select("id, bail_id, periode, montant_du").eq("organization_id", orgId).in("bail_id", paquet).gte("periode", debutDate).lte("periode", finDate));
  if (appelsLus.error || appelsLus.tronquee) return echec("les appels de loyer");
  // Comme etat_loyers_bail_brut : un terme postérieur au mois de fin du bail n'est pas dû.
  const appels: AppelLmnp[] = (appelsLus.data ?? []).flatMap(a => {
    const bail = lotDuBail.get(a.bail_id);
    if (!bail) return [];
    const nonDu = bail.fin && a.periode.slice(0, 7) > bail.fin.slice(0, 7);
    return [{ lotId: bail.lot, periode: a.periode, montantDu: nonDu ? 0 : a.montant_du }];
  });

  const biens = [...new Set(lotIds.map(id => infos.get(id)?.bien_id).filter((x): x is string => Boolean(x)))];
  const [ecrituresLots, ecrituresBiens] = await Promise.all([
    lireParIdentifiants(lotIds, paquet => supabase.from("ecritures")
      .select("id, lot_id, bien_source_id, categorie, sens, montant, date_piece, contre_ecriture_de, libelle")
      .eq("organization_id", orgId).in("lot_id", paquet).gte("date_piece", debutDate).lte("date_piece", finDate)),
    lireParIdentifiants(biens, paquet => supabase.from("ecritures")
      .select("id, lot_id, bien_source_id, categorie, sens, montant, date_piece, contre_ecriture_de, libelle")
      .eq("organization_id", orgId).is("lot_id", null).in("bien_source_id", paquet).gte("date_piece", debutDate).lte("date_piece", finDate)),
  ]);
  if (ecrituresLots.error || ecrituresLots.tronquee || ecrituresBiens.error || ecrituresBiens.tronquee) return echec("les écritures du livre");
  const ecritures: EcritureLmnp[] = [...(ecrituresLots.data ?? []), ...(ecrituresBiens.data ?? [])].map(e => ({
    id: e.id, lotId: e.lot_id, bienId: e.bien_source_id, categorie: e.categorie ?? "", sens: e.sens, montant: e.montant,
    datePiece: e.date_piece, contreEcritureDe: e.contre_ecriture_de, libelle: e.libelle,
  }));

  const lots: LotLmnp[] = detentions.flatMap(d => {
    const l = infos.get(d.lot_id);
    if (!l) return [];
    return [{ id: l.id, nom: l.nom, bienId: l.bien_id, quotePart: Number(d.quote_part), detenuDu: d.date_debut, detenuAu: d.date_fin, periodesMeublees: null, meubleSelonFiche: Boolean(l.meuble) }];
  });

  return {
    ok: true, lots, lotsParBien, periodesParAnnee, appels, ecritures,
    registre: registre.lignes.map(r => ({
      id: String(r.id), personId: String(r.person_id), lotId: String(r.lot_id), lotNom: infos.get(String(r.lot_id))?.nom ?? "Logement",
      nature: r.nature as NatureImmobilisation, libelle: String(r.libelle), valeurCents: Number(r.valeur_cents),
      acquisLe: String(r.acquis_le), miseEnService: String(r.mise_en_service),
      dureeAnnees: r.duree_annees == null ? null : Number(r.duree_annees), sortieLe: (r.sortie_le as string | null) ?? null,
    })),
  };
}

/** Les lots avec les périodes meublées confirmées de l'année (null si l'année n'est pas confirmée pour ce lot). */
export function lotsDeLAnnee(lecture: Extract<LectureLmnp, { ok: true }>, annee: number): LotLmnp[] {
  const parLot = lecture.periodesParAnnee.get(annee);
  return lecture.lots.map(l => ({ ...l, periodesMeublees: parLot?.get(l.id) ?? null }));
}
