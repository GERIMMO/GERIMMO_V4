import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";
import { titulaireDuLoyer, type PeriodeDetention } from "@/lib/entites-patrimoine";
import type { Impaye } from "@/lib/impayes-proprietaire";
import { eurCourt } from "@/lib/montant-court";

// Les loyers d'une année, un carré par mois (maquette validée le 30/12/2026) : la fiche en bref d'une personne et la grille
// de Finances. Les montants et les statuts sont ceux du quittancement ; rien n'est recalculé ici.

export const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
export type TermeDuMois = { periode: string; montant_du: number | string; montant_couvert: number | string; statut: string };
export type CaseLoyer = { etat: "recu" | "partiel" | "attendu" | "avenir" | "vide"; texte: string };

/** Les douze loyers de l'année, d'après les échéances du bail : un mois sans échéance n'est ni payé ni dû. */
export function loyersDeLAnnee(termes: readonly TermeDuMois[], annee: number): CaseLoyer[] {
  return MOIS.map((_, i) => {
    const duMois = termes.filter(t => t.periode.slice(0, 7) === `${annee}-${String(i + 1).padStart(2, "0")}` && t.statut !== "non_du" && t.statut !== "au_decompte");
    const du = duMois.reduce((s, t) => s + Math.round(Number(t.montant_du) * 100), 0), couvert = duMois.reduce((s, t) => s + Math.round(Number(t.montant_couvert) * 100), 0);
    if (du === 0) return { etat: "vide", texte: "aucune échéance suivie" };
    if (couvert >= du) return { etat: "recu", texte: "reçu" };
    if (couvert > 0) return { etat: "partiel", texte: `reste ${eurCourt((du - couvert) / 100)}` };
    return duMois.some(t => t.statut === "impaye") ? { etat: "attendu", texte: "attendu" } : { etat: "avenir", texte: "à venir" };
  });
}

/** « Décembre attendu, 2 mois payés en partie » ; rien si tout est reçu. */
export function phraseDesLoyers(cases: readonly CaseLoyer[]): string | null {
  const attendus = cases.flatMap((c, i) => c.etat === "attendu" ? [MOIS[i]] : []), partiels = cases.filter(c => c.etat === "partiel").length;
  const morceaux = [
    attendus.length === 0 ? null : attendus.length <= 2 ? `${attendus.map((m, i) => i ? m.toLowerCase() : m).join(" et ")} attendu${attendus.length > 1 ? "s" : ""}` : `${attendus.length} mois attendus`,
    partiels ? `${partiels} mois payé${partiels > 1 ? "s" : ""} en partie` : null,
  ].filter(Boolean);
  return morceaux.length ? morceaux.join(", ") : null;
}

export type LigneGrille = { bailId: string; locataire: string; lieu: string; cases: CaseLoyer[]; du: number };

/** Une ligne par bail, le plus en retard d'abord. `du` : l'impayé échu de toutes les années, celui de « Impayés à ce jour ». */
export function construireGrille(parMois: readonly (LigneQuittancement[] | null)[], annee: number, { lots, entiteId, periodes, impayes, bienDuLot, noms }: {
  /** Le périmètre choisi ; null : tout l'espace. */
  lots: ReadonlySet<string> | null; entiteId: string; periodes: readonly PeriodeDetention[];
  impayes: readonly Pick<Impaye, "bail_id" | "reste">[]; bienDuLot: ReadonlyMap<string, string>; noms?: ReadonlyMap<string, string>;
}): LigneGrille[] {
  const periodesParLot = Map.groupBy(periodes, p => p.lot_id);
  const baux = new Map<string, { locataire: string; lieu: string; termes: TermeDuMois[] }>();
  parMois.forEach((lignes, i) => {
    const mois = `${annee}-${String(i + 1).padStart(2, "0")}`;
    for (const l of lignes ?? []) {
      if (lots && !lots.has(l.lot_id)) continue;
      // Un mois où le lot a changé de mains n'est attribué à personne, comme dans le tableau du mois.
      if (entiteId && titulaireDuLoyer(periodesParLot.get(l.lot_id) ?? [], mois, `${mois}-01`) !== entiteId) continue;
      const bien = bienDuLot.get(l.lot_id);
      const suivi = baux.get(l.bail_id) ?? { locataire: noms?.get(l.bail_id) ?? l.locataire ?? "Locataire non renseigné", lieu: [l.lot_nom, bien !== l.lot_nom ? bien : null].filter(Boolean).join(", "), termes: [] };
      suivi.termes.push({ periode: `${mois}-01`, montant_du: l.montant_du, montant_couvert: l.montant_couvert, statut: l.statut });
      baux.set(l.bail_id, suivi);
    }
  });
  const dus = new Map(impayes.map(i => [i.bail_id, i.reste]));
  return [...baux].map(([bailId, b]) => ({ bailId, locataire: b.locataire, lieu: b.lieu, cases: loyersDeLAnnee(b.termes, annee), du: dus.get(bailId) ?? 0 }))
    .sort((a, b) => b.du - a.du || a.locataire.localeCompare(b.locataire, "fr") || a.bailId.localeCompare(b.bailId));
}
