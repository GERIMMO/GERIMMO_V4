// LMNP AU RÉEL — lecture des données d'un détenteur (29/11/2026, reprise après relecture).
//
// Lit, sous les droits de l'utilisateur (RLS), ce que `recapitulatif.ts` assemble : logements détenus, périodes meublées
// confirmées, appels de loyer, écritures du livre (vue journal_par_bien, qui résout l'immeuble de chaque pièce),
// classements des dépenses, registre des immobilisations, profil fiscal. Toutes les listes sont lues en entier, page par
// page ; une lecture en échec ou incomplète empêche le calcul (même règle que l'aide à la 2044, X12).

import type { SupabaseClient } from "@supabase/supabase-js";
import { lireToutesLesPages, type PageLue } from "@/lib/lecture-complete";
import { lireParIdentifiants, TAILLE_PAQUET_IDENTIFIANTS } from "@/lib/lectures-fiscales";
import type { ConventionJours, DeficitReporte, NatureImmobilisation } from "./amortissements";
import { CONVENTION_JOURS_PAR_DEFAUT } from "./parametres";
import type { AppelLmnp, Classement, EcritureLmnp, ImmobilisationRattachee, LotLmnp, PeriodeMeublee, RegularisationLmnp } from "./recapitulatif";

export type DetenteurLmnp = { id: string; nom: string; qualite: string | null };
export type ProfilAnnee = { imposition: string; locationMeublee: string };
export type LigneRegistre = ImmobilisationRattachee & { acquisLe: string; personId: string };
export type ReportsInitiaux = { annee: number; amortissementsDifferesCents: number; deficits: DeficitReporte[]; justification: string };
export type ChargeActivite = { id: string; annee: number; libelle: string; montantCents: number };

export type DonneesLmnp = {
  lots: LotLmnp[];
  lotsParBien: Map<string, number>;
  periodesParAnnee: Map<number, Map<string, PeriodeMeublee[]>>;
  appels: AppelLmnp[];
  ecritures: EcritureLmnp[];
  classements: Map<string, Classement>;
  registre: LigneRegistre[];
  /** Reports d'avant Gerimmo saisis par le loueur, par première année calculée (dernière version). */
  reports: Map<number, ReportsInitiaux>;
  chargesActivite: ChargeActivite[];
  regularisations: RegularisationLmnp[];
};
export type LectureLmnp = ({ ok: true } & DonneesLmnp) | { ok: false; message: string };

const echec = (quoi: string) => ({ ok: false as const, message: `Impossible de lire ${quoi}. Rechargez la page ; aucun montant n'est calculé sur des données incomplètes.` });

/** Lit toutes les lignes, paquet d'identifiants par paquet, chaque paquet page par page. null si une lecture échoue. */
async function lirePaquetsPagines<T>(ids: string[], page: (paquet: string[], debut: number, fin: number) => PromiseLike<PageLue<T>>, cle: (l: T) => string): Promise<T[] | null> {
  const lignes: T[] = [];
  for (let i = 0; i < ids.length; i += TAILLE_PAQUET_IDENTIFIANTS) {
    const paquet = ids.slice(i, i + TAILLE_PAQUET_IDENTIFIANTS);
    const lu = await lireToutesLesPages<T>((debut, fin) => page(paquet, debut, fin), cle);
    if (lu.echec) return null;
    lignes.push(...lu.lignes);
  }
  return lignes;
}

/** Les détenteurs d'un lot de l'espace, pour le choix de la personne qui exerce la location meublée. */
export async function lireDetenteurs(supabase: SupabaseClient, orgId: string): Promise<DetenteurLmnp[] | null> {
  const { data, error } = await supabase.from("detentions").select("person_id").eq("organization_id", orgId).limit(1000);
  if (error || !data || data.length >= 1000) return null;
  const ids = [...new Set(data.map(d => d.person_id as string))];
  const personnes = await lireParIdentifiants(ids, paquet => supabase.from("persons").select("id, nom, prenom, qualite").eq("organization_id", orgId).in("id", paquet));
  if (personnes.error || personnes.tronquee) return null;
  return (personnes.data ?? []).map(p => ({ id: p.id as string, nom: [p.prenom, p.nom].filter(Boolean).join(" "), qualite: (p.qualite as string | null) ?? null }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/** `enregistreeLe` : la date de la dernière version ; `null` tant que le détenteur n'a rien enregistré (convention d'un nouveau plan). */
export type ConventionDuDetenteur = { convention: ConventionJours; enregistreeLe: string | null };

/**
 * La convention de décompte des jours du détenteur (30/11/2026) : la dernière version enregistrée ; à défaut, celle d'un
 * nouveau plan (360 jours). `null` : lecture impossible ou valeur inattendue — l'appelant n'affiche alors aucun montant,
 * plutôt qu'un calcul fait avec une autre convention que celle du plan.
 */
export async function lireConventionJours(supabase: SupabaseClient, orgId: string, personId: string): Promise<ConventionDuDetenteur | null> {
  const { data, error } = await supabase.from("lmnp_conventions_jours").select("convention, version, cree_le")
    .eq("organization_id", orgId).eq("person_id", personId).order("version", { ascending: false }).limit(1);
  if (error || !data) return null;
  const derniere = data[0];
  if (!derniere) return { convention: CONVENTION_JOURS_PAR_DEFAUT, enregistreeLe: null };
  if (derniere.convention !== "jours_exacts" && derniere.convention !== "annee_360") return null;
  return { convention: derniere.convention, enregistreeLe: typeof derniere.cree_le === "string" ? derniere.cree_le : null };
}

/** Les années pour lesquelles le loueur a saisi ses reports ; null si la lecture échoue. */
export async function lireAnneesReports(supabase: SupabaseClient, orgId: string, personId: string): Promise<number[] | null> {
  const { data, error } = await supabase.from("lmnp_reports_initiaux").select("annee").eq("organization_id", orgId).eq("person_id", personId).limit(1000);
  if (error || !data || data.length >= 1000) return null;
  return [...new Set(data.map(r => Number(r.annee)))];
}

/** Profil fiscal du détenteur par année (dernière version) ; null si la lecture échoue. */
export async function lireProfilsFiscaux(supabase: SupabaseClient, orgId: string, personId: string): Promise<Map<number, ProfilAnnee> | null> {
  const { data, error } = await supabase.from("fiscal_profils_detenteurs").select("annee, version, imposition, location_meublee")
    .eq("organization_id", orgId).eq("person_id", personId).order("version", { ascending: false }).limit(1000);
  if (error || !data || data.length >= 1000) return null;
  const profils = new Map<number, ProfilAnnee>();
  for (const p of data) if (!profils.has(p.annee)) profils.set(p.annee, { imposition: p.imposition, locationMeublee: p.location_meublee });
  return profils;
}

export async function lireDonneesLmnp(supabase: SupabaseClient, orgId: string, personId: string, debut: number, fin: number): Promise<LectureLmnp> {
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
  const biens = [...new Set(lotIds.map(id => infos.get(id)?.bien_id).filter((x): x is string => Boolean(x)))];

  const [exercices, baux, registre, reportsLus, chargesLues] = await Promise.all([
    lireParIdentifiants(lotIds, paquet => supabase.from("fiscal_exercices_lots").select("lot_id, annee, version, periodes")
      .eq("organization_id", orgId).in("lot_id", paquet).gte("annee", debut).lte("annee", fin).order("version", { ascending: false })),
    lireParIdentifiants(lotIds, paquet => supabase.from("baux").select("id, lot_id, date_debut, date_fin, loyers_suivis_depuis").eq("organization_id", orgId).in("lot_id", paquet)),
    lireToutesLesPages<Record<string, unknown>>((a, b) => supabase.from("lmnp_immobilisations")
      .select("id, person_id, lot_id, nature, libelle, valeur_cents, acquis_le, mise_en_service, duree_annees, sortie_le", { count: "exact" })
      .eq("organization_id", orgId).eq("person_id", personId).is("retiree_le", null).order("id").range(a, b), l => String(l.id)),
    supabase.from("lmnp_reports_initiaux").select("annee, version, amortissements_differes_cents, deficits, justification")
      .eq("organization_id", orgId).eq("person_id", personId).order("version", { ascending: false }).limit(1000),
    lireToutesLesPages<{ id: string; annee: number; libelle: string; montant_cents: number | string }>((a, b) => supabase.from("lmnp_charges_activite")
      .select("id, annee, libelle, montant_cents", { count: "exact" }).eq("organization_id", orgId).eq("person_id", personId)
      .is("retiree_le", null).gte("annee", debut).lte("annee", fin).order("id").range(a, b), l => l.id),
  ]);
  if (reportsLus.error || !reportsLus.data || reportsLus.data.length >= 1000) return echec("les reports saisis");
  if (chargesLues.echec) return echec("les frais de l’activité");
  const reports = new Map<number, ReportsInitiaux>();
  for (const r of reportsLus.data) {
    if (reports.has(r.annee)) continue;
    const deficits = (Array.isArray(r.deficits) ? r.deficits : []) as { annee: number; montant_cents: number }[];
    reports.set(r.annee, { annee: r.annee, amortissementsDifferesCents: Number(r.amortissements_differes_cents), justification: r.justification,
      deficits: deficits.map(d => ({ annee: Number(d.annee), montantCents: Number(d.montant_cents) })) });
  }
  if (exercices.error || exercices.tronquee) return echec("les régimes fiscaux confirmés");
  if (baux.error || baux.tronquee) return echec("les baux");
  if (registre.echec) return echec("le registre des immobilisations");

  // Dernière version confirmée par lot et par année : ses périodes « meublé », avec leur quote-part.
  const periodesParAnnee = new Map<number, Map<string, PeriodeMeublee[]>>();
  for (const x of exercices.data ?? []) {
    const parLot = periodesParAnnee.get(x.annee) ?? new Map<string, PeriodeMeublee[]>();
    if (parLot.has(x.lot_id)) continue;
    const periodes = (Array.isArray(x.periodes) ? x.periodes : []) as { debut: string; fin: string; regime: string; quote_part?: number | string }[];
    parLot.set(x.lot_id, periodes.filter(p => p.regime === "meuble").map(p => ({ debut: p.debut, fin: p.fin, quotePart: p.quote_part == null ? undefined : Number(p.quote_part) })));
    periodesParAnnee.set(x.annee, parLot);
  }

  const lotDuBail = new Map((baux.data ?? []).map(b => [b.id as string, { lot: b.lot_id as string, debut: b.date_debut as string | null, fin: b.date_fin as string | null }]));
  const appelsLus = await lirePaquetsPagines<{ id: string; bail_id: string; periode: string; montant_du: number | string }>([...lotDuBail.keys()], (paquet, a, b) => supabase.from("appels_loyer")
    .select("id, bail_id, periode, montant_du", { count: "exact" }).eq("organization_id", orgId).in("bail_id", paquet)
    .gte("periode", debutDate).lte("periode", finDate).order("id").range(a, b), l => l.id);
  if (!appelsLus) return echec("les appels de loyer");
  // Comme etat_loyers_bail_brut : un terme postérieur au mois de fin du bail n'est pas dû.
  const appels: AppelLmnp[] = appelsLus.flatMap(a => {
    const bail = lotDuBail.get(a.bail_id);
    if (!bail) return [];
    const nonDu = bail.fin && a.periode.slice(0, 7) > bail.fin.slice(0, 7);
    return [{ lotId: bail.lot, periode: a.periode, montantDu: nonDu ? 0 : a.montant_du, bailDebut: bail.debut, bailFin: bail.fin }];
  });

  const regularisationsLues = await lirePaquetsPagines<{ id: string; bail_id: string; ecart: number | string; date_emission: string | null; created_at: string }>([...lotDuBail.keys()], (paquet, a, b) => supabase.from("regularisations_charges")
    .select("id, bail_id, ecart, date_emission, created_at", { count: "exact" }).eq("organization_id", orgId).in("bail_id", paquet).order("id").range(a, b), l => l.id);
  if (!regularisationsLues) return echec("les régularisations de charges");
  const regularisations: RegularisationLmnp[] = regularisationsLues.flatMap(r => {
    const bail = lotDuBail.get(r.bail_id);
    const date = r.date_emission ?? r.created_at?.slice(0, 10);
    if (!bail || !date || date < debutDate || date > finDate) return [];
    return [{ lotId: bail.lot, dateEmission: date, ecartCents: Math.round(Number(r.ecart) * 100) }];
  });

  type LigneJournal = { id: string; lot_id: string | null; bien_id: string | null; categorie: string | null; sens: string; montant: number | string; date_piece: string; contre_ecriture_de: string | null; libelle: string | null };
  const journal = await lirePaquetsPagines<LigneJournal>(biens, (paquet, a, b) => supabase.from("journal_par_bien")
    .select("id, lot_id, bien_id, categorie, sens, montant, date_piece, contre_ecriture_de, libelle", { count: "exact" })
    .eq("organization_id", orgId).in("bien_id", paquet).gte("date_piece", debutDate).lte("date_piece", finDate).order("id").range(a, b), l => l.id);
  if (!journal) return echec("les écritures du livre");
  const ecritures: EcritureLmnp[] = journal.map(e => ({
    id: e.id, lotId: e.lot_id, bienId: e.bien_id, categorie: e.categorie ?? "", sens: e.sens, montant: e.montant,
    datePiece: e.date_piece, contreEcritureDe: e.contre_ecriture_de, libelle: e.libelle,
  }));

  const pieces = [...new Set(ecritures.map(e => e.contreEcritureDe ?? e.id))];
  const classementsLus = await lireParIdentifiants(pieces, paquet => supabase.from("lmnp_classements_ecritures")
    .select("ecriture_id, classement, version").eq("organization_id", orgId).in("ecriture_id", paquet).order("version", { ascending: false }));
  if (classementsLus.error || classementsLus.tronquee) return echec("les classements des dépenses");
  const classements = new Map<string, Classement>();
  for (const c of classementsLus.data ?? []) if (!classements.has(c.ecriture_id)) classements.set(c.ecriture_id, c.classement as Classement);

  const suivisDepuis = new Map<string, string[]>();
  for (const b of baux.data ?? []) if (b.loyers_suivis_depuis) suivisDepuis.set(b.lot_id, [...(suivisDepuis.get(b.lot_id) ?? []), b.loyers_suivis_depuis]);
  const lots: LotLmnp[] = lotIds.flatMap(id => {
    const l = infos.get(id);
    if (!l) return [];
    return [{
      id, nom: l.nom, bienId: l.bien_id, meubleSelonFiche: Boolean(l.meuble), periodesMeublees: null,
      detentions: detentions.filter(d => d.lot_id === id).map(d => ({ du: d.date_debut, au: d.date_fin, quotePart: Number(d.quote_part) })),
      loyersSuivisDepuis: suivisDepuis.get(id) ?? [],
    }];
  });

  return {
    ok: true, lots, lotsParBien, periodesParAnnee, appels, ecritures, classements, reports, regularisations,
    chargesActivite: chargesLues.lignes.map(c => ({ id: c.id, annee: c.annee, libelle: c.libelle, montantCents: Number(c.montant_cents) })),
    registre: registre.lignes.map(r => ({
      id: String(r.id), personId: String(r.person_id), lotId: String(r.lot_id), lotNom: infos.get(String(r.lot_id))?.nom ?? "Logement",
      nature: r.nature as NatureImmobilisation, libelle: String(r.libelle), valeurCents: Number(r.valeur_cents),
      acquisLe: String(r.acquis_le), miseEnService: String(r.mise_en_service),
      dureeAnnees: r.duree_annees == null ? null : Number(r.duree_annees), sortieLe: (r.sortie_le as string | null) ?? null,
    })),
  };
}

/** Les lots avec les périodes meublées confirmées de l'année (null si l'année n'est pas confirmée pour ce lot). */
export function lotsDeLAnnee(lecture: DonneesLmnp, annee: number): LotLmnp[] {
  const parLot = lecture.periodesParAnnee.get(annee);
  return lecture.lots.map(l => ({ ...l, periodesMeublees: parLot?.get(l.id) ?? null }));
}
