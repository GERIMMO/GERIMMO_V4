import type { SupabaseClient } from "@supabase/supabase-js";
import { premier, type UnOuPlusieurs } from "@/lib/postgrest";
import { aujourdhuiParis, estExpiree, eur, formaterDate } from "@/lib/ged";
import { diagnosticsExigibles, obligatoireEnDefaut } from "@/lib/diagnostics";
import { statutDiagnostic } from "@/lib/parc";
import { avecEcheanceReglementaire } from "@/lib/documents-bail";
import { RACINE_AGENCE, RACINE_PROPRIETAIRE } from "@/lib/racine-espace";
import { lirePlansApurementEnCours } from "@/lib/rappels-loyers";
import { lireToutesLesPages, type PageLue } from "@/lib/lecture-complete";
import { dateLimiteRevision, derniereDateAnniversaire } from "@/lib/baux";

// Actions attendues sur les baux — LA source commune (audit 09/09,
// P2). L'accueil du propriétaire disait « tout est en ordre » pendant que la
// fiche du bail listait un impayé, un état des lieux d'entrée non signé et
// des diagnostics manquants : chaque écran calculait dans son coin. Ce module
// produit les mêmes items partout — fiche bail, accueil propriétaire,
// tableau de bord — chacun menant à l'écran qui résout l'action :
//   - loyers impayés (appels échus non couverts par les encaissements,
//     imputés du plus ancien au plus récent comme etat_loyers_bail) ;
//   - état des lieux d'entrée non signé sur un bail en cours ;
//   - diagnostics obligatoires absents ou expirés (DPE au lot en habitation,
//     ERP au bien — même critère que lot_blocages_location côté SQL) ;
//   - pièces de la GED expirées (documents_a_renouveler) ;
//   - révision annuelle du loyer possible, à la date anniversaire d'un bail qui la prévoit (audit palier 1, P1-13),
//     puis, si elle n'est toujours pas demandée, dans les trente jours qui précèdent sa date limite (décision Q23) ;
//   - attestation d'assurance habitation absente sur un bail en cours ou en préavis (audit Thira du 10/12, ADM-05).
// Calcul à la volée, sans nouvelle table ni tâche asynchrone.

/**
 * Le rappel de la révision annuelle paraît à la date anniversaire du bail et reste affiché ce nombre de jours, puis
 * s'efface de lui-même (la révision reste possible depuis la fiche du bail). Sans cette borne, un bailleur qui choisit
 * de ne pas réviser garderait le rappel toute l'année. Réglage de produit, noté dans QUESTIONS.md.
 */
export const JOURS_RAPPEL_REVISION = 60;
/**
 * Décision Q23 du 24/11/2026 : la révision d'une année se demande pendant un an (voir `dateLimiteRevision`). Un second
 * rappel paraît ce nombre de jours avant la date limite, au même endroit que le premier (« À faire »), et s'efface
 * comme lui dès que la révision est enregistrée. Aucun e-mail : ni le premier rappel ni le second n'en envoient.
 */
export const JOURS_SECOND_RAPPEL_REVISION = 30;
const joursDepuis = (depuis: string, jusqua: string) =>
  Math.round((Date.parse(`${jusqua}T00:00:00Z`) - Date.parse(`${depuis}T00:00:00Z`)) / 86_400_000);

export type ActionAttendue = {
  cle: string;
  titre: string;
  detail: string | null;
  href: string;
  critique: boolean;
  /** Le dernier jour utile quand il existe : la révision du loyer se perd passé sa date limite. « À faire » range par là. */
  echeance?: string;
  bailClotureId?: string;
  logementId?: string;
  /**
   * Les diagnostics expirés que porte un item « DPE/ERP absent ou expiré » :
   * l'alerte `diagnostic_expiration` ne connaît que son `diagnostic_id`, pas
   * le lot ni le bien — c'est par là qu'on la reconnaît (25/09).
   */
  diagnosticIds?: string[];
};

type BailSuivi = {
  id: string;
  etat: string;
  lot_id: string;
  chambre_id?: string | null;
  /** Date de bascule (20/11/2026) : renseignée pour un bail repris en cours, dont l'entrée a eu lieu avant Gerimmo. */
  loyers_suivis_depuis?: string | null;
  /** Audit palier 1, P1-13 : l'entrée et la clause de révision, pour rappeler la révision annuelle à sa date. */
  date_debut?: string | null;
  /** Audit Thira du 10/12 (ADM-05) : le locataire principal, dont l'attestation d'assurance est cherchée. */
  locataire_principal?: string | null;
  date_fin?: string | null;
  revision_irl?: boolean | null;
  lot: UnOuPlusieurs<{
    id: string;
    nom: string;
    bien_id: string;
    bien: UnOuPlusieurs<{
      id: string;
      nom: string;
      type: string;
      annee_construction: number | null;
    }>;
  }>;
};

/** Les anciens numeric peuvent précéder les contraintes « fini / au centime » : ne jamais en déduire une dette. */
function centimesFiables(brut: unknown, zeroPermis: boolean): number | null {
  if (brut === null || brut === undefined || (typeof brut === "string" && !brut.trim())) return null;
  const montant = Number(brut), centimes = Math.round(montant * 100);
  if (!Number.isFinite(montant) || montant < 0 || (!zeroPermis && montant === 0)
    || !Number.isSafeInteger(centimes)
    || Math.abs(montant - centimes / 100) > Number.EPSILON * Math.max(1, Math.abs(montant)) * 4) return null;
  return centimes;
}

export type LectureActionsAttendues = {
  actions: ActionAttendue[];
  erreurs: { baux: boolean; edls: boolean; appels: boolean; encaissements: boolean; diagnostics: boolean; pieces: boolean; revisions: boolean; assurances: boolean };
};
type OptionsActionsAttendues = {
  bailId?: string;
  portefeuille?: Set<string> | null;
  /** « /espace » pour le propriétaire direct, « /agence » par défaut. */
  racine?: string;
};

/** Une rupture de transport et une réponse en erreur rendent la catégorie indisponible. */
async function lectureCompleteSecurisee<T extends { id: string }>(page: (debut: number, fin: number) => PromiseLike<PageLue<T>>): Promise<{ data: T[] | null; error: boolean }> {
  try { const retour = await lireToutesLesPages(page, ligne => ligne.id); return { data: retour.lignes, error: Boolean(retour.echec) }; }
  catch { return { data: null, error: true }; }
}

/** Les filtres IN restent bornés : un grand patrimoine ne dépasse pas la taille maximale de l'URL. */
async function lirePourLesBaux<T extends { id: string }>(ids: string[], page: (baux: string[], debut: number, fin: number) => PromiseLike<PageLue<T>>) {
  const lignes: T[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const lecture = await lectureCompleteSecurisee((debut, fin) => page(ids.slice(i, i + 100), debut, fin));
    if (lecture.error) return { data: null, error: true };
    lignes.push(...lecture.data!);
  }
  return { data: lignes, error: false };
}

/** Compatibilité des lecteurs qui attendent uniquement les actions fiables. */
export async function actionsAttendues(supabase: SupabaseClient, orgId: string, options: OptionsActionsAttendues = {}): Promise<ActionAttendue[]> {
  return (await lireActionsAttendues(supabase, orgId, options)).actions;
}

export async function lireActionsAttendues(
  supabase: SupabaseClient,
  orgId: string,
  options: OptionsActionsAttendues = {}
): Promise<LectureActionsAttendues> {
  const aujourdhui = aujourdhuiParis();
  const { bailId, portefeuille, racine = RACINE_AGENCE } = options;
  const base = `${racine}/${orgId}`;

  const { data: bauxBruts, error: erreurBaux } = await lectureCompleteSecurisee<BailSuivi>((debut, fin) => {
    let requeteBaux = supabase.from("baux").select(
      "id, etat, lot_id, chambre_id, loyers_suivis_depuis, date_debut, date_fin, revision_irl, locataire_principal, lot:lots(id, nom, bien_id, bien:biens!lots_bien_id_fkey(id, nom, type, annee_construction))", { count: "exact" },
    ).eq("organization_id", orgId).in("etat", ["actif", "preavis", "termine"]);
    if (bailId) requeteBaux = requeteBaux.eq("id", bailId);
    return requeteBaux.order("id").range(debut, fin);
  });
  const bauxIllisibles = Boolean(erreurBaux) || !Array.isArray(bauxBruts);

  const baux = ((bauxIllisibles ? [] : bauxBruts) as unknown as BailSuivi[]).filter(
    (b) => !portefeuille || portefeuille.has(b.lot_id)
  );
  const bailIds = baux.map((b) => b.id);
  const bauxEnCoursIds = baux.filter(b => b.etat !== "termine").map(b => b.id);
  // Rappel de la révision annuelle (audit palier 1, P1-13) : seuls les baux en cours qui prévoient la révision et
  // dont la date anniversaire vient de passer sont relus.
  // Décision Q23 du 24/11 : ils sont relus aussi dans les trente jours qui précèdent la date limite de la révision.
  const echeanceRevision = new Map<string, { echeance: string; limite: string | null; premierRappel: boolean; secondRappel: boolean }>();
  for (const b of baux) {
    if (b.etat !== "actif" || b.revision_irl !== true) continue;
    const echeance = derniereDateAnniversaire(b.date_debut, aujourdhui);
    if (!echeance) continue;
    const limite = dateLimiteRevision(b.date_debut, echeance);
    const premierRappel = joursDepuis(echeance, aujourdhui) <= JOURS_RAPPEL_REVISION;
    const secondRappel = limite !== null && joursDepuis(aujourdhui, limite) <= JOURS_SECOND_RAPPEL_REVISION;
    if (premierRappel || secondRappel) echeanceRevision.set(b.id, { echeance, limite, premierRappel, secondRappel });
  }
  const chambreIds = [...new Set(baux.flatMap((b) => b.chambre_id ? [b.chambre_id] : []))];
  // Assurance habitation du locataire (audit Thira du 10/12, ADM-05) : l'alerte planifiée ne suivait que l'échéance d'une
  // attestation déposée ; un bail en cours SANS attestation ne se signalait nulle part. L'attestation compte quand elle
  // est rattachée au locataire principal ou à un colocataire encore présent — là où l'activation du bail la range
  // (20261027100300), où le locataire la dépose et où l'alerte d'échéance la lit. Un bail sans locataire principal
  // connu n'est pas jugé.
  const bauxAssurance = baux.filter((b) => (b.etat === "actif" || b.etat === "preavis") && Boolean(b.locataire_principal));

  const vide = { data: [] as never[], error: false };
  // Le décompte finalisé porte déjà le solde de départ. Ne relire ni ses échéances ni ses règlements historiques.
  const lectureFinances = lirePourLesBaux<{ id: string; bail_id: string }>(bailIds, (ids, debut, fin) => supabase
    .from("restitutions").select("id,bail_id", { count: "exact" })
    .eq("organization_id", orgId).eq("statut", "finalise")
    .in("bail_id", ids).order("id").range(debut, fin)).then(async ({ data: decompte, error: erreurDecompte }) => {
    const bauxAuDecompte = new Set((decompte ?? []).map(r => r.bail_id));
    const aLire = erreurDecompte ? [] : bailIds.filter(id => !bauxAuDecompte.has(id));
    const [appels, encaissements] = await Promise.all([
      lirePourLesBaux<{ id: string; bail_id: string; periode: string; montant_du: number; date_echeance: string }>(aLire, (ids, debut, fin) => supabase
        .from("appels_loyer").select("id,bail_id,periode,montant_du,date_echeance", { count: "exact" })
        .eq("organization_id", orgId).in("bail_id", ids).order("id").range(debut, fin)),
      lirePourLesBaux<{ id: string; bail_id: string; montant: number; mois_caf: string | null }>(aLire, (ids, debut, fin) => supabase
        .from("encaissements").select("id,bail_id,montant,mois_caf", { count: "exact" })
        .eq("organization_id", orgId).in("bail_id", ids).order("id").range(debut, fin)),
    ]);
    return { appels, encaissements, erreurDecompte, bauxAuDecompte };
  });
  const lectureAssurances = lirePourLesBaux<{ id: string; bail_id: string; person_id: string }>(bauxAssurance.map((b) => b.id), (ids, debut, fin) => supabase
    .from("bail_personnes").select("id,bail_id,person_id", { count: "exact" })
    .eq("organization_id", orgId).eq("role", "colocataire").is("date_depart", null)
    .in("bail_id", ids).order("id").range(debut, fin)).then(async ({ data: colocataires, error: erreurColocataires }) => {
    if (erreurColocataires || !colocataires) return { assures: null as Set<string> | null };
    const personnesParBail = new Map(bauxAssurance.map((b) => [b.id, new Set([b.locataire_principal!])]));
    for (const c of colocataires) personnesParBail.get(c.bail_id)?.add(c.person_id);
    const personnes = [...new Set([...personnesParBail.values()].flatMap((ensemble) => [...ensemble]))];
    const { data: liens, error: erreurLiens } = await lirePourLesBaux<{ id: string; entite_id: string; document: UnOuPlusieurs<{ type: string; purged_at: string | null }> | null }>(personnes, (ids, debut, fin) => supabase
      .from("document_liens").select("id,entite_id,document:documents(type,purged_at)", { count: "exact" })
      .eq("organization_id", orgId).eq("entite", "personne")
      .in("entite_id", ids).order("id").range(debut, fin));
    if (erreurLiens || !liens) return { assures: null };
    const personnesAssurees = new Set(liens.flatMap((l) => {
      const document = premier(l.document);
      return document && document.type === "attestation_assurance" && !document.purged_at ? [l.entite_id] : [];
    }));
    return { assures: new Set([...personnesParBail].flatMap(([id, ensemble]) => [...ensemble].some((p) => personnesAssurees.has(p)) ? [id] : [])) };
  });
  const [
    { data: edlsSignes, error: erreurEdls },
    { appels: { data: appels, error: erreurAppels }, encaissements: { data: encaissements, error: erreurEncaissements }, erreurDecompte, bauxAuDecompte },
    { data: diagnostics, error: erreurDiagnostics },
    { data: piecesARenouveler, error: erreurPieces },
    { data: chambres },
    { data: revisionsLues, error: erreurRevisions },
    { assures: bauxAssures },
  ] = await Promise.all([
    lirePourLesBaux<{ id: string; bail_id: string }>(bauxEnCoursIds, (ids, debut, fin) => supabase
          .from("etats_des_lieux")
          .select("id,bail_id", { count: "exact" })
          .eq("organization_id", orgId)
          .eq("type", "entree")
          .eq("etat", "signe")
          .in("bail_id", ids).order("id").range(debut, fin)),
    lectureFinances,
    bauxEnCoursIds.length
      ? lectureCompleteSecurisee<{ id: string; type: string; lot_id: string | null; bien_id: string | null; date_realisation: string | null; date_expiration: string | null; classe_dpe: string | null }>((debut, fin) => supabase
          .from("diagnostics")
          .select("id,type,lot_id,bien_id,date_realisation,date_expiration,classe_dpe", { count: "exact" })
          .eq("organization_id", orgId)
          .in("type", ["dpe", "erp"])
          .is("archived_at", null).order("id").range(debut, fin))
      : Promise.resolve(vide),
    // Les pièces expirées sont une affaire d'organisation, pas d'un bail :
    // hors sujet quand on ne regarde qu'un bail.
    bailId
      ? Promise.resolve(vide)
      : lectureCompleteSecurisee<{ id: string; titre: string; expire_le: string }>((debut, fin) => supabase.rpc("documents_a_renouveler", {
          p_org: orgId,
          p_limite: aujourdhui,
          p_lots: portefeuille ? [...portefeuille] : null,
        }, { count: "exact" }).order("id").range(debut, fin)),
    // Colocation : la chambre distingue les baux d'un même lot (audit du 27/10, LAT-04). Sans elle, le lot suffit.
    lirePourLesBaux<{ id: string; nom: string }>(chambreIds, (ids, debut, fin) => supabase
          .from("lot_chambres")
          .select("id,nom", { count: "exact" })
          .eq("organization_id", orgId)
          .in("id", ids).order("id").range(debut, fin)),
    lirePourLesBaux<{ id: string; bail_id: string; date_effet: string }>([...echeanceRevision.keys()], (ids, debut, fin) => supabase
      .from("revisions_loyer").select("id,bail_id,date_effet", { count: "exact" })
      .eq("organization_id", orgId)
      .in("bail_id", ids).order("id").range(debut, fin)),
    lectureAssurances,
  ]);

  const erreurs: LectureActionsAttendues["erreurs"] = {
    baux: bauxIllisibles,
    edls: Boolean(erreurEdls) || !Array.isArray(edlsSignes),
    appels: Boolean(erreurDecompte || erreurAppels) || !Array.isArray(appels),
    encaissements: Boolean(erreurEncaissements) || !Array.isArray(encaissements),
    diagnostics: Boolean(erreurDiagnostics) || !Array.isArray(diagnostics),
    pieces: Boolean(erreurPieces) || !Array.isArray(piecesARenouveler),
    revisions: Boolean(erreurRevisions) || !Array.isArray(revisionsLues),
    assurances: !bauxAssures,
  };

  // Un montant illisible écarte le bail concerné et laisse les autres dettes vérifiables.
  const lectureFinanciereEnEchec = erreurs.appels || erreurs.encaissements;
  const bauxFinancesIllisibles = new Set<string>();
  const nomsChambres = new Map(((chambres ?? []) as { id: string; nom: string }[]).map((c) => [c.id, c.nom]));
  const bailsAvecEdl = new Set(
    ((edlsSignes ?? []) as { bail_id: string }[]).map((e) => e.bail_id)
  );
  const encaisseParBail = new Map<string, number>();
  const aidesParBail = new Map<string, Map<string, number>>();
  for (const e of encaissements ?? []) {
    const montant = centimesFiables(e.montant, false), cumul = (encaisseParBail.get(e.bail_id) ?? 0) + (montant ?? 0);
    if (montant === null || !Number.isSafeInteger(cumul)) {
      erreurs.encaissements = true;
      bauxFinancesIllisibles.add(e.bail_id);
    } else {
      encaisseParBail.set(e.bail_id, cumul);
      if (e.mois_caf) {
        const aides = aidesParBail.get(e.bail_id) ?? new Map<string, number>();
        aides.set(e.mois_caf, (aides.get(e.mois_caf) ?? 0) + montant);
        aidesParBail.set(e.bail_id, aides);
      }
    }
  }
  const appelsParBail = new Map<string, { periode: string; montant_du: number; date_echeance: string }[]>();
  for (const a of appels ?? []) {
    const liste = appelsParBail.get(a.bail_id) ?? [];
    const montant = centimesFiables(a.montant_du, true);
    if (montant === null || !/^\d{4}-\d{2}-\d{2}$/.test(a.date_echeance)) {
      erreurs.appels = true;
      bauxFinancesIllisibles.add(a.bail_id);
    } else liste.push({ ...a, periode: a.periode ?? a.date_echeance.slice(0, 7) + "-01", montant_du: montant });
    appelsParBail.set(a.bail_id, liste);
  }
  // DOC-01 : l'échéance d'un DPE d'avant le 01/07/2021 est plafonnée (décret n° 2020-1610), comme en base.
  const lignesDiagnostics = avecEcheanceReglementaire((diagnostics ?? []) as {
    id: string;
    type: string;
    lot_id: string | null;
    bien_id: string | null;
    date_realisation: string | null;
    date_expiration: string | null;
    classe_dpe?: string | null;
  }[]);
  // Les diagnostics d'un type déjà expirés parmi ceux déposés : ce sont eux
  // que la tâche de nuit a signalés par une alerte.
  const expires = (type: string, deposes: typeof lignesDiagnostics) =>
    deposes
      .filter((d) => d.type === type && statutDiagnostic(d.date_expiration) === "expire")
      .map((d) => d.id);

  const impayes: ActionAttendue[] = [];
  const edls: ActionAttendue[] = [];
  const diags: ActionAttendue[] = [];
  const revisionsPossibles: ActionAttendue[] = [];
  const assurances: ActionAttendue[] = [];
  // Un bail déjà révisé depuis sa dernière date anniversaire n'a plus rien à rappeler cette année.
  const derniereRevisionParBail = new Map<string, string>();
  for (const r of (revisionsLues ?? []) as { bail_id: string; date_effet: string }[]) {
    if ((derniereRevisionParBail.get(r.bail_id) ?? "") < r.date_effet) derniereRevisionParBail.set(r.bail_id, r.date_effet);
  }
  const biensSignales = new Set<string>();

  for (const bail of baux) {
    const lot = premier(bail.lot);
    const bien = premier(lot?.bien ?? null);
    const nomLot = lot?.nom ?? "Lot";
    // Sur la fiche d'UN bail, le lot est déjà en tête de page : le répéter à
    // chaque étape de « À faire maintenant » allongeait les lignes (trois sur
    // téléphone) sans rien apprendre (24/09). L'accueil, qui mêle tous les
    // baux, garde le nom du lot.
    const surLeLot = bailId ? "" : ` — ${nomLot}`;
    const chambre = bail.chambre_id ? nomsChambres.get(bail.chambre_id) : null;
    const surLeBail = bailId ? "" : ` — ${nomLot}${chambre ? ` · ${chambre}` : ""}`;

    // Comme dans l’échéancier, l’aide est réservée à son mois, même si le
    // terme n’est pas échu. Les autres paiements et les reliquats restent libres.
    const aides = aidesParBail.get(bail.id);
    const aCouvrir = (appelsParBail.get(bail.id) ?? [])
      .filter(a => !bail.date_fin || a.periode.slice(0, 7) <= bail.date_fin.slice(0, 7))
      .sort((a, b) => a.periode.localeCompare(b.periode))
      .map(a => ({ ...a, aide: Math.min(a.montant_du, aides?.get(a.periode) ?? 0) }));
    let libre = (encaisseParBail.get(bail.id) ?? 0) - aCouvrir.reduce((s, a) => s + a.aide, 0);
    let echeancesImpayees = 0;
    for (const a of aCouvrir) {
      const apresAide = a.montant_du - a.aide;
      const couvert = Math.min(apresAide, libre);
      libre -= couvert;
      if (a.date_echeance < aujourdhui) echeancesImpayees += apresAide - couvert;
    }
    if (!Number.isSafeInteger(echeancesImpayees)) {
      erreurs.appels = true;
      bauxFinancesIllisibles.add(bail.id);
    }
    const reste = echeancesImpayees / 100;
    const cloture = bail.etat === "termine";
    if (!lectureFinanciereEnEchec && !bauxFinancesIllisibles.has(bail.id) && !bauxAuDecompte.has(bail.id) && reste > 0) {
      impayes.push({
        cle: `impaye-${bail.id}`,
        logementId: bail.lot_id,
        titre: `${cloture ? "Impayé d’un bail clôturé" : "Loyer impayé"}${surLeBail}`,
        detail: `${eur(reste)} échus non couverts${cloture && !bailId ? ` · À traiter par ${racine === RACINE_PROPRIETAIRE ? "le bailleur" : "vous"}` : ""}`,
        ...(cloture ? { bailClotureId: bail.id } : {}),
        href: `${base}/baux/${bail.id}#loyers`,
        critique: true,
      });
    }

    if (cloture) continue;

    // Révision annuelle du loyer (audit palier 1, P1-13) : rien ne la rappelait, et une révision demandée en retard ne
    // s'applique jamais aux jours d'avant la demande. Le rappel paraît à la date
    // anniversaire et reste soixante jours ; il s'efface dès que la révision est enregistrée. Il se tait quand la base
    // refuserait la révision (dernier DPE du logement classé F ou G), et quand une lecture manque : jamais de rappel
    // fondé sur une supposition.
    //
    // Décisions du 24/11/2026. Q23 : le rappel affiche la date limite (un an après la date de révision) ; un second
    // rappel paraît trente jours avant cette date ; au-delà, la base refuse la révision de cette année-là. Q43 : le
    // loyer révisé s'applique au premier terme qui suit la demande, jamais à des jours antérieurs.
    const revision = echeanceRevision.get(bail.id);
    if (revision && !erreurs.revisions && !erreurs.diagnostics && (derniereRevisionParBail.get(bail.id) ?? "") < revision.echeance) {
      const dernierDpe = lignesDiagnostics
        .filter((d) => d.type === "dpe" && d.lot_id === bail.lot_id)
        .sort((a, b) => (b.date_realisation ?? "").localeCompare(a.date_realisation ?? ""))[0];
      if (!["F", "G"].includes(dernierDpe?.classe_dpe ?? "")) {
        const jusquAu = revision.limite ? `, à demander au plus tard le ${formaterDate(revision.limite)}` : "";
        if (revision.secondRappel && revision.limite) {
          revisionsPossibles.push({
            cle: `revision-limite-${bail.id}`,
            logementId: bail.lot_id,
            titre: `Révision annuelle du loyer : date limite le ${formaterDate(revision.limite)}${surLeBail}`,
            detail: `Révision prévue le ${formaterDate(revision.echeance)}, pas encore demandée : passé le ${formaterDate(revision.limite)}, elle n’est plus possible pour cette année-là`,
            href: `${base}/baux/${bail.id}#revision-loyer`,
            critique: false,
            echeance: revision.limite,
          });
        } else if (revision.premierRappel) {
          revisionsPossibles.push({
            cle: `revision-${bail.id}`,
            logementId: bail.lot_id,
            titre: `Révision annuelle du loyer possible${surLeBail}`,
            detail: `Date de révision du ${formaterDate(revision.echeance)}${jusquAu} : le loyer révisé s’applique au premier terme qui suit la demande`,
            href: `${base}/baux/${bail.id}#revision-loyer`,
            critique: false,
          });
        }
      }
    }

    // Assurance habitation (ADM-05) : obligatoire pour le locataire pendant tout le bail (loi du 6 juillet 1989, art. 7 g).
    // Une lecture en échec ne fabrique pas d'absence.
    if (bauxAssures && bail.locataire_principal && (bail.etat === "actif" || bail.etat === "preavis") && !bauxAssures.has(bail.id)) {
      assurances.push({
        cle: `assurance-${bail.id}`,
        logementId: bail.lot_id,
        titre: `Attestation d’assurance du locataire absente${surLeBail}`,
        detail: "Aucune attestation n’est classée pour le locataire : à lui demander, puis à classer sur sa fiche",
        href: `${base}/personnes/${bail.locataire_principal}#pieces`,
        critique: false,
      });
    }

    // État des lieux d'entrée : référence pour la comparaison à la sortie.
    // Décision 3A du 22/11/2026 : pas pour un bail repris en cours (date de bascule renseignée) — l'entrée a eu lieu
    // avant Gerimmo, et la base ne pose plus l'alerte correspondante à l'activation (20261122090000).
    if (!erreurs.edls && !bailsAvecEdl.has(bail.id) && !bail.loyers_suivis_depuis) {
      edls.push({
        cle: `edl-${bail.id}`,
        logementId: bail.lot_id,
        titre: `État des lieux d’entrée à signer${surLeBail}`,
        detail: "Décrire l’état du logement avec le locataire à la remise des clés",
        href: `${base}/baux/${bail.id}#edl`,
        critique: false,
      });
    }

    // Diagnostics obligatoires : DPE au lot (habitation), ERP au bien —
    // absents OU expirés, comme le contrôle bloquant de la base.
    if (!erreurs.diagnostics && lot && bien) {
      const exigiblesLot = diagnosticsExigibles(bien, "lot");
      const deposesLot = lignesDiagnostics.filter((d) => d.lot_id === lot.id);
      if (
        exigiblesLot.some((e) => e.type === "dpe") &&
        obligatoireEnDefaut("dpe", deposesLot)
      ) {
        diags.push({
          cle: `dpe-${lot.id}`,
          titre: `DPE absent ou expiré${surLeLot}`,
          detail: "Obligatoire en habitation (au lot)",
          href: `${base}/parc/${lot.bien_id}/lots/${lot.id}#diagnostics`,
          critique: false,
          diagnosticIds: expires("dpe", deposesLot),
        });
      }
      // Décision 2B du 22/11/2026 : le DPE classé G ne bloque plus l'activation d'un bail déjà en cours ; il se
      // signale ici. Même lecture que `lot_blocages_location` : un DPE non archivé du lot, classé G, en habitation.
      if (
        exigiblesLot.some((e) => e.type === "dpe") &&
        deposesLot.some((d) => d.type === "dpe" && d.classe_dpe === "G")
      ) {
        diags.push({
          cle: `dpe-g-${lot.id}`,
          titre: `DPE classé G${surLeLot}`,
          detail: "Un nouveau bail ne pourra pas être activé sur ce logement tant que son DPE reste classé G",
          href: `${base}/parc/${lot.bien_id}/lots/${lot.id}#diagnostics`,
          critique: false,
        });
      }
      if (!biensSignales.has(bien.id)) {
        const deposesBien = lignesDiagnostics.filter((d) => d.bien_id === bien.id);
        if (obligatoireEnDefaut("erp", deposesBien)) {
          biensSignales.add(bien.id);
          diags.push({
            cle: `erp-${bien.id}`,
            titre: `ERP absent ou expiré — ${bien.nom}`,
            detail: "État des risques, validité 6 mois (à l’immeuble)",
            href: `${base}/parc/${bien.id}#diagnostics`,
            critique: false,
            diagnosticIds: expires("erp", deposesBien),
          });
        }
      }
    }
  }

  // Pièces de la GED expirées (le RPC rend « à renouveler sous 30 j » quand on
  // lui passe une limite future ; ici la limite est aujourd'hui, on ne garde
  // que le strictement expiré).
  const pieces: ActionAttendue[] = (
    (erreurs.pieces ? [] : piecesARenouveler) as { id: string; titre: string; expire_le: string }[]
  )
    .filter((p) => estExpiree(p.expire_le))
    .map((p) => ({
      cle: `piece-${p.id}`,
      titre: `Pièce expirée — ${p.titre}`,
      detail: `expirée le ${formaterDate(p.expire_le)}`,
      href: `${base}/documents?sel=${p.id}`,
      critique: false,
    }));

  // Un bail clôturé avec un plan en cours est déjà suivi. Une lecture en échec ne permet pas de lancer une seconde action.
  const idsClos = impayes.flatMap(action => action.bailClotureId ? [action.bailClotureId] : []);
  const plans = await lirePlansApurementEnCours(supabase, orgId, idsClos).catch(() => null);
  const plansIllisibles = !plans || Boolean(plans.error);
  if (plansIllisibles) erreurs.appels = true;
  const impayesATraiter = impayes.filter(action =>
    !action.bailClotureId || (!plansIllisibles && !plans?.enCours.has(action.bailClotureId)));

  // Les impayés d'abord (argent en jeu), puis ce qui fragilise le bail, puis
  // la conformité (dont l'assurance du locataire), la révision annuelle à ne pas laisser passer, et l'intendance documentaire.
  return { actions: [...impayesATraiter, ...edls, ...diags, ...assurances, ...revisionsPossibles, ...pieces], erreurs };
}

// Une alerte ouverte peut porter la même nouvelle qu'un item calculé : on ne
// l'affiche pas deux fois, l'item calculé fait foi. Longtemps limité à l'EDL
// d'entrée (alerte posée à l'activation du bail), le dédoublonnage couvre
// depuis le 25/09 tout ce que les tâches de nuit reposent chaque jour — un
// impayé donnait « Bail bloqué » ET « Alerte critique » pour le même loyer :
//   - loyer_impaye (details.bail_id)            ↔ impaye-<bail_id> ;
//   - edl_entree (details.bail_id)              ↔ edl-<bail_id> ;
//   - assurance_expiration (details.document_id) ↔ piece-<document_id> ;
//   - diagnostic_expiration (details.diagnostic_id) ↔ l'item DPE/ERP qui
//     porte ce diagnostic parmi ses `diagnosticIds`.
// Une alerte de seuil anticipé (J-30, J-15…) n'a pas d'item calculé en face,
// puisque rien n'est encore expiré : elle reste affichée.
const CLE_PAR_TYPE_ALERTE: Record<string, { champ: string; prefixe: string }> = {
  edl_entree: { champ: "bail_id", prefixe: "edl" },
  loyer_impaye: { champ: "bail_id", prefixe: "impaye" },
  assurance_expiration: { champ: "document_id", prefixe: "piece" },
};

export function sansAlertesDoublonnees<
  T extends { type: string; details: Record<string, unknown> | null }
>(alertes: T[], actions: ActionAttendue[]): T[] {
  const cles = new Set(actions.map((a) => a.cle));
  const diagnosticsCouverts = new Set(actions.flatMap((a) => a.diagnosticIds ?? []));
  const identifiant = (a: T, champ: string): string | null => {
    const v = a.details?.[champ];
    return typeof v === "string" ? v : null;
  };
  return alertes.filter((a) => {
    if (a.type === "diagnostic_expiration") {
      const id = identifiant(a, "diagnostic_id");
      return !(id && diagnosticsCouverts.has(id));
    }
    const regle = CLE_PAR_TYPE_ALERTE[a.type];
    if (!regle) return true;
    const id = identifiant(a, regle.champ);
    return !(id && cles.has(`${regle.prefixe}-${id}`));
  });
}
