import type { SupabaseClient } from "@supabase/supabase-js";
import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";
import { lireEntitesPatrimoine, titulaireDuLoyer } from "./entites-patrimoine";
import { aujourdhuiParis } from "./ged";
import { lireToutesLesPages } from "./lecture-complete";
import { nomComplet } from "./roles-personnes";
import { ventilerLoyersMensuels } from "./loyers-parc-mois";

export function lireSelectionLoyers(recherche: Record<string, string | string[] | undefined>, actuel = aujourdhuiParis()) {
  const anneeCourante = Number(actuel.slice(0, 4));
  const demandee = Number(recherche.annee);
  const annee = Number.isInteger(demandee) && demandee >= 1970 && demandee <= anneeCourante + 1 ? demandee : anneeCourante;
  const moisDemande = Number(recherche.mois);
  const numeroMois = Number.isInteger(moisDemande) && moisDemande >= 1 && moisDemande <= 12 ? moisDemande : Number(actuel.slice(5, 7));
  const mois = `${annee}-${String(numeroMois).padStart(2, "0")}`;
  const bien = typeof recherche.bien === "string" ? recherche.bien : "";
  const entiteId = typeof recherche.entite === "string" ? recherche.entite : "";
  return { annee, anneeCourante, numeroMois, mois, bien, entiteId };
}

/**
 * Le quittancement porte sur les baux actifs, en préavis et clôturés de l’espace, même si leur lot est archivé : un terme
 * appelé reste dans son mois après la clôture du bail (30/11/2026). Un bail en brouillon n’y figure pas.
 */
export async function lireEcheancesMensuelles(supabase: SupabaseClient, orgId: string, mois: string): Promise<LigneQuittancement[] | null> {
  try {
    const { data, error } = await supabase.rpc("quittancement_mois", { p_org: orgId, p_mois: `${mois}-01` });
    return !error && Array.isArray(data) && data.length < 1000 ? data : null;
  } catch {
    return null;
  }
}

/** Le quittancement de chaque mois commencé de l'année. Un mois illisible vaut `null` : la grille le dit, elle ne le vide pas. */
export async function lireLoyersAnnee(db: SupabaseClient, orgId: string, annee: number, aujourdHui: string): Promise<(LigneQuittancement[] | null)[]> {
  const enCours = Number(aujourdHui.slice(0, 4)), dernier = annee < enCours ? 12 : annee > enCours ? 0 : Number(aujourdHui.slice(5, 7));
  return Promise.all(Array.from({ length: dernier }, (_, i) => lireEcheancesMensuelles(db, orgId, `${annee}-${String(i + 1).padStart(2, "0")}`)));
}

/**
 * Le nom du locataire de chaque bail, écrit « Prénom Nom » comme sur sa fiche et dans les impayés ; le quittancement écrit
 * « Nom Prénom ». Lecture d'appoint : en échec, l'écran garde le nom du quittancement.
 */
export async function lireNomsDesLocataires(db: SupabaseClient, orgId: string): Promise<Map<string, string>> {
  try {
    const [baux, personnes] = await Promise.all([
      lireToutesLesPages<{ id: string; locataire_principal: string | null }>((debut, fin) => db.from("baux").select("id,locataire_principal", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin), b => b.id),
      lireToutesLesPages<{ id: string; nom: string; prenom: string | null }>((debut, fin) => db.from("persons").select("id,nom,prenom", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin), p => p.id),
    ]);
    if (baux.echec || personnes.echec) return new Map();
    const noms = new Map(personnes.lignes.map(p => [p.id, nomComplet(p)]));
    return new Map(baux.lignes.flatMap(b => { const nom = b.locataire_principal ? noms.get(b.locataire_principal) : undefined; return nom ? [[b.id, nom] as const] : []; }));
  } catch {
    return new Map();
  }
}

export async function lireSuiviMensuelLoyers(supabase: SupabaseClient, orgId: string, selection: ReturnType<typeof lireSelectionLoyers>) {
  const { annee, mois, bien, entiteId } = selection;
  const [patrimoine, { data: biens, error: erreurBiens }, { data: lots, error: erreurLots }, termes, datesAppels] = await Promise.all([
    lireEntitesPatrimoine(supabase, orgId, annee),
    supabase.from("biens").select("id,nom,archived_at").eq("organization_id", orgId).order("nom"),
    supabase.from("lots").select("id,bien_id").eq("organization_id", orgId),
    lireEcheancesMensuelles(supabase, orgId, mois),
    entiteId ? lireToutesLesPages<{ id: string; date_echeance: string }>((debut, fin) =>
      supabase.from("appels_loyer").select("id,date_echeance", { count: "exact" })
        .eq("organization_id", orgId).eq("periode", mois + "-01").order("id").range(debut, fin), appel => appel.id) : null,
  ]);
  const entite = patrimoine.entites.find(e => e.id === entiteId);
  const perimetre = bien || entiteId ? new Set((lots ?? []).filter(l => (!bien || l.bien_id === bien) && (!entiteId || !!entite?.lots.includes(l.id))).map(l => l.id)) : null;
  const erreurPerimetre = Boolean(erreurBiens || erreurLots || patrimoine.erreur
    || (perimetre && (lots?.length ?? 0) >= 1000) || (entiteId && !entite) || (bien && !(biens ?? []).some(b => b.id === bien)));
  const lignesDuParc = (termes ?? []).filter(l => !perimetre || perimetre.has(l.lot_id));
  const dates = new Map(datesAppels?.lignes?.map(a => [a.id, a.date_echeance]));
  const periodesParLot = Map.groupBy(patrimoine.periodes, p => p.lot_id);
  const attribution = (l: LigneQuittancement) => titulaireDuLoyer(periodesParLot.get(l.lot_id) ?? [], mois, dates.get(l.appel_id));
  const lignes = entiteId ? lignesDuParc.filter(l => attribution(l) === entiteId) : lignesDuParc;
  const incertaines = entiteId ? lignesDuParc.filter(l => attribution(l) === null) : [];
  const totaux = !erreurPerimetre && termes && !datesAppels?.echec ? ventilerLoyersMensuels(lignes) : null;
  return { patrimoine, biens, lots, entite, perimetre, erreurPerimetre, lignes, incertaines, totaux };
}
