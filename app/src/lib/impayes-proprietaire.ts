import type { SupabaseClient } from "@supabase/supabase-js";
import { lireRappelsLoyers, type RappelLoyer } from "@/lib/rappels-loyers";
import { titulaireDuLoyer, type PeriodeDetention } from "@/lib/entites-patrimoine";
import { creanceDecompte } from "@/lib/creance-decompte";

/**
 * « Qui me doit quoi, depuis quand » (audit des écrans du 05/12/2026, P-13, point 7 du plan). Finances ne répondait que
 * « combien en décembre » : 1 680 € de retard d'une locataire tenaient dans un « dette antérieure » replié, et les 560 €
 * d'un locataire parti n'apparaissaient nulle part. Deux sources, sans nouveau calcul :
 *  - les termes échus (avant aujourd'hui) non couverts des baux en cours, en préavis ou terminés sans décompte finalisé :
 *    les mêmes lignes que « Avez-vous reçu vos loyers ? » (rappels_loyers_proprietaire) ;
 *  - le solde négatif d'un décompte de départ finalisé : ce qui reste dû y est repris (statut « au_decompte »), il ne se
 *    réclame plus comme loyer mais reste une créance sur le locataire parti.
 * Un terme dû aujourd'hui n'est pas un impayé : le locataire a la journée.
 *
 * Chaque échéance impayée revient au détenteur du lot avec la règle du tableau des loyers (titulaireDuLoyer), à partir
 * de la PÉRIODE du loyer et de sa date d'échéance : après une cession, le même retard ne s'affiche plus en nom propre ET
 * dans la SCI (contre-vérification de Codex du 05/12). Une échéance dont la détention ne permet pas de le dire (cession
 * dans le mois, détention partagée, loyer payable à terme échu dont l'échéance tombe le mois suivant : contre-vérification
 * du 06/12) n'est attribuée à personne : elle est « à rattacher », des deux côtés de la page.
 */
export type PartImpaye = { titulaire: string | null; reste: number; depuis: string; termes: number };

export type Impaye = {
  bail_id: string;
  lot_id: string | null;
  locataire: string | null;
  lot_nom: string;
  /** Montant dû, en euros. */
  reste: number;
  /** L'échéance impayée la plus ancienne (AAAA-MM-JJ). */
  depuis: string;
  /** Termes échus non couverts ; 0 pour un décompte dont la créance ne vient pas de loyers. */
  termes: number;
  bailTermine: boolean;
  /** Date d'émission du décompte de départ finalisé qui reprend la créance, sinon null. */
  decompte: string | null;
  /** Le même reste, par détenteur du lot à la date des échéances. */
  parts: PartImpaye[];
};

const centimes = (v: number | string) => Math.round(Number(v) * 100);

type TermeLu = { periode?: string | null; date_echeance: string; montant_du: number | string; montant_couvert: number | string };

/** Un terme échu (avant aujourd'hui) et non couvert : sa date, le mois de son loyer et ce qui reste dû, en centimes ; sinon null. */
function termeImpaye(l: TermeLu, aujourdHui: string) {
  const echeance = l.date_echeance.slice(0, 10);
  const du = centimes(l.montant_du) - centimes(l.montant_couvert);
  return echeance < aujourdHui && du > 0 ? { echeance, mois: moisDuLoyer(l), du } : null;
}

/** Le mois dont le terme est le loyer (sa période), comme le tableau des loyers ; à défaut, celui de l'échéance. */
const moisDuLoyer = (l: Pick<TermeLu, "periode" | "date_echeance">) => (l.periode || l.date_echeance).slice(0, 7);

/** Les termes échus non couverts, par bail, du plus ancien retard au plus récent. */
export function regrouperImpayes(lignes: RappelLoyer[], aujourdHui: string): Omit<Impaye, "lot_id" | "bailTermine" | "parts">[] {
  const parBail = new Map<string, Omit<Impaye, "lot_id" | "bailTermine" | "parts"> & { cents: number }>();
  for (const l of lignes) {
    const terme = termeImpaye(l, aujourdHui);
    if (!terme) continue;
    const { echeance, du } = terme;
    const courant = parBail.get(l.bail_id);
    if (courant) {
      courant.cents += du; courant.termes += 1;
      if (echeance < courant.depuis) courant.depuis = echeance;
    } else parBail.set(l.bail_id, { bail_id: l.bail_id, locataire: l.locataire, lot_nom: l.lot_nom, reste: 0, cents: du, depuis: echeance, termes: 1, decompte: null });
  }
  return [...parBail.values()].map(({ cents, ...i }) => ({ ...i, reste: cents / 100 }));
}

/** Les échéances (date, mois du loyer, centimes) réparties par détenteur du lot ; null : à rattacher. */
function repartir(echeances: { echeance: string; mois: string; du: number }[], periodesDuLot: PeriodeDetention[]): PartImpaye[] {
  const parts = new Map<string | null, PartImpaye & { cents: number }>();
  for (const { echeance, mois, du } of echeances) {
    const titulaire = titulaireDuLoyer(periodesDuLot, mois, echeance);
    const part = parts.get(titulaire);
    if (part) { part.cents += du; part.termes += 1; if (echeance < part.depuis) part.depuis = echeance; }
    else parts.set(titulaire, { titulaire, reste: 0, cents: du, depuis: echeance, termes: 1 });
  }
  return [...parts.values()].map(({ cents, ...p }) => ({ ...p, reste: cents / 100 }));
}

/**
 * Ce que le bloc montre pour la sélection de Finances. Un bien choisi : ses lots. Un patrimoine choisi : la part de
 * chaque impayé qui lui revient (détenteur du lot à la date des échéances), et à part ce qui reste « à rattacher » sur
 * ses lots ; jamais un même retard compté pour deux patrimoines.
 */
export function impayesDeLaSelection(impayes: Impaye[], { lots, entite }: {
  lots: Set<string> | null; entite: { id: string; lots: string[] } | null;
}): { impayes: Impaye[]; aRattacher: Impaye[] } {
  const duBien = lots ? impayes.filter(i => i.lot_id !== null && lots.has(i.lot_id)) : impayes;
  if (!entite) return { impayes: duBien, aRattacher: [] };
  const avecPart = (i: Impaye, p: PartImpaye): Impaye => ({ ...i, reste: p.reste, depuis: p.depuis, termes: p.termes, parts: [p] });
  const siens = duBien.flatMap(i => i.parts.filter(p => p.titulaire === entite.id).map(p => avecPart(i, p)));
  const aRattacher = duBien.filter(i => i.lot_id !== null && entite.lots.includes(i.lot_id))
    .flatMap(i => i.parts.filter(p => p.titulaire === null).map(p => avecPart(i, p)));
  return { impayes: trierImpayes(siens), aRattacher: trierImpayes(aRattacher) };
}

export const trierImpayes = (impayes: Impaye[]) => [...impayes].sort((a, b) =>
  a.depuis.localeCompare(b.depuis) || b.reste - a.reste || a.bail_id.localeCompare(b.bail_id));

/** Une lecture qui échoue, ou lève, se dit « impossible de vérifier » : elle ne fait jamais tomber l'écran des finances. */
export async function lireImpayesProprietaire(supabase: SupabaseClient, orgId: string, aujourdHui: string): Promise<{ impayes: Impaye[]; erreur: boolean }> {
  try { return await lireImpayes(supabase, orgId, aujourdHui); } catch { return { impayes: [], erreur: true }; }
}

/**
 * Chaque lecture lancée en parallèle passe par ici : un client qui lève sur-le-champ (au lieu de rendre une erreur)
 * devient un rejet que Promise.all reçoit. Sans cela, la lecture déjà partie restait un rejet orphelin
 * (contre-vérification de Codex du 05/12, point 4).
 */
const lecture = <T,>(lancer: () => PromiseLike<T> | T): Promise<T> => Promise.resolve().then(lancer);

async function lireImpayes(supabase: SupabaseClient, orgId: string, aujourdHui: string): Promise<{ impayes: Impaye[]; erreur: boolean }> {
  const [loyers, restitutions] = await Promise.all([
    lecture(() => lireRappelsLoyers(supabase, orgId)),
    lecture(() => supabase.from("restitutions").select("bail_id,solde,date_emission,montants_arretes_le")
      .eq("organization_id", orgId).eq("statut", "finalise").lt("solde", 0).limit(500)),
  ]);
  if (loyers.error || restitutions.error) return { impayes: [], erreur: true };
  const enCours = regrouperImpayes(loyers.lignes, aujourdHui);
  type Decompte = { bail_id: string; solde: number | string; date_emission: string | null; montants_arretes_le?: string | null; reste: number };
  // Audit du 10/12 (FIN-03) : la créance d'un décompte se dit à ce qu'il en reste — créance figée moins les
  // encaissements enregistrés depuis l'arrêté des montants (lib/creance-decompte.ts). Réglée, elle ne figure plus.
  const finalises = ((restitutions.data ?? []) as Omit<Decompte, "reste">[]);
  const arretes = finalises.flatMap(d => d.montants_arretes_le ? [d.montants_arretes_le] : []).sort();
  const recus: { bail_id: string; montant: number | string; created_at: string }[] = [];
  if (arretes.length) {
    const bauxDecomptes = [...new Set(finalises.map(d => d.bail_id))];
    for (let i = 0; i < bauxDecomptes.length; i += 100) {
      const { data, error } = await supabase.from("encaissements").select("bail_id,montant,created_at")
        .eq("organization_id", orgId).in("bail_id", bauxDecomptes.slice(i, i + 100)).gte("created_at", arretes[0]).limit(1000);
      if (error || (data?.length ?? 0) >= 1000) return { impayes: [], erreur: true };
      recus.push(...((data ?? []) as typeof recus));
    }
  }
  const decomptes: Decompte[] = finalises
    .map(d => ({ ...d, reste: creanceDecompte({ ...d, statut: "finalise" }, recus.filter(e => e.bail_id === d.bail_id))?.reste ?? 0 }))
    .filter(d => d.reste > 0);
  const ids = [...new Set([...enCours.map(i => i.bail_id), ...decomptes.map(d => d.bail_id)])];
  if (!ids.length) return { impayes: [], erreur: false };

  type Bail = { id: string; lot_id: string; etat: string; locataire_principal: string | null; date_fin: string | null };
  const baux = new Map<string, Bail>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("baux").select("id,lot_id,etat,locataire_principal,date_fin")
      .eq("organization_id", orgId).in("id", ids.slice(i, i + 100));
    if (error) return { impayes: [], erreur: true };
    for (const b of (data ?? []) as Bail[]) baux.set(b.id, b);
  }

  // Les détentions des lots concernés, toutes années : un retard ancien revient à qui détenait le lot à son échéance.
  const lotsConcernes = [...new Set([...baux.values()].map(b => b.lot_id))];
  const periodes = new Map<string, PeriodeDetention[]>();
  for (let i = 0; i < lotsConcernes.length; i += 100) {
    const { data, error } = await supabase.from("detentions").select("lot_id,date_debut,date_fin,quote_part,person_id")
      .eq("organization_id", orgId).in("lot_id", lotsConcernes.slice(i, i + 100)).limit(1000);
    if (error || (data?.length ?? 0) >= 1000) return { impayes: [], erreur: true };
    for (const d of (data ?? []) as (Omit<PeriodeDetention, "titulaire"> & { person_id: string })[]) {
      const { person_id, ...periode } = d;
      periodes.set(d.lot_id, [...(periodes.get(d.lot_id) ?? []), { ...periode, titulaire: person_id }]);
    }
  }
  const echeancesParBail = Map.groupBy(loyers.lignes.flatMap(l => {
    const terme = termeImpaye(l, aujourdHui);
    return terme ? [{ bail_id: l.bail_id, ...terme }] : [];
  }), t => t.bail_id);

  // Le locataire parti n'est plus dans les rappels : son nom, son logement et sa première échéance restée due se lisent
  // à part, pour ses seuls baux (quelques-uns au plus).
  const bauxDecompte = decomptes.map(d => baux.get(d.bail_id)).filter(b => b !== undefined);
  const lotIds = [...new Set(bauxDecompte.map(b => b.lot_id))];
  const personIds = [...new Set(bauxDecompte.flatMap(b => b.locataire_principal ? [b.locataire_principal] : []))];
  const [lots, personnes, termes] = await Promise.all([
    lotIds.length ? lecture(() => supabase.from("lots").select("id,nom").eq("organization_id", orgId).in("id", lotIds)) : { data: [], error: null },
    personIds.length ? lecture(() => supabase.from("persons").select("id,nom,prenom").eq("organization_id", orgId).in("id", personIds)) : { data: [], error: null },
    Promise.all(decomptes.map(d => lecture(() => supabase.rpc("etat_loyers_bail", { p_bail: d.bail_id })))),
  ]);
  if (lots.error || personnes.error || termes.some(t => t.error)) return { impayes: [], erreur: true };
  const nomsLots = new Map(((lots.data ?? []) as { id: string; nom: string }[]).map(l => [l.id, l.nom]));
  const noms = new Map(((personnes.data ?? []) as { id: string; nom: string; prenom: string | null }[])
    .map(p => [p.id, [p.prenom, p.nom].filter(Boolean).join(" ") || null]));

  const impayes: Impaye[] = enCours.map(i => {
    const bail = baux.get(i.bail_id);
    return { ...i, lot_id: bail?.lot_id ?? null, bailTermine: bail?.etat === "termine",
      parts: repartir(echeancesParBail.get(i.bail_id) ?? [], bail ? periodes.get(bail.lot_id) ?? [] : []) };
  });
  decomptes.forEach((d, n) => {
    const bail = baux.get(d.bail_id);
    if (!bail) return;
    const restes = ((termes[n].data ?? []) as TermeLu[])
      .filter(t => centimes(t.montant_du) > centimes(t.montant_couvert));
    const premier = restes.map(t => t.date_echeance.slice(0, 10)).sort()[0];
    const reste = d.reste;
    const depuis = premier ?? d.date_emission ?? aujourdHui;
    // La créance du décompte revient au détenteur des échéances restées dues s'il est le même pour toutes ; sans
    // échéance due (réparations), à celui de la fin du bail. Sinon, elle est à rattacher.
    const fin = bail.date_fin ?? d.date_emission ?? aujourdHui;
    const echeances = restes.length ? restes.map(t => ({ echeance: t.date_echeance.slice(0, 10), mois: moisDuLoyer(t), du: 1 }))
      : [{ echeance: fin, mois: fin.slice(0, 7), du: 1 }];
    const titulaires = new Set(repartir(echeances, periodes.get(bail.lot_id) ?? []).map(p => p.titulaire));
    impayes.push({ bail_id: d.bail_id, lot_id: bail.lot_id, locataire: bail.locataire_principal ? noms.get(bail.locataire_principal) ?? null : null,
      lot_nom: nomsLots.get(bail.lot_id) ?? "Logement", reste, depuis, termes: restes.length, bailTermine: true, decompte: d.date_emission,
      parts: [{ titulaire: titulaires.size === 1 ? [...titulaires][0] : null, reste, depuis, termes: restes.length }] });
  });
  return { impayes: trierImpayes(impayes), erreur: false };
}
