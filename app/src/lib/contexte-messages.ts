import type { SupabaseClient } from "@supabase/supabase-js";
import { lireToutesLesPages } from "@/lib/lecture-complete";

// Messages du propriétaire (maquette validée le 30/12/2026) : où loge la personne à qui l'on écrit, et ce qui se passe
// dans ce logement. Lecture d'appoint : en échec, la conversation reste entière et l'adresse se tait.

export type LogementLocataire = { bailId: string; lotId: string; bienId: string; texte: string };

type Bail = { id: string; lot_id: string | null; etat: string; locataire_principal: string | null };
type Lien = { id: string; bail_id: string; person_id: string; date_depart: string | null };

/** Le logement du bail en cours de chaque locataire et colocataire, « Appartement 6, Les Tilleuls ». Pure. */
export function situerLocataires(lu: { baux: readonly Bail[]; liens: readonly Lien[]; lots: readonly { id: string; nom: string; bien_id: string }[]; biens: readonly { id: string; nom: string }[] }, jour: string): Map<string, LogementLocataire> {
  const lots = new Map(lu.lots.map(l => [l.id, l])), biens = new Map(lu.biens.map(b => [b.id, b.nom])), parPersonne = new Map<string, LogementLocataire>();
  for (const bail of lu.baux) {
    const lot = bail.lot_id ? lots.get(bail.lot_id) : undefined;
    if (!lot || !["actif", "preavis"].includes(bail.etat)) continue;
    const bien = biens.get(lot.bien_id);
    const logement = { bailId: bail.id, lotId: lot.id, bienId: lot.bien_id, texte: lot.nom === "Lot unique" ? bien ?? lot.nom : [lot.nom, bien].filter(Boolean).join(", ") };
    const occupants = lu.liens.filter(l => l.bail_id === bail.id && (!l.date_depart || l.date_depart >= jour)).map(l => l.person_id);
    for (const id of [bail.locataire_principal, ...occupants]) if (id && !parPersonne.has(id)) parPersonne.set(id, logement);
  }
  return parPersonne;
}

export async function lireLogementsLocataires(db: SupabaseClient, orgId: string, jour: string): Promise<Map<string, LogementLocataire>> {
  try {
    const [baux, liens, lots, biens] = await Promise.all([
      lireToutesLesPages<Bail>((debut, fin) => db.from("baux").select("id,lot_id,etat,locataire_principal", { count: "exact" }).eq("organization_id", orgId).in("etat", ["actif", "preavis"]).order("id").range(debut, fin), b => b.id),
      lireToutesLesPages<Lien>((debut, fin) => db.from("bail_personnes").select("id,bail_id,person_id,date_depart", { count: "exact" }).eq("organization_id", orgId).eq("role", "colocataire").order("id").range(debut, fin), l => l.id),
      lireToutesLesPages<{ id: string; nom: string; bien_id: string }>((debut, fin) => db.from("lots").select("id,nom,bien_id", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin), l => l.id),
      lireToutesLesPages<{ id: string; nom: string }>((debut, fin) => db.from("biens").select("id,nom", { count: "exact" }).eq("organization_id", orgId).order("id").range(debut, fin), b => b.id),
    ]);
    if (baux.echec || liens.echec || lots.echec || biens.echec) return new Map();
    return situerLocataires({ baux: baux.lignes, liens: liens.lignes, lots: lots.lignes, biens: biens.lignes }, jour);
  } catch {
    return new Map();
  }
}
