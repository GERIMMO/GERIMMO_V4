import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { libelleCategorieEcriture } from "@/lib/categories-ecriture";
import { lireEntitesPatrimoine, livreDuTitulaire } from "@/lib/entites-patrimoine";
import type { EcheanceAgenda } from "@/lib/echeances-agenda";
import { lireLivreFinances, resumerLivre, type EcritureFinances } from "@/lib/finances";
import { lireToutesLesPages } from "@/lib/lecture-complete";

// Les lectures des cartes du tableau de bord du propriétaire (maquette validée le 30/12/2026). Aucun calcul nouveau : le
// livre et ses exclusions sont ceux de l'écran Finances, les échéances ceux de l'agenda. Une lecture en échec rend `null`,
// jamais zéro.

export type PosteDepense = { libelle: string; montant: number };
export type PeriodeFinances = { recettes: number; depenses: number; postes: PosteDepense[] };
export type FinancesAnnee = { mois: PeriodeFinances; annee: PeriodeFinances; barres: { recettes: number; depenses: number }[] };

const centimes = (e: EcritureFinances) => Math.round(Number(e.montant) * 100);

function resumerPeriode(lignes: EcritureFinances[]): PeriodeFinances {
  let recettes = 0, depenses = 0;
  const postes = new Map<string, number>();
  for (const e of lignes) {
    if (e.sens === "recette") { recettes += centimes(e); continue; }
    if (e.sens !== "depense") continue;
    depenses += centimes(e);
    const libelle = libelleCategorieEcriture(e.categorie);
    postes.set(libelle, (postes.get(libelle) ?? 0) + centimes(e));
  }
  const tries = [...postes].map(([libelle, montant]) => ({ libelle, montant })).sort((a, b) => b.montant - a.montant || a.libelle.localeCompare(b.libelle, "fr"));
  // Quatre postes au plus : au-delà, le reste se réunit et le total reste celui du livre.
  const visibles = tries.length > 4 ? [...tries.slice(0, 3), { libelle: "Autres dépenses", montant: tries.slice(3).reduce((s, p) => s + p.montant, 0) }] : tries;
  return { recettes: recettes / 100, depenses: depenses / 100, postes: visibles.map(p => ({ ...p, montant: p.montant / 100 })) };
}

export function resumerFinancesAnnee(livre: EcritureFinances[], aujourdHui: string): FinancesAnnee {
  return resumerOperations(resumerLivre(livre, Number(aujourdHui.slice(0, 4)), null).lignes, aujourdHui);
}

/** Les opérations déjà retenues d'une année, réparties par mois. */
export function resumerOperations(lignes: EcritureFinances[], aujourdHui: string): FinancesAnnee {
  const parMois = Map.groupBy(lignes, e => Number(e.date_imputation.slice(5, 7)));
  return {
    mois: resumerPeriode(parMois.get(Number(aujourdHui.slice(5, 7))) ?? []),
    annee: resumerPeriode(lignes),
    barres: Array.from({ length: 12 }, (_, i) => {
      const { recettes, depenses } = resumerPeriode(parMois.get(i + 1) ?? []);
      return { recettes, depenses };
    }),
  };
}

export const lireFinancesAnnee = cache(async (db: SupabaseClient, orgId: string, aujourdHui: string, detenteur: string | null = null): Promise<FinancesAnnee | null> => {
  if (!detenteur) {
    const { lignes, error } = await lireLivreFinances(db, orgId);
    return error ? null : resumerFinancesAnnee(lignes, aujourdHui);
  }
  // Un détenteur choisi : la même attribution que l'écran Finances, à la date de chaque opération.
  const annee = Number(aujourdHui.slice(0, 4));
  const [{ lignes, error }, patrimoine, lots] = await Promise.all([
    lireLivreFinances(db, orgId), lireEntitesPatrimoine(db, orgId, annee),
    lireToutesLesPages<{ id: string; bien_id: string }>((debut, fin) => db.from("lots").select("id,bien_id", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin), l => l.id),
  ]);
  const entite = patrimoine.entites.find(e => e.id === detenteur);
  if (error || patrimoine.erreur || lots.echec || !entite) return null;
  return resumerOperations(livreDuTitulaire(lignes, annee, entite, patrimoine.periodes, lots.lignes), aujourdHui);
});

export type BienAccueil = { id: string; nom: string; city: string | null };
export const lireBiensAccueil = cache(async (db: SupabaseClient, orgId: string): Promise<BienAccueil[] | null> => {
  // Une rupture de transport ne fait pas tomber le tableau de bord : le nom du bien manque, les loyers et les tâches restent.
  try {
    const r = await lireToutesLesPages<BienAccueil>((debut, fin) => db.from("biens").select("id,nom,city", { count: "exact" })
      .eq("organization_id", orgId).is("archived_at", null).order("nom").order("id").range(debut, fin), b => b.id);
    return r.echec ? null : r.lignes;
  } catch {
    return null;
  }
});

export type LigneImmeuble = BienAccueil & { lots: number; loues: number; encaisse: number | null; reste: number | null };

/** Un immeuble par ligne : ses lots actifs, ceux qui ont un bail en cours, et les échéances du mois de ses lots. */
export function resumerImmeubles(
  biens: BienAccueil[],
  lots: { id: string; bien_id: string }[],
  lotsOccupes: ReadonlySet<string>,
  echeances: readonly { lot_id: string; montant_du: number | string; montant_couvert: number | string; statut?: string | null }[] | null,
): LigneImmeuble[] {
  const bienDuLot = new Map(lots.map(l => [l.id, l.bien_id]));
  const encaisse = new Map<string, number>(), reste = new Map<string, number>();
  for (const e of echeances ?? []) {
    const bien = bienDuLot.get(e.lot_id);
    if (!bien) continue;
    const du = Math.round(Number(e.montant_du) * 100), couvert = Math.min(du, Math.round(Number(e.montant_couvert) * 100));
    encaisse.set(bien, (encaisse.get(bien) ?? 0) + couvert);
    if (e.statut !== "au_decompte" && e.statut !== "non_du") reste.set(bien, (reste.get(bien) ?? 0) + du - couvert);
  }
  return biens.map(b => {
    const siens = lots.filter(l => l.bien_id === b.id);
    return { ...b, lots: siens.length, loues: siens.filter(l => lotsOccupes.has(l.id)).length,
      encaisse: echeances ? (encaisse.get(b.id) ?? 0) / 100 : null, reste: echeances ? (reste.get(b.id) ?? 0) / 100 : null };
  });
}

export type EcheanceAccueil = { cle: string; jour: string; titre: string; detail: string; aFaire: boolean; href: string };

/** Les prochaines dates de l'agenda : les loyers d'un même jour se lisent en une ligne, un loyer déjà reçu se tait. */
export function prochainesEcheances(liste: EcheanceAgenda[], aujourdHui: string, base: string, limite = 4): EcheanceAccueil[] {
  const venir = liste.filter(e => e.jour >= aujourdHui && !(e.nature === "loyer" && e.etat === "Reçu"));
  const groupes = Map.groupBy(venir, e => `${e.jour}|${e.nature}`);
  return [...groupes].sort(([a], [b]) => a.localeCompare(b)).slice(0, limite).map(([cle, g]) => {
    const [premiere] = g;
    if (g.length === 1) return { cle, jour: premiere.jour, titre: premiere.titre, detail: premiere.detail, aFaire: premiere.aFaire, href: premiere.href };
    return { cle, jour: premiere.jour, titre: premiere.nature === "loyer" ? `${g.length} loyers attendus` : `${premiere.titre} (${g.length})`,
      detail: `${g.length} logements`, aFaire: g.some(e => e.aFaire), href: `${base}/agenda?mois=${premiere.jour.slice(0, 7)}` };
  });
}
