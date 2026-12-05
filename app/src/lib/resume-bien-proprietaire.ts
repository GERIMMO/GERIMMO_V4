// Audit des écrans du 05/12/2026, P-08 et P-09 (n° 8 des points à décider, accord du dirigeant le 05/12 : « Ok pour le
// plan »). La liste « Biens & locations » du propriétaire ne donnait que le nom, l'adresse et « 4 lots » : rien sur la SCI
// qui détient le bien, l'occupation, le préavis ou l'impayé. Un propriétaire qui a une SCI doit voir d'un coup d'œil quel
// bien est à qui, et lequel pose problème.

type Personne = { nom: string; prenom: string | null };
export type DetentionNommee = { lot_id: string; person: Personne | Personne[] | null };

/** Les détenteurs en cours des lots donnés, sans doublon, dans l'ordre de lecture. */
export function detenteursDesLots(lots: readonly string[], detentions: readonly DetentionNommee[]): string[] {
  const dansLeBien = new Set(lots);
  const noms: string[] = [];
  for (const d of detentions) {
    if (!dansLeBien.has(d.lot_id)) continue;
    const p = Array.isArray(d.person) ? d.person[0] : d.person;
    const nom = p ? [p.prenom, p.nom].filter(Boolean).join(" ").trim() : "";
    if (nom && !noms.includes(nom)) noms.push(nom);
  }
  return noms;
}

/** « Détenu par SCI Les Tilleuls », « Détenu par Karim Benali et SCI Les Tilleuls » ; rien si personne n'est connu. */
export function texteDetenteurs(noms: readonly string[]): string | null {
  if (!noms.length) return null;
  const liste = noms.length === 1 ? noms[0] : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
  return `Détenu par ${liste}`;
}

/** Un lot occupé : loué, ou loué avec un congé donné (préavis). */
export const lotOccupe = (etat: string) => etat === "loue" || etat === "preavis";

/** « Loué » / « Non loué » pour un bien d'un seul lot, « 3/4 loués » au-delà. */
export function texteOccupation(etats: readonly string[]): string {
  const loues = etats.filter(lotOccupe).length;
  if (etats.length === 1) return loues ? "Loué" : "Non loué";
  return `${loues}/${etats.length} loué${loues > 1 ? "s" : ""}`;
}

/**
 * L'impayé échu de chaque bien, en centimes, à partir des retards par bail (`chargerRetardsARelancer`) et du lot de
 * chaque bail. Un bien sans retard n'apparaît pas.
 */
export function impayesParBien(
  retards: readonly { bail_id: string; reste: number }[],
  lotDuBail: ReadonlyMap<string, string>,
  bienDuLot: ReadonlyMap<string, string>
): Map<string, number> {
  const parBien = new Map<string, number>();
  for (const r of retards) {
    const lot = lotDuBail.get(r.bail_id);
    const bien = lot ? bienDuLot.get(lot) : undefined;
    if (!bien || r.reste <= 0) continue;
    parBien.set(bien, (parBien.get(bien) ?? 0) + r.reste);
  }
  return parBien;
}
