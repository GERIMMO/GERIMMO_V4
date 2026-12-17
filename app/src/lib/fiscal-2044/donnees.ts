// AIDE 2044 — lecture et assemblage partagés (29/11/2026). L'écran « Préparer ma déclaration » (components/recapitulatif-fiscal)
// et la fiche PDF préremplie lisent les MÊMES tables avec les MÊMES filtres et appellent le même `recapitulatifFiscal` : la fiche
// ne peut pas imprimer un autre chiffre que l'écran. Aucune règle fiscale nouvelle ici : ce module déplace du code existant.

import type { SupabaseClient } from "@supabase/supabase-js";
import { biensDuPerimetre, dansPerimetreFinancier } from "@/lib/finances";
import { lireEntitesPatrimoine, type EntitePatrimoine } from "@/lib/entites-patrimoine";
import { recapitulatifFiscal, type ComposantesFiscales, type EcritureFiscale, type ExerciceFiscalLot, type QualificationFiscale, type RecapitulatifFiscal } from "@/lib/fiscal";
import { identifiantsDesEcritures, lectureTronquee, lireParIdentifiants } from "@/lib/lectures-fiscales";
import { nombreAffiche } from "@/lib/nombre-affiche";

export type LotFiscal = { id: string; nom: string; bien_id: string | null };
export type PieceFiscale = EcritureFiscale & { bien_id?: string | null };

export type PerimetreFiscal = {
  /** Lots retenus ; `null` : tout le patrimoine de l'espace. */
  perimetre: Set<string> | null;
  /** La lecture des lots du bien choisi a échoué (l'écran affiche « les lots du bien » parmi les lectures en échec). */
  erreurBien: boolean;
  /** Le propriétaire demandé n'a pas pu être vérifié (lecture en échec ou propriétaire inconnu de l'année). */
  entiteIntrouvable: boolean;
  entite: EntitePatrimoine | null;
};

/** Le périmètre d'un récapitulatif : un bien, un propriétaire (ses lots de l'année), ou les deux, ou tout l'espace. */
export async function lirePerimetreFiscal(db: SupabaseClient, orgId: string, annee: number, bien?: string, entite?: string): Promise<PerimetreFiscal> {
  const { data: lotsDuBien, error: erreurBien } = bien
    ? await db.from("lots").select("id").eq("organization_id", orgId).eq("bien_id", bien)
    : { data: null, error: null };
  let perimetre = lotsDuBien ? new Set((lotsDuBien as { id: string }[]).map(l => l.id)) : null;
  if (!entite) return { perimetre, erreurBien: Boolean(erreurBien), entiteIntrouvable: false, entite: null };
  const patrimoine = await lireEntitesPatrimoine(db, orgId, annee);
  const choisie = patrimoine.entites.find(e => e.id === entite);
  if (patrimoine.erreur || !choisie) return { perimetre, erreurBien: Boolean(erreurBien), entiteIntrouvable: true, entite: null };
  perimetre = new Set(choisie.lots.filter(id => !perimetre || perimetre.has(id)));
  return { perimetre, erreurBien: Boolean(erreurBien), entiteIntrouvable: false, entite: choisie };
}

export type LectureLivreFiscal = {
  ecritures: PieceFiscale[]; exercicesRows: ExerciceFiscalLot[]; lotsRows: LotFiscal[];
  qualificationsRows: QualificationFiscale[]; composantesRows: ComposantesFiscales[];
  /** Lectures en échec, dans l'ordre où l'écran les cite. */
  enEchec: string[];
  /** Lectures qui ont atteint le plafond de lignes de l'API (X12) : peut-être coupées. */
  tronquees: string[];
};

/**
 * X12 (FIN-12) : les écritures de l'année se lisent d'abord ; qualifications et captures ne se lisent QUE pour elles (et pour les
 * pièces d'origine de leurs contre-écritures), par paquets d'identifiants. Avec un bien ou un propriétaire, les écritures viennent
 * de la vue `journal_par_bien` (qui rattache une dépense d'immeuble à son bien).
 */
export async function lireLivreFiscal(db: SupabaseClient, orgId: string, annee: number, parBien: boolean): Promise<LectureLivreFiscal> {
  const [
    { data: ecritures, error: erreurEcritures },
    { data: exercicesRows, error: erreurExercices },
    { data: lotsRows, error: erreurLots },
  ] = await Promise.all([
    (parBien
      ? db.from("journal_par_bien").select("bien_id,id,categorie,sens,montant,date_piece,contre_ecriture_de,lot_id,bail_id,encaissement_id,libelle")
      : db.from("ecritures").select("bien_id:bien_source_id,id,categorie,sens,montant,date_piece,contre_ecriture_de,lot_id,bail_id,encaissement_id,libelle")).eq("organization_id", orgId).gte("date_piece", `${annee}-01-01`).lte("date_piece", `${annee}-12-31`),
    db.from("fiscal_exercices_lots").select("*").eq("organization_id", orgId).eq("annee", annee).order("version", { ascending: false }),
    db.from("lots").select("id,nom,bien_id").eq("organization_id", orgId).order("nom"),
  ]);
  const ecrituresTronquees = lectureTronquee(ecritures);
  const identifiants = erreurEcritures || ecrituresTronquees ? [] : identifiantsDesEcritures(ecritures ?? []);
  const [
    { data: qualificationsRows, error: erreurQualifications, tronquee: qualificationsTronquees },
    { data: composantesRows, error: erreurComposantes, tronquee: composantesTronquees },
  ] = await Promise.all([
    lireParIdentifiants(identifiants, paquet => db.from("fiscal_qualifications_ecritures").select("*").eq("organization_id", orgId).in("ecriture_id", paquet).order("version", { ascending: false })),
    lireParIdentifiants(identifiants, paquet => db.from("fiscal_encaissements_composantes").select("*").eq("organization_id", orgId).in("ecriture_id", paquet)),
  ]);
  return {
    ecritures: (ecritures ?? []) as PieceFiscale[],
    exercicesRows: (exercicesRows ?? []) as ExerciceFiscalLot[],
    lotsRows: (lotsRows ?? []) as LotFiscal[],
    qualificationsRows: (qualificationsRows ?? []) as QualificationFiscale[],
    composantesRows: (composantesRows ?? []) as ComposantesFiscales[],
    enEchec: [erreurEcritures && "les écritures", erreurQualifications && "les qualifications", erreurComposantes && "les composantes historiques", erreurExercices && "les exercices confirmés", erreurLots && "les lots"].filter((x): x is string => Boolean(x)),
    tronquees: [ecrituresTronquees && `des écritures de ${annee}`, qualificationsTronquees && "des qualifications fiscales", composantesTronquees && "des captures d’encaissement", lectureTronquee(exercicesRows) && "des exercices confirmés", lectureTronquee(lotsRows) && "des lots"].filter((x): x is string => Boolean(x)),
  };
}

export type LivreFiscalAssemble = {
  qualifications: Map<string, QualificationFiscale>;
  composantes: Map<string, ComposantesFiscales>;
  exercices: Map<string, ExerciceFiscalLot>;
  /** Lots du périmètre, triés par nom. */
  lots: LotFiscal[];
  biensInclus: Set<string>;
  /** Pièces de l'année retenues dans le périmètre. */
  pieces: PieceFiscale[];
  /** Un avis de taxe foncière du patrimoine n'est rattaché à aucun bien : aucun résultat par bien ne peut être retenu. */
  taxeFonciereARattacher: boolean;
  recap: RecapitulatifFiscal;
};

export function assemblerLivreFiscal(lecture: LectureLivreFiscal, annee: number, perimetre: Set<string> | null, bien?: string, entite?: string): LivreFiscalAssemble {
  const qualifications = new Map<string, QualificationFiscale>();
  for (const q of lecture.qualificationsRows) if (!qualifications.has(q.ecriture_id)) qualifications.set(q.ecriture_id, q);
  const composantes = new Map(lecture.composantesRows.map(c => [c.ecriture_id, c]));
  const exercices = new Map<string, ExerciceFiscalLot>();
  for (const x of lecture.exercicesRows) if ((!perimetre || perimetre.has(x.lot_id)) && !exercices.has(x.lot_id)) exercices.set(x.lot_id, x);
  const lots = lecture.lotsRows.filter(l => !perimetre || perimetre.has(l.id));
  const biensInclus = bien && !entite ? new Set([bien]) : biensDuPerimetre(lecture.lotsRows as { id: string; bien_id: string }[], perimetre, bien);
  const pieces = lecture.ecritures.filter(e => {
    const lot = e.lot_id ?? qualifications.get(e.contre_ecriture_de ?? e.id ?? "")?.lot_id;
    return dansPerimetreFinancier(lot, e.bien_id, perimetre, biensInclus);
  });
  const taxeFonciereARattacher = Boolean(perimetre) && lecture.ecritures.some(e => e.categorie === "Taxe foncière" && !e.lot_id && !e.bien_id && !qualifications.get(e.contre_ecriture_de ?? e.id ?? "")?.lot_id);
  const recap = recapitulatifFiscal(pieces, annee, { qualifications, composantes, exercices, exigerPerimetre: true });
  return { qualifications, composantes, exercices, lots, biensInclus, pieces, taxeFonciereARattacher, recap };
}

export type RecapitulatifDuBien = { bienId: string; lots: LotFiscal[]; recap: RecapitulatifFiscal };

/**
 * La 2044 se remplit immeuble par immeuble : le même calcul, refait sur les pièces et les exercices des lots de chaque bien.
 * Une pièce est rangée au bien de son lot (ou du lot de sa qualification), sinon au bien que porte la vue `journal_par_bien`.
 * Une pièce sans bien connu reste « à qualifier » dans le récapitulatif global : la fiche n'est alors pas produite.
 */
export function recapitulatifsParBien(assemblage: LivreFiscalAssemble, lotsRows: LotFiscal[], annee: number): RecapitulatifDuBien[] {
  const bienDuLot = new Map(lotsRows.map(l => [l.id, l.bien_id]));
  const bienDe = (e: PieceFiscale) => {
    const lot = e.lot_id ?? assemblage.qualifications.get(e.contre_ecriture_de ?? e.id ?? "")?.lot_id;
    return (lot ? bienDuLot.get(lot) : null) ?? e.bien_id ?? null;
  };
  const biens = new Set<string>();
  for (const l of assemblage.lots) if (l.bien_id) biens.add(l.bien_id);
  for (const e of assemblage.pieces) { const b = bienDe(e); if (b) biens.add(b); }
  return [...biens].map(bienId => {
    const lots = assemblage.lots.filter(l => l.bien_id === bienId);
    const exercices = new Map([...assemblage.exercices].filter(([lot]) => bienDuLot.get(lot) === bienId));
    const pieces = assemblage.pieces.filter(e => bienDe(e) === bienId);
    const recap = recapitulatifFiscal(pieces, annee, { qualifications: assemblage.qualifications, composantes: assemblage.composantes, exercices, exigerPerimetre: true });
    return { bienId, lots, recap };
  });
}

type BienLu = { id: string; nom: string; address_line1: string | null; address_line2: string | null; postal_code: string | null; city: string | null };
export type ColonneImmeuble = { bienId: string; nom: string; adresse: string; nbLocaux: number; recap: RecapitulatifFiscal; indivision: boolean };

/**
 * Les colonnes « immeuble » d'une fiche (2044 ou 2072) : les biens qui ont au moins un logement en location nue sur l'année
 * (période confirmée) ou un montant, avec leur adresse, triés par nom. Garde : la somme des colonnes redonne chaque rubrique du
 * récapitulatif global, à un centime près par immeuble ; sinon rien n'est produit.
 */
export async function lireColonnesImmeubles(db: SupabaseClient, orgId: string, annee: number, assemblage: LivreFiscalAssemble, lotsRows: LotFiscal[]): Promise<{ colonnes: ColonneImmeuble[] } | { erreur: string; status: number }> {
  // Relecture du 29/11 (point 7) : une dépense d'immeuble qualifiée sur un logement d'un AUTRE immeuble serait imprimée dans la
  // mauvaise colonne (la fonction de qualification ne le vérifie pas). La fiche refuse plutôt que de mélanger deux immeubles.
  const bienDuLot = new Map(lotsRows.map(l => [l.id, l.bien_id]));
  for (const e of assemblage.pieces) {
    const lotQualifie = e.lot_id ? null : assemblage.qualifications.get(e.contre_ecriture_de ?? e.id ?? "")?.lot_id;
    if (lotQualifie && e.bien_id && bienDuLot.get(lotQualifie) !== e.bien_id) return { erreur: `La pièce « ${e.libelle || e.categorie} » du ${e.date_piece.split("-").reverse().join("/")} concerne un immeuble mais est rattachée à un logement d’un autre immeuble : corrigez sa qualification dans « Qualifier les pièces ».`, status: 409 };
  }
  const nus = new Set(assemblage.lots.filter(l => assemblage.exercices.get(l.id)?.periodes.some(p => p.regime === "nu")).map(l => l.id));
  const enIndivision = new Set(assemblage.lots.filter(l => assemblage.exercices.get(l.id)?.periodes.some(p => p.regime === "nu" && Number(p.quote_part) !== 100)).map(l => l.id));
  const parBien = recapitulatifsParBien(assemblage, lotsRows, annee)
    .map(b => ({ ...b, nbLocaux: b.lots.filter(l => nus.has(l.id)).length, indivision: b.lots.some(l => enIndivision.has(l.id)) }))
    .filter(b => b.nbLocaux > 0 || b.recap.rubriques.some(r => r.montantQuotePart !== 0));
  if (!parBien.length) return { erreur: `Aucun logement en location nue en ${annee} : aucune ligne de revenus fonciers à reporter.`, status: 409 };
  for (const r of assemblage.recap.rubriques) {
    const somme = parBien.reduce((s, b) => s + (b.recap.rubriques.find(x => x.code === r.code)?.montantQuotePart ?? 0), 0);
    if (Math.abs(somme - r.montantQuotePart) > 0.01 * parBien.length + 1e-9) return { erreur: "Les montants par immeuble ne redonnent pas ceux du récapitulatif. Aucune fiche n’est produite ; signalez-le au support.", status: 503 };
  }
  const lus = await db.from("biens").select("id,nom,address_line1,address_line2,postal_code,city").eq("organization_id", orgId).in("id", parBien.map(b => b.bienId));
  const biensLus = (lus.data ?? []) as BienLu[];
  if (lus.error || biensLus.length !== parBien.length) return { erreur: "Les adresses des biens n’ont pas pu être lues. Réessayez dans un instant.", status: 503 };
  const colonnes = parBien.map(b => {
    const l = biensLus.find(x => x.id === b.bienId)!;
    const adresse = [l.address_line1, l.address_line2, [l.postal_code, l.city].filter(Boolean).join(" ")].map(x => (x ?? "").trim()).filter(Boolean).join(", ");
    return { bienId: b.bienId, nom: l.nom, adresse, nbLocaux: b.nbLocaux, recap: b.recap, indivision: b.indivision };
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return { colonnes };
}

type DetentionLue = { lot_id: string; person_id: string; date_debut: string; date_fin: string | null; quote_part: number | string };

/**
 * Relecture du 29/11 (point bloquant) : la période fiscale d'un logement porte ses droits (« Vos droits (%) ») sans dire à quel
 * propriétaire ils appartiennent. Avant de produire une fiche pour un propriétaire (ou un foyer), chaque logement loué nu du
 * périmètre doit n'avoir, sur l'année, que des détenteurs de ce propriétaire ou de ce foyer, et chaque période « nu » doit être
 * couverte par leurs détentions, avec la même part. Sinon le même loyer pourrait figurer sur deux fiches. `null` : tout concorde.
 */
export async function verifierProprietairesFiche(db: SupabaseClient, orgId: string, annee: number, assemblage: LivreFiscalAssemble, personnes: Set<string>): Promise<{ erreur: string; status: number } | null> {
  const lots = assemblage.lots.filter(l => assemblage.exercices.get(l.id)?.periodes.some(p => p.regime === "nu"));
  if (!lots.length) return null;
  const lus = await db.from("detentions").select("lot_id,person_id,date_debut,date_fin,quote_part").eq("organization_id", orgId).in("lot_id", lots.map(l => l.id)).lte("date_debut", `${annee}-12-31`);
  if (lus.error || lectureTronquee(lus.data)) return { erreur: "Les détentions des logements n’ont pas pu être vérifiées. Réessayez dans un instant.", status: 503 };
  const detentions = ((lus.data ?? []) as DetentionLue[]).filter(d => !d.date_fin || d.date_fin >= `${annee}-01-01`);
  for (const lot of lots) {
    const duLot = detentions.filter(d => d.lot_id === lot.id);
    if (duLot.some(d => !personnes.has(d.person_id))) return { erreur: `Le logement « ${lot.nom} » a un autre propriétaire enregistré en ${annee} (indivision ou changement de propriétaire) : la fiche ne peut pas répartir ses montants. S’il s’agit de votre conjoint, créez la fiche du foyer.`, status: 409 };
    for (const p of assemblage.exercices.get(lot.id)?.periodes.filter(x => x.regime === "nu") ?? []) {
      const couvrent = duLot.filter(d => d.date_debut <= p.debut && (!d.date_fin || d.date_fin >= p.fin));
      const part = couvrent.reduce((s, d) => s + Number(d.quote_part), 0);
      if (!couvrent.length || Math.abs(part - Number(p.quote_part)) > 0.001) return { erreur: `Logement « ${lot.nom} » : les droits de la période fiscale (${p.quote_part} %) ne correspondent pas aux détentions enregistrées (${nombreAffiche(part)} %). Corrigez la période fiscale ou la détention avant de créer la fiche.`, status: 409 };
    }
  }
  return null;
}
