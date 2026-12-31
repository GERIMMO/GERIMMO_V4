import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { estUuid } from "@/lib/identifiants";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { listerDetenteurs, type DetentionNommee } from "@/lib/resume-bien-proprietaire";

// « Tout le patrimoine », ou ce qu'un seul détenteur possède aujourd'hui (nom propre, SCI) : le filtre de la maquette
// validée le 30/12/2026, sur chaque écran du propriétaire. Le choix vit dans l'adresse (`?detenteur=<fiche>`), comme dans
// Biens et locations. Ce n'est qu'un tri d'affichage : la base décide toujours de ce que le compte a le droit de lire.

/** Ce qui revient à un détenteur : ses lots, et tout ce qui se rattache à l'un d'eux. */
export type PerimetreChoisi = {
  id: string; nom: string;
  lots: Set<string>;
  /** Les immeubles où il détient au moins un lot : une obligation de l'immeuble le concerne aussi. */
  biens: Set<string>; baux: Set<string>;
  /** Locataires, colocataires et garants des baux de ses lots, passés et présents, et lui-même. */
  personnes: Set<string>; incidents: Set<string>;
};
export type PerimetreDetenteur = {
  detenteurs: { id: string; nom: string }[];
  choisi: PerimetreChoisi | null;
  /** Un détenteur était demandé, ou les pastilles attendues, et la lecture a échoué : tout le patrimoine s'affiche, et l'écran le dit. */
  illisible: boolean;
};

type Lot = { id: string; bien_id: string; etat: string };
type Bail = { id: string; lot_id: string; locataire_principal: string | null };
type Incident = { id: string; lot_id: string | null; bien_id: string | null };

/** Le périmètre d'un détenteur, à partir de lectures complètes. Pure. */
export function construirePerimetre(detenteur: { id: string; nom: string; lots: ReadonlySet<string> }, lu: {
  lots: readonly Pick<Lot, "id" | "bien_id">[]; baux: readonly Bail[]; liens: readonly { bail_id: string; person_id: string }[]; incidents: readonly Incident[];
}): PerimetreChoisi {
  const lots = new Set(detenteur.lots);
  const biens = new Set(lu.lots.filter(l => lots.has(l.id)).map(l => l.bien_id));
  const bauxDesLots = lu.baux.filter(b => lots.has(b.lot_id)), baux = new Set(bauxDesLots.map(b => b.id));
  const personnes = new Set([detenteur.id, ...bauxDesLots.flatMap(b => b.locataire_principal ? [b.locataire_principal] : []),
    ...lu.liens.filter(l => baux.has(l.bail_id)).map(l => l.person_id)]);
  // Parties communes : le dossier vise l'immeuble, pas un lot.
  const incidents = new Set(lu.incidents.filter(i => i.lot_id ? lots.has(i.lot_id) : i.bien_id !== null && biens.has(i.bien_id)).map(i => i.id));
  return { id: detenteur.id, nom: detenteur.nom, lots, biens, baux, personnes, incidents };
}

export const lirePerimetreDetenteur = cache(async (db: SupabaseClient, orgId: string, demande?: string): Promise<PerimetreDetenteur> => {
  const rien = { detenteurs: [], choisi: null };
  try {
    const [detentions, lots] = await Promise.all([
      lireToutesLesPages<{ id: string; person_id: string } & DetentionNommee>((debut, fin) => db.from("detentions")
        .select("id,lot_id,person_id,person:persons!detentions_person_id_fkey(nom,prenom)", { count: "exact" })
        .eq("organization_id", orgId).is("date_fin", null).order("id").range(debut, fin), d => d.id),
      lireToutesLesPages<Lot>((debut, fin) => db.from("lots").select("id,bien_id,etat", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin), l => l.id),
    ]);
    if (detentions.echec || lots.echec) return { ...rien, illisible: true };
    // Les pastilles ne nomment que les détenteurs d'un lot encore dans le parc ; le périmètre garde aussi leurs lots retirés.
    const visibles = listerDetenteurs(lots.lignes.filter(l => l.etat !== "archive").map(l => l.id), detentions.lignes);
    const detenteurs = visibles.map(({ id, nom }) => ({ id, nom }));
    if (!demande || !estUuid(demande) || !visibles.some(d => d.id === demande)) return { detenteurs, choisi: null, illisible: false };
    const detenteur = listerDetenteurs(lots.lignes.map(l => l.id), detentions.lignes).find(d => d.id === demande)!;
    const [baux, liens, incidents] = await Promise.all([
      lireToutesLesPages<Bail>((debut, fin) => db.from("baux").select("id,lot_id,locataire_principal", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin), b => b.id),
      lireToutesLesPages<{ id: string; bail_id: string; person_id: string }>((debut, fin) => db.from("bail_personnes").select("id,bail_id,person_id", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin), l => l.id),
      lireToutesLesPages<Incident>((debut, fin) => db.from("incidents").select("id,lot_id,bien_id", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin), i => i.id),
    ]);
    if (baux.echec || liens.echec || incidents.echec) return { detenteurs, choisi: null, illisible: true };
    return { detenteurs, choisi: construirePerimetre(detenteur, { lots: lots.lignes, baux: baux.lignes, liens: liens.lignes, incidents: incidents.lignes }), illisible: false };
  } catch {
    return { ...rien, illisible: true };
  }
});

const texte = (v: unknown) => typeof v === "string" && v ? v : null;

/**
 * Une alerte concerne-t-elle ce détenteur ? Le lien le plus précis décide (lot, bail, dossier, immeuble, personne). Une
 * alerte sans lien connu, comme un rappel libre, reste visible partout : le filtre ne fait jamais disparaître un geste
 * attendu sans pouvoir dire à qui il revient.
 */
export function alerteDansPerimetre(details: Record<string, unknown> | null, choisi: PerimetreChoisi | null): boolean {
  if (!choisi || !details) return true;
  const rappel = details.rattachement_rappel as { type?: unknown; id?: unknown } | null | undefined;
  const lot = texte(details.lot_id) ?? (rappel?.type === "lot" ? texte(rappel.id) : null);
  const bien = texte(details.bien_id) ?? (rappel?.type === "bien" ? texte(rappel.id) : null);
  for (const [id, ensemble] of [[lot, choisi.lots], [texte(details.bail_id), choisi.baux], [texte(details.incident_id), choisi.incidents],
    [bien, choisi.biens], [texte(details.person_id), choisi.personnes]] as const) if (id) return ensemble.has(id);
  return true;
}

/** Une tâche se rattache par sa cible : le bail, le lot, sinon l'immeuble de son lien. Sans cible de ce genre, elle reste. */
export function tacheDansPerimetre(tache: { href: string }, choisi: PerimetreChoisi | null): boolean {
  if (!choisi) return true;
  const id = (motif: string) => new RegExp(`/${motif}/([0-9a-f-]{36})`).exec(tache.href)?.[1];
  const bail = id("baux"), lot = id("lots"), bien = id("parc");
  return bail ? choisi.baux.has(bail) : lot ? choisi.lots.has(lot) : bien ? choisi.biens.has(bien) : true;
}

/** L'incident d'un rendez-vous ou d'une liste : le lot décide, l'immeuble pour les parties communes. */
export function incidentDansPerimetre(incident: { lot_id: string | null; bien_id?: string | null }, choisi: PerimetreChoisi | null): boolean {
  if (!choisi) return true;
  return incident.lot_id ? choisi.lots.has(incident.lot_id) : Boolean(incident.bien_id && choisi.biens.has(incident.bien_id));
}

/** Les interventions de ses dossiers, pour les listes qui ne portent que leur identifiant. `null` : lecture en échec. */
export async function interventionsDuDetenteur(db: SupabaseClient, orgId: string, choisi: PerimetreChoisi): Promise<Set<string> | null> {
  const r = await lireToutesLesPages<{ id: string; incident_id: string }>((debut, fin) => db.from("incident_interventions").select("id,incident_id", { count: "exact" })
    .eq("organization_id", orgId).order("id").range(debut, fin), i => i.id);
  return r.echec ? null : new Set(r.lignes.filter(i => choisi.incidents.has(i.incident_id)).map(i => i.id));
}

/** Le même critère pour la base, là où un plafond de lecture interdit de trier après coup. */
export const filtreIncidents = (choisi: PerimetreChoisi) =>
  `lot_id.in.(${[...choisi.lots].join(",")}),and(lot_id.is.null,bien_id.in.(${[...choisi.biens].join(",")}))`;

export { avecDetenteur, detenteurDemande } from "@/lib/lien-detenteur";
