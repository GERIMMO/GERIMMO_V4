import { comparerLotsParType, natureLotDuBien, type TypeLot } from "@/lib/type-lot";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lireToutesLesPages } from "@/lib/lecture-complete";

type Montant = number | string | null;
export type BailActifDuParc = {
  id: string; lot_id: string; etat: string; chambre_id: string | null;
  loyer_hc: Montant; charges: Montant;
  type: string; date_debut: string | null; date_fin: string | null; depot_garantie: Montant; revision_irl: boolean | null; meuble_etudiant: boolean | null;
  locataire_principal: string | null;
  locataire: { nom: string; prenom: string | null } | { nom: string; prenom: string | null }[] | null;
};
export type ChambreDuParc = { id: string; lot_id: string };

export async function chargerBauxActifsDuParc(db: SupabaseClient, orgId: string) {
  const lecture = await lireToutesLesPages<BailActifDuParc>((debut, fin) => db.from("baux")
    .select("id,loyer_hc,charges,lot_id,etat,chambre_id,type,date_debut,date_fin,depot_garantie,revision_irl,meuble_etudiant,locataire_principal,locataire:persons!baux_locataire_meme_org_fk(nom,prenom)", { count: "exact" })
    .eq("organization_id", orgId).in("etat", ["actif", "preavis"]).order("id").range(debut, fin), bail => bail.id);
  return { data: lecture.lignes, error: lecture.echec };
}

/** Baux en préparation du parc : le lot qui en porte un le dit et y mène (audit #264, CB-03). */
export async function chargerBrouillonsDuParc(db: SupabaseClient, orgId: string) {
  const lecture = await lireToutesLesPages<{ id: string; lot_id: string }>((debut, fin) => db.from("baux")
    .select("id,lot_id", { count: "exact" }).eq("organization_id", orgId).eq("etat", "brouillon")
    .order("created_at").order("id").range(debut, fin), bail => bail.id);
  return { data: lecture.lignes, error: lecture.echec };
}

export async function chargerChambresDuParc(db: SupabaseClient, orgId: string) {
  const lecture = await lireToutesLesPages<ChambreDuParc>((debut, fin) => db.from("lot_chambres")
    .select("id,lot_id", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin), chambre => chambre.id);
  return { data: lecture.lignes, error: lecture.echec };
}

/** Somme les contrats du périmètre visible, en centimes entiers. Une composante inconnue invalide le total. */
export function totalLoyersDuParc(baux: readonly { lot_id: string; loyer_hc: Montant; charges: Montant }[], lotsConnus: ReadonlySet<string>): number | null {
  let centimes = 0;
  for (const bail of baux) {
    if (!lotsConnus.has(bail.lot_id)) continue;
    for (const valeur of [bail.loyer_hc, bail.charges]) {
      if (valeur == null || typeof valeur === "string" && !valeur.trim()) return null;
      const montant = Number(valeur);
      if (!Number.isFinite(montant) || montant < 0) return null;
      const ajout = Math.round(montant * 100);
      if (Math.abs(montant - ajout / 100) > Number.EPSILON * Math.max(1, Math.abs(montant)) * 4) return null;
      if (!Number.isSafeInteger(ajout) || !Number.isSafeInteger(centimes + ajout)) return null;
      centimes += ajout;
    }
  }
  return centimes / 100;
}

export type LotDuPatrimoine = {
  id: string; bien_id: string; nom: string; type_lot?: TypeLot; etat: string; surface_m2: number | null; pieces: number | null;
  identifiant_fiscal: string | null; chauffage: string | null; eau_chaude: string | null;
  locaux_privatifs: string | null; description: string | null; meuble: boolean;
};
// L'adresse est obligatoire en base (biens.address_line1, postal_code, city : not null) : le type le dit, comme l'écran
// du parc l'attend (la lecture de l'agence passe par ici depuis le 03/12, PA-VOLUME-06).
type BienDuPatrimoine = {
  id: string; nom: string; type: string; address_line1: string; postal_code: string;
  city: string; archived_at: string | null; annee_construction: number | null; zone_tendue: boolean | null;
};

/** Les lots se paginent indépendamment : le compte d'une jointure imbriquée ne prouve pas leur exhaustivité. */
export async function chargerPatrimoineDuParc(db: SupabaseClient, orgId: string) {
  const [biens, lots] = await Promise.all([
    lireToutesLesPages<BienDuPatrimoine>((debut, fin) => db.from("biens")
      .select("id,nom,type,address_line1,postal_code,city,archived_at,annee_construction,zone_tendue", { count: "exact" })
      .eq("organization_id", orgId).order("nom").order("id").range(debut, fin), bien => bien.id),
    lireToutesLesPages<LotDuPatrimoine>((debut, fin) => db.from("lots")
      .select("id,bien_id,nom,type_lot,etat,surface_m2,pieces,identifiant_fiscal,chauffage,eau_chaude,locaux_privatifs,description,meuble", { count: "exact" })
      .eq("organization_id", orgId).order("id").range(debut, fin), lot => lot.id),
  ]);
  if (biens.echec || lots.echec) return { data: null, error: biens.echec ?? lots.echec };
  const parBien = new Map<string, LotDuPatrimoine[]>();
  for (const lot of lots.lignes!) {
    const groupe = parBien.get(lot.bien_id) ?? [];
    groupe.push(lot);
    parBien.set(lot.bien_id, groupe);
  }
  return { data: [...biens.lignes!].sort(parNomNaturel).map(bien => {
    const lots = (parBien.get(bien.id) ?? []).map(lot => ({ ...lot, type_lot: lot.type_lot ?? natureLotDuBien(bien.type) }));
    lots.sort((a, b) => comparerLotsParType(a, b) || a.id.localeCompare(b.id));
    return { ...bien, lots };
  }), error: null };
}

// Audit visuel du 15/12/2026 : les lots se lisent par page dans l'ordre de leur identifiant (pour une pagination
// stable) et s'affichaient ainsi : « Lot 6 », « Lot 10 », « Lot 3 »… Le parc les range par bien puis par nom, dans
// l'ordre naturel des numéros (Lot 2 avant Lot 10) ; l'identifiant départage deux noms identiques.
const collationNaturelle = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
function parNomNaturel(a: { nom: string; id: string }, b: { nom: string; id: string }) {
  return collationNaturelle.compare(a.nom, b.nom) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Une lecture de complétude tronquée doit afficher « inconnu », jamais des éléments manquants inventés. */
export async function verifierLectureDuParc<T>(requete: PromiseLike<{ data: T[] | null; error: { message: string } | null; count: number | null }>, verifier = true) {
  const resultat = await requete;
  if (!verifier || resultat.error) return resultat;
  if (resultat.count === null || resultat.count !== (resultat.data ?? []).length) {
    return { data: null, count: resultat.count, error: { message: "La lecture du parc est incomplète." } };
  }
  return resultat;
}
