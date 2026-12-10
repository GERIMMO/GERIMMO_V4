import type { SupabaseClient } from "@supabase/supabase-js";
import { premier, type UnOuPlusieurs } from "@/lib/postgrest";
import { construireEcheances, type CongeLu, type EcheanceAgenda, type EdlLu, type FinBailLue, type LimiteCongeLue, type LimiteRevisionLue, type LoyerLu, type TermeBailLu } from "@/lib/echeances-agenda";
import { dateLimiteRevision, derniereDateAnniversaire } from "@/lib/baux";
import { lireDocumentsDecompteDepart } from "@/lib/decomptes-depart";
import { dateLimiteCongeBailleur } from "@/lib/delai-conge-bailleur";
import { PortefeuilleIndisponible } from "@/lib/portefeuille";

// Lecture des échéances d'un mois pour l'agenda du propriétaire (audit palier 1, P2-06).
//
// Quatre lectures bornées au mois affiché, toutes filtrées par l'espace (et par le cloisonnement de la base) :
// les loyers appelés, les états des lieux datés, les baux en cours qui portent une date de fin, les congés non annulés.
// Décision Q34 du 24/11/2026 : s'y ajoute la date limite de la révision annuelle du loyer, pour les baux en cours qui
// prévoient la révision (lectures des baux, de leurs révisions et du dernier DPE de leur logement).
// Une lecture en échec n'est jamais présentée comme « aucune échéance » : l'écran le dit. L'état d'un loyer (reçu ou
// non) vient de la même fonction que l'écran des loyers ; s'il ne peut pas être lu, le loyer s'affiche sans état.
//
// Audit du 10/12 (ADM-03) : s'y ajoutent le terme des baux en cours et le dernier jour pour donner congé au locataire
// (lecture des baux actifs sans date de fin, puis `terme_bail` bail par bail). Audit du 10/12 (ADM-04) : l'agenda de
// l'agence et de l'agent lit aussi ces échéances ; celles d'un agent sont bornées à son portefeuille.

type Personne = { nom: string | null; prenom: string | null };
type BailLie = { id: string; etat?: string; locataire: UnOuPlusieurs<Personne> | null; lot: UnOuPlusieurs<{ id: string; nom: string | null }> | null };
const BAIL = "id, etat, locataire:persons!baux_locataire_meme_org_fk(nom, prenom), lot:lots!baux_lot_meme_org_fk(id, nom)";
// Écrite en entier (et non « BAIL + … ») : le contrôle des jointures du projet lit les sélections telles quelles.
const BAIL_REVISABLE = "id, etat, lot_id, date_debut, locataire:persons!baux_locataire_meme_org_fk(nom, prenom), lot:lots!baux_lot_meme_org_fk(id, nom)";
const BAIL_ET_SA_FIN = "id, etat, date_fin, locataire:persons!baux_locataire_meme_org_fk(nom, prenom), lot:lots!baux_lot_meme_org_fk(id, nom)";
// Audit du 10/12 (ADM-03) : le type du bail et le logement meublé ou non disent le préavis du congé du bailleur.
const BAIL_ET_SON_TERME = "id, etat, type, meuble_etudiant, date_debut, locataire:persons!baux_locataire_meme_org_fk(nom, prenom), lot:lots!baux_lot_meme_org_fk(id, nom, meuble)";
type BailEnCours = Omit<BailLie, "lot"> & { type: string | null; meuble_etudiant: boolean | null; date_debut: string | null; lot: UnOuPlusieurs<{ id: string; nom: string | null; meuble?: boolean | null }> | null };
/** Au-delà, le mois n'est pas affiché à moitié : l'écran dit que la lecture est incomplète. */
const PLAFOND = 500;
/** Appels à `terme_bail` lancés ensemble : un grand parc n'en lance pas des centaines à la fois (comme lib/renovation). */
const APPELS_SIMULTANES = 8;

function identite(bail: BailLie | undefined) {
  const p = premier(bail?.locataire);
  return {
    locataire: p ? [p.prenom, p.nom].filter(Boolean).join(" ") || null : null,
    lotNom: premier(bail?.lot)?.nom ?? null,
  };
}
const centimes = (v: number | string | null | undefined) => Math.round(Number(v ?? 0) * 100);
const jour = (v: string) => String(v).slice(0, 10);
function veilleDe(j: string): string {
  const d = new Date(`${j}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Audit du 10/12 (ADM-04) : le logement d'une échéance est-il dans le périmètre de l'appelant ? `null` : tout l'espace
 * (administrateur d'agence, propriétaire direct). Un portefeuille illisible (`PortefeuilleIndisponible`, un ensemble
 * vide) ne laisse RIEN passer — jamais tout le parc ; une échéance sans logement lisible non plus.
 */
export function dansLePortefeuille(portefeuille: Set<string> | null, lotId: string | null | undefined): boolean {
  if (portefeuille === null) return true;
  return lotId != null && portefeuille.has(lotId);
}

/**
 * Audit du 10/12 (ADM-03) : ce que le terme rendu par la base inscrit dans le mois affiché. `terme` est le premier terme
 * qui n'est pas passé au premier jour du mois (`terme_bail(bail, premier jour)`).
 *  · le terme lui-même, s'il tombe dans le mois ;
 *  · le dernier jour pour que le locataire reçoive le congé du bailleur (`dateLimiteCongeBailleur`, la règle de la fiche du
 *    bail : six mois en location nue, trois en meublé), s'il tombe dans le mois.
 * Un seul appel par bail suffit : la date limite d'un terme antérieur précède le mois, et le terme suivant vient au moins
 * un an plus tard (bail meublé d'un an, bail nu de trois ou six ans) : sa date limite tombe au plus tôt six mois après le
 * premier jour du mois, donc hors du mois affiché.
 * Bail étudiant de neuf mois : il n'est pas reconduit (même règle que la base), il prend fin à son terme sans congé ; la
 * date limite n'est pas affichée, le terme l'est.
 */
export function echeancesDuTerme(
  terme: string,
  bail: { meuble: boolean; etudiant: boolean },
  mois: { premier: string; suivant: string },
): { terme: string | null; limiteConge: string | null } {
  const dansLeMois = (j: string) => j >= mois.premier && j < mois.suivant;
  const limite = bail.etudiant ? null : dateLimiteCongeBailleur(terme, bail.meuble ? 3 : 6);
  return { terme: dansLeMois(terme) ? terme : null, limiteConge: limite && dansLeMois(limite) ? limite : null };
}

/**
 * Audit du 10/12 (ADM-03) : le terme de chaque bail en cours, par la fonction de la base (celle du congé du bailleur sur
 * la fiche du bail), par paquets. Un terme illisible n'empêche pas l'agenda : ce bail est laissé de côté, les autres
 * s'affichent (la panne est écrite dans le journal du serveur). Ne rejette jamais.
 */
async function lireTermesDuMois(
  supabase: SupabaseClient,
  baux: BailEnCours[],
  mois: { premier: string; suivant: string },
): Promise<{ termes: TermeBailLu[]; limitesConge: LimiteCongeLue[] }> {
  const termes: TermeBailLu[] = [], limitesConge: LimiteCongeLue[] = [];
  // Sans date de début, la base ne calcule aucun terme : inutile de la consulter.
  const aDater = baux.filter((b) => b.date_debut);
  for (let i = 0; i < aDater.length; i += APPELS_SIMULTANES) {
    await Promise.all(aDater.slice(i, i + APPELS_SIMULTANES).map(async (b) => {
      try {
        const { data, error } = await supabase.rpc("terme_bail", { p_bail: b.id, p_date: mois.premier });
        if (error) { console.error(`[agenda] terme du bail ${b.id} illisible : ${error.message}`); return; }
        // `null` : terme incalculable (bail nu à durée réduite…) — rien à afficher.
        if (typeof data !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(data)) return;
        const terme = data.slice(0, 10);
        // Même règle que la fiche du bail et que la base : meublé, ou colocation d'un logement meublé ; étudiant
        // seulement si le bail est meublé.
        const meuble = b.type === "meuble" || (b.type === "colocation" && Boolean(premier(b.lot)?.meuble));
        const du = echeancesDuTerme(terme, { meuble, etudiant: meuble && Boolean(b.meuble_etudiant) }, mois);
        if (du.terme) termes.push({ bailId: b.id, jour: du.terme, ...identite(b) });
        if (du.limiteConge) limitesConge.push({ bailId: b.id, jour: du.limiteConge, terme, ...identite(b) });
      } catch (e) {
        console.error(`[agenda] terme du bail ${b.id} illisible : ${e instanceof Error ? e.message : "erreur inconnue"}`);
      }
    }));
  }
  return { termes, limitesConge };
}

export async function chargerEcheancesAgenda(
  supabase: SupabaseClient,
  orgId: string,
  mois: { premier: string; suivant: string },
  base: string,
  aujourdHui: string,
  /**
   * Audit du 10/12 (ADM-04) : les logements du portefeuille de l'agent (`lotsDuPortefeuille`) ; `null` : tout l'espace.
   * La base cloisonne déjà ce qu'un agent lit ; ce filtre suit le même périmètre que le reste de l'agenda.
   */
  portefeuille: Set<string> | null = null,
): Promise<{ liste: EcheanceAgenda[]; erreur: boolean }> {
  // Portefeuille illisible : rien n'est lu ni affiché, et l'écran dit que les échéances n'ont pas pu être lues (jamais
  // le parc entier, jamais une fausse absence). Portefeuille vide : aucune échéance, sans erreur.
  if (portefeuille instanceof PortefeuilleIndisponible) return { liste: [], erreur: true };
  if (portefeuille?.size === 0) return { liste: [], erreur: false };
  const garde = (bail: BailLie | undefined) => dansLePortefeuille(portefeuille, premier(bail?.lot)?.id);
  const borne = <T extends { gte: (c: string, v: string) => T; lt: (c: string, v: string) => T }>(q: T, colonne: string) =>
    q.gte(colonne, mois.premier).lt(colonne, mois.suivant);
  const [appels, edls, baux, conges, revisables, enCours] = await Promise.all([
    borne(supabase.from("appels_loyer")
      .select(`id, bail_id, periode, date_echeance, montant_du, bail:baux!appels_loyer_bail_meme_org_fk!inner(${BAIL})`)
      .eq("organization_id", orgId), "date_echeance").order("date_echeance").order("id").limit(PLAFOND),
    borne(supabase.from("etats_des_lieux")
      .select(`id, bail_id, type, etat, date_edl, bail:baux!edl_bail_meme_org_fk!inner(${BAIL})`)
      .eq("organization_id", orgId), "date_edl").order("date_edl").order("id").limit(PLAFOND),
    borne(supabase.from("baux").select(BAIL_ET_SA_FIN)
      .eq("organization_id", orgId).in("etat", ["actif", "preavis"]), "date_fin").order("date_fin").order("id").limit(PLAFOND),
    borne(supabase.from("conges")
      .select(`id, bail_id, par, date_effet, bail:baux!conges_bail_meme_org_fk!inner(${BAIL})`)
      .eq("organization_id", orgId).is("annule_le", null), "date_effet").order("date_effet").order("id").limit(PLAFOND),
    // Q34 : la date limite se calcule (elle n'est pas en base) : on lit les baux en cours qui prévoient la révision.
    supabase.from("baux").select(BAIL_REVISABLE)
      .eq("organization_id", orgId).eq("etat", "actif").eq("revision_irl", true).order("id").limit(PLAFOND),
    // Audit du 10/12 (ADM-03) : le terme se calcule (`date_fin` reste vide tant que le bail court). Seuls les baux en
    // cours SANS date de fin : un congé enregistré met le bail « en préavis » avec sa date de fin, et une date de fin
    // inscrite s'affiche déjà (« Date de fin inscrite au bail ») — pas de doublon, pas de date qui la contredirait.
    supabase.from("baux").select(BAIL_ET_SON_TERME)
      .eq("organization_id", orgId).eq("etat", "actif").is("date_fin", null).order("id").limit(PLAFOND),
  ]);
  if (appels.error || edls.error || baux.error || conges.error || revisables.error || enCours.error) return { liste: [], erreur: true };
  // Le plafond se juge sur la lecture entière, avant le filtre du portefeuille : une lecture coupée reste coupée.
  if ([appels, edls, baux, conges, revisables, enCours].some((r) => (r.data ?? []).length >= PLAFOND)) return { liste: [], erreur: true };
  // Audit du 10/12 (ADM-04) : chaque échéance est rattachée au logement de son bail ; hors portefeuille, elle est écartée.
  const lignesAppels = ((appels.data ?? []) as unknown as { id: string; bail_id: string; periode: string; date_echeance: string; montant_du: number | string; bail: UnOuPlusieurs<BailLie> }[]).filter((a) => garde(premier(a.bail)));
  const lignesEdl = ((edls.data ?? []) as unknown as { id: string; bail_id: string; type: string; etat: string; date_edl: string; bail: UnOuPlusieurs<BailLie> }[]).filter((e) => garde(premier(e.bail)));
  const lignesBaux = ((baux.data ?? []) as unknown as (BailLie & { date_fin: string })[]).filter((b) => garde(b));
  const lignesConges = ((conges.data ?? []) as unknown as { id: string; bail_id: string; par: string; date_effet: string; bail: UnOuPlusieurs<BailLie> }[]).filter((c) => garde(premier(c.bail)));
  const lignesRevisables = ((revisables.data ?? []) as unknown as (BailLie & { lot_id: string; date_debut: string | null })[]).filter((b) => garde(b));
  const lignesEnCours = ((enCours.data ?? []) as unknown as BailEnCours[]).filter((b) => garde(b));
  // Les termes se lisent pendant les autres lectures (la promesse ne rejette jamais).
  const termesLus = lireTermesDuMois(supabase, lignesEnCours, mois);

  // Q34 — la date limite de révision qui tombe dans le mois affiché : c'est la veille d'une date anniversaire du bail, et
  // la révision qu'elle clôt est celle prévue à la date anniversaire d'avant. Elle ne s'affiche pas si cette révision est
  // enregistrée, ni si le dernier DPE du logement est classé F ou G (la base refuserait la révision : même règle que le
  // rappel de « À faire »).
  const aSurveiller = lignesRevisables.flatMap((b) => {
    const prochaine = derniereDateAnniversaire(b.date_debut, mois.suivant);
    if (!prochaine) return [];
    const revisionPrevueLe = derniereDateAnniversaire(b.date_debut, veilleDe(prochaine));
    const limite = revisionPrevueLe ? dateLimiteRevision(b.date_debut, revisionPrevueLe) : null;
    return revisionPrevueLe && limite && limite >= mois.premier && limite < mois.suivant ? [{ bail: b, revisionPrevueLe, limite }] : [];
  });
  let limitesRevision: LimiteRevisionLue[] = [];
  if (aSurveiller.length > 0) {
    const [revisions, dpe] = await Promise.all([
      supabase.from("revisions_loyer").select("id, bail_id, date_effet")
        .eq("organization_id", orgId).in("bail_id", aSurveiller.map((x) => x.bail.id)).order("id").limit(PLAFOND * 4),
      supabase.from("diagnostics").select("id, lot_id, classe_dpe, date_realisation")
        .eq("organization_id", orgId).eq("type", "dpe").is("archived_at", null)
        .in("lot_id", [...new Set(aSurveiller.map((x) => x.bail.lot_id))]).order("id").limit(PLAFOND * 4),
    ]);
    if (revisions.error || dpe.error || (revisions.data ?? []).length >= PLAFOND * 4 || (dpe.data ?? []).length >= PLAFOND * 4) return { liste: [], erreur: true };
    const lignesRevisions = (revisions.data ?? []) as { bail_id: string; date_effet: string }[];
    const lignesDpe = (dpe.data ?? []) as { lot_id: string; classe_dpe: string | null; date_realisation: string | null }[];
    limitesRevision = aSurveiller
      .filter((x) => !lignesRevisions.some((r) => r.bail_id === x.bail.id && jour(r.date_effet) >= x.revisionPrevueLe && jour(r.date_effet) <= x.limite))
      .filter((x) => {
        const dernier = lignesDpe.filter((d) => d.lot_id === x.bail.lot_id)
          .sort((a, b) => (b.date_realisation ?? "").localeCompare(a.date_realisation ?? ""))[0];
        return !["F", "G"].includes(dernier?.classe_dpe ?? "");
      })
      .map((x) => ({ bailId: x.bail.id, jour: x.limite, revisionPrevueLe: x.revisionPrevueLe, ...identite(x.bail) }));
  }

  // L'état des règlements, mois appelé par mois appelé (un loyer échu le 5 décembre peut être celui de novembre).
  const couverts = new Map<string, number>();
  // Le dû et l'état viennent de la même lecture : un terme devenu « non dû » (congé enregistré après l'appel) n'est pas
  // un loyer attendu, et un dernier terme ramené au prorata s'affiche pour son montant réel (audit du 30/11/2026).
  // Baux clôturés (30/11/2026) : la même lecture rend aussi les termes des baux clôturés (leur état s'affichait « non
  // lu ») et dit « repris au décompte » le terme resté dû d'un bail dont le décompte de départ est finalisé.
  const dus = new Map<string, number>(), nonDus = new Set<string>(), repris = new Set<string>();
  const periodes = [...new Set(lignesAppels.filter((a) => premier(a.bail)?.etat !== "brouillon").map((a) => jour(a.periode).slice(0, 7)))];
  const etats = await Promise.all(periodes.map((p) => supabase.rpc("quittancement_mois", { p_org: orgId, p_mois: `${p}-01` })));
  const etatLu = etats.every((e) => !e.error);
  for (const e of etats) for (const l of ((e.data ?? []) as { appel_id: string; montant_du?: number | string | null; montant_couvert: number | string; statut?: string | null }[])) {
    couverts.set(l.appel_id, centimes(l.montant_couvert));
    if (l.montant_du != null) dus.set(l.appel_id, centimes(l.montant_du));
    if (l.statut === "non_du") nonDus.add(l.appel_id);
    if (l.statut === "au_decompte") repris.add(l.appel_id);
  }

  const decomptes = await lireDocumentsDecompteDepart(supabase, orgId, etatLu ? lignesAppels.filter(l => repris.has(l.id)).map(l => l.bail_id) : []);
  const loyers: LoyerLu[] = lignesAppels
    .filter((a) => premier(a.bail)?.etat !== "brouillon" && !(etatLu && nonDus.has(a.id)))
    .map((a) => ({
      appelId: a.id, bailId: a.bail_id, jour: jour(a.date_echeance), ...identite(premier(a.bail)),
      duCentimes: etatLu && dus.has(a.id) ? dus.get(a.id)! : centimes(a.montant_du),
      couvertCentimes: etatLu && couverts.has(a.id) ? couverts.get(a.id)! : null,
      ...(etatLu && repris.has(a.id) ? { reprisAuDecompte: true, decompteDocumentId: decomptes.get(a.bail_id) } : {}),
    }));
  const etatsDesLieux: EdlLu[] = lignesEdl.map((e) => ({
    id: e.id, bailId: e.bail_id, jour: jour(e.date_edl), type: e.type, signe: e.etat === "signe", ...identite(premier(e.bail)),
  }));
  const finsDeBail: FinBailLue[] = lignesBaux.map((b) => ({ bailId: b.id, jour: jour(b.date_fin), ...identite(b) }));
  const lesConges: CongeLu[] = lignesConges
    .filter((c) => ["actif", "preavis"].includes(premier(c.bail)?.etat ?? ""))
    .map((c) => ({ id: c.id, bailId: c.bail_id, jour: jour(c.date_effet), par: c.par, ...identite(premier(c.bail)) }));
  const { termes, limitesConge } = await termesLus;
  return { liste: construireEcheances(base, aujourdHui, { loyers, edls: etatsDesLieux, finsDeBail, conges: lesConges, limitesRevision, termes, limitesConge }), erreur: false };
}
