import type { SupabaseClient } from "@supabase/supabase-js";
import { TYPES_BAIL, dateLimiteRevision, derniereDateAnniversaire } from "@/lib/baux";
import { diagnosticsExigibles, obligatoireEnDefaut, type DiagnosticDeposeMin } from "@/lib/diagnostics";
import { eurCourt } from "@/lib/montant-court";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { ETATS_LOT, estBienHabitation, formaterSurface } from "@/lib/parc";
import type { TacheAccueil } from "@/lib/taches-accueil-proprietaire";

// Biens et locations du propriétaire (maquette validée le 30/12/2026) : l'immeuble choisi, son tableau de lots et ce qui
// est en règle. Aucun calcul nouveau : le terme vient de la base (`terme_bail`), la révision et sa date limite de lib/baux,
// les diagnostics de lib/diagnostics, les relevés de lib/taches-consommations. Une lecture en échec rend « inconnu ».

export type Ton = "bon" | "attente" | "urgent" | "neutre";
export type PointDeRegle = { nom: string; etat: string; detail: string; ton: Ton };
export type BailDImmeuble = {
  id: string; etat: string; type: string; date_debut: string | null; date_fin: string | null;
  revision_irl: boolean | null; meuble_etudiant?: boolean | null;
};
/** `reconduit` : sans congé, le bail repart à son terme ; la date n'est alors pas une fin. */
export type ReperesBail = { fin: string | null; reconduit: boolean; revision: { texte: string; ton: Ton } | null };

/** « 14 juin 2028 » : le jour d'une date sans heure, sans décalage de fuseau. */
export function jourLu(iso: string, mois: "short" | "long" = "short"): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: mois, year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");
}

/** « T2, 41 m² » ; ce qui n'est pas renseigné ne s'invente pas. */
export function typeDuLot(lot: { pieces: number | null; surface_m2: number | null }): string {
  return [lot.pieces ? `T${lot.pieces}` : null, lot.surface_m2 !== null ? formaterSurface(lot.surface_m2) : null].filter(Boolean).join(", ");
}

/**
 * Un bail vide ou meublé se reconduit à son terme quand personne n'a donné congé : l'annoncer « qui finit » ferait croire
 * le logement bientôt libre. Il finit quand un congé a posé sa date de fin, ou quand il est étudiant (9 mois, sans
 * reconduction) : la règle de `terme_bail_calcule` et du récapitulatif du bail.
 */
export const seReconduit = (bail: Pick<BailDImmeuble, "etat" | "type" | "date_fin" | "meuble_etudiant">) =>
  !bail.date_fin && bail.etat !== "preavis" && !(bail.type !== "nu" && bail.meuble_etudiant);

/** Une fin de bail se signale dans les deux mois qui la précèdent ; au-delà, la date suffit. */
const JOURS_FIN_PROCHE = 60;
export const finProche = (fin: string | null, jour: string) => Boolean(fin && fin >= jour && (Date.parse(fin) - Date.parse(jour)) / 86400000 <= JOURS_FIN_PROCHE);

/** Ce qu'un propriétaire doit lire du lot en un mot. `retards` à `null` : les loyers dus n'ont pas pu être lus. */
export function etatDuLot({ etat, baux, retards, jour }: {
  etat: string; baux: readonly { id: string; etat: string; fin: string | null; reconduit: boolean }[]; retards: ReadonlyMap<string, number> | null; jour: string;
}): { texte: string; ton: Ton } {
  if (baux.length === 0) return etat === "disponible" ? { texte: "Libre", ton: "attente" } : { texte: ETATS_LOT[etat] ?? etat, ton: "neutre" };
  if (retards && baux.some(b => (retards.get(b.id) ?? 0) > 0)) return { texte: "Loyer attendu", ton: "urgent" };
  if (etat === "preavis" || baux.some(b => b.etat === "preavis")) return { texte: "Départ prévu", ton: "attente" };
  if (baux.some(b => !b.reconduit && finProche(b.fin, jour))) return { texte: "Fin de bail", ton: "attente" };
  return retards ? { texte: "À jour", ton: "bon" } : { texte: "Loyers non lus", ton: "attente" };
}

type EcheanceDuMois = { bail_id: string; montant_du: number | string; montant_couvert: number | string; statut?: string | null };

/** Le loyer du mois d'un bail : reçu, attendu, ou ce qu'il en reste. `lignes` à `null` : lecture en échec. */
export function loyerDuMois(bailId: string, lignes: readonly EcheanceDuMois[] | null, retards: ReadonlyMap<string, number> | null): { texte: string; ton: Ton } {
  if (!lignes) return { texte: "Non lu", ton: "attente" };
  let du = 0, couvert = 0;
  for (const l of lignes) {
    if (l.bail_id !== bailId || l.statut === "non_du" || l.statut === "au_decompte") continue;
    const montant = Math.round(Number(l.montant_du) * 100);
    du += montant; couvert += Math.min(montant, Math.round(Number(l.montant_couvert) * 100));
  }
  if (du === 0) return { texte: "Aucun loyer attendu", ton: "neutre" };
  if (couvert >= du) return { texte: "Reçu", ton: "bon" };
  const ton: Ton = (retards?.get(bailId) ?? 0) > 0 ? "urgent" : "attente";
  return { texte: couvert > 0 ? `Reste ${eurCourt((du - couvert) / 100)}` : "Attendu", ton };
}

/** Appels à `terme_bail` lancés ensemble (même plafond que l'agenda). */
const APPELS_SIMULTANES = 8;

function prochainAnniversaire(debut: string, jour: string): string | null {
  // La prochaine date anniversaire est la dernière atteinte un an plus tard.
  const [a, m, j] = jour.split("-").map(Number);
  const prochaine = derniereDateAnniversaire(debut, new Date(Date.UTC(a + 1, m - 1, j)).toISOString().slice(0, 10));
  return prochaine && prochaine > jour ? prochaine : null;
}

/** Où en est la révision du loyer : ce que la fiche du bail et le rappel de « À faire » disent, en une ligne. */
export function etatRevision(bail: BailDImmeuble, datesEffet: readonly string[], classeDpe: string | null, jour: string): { texte: string; ton: Ton } {
  if (!bail.revision_irl) return { texte: "Non prévue au bail", ton: "neutre" };
  if (classeDpe === "F" || classeDpe === "G") return { texte: `Bloquée, DPE ${classeDpe}`, ton: "attente" };
  const prevue = derniereDateAnniversaire(bail.date_debut, jour);
  const limite = prevue ? dateLimiteRevision(bail.date_debut, prevue) : null;
  if (prevue && limite && bail.etat === "actif" && !datesEffet.some(d => d.slice(0, 10) >= prevue && d.slice(0, 10) <= limite)) {
    return { texte: `Avant le ${jourLu(limite)}`, ton: "attente" };
  }
  const suivante = bail.date_debut ? prochainAnniversaire(bail.date_debut, jour) : null;
  return { texte: suivante ? `Le ${jourLu(suivante)}` : "Rien à faire", ton: "neutre" };
}

/** Le terme de chaque bail en cours : la date de fin inscrite, sinon le terme rendu par la base. `null` : non calculable ou illisible. */
export async function lireTermesDesBaux(db: SupabaseClient, baux: readonly Pick<BailDImmeuble, "id" | "date_debut" | "date_fin">[], jour: string): Promise<Map<string, string | null>> {
  const termes = new Map<string, string | null>();
  for (let i = 0; i < baux.length; i += APPELS_SIMULTANES) {
    await Promise.all(baux.slice(i, i + APPELS_SIMULTANES).map(async bail => {
      let fin = bail.date_fin?.slice(0, 10) ?? null;
      if (!fin && bail.date_debut) {
        try {
          const { data, error } = await db.rpc("terme_bail", { p_bail: bail.id, p_date: jour });
          if (error) console.error(`[parc] terme du bail ${bail.id} illisible : ${error.message}`);
          else if (typeof data === "string" && /^\d{4}-\d{2}-\d{2}/.test(data)) fin = data.slice(0, 10);
        } catch (e) {
          console.error(`[parc] terme du bail ${bail.id} illisible : ${e instanceof Error ? e.message : "erreur inconnue"}`);
        }
      }
      termes.set(bail.id, fin);
    }));
  }
  return termes;
}

/** Le terme et la révision de chaque bail en cours de l'immeuble. Révision à `null` : les révisions n'ont pas pu être lues. */
export async function lireReperesDesBaux(db: SupabaseClient, orgId: string, baux: readonly (BailDImmeuble & { classeDpe: string | null })[], jour: string): Promise<Map<string, ReperesBail>> {
  if (baux.length === 0) return new Map();
  const connus = new Set(baux.map(b => b.id));
  const [termes, revisions] = await Promise.all([
    lireTermesDesBaux(db, baux, jour),
    lireToutesLesPages<{ id: string; bail_id: string; date_effet: string }>((debut, fin) => db.from("revisions_loyer")
      .select("id,bail_id,date_effet", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin), r => r.id)
      .catch(() => ({ lignes: null, echec: { message: "Révisions illisibles" } })),
  ]);
  const effets = revisions.echec ? null : Map.groupBy((revisions.lignes ?? []).filter(r => connus.has(r.bail_id)), r => r.bail_id);
  return new Map(baux.map(bail => [bail.id, { fin: termes.get(bail.id) ?? null, reconduit: seReconduit(bail),
    revision: effets ? etatRevision(bail, (effets.get(bail.id) ?? []).map(r => r.date_effet), bail.classeDpe, jour) : null }]));
}

/** « Vide » se comprend mieux que « Nu », le mot de la loi, gardé sur le contrat. */
export const libelleTypeBail = (type: string) => type === "nu" ? "Location vide" : TYPES_BAIL[type] ?? type;

type DiagnosticDImmeuble = DiagnosticDeposeMin & { lot_id: string | null; bien_id: string | null };

/** « L'immeuble en règle » : quatre points que Thira sait vérifier. Il ne suit pas l'assurance de l'immeuble : il n'en dit rien. */
export function immeubleEnRegle({ bien, lots, diagnostics, taches, consommationsIllisibles }: {
  bien: { id: string; type: string; annee_construction: number | null; zone_tendue: boolean | null };
  lots: readonly { id: string; nom: string }[];
  diagnostics: readonly DiagnosticDImmeuble[] | null;
  /** Relevés, factures et contrats qui attendent un geste sur cet immeuble. */
  taches: readonly TacheAccueil[]; consommationsIllisibles: boolean;
}): PointDeRegle[] {
  const points: PointDeRegle[] = [];
  const habitation = estBienHabitation(bien.type);
  const illisible = (nom: string): PointDeRegle => ({ nom, etat: "Lecture impossible", detail: "Rechargez la page", ton: "attente" });
  if (habitation) {
    if (!diagnostics) points.push(illisible("DPE des logements"));
    else {
      const enDefaut = lots.filter(l => obligatoireEnDefaut("dpe", diagnostics.filter(d => d.lot_id === l.id)));
      points.push(enDefaut.length === 0
        ? { nom: "DPE des logements", etat: lots.length > 1 ? "Tous valides" : "Valide", detail: `${lots.length} logement${lots.length > 1 ? "s" : ""}`, ton: "bon" }
        : { nom: "DPE des logements", etat: `${enDefaut.length} à fournir`, detail: enDefaut.length <= 2 ? enDefaut.map(l => l.nom).join(", ") : `sur ${lots.length} logements`, ton: "attente" });
    }
  }
  if (!diagnostics) points.push(illisible("Diagnostics de l’immeuble"));
  else {
    const deposes = diagnostics.filter(d => d.bien_id === bien.id && !d.lot_id);
    const enDefaut = diagnosticsExigibles(bien, "bien").filter(e => obligatoireEnDefaut(e.type, deposes));
    points.push(enDefaut.length === 0
      ? { nom: "Diagnostics de l’immeuble", etat: "À jour", detail: "Rien à fournir", ton: "bon" }
      : { nom: "Diagnostics de l’immeuble", etat: `${enDefaut.length} à fournir`, detail: enDefaut.slice(0, 2).map(e => e.libelle).join(", ") + (enDefaut.length > 2 ? "…" : ""), ton: "attente" });
  }
  if (consommationsIllisibles) points.push(illisible("Charges et compteurs"));
  else points.push(taches.length === 0
    ? { nom: "Charges et compteurs", etat: "Rien en attente", detail: "Factures et relevés suivis", ton: "bon" }
    : { nom: "Charges et compteurs", etat: `${taches.length} à traiter`, detail: taches[0].titre, ton: "attente" });
  if (habitation) points.push(bien.zone_tendue === null
    ? { nom: "Préavis du locataire", etat: "À préciser", detail: "Zone tendue non renseignée", ton: "attente" }
    : { nom: "Préavis du locataire", etat: bien.zone_tendue ? "1 mois" : "3 mois en location vide", detail: bien.zone_tendue ? "Immeuble en zone tendue" : "1 mois en meublé, hors zone tendue", ton: "bon" });
  return points;
}
