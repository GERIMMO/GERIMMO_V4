import { LienSectionIncident } from "@/components/lien-section-incident";
import { lireRetraitsDeMesNotes, phraseNoteRetiree } from "@/lib/evaluation-retiree";
import { prochaineActionIncident } from "@/lib/prochaine-action-incident";
import { PrioriteIncident, RubriqueIncident } from "@/components/navigation-incident";
import { consigneMission } from "@/lib/consigne-incident";
import { EchangesIntervention } from "@/components/echanges-intervention";
import { MessageReseau, InteretReseau } from "@/components/disponibilite-reseau";
import { CarnetNonSollicitable } from "@/components/carnet-non-sollicitable";
import { cheminCarnetInvitation, type ArtisanCarnetBien } from "@/lib/invitations-artisan";
import { seuleLaCommuneManque, type DisponibiliteReseau } from "@/lib/reseau";
import { descriptionDevisLisible, libelleQuantite, libelleTauxTva, type LigneDevisCalculee } from "@/lib/devis-structure";
import Link from "next/link";
import { signatureEnEssai } from "@/lib/signature-essai";
import { voieElectronique } from "@/lib/signature-ouverture";
import { SignatureDevisClient } from "@/components/signature-devis-client";
import { servicePayantOuvert } from "@/lib/services-payants-serveur";
import { createClient } from "@/lib/supabase/server";
import { aujourdhuiParis, eur, formaterDate, formaterDateHeure } from "@/lib/ged";
import { formaterTelephone } from "@/app/artisan/libelles";
import {
  IMPUTATIONS_INCIDENT,
  categorieIncident,
  titreIncident,
} from "@/lib/incidents";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EchecLecture } from "../documents/echec-lecture";
import {
  AUTEURS_CRENEAU,
  COULEURS_DEVIS,
  COULEURS_INTERVENTION,
  COULEURS_SCOPE,
  COULEURS_SOLLICITATION,
  centsEnEuros,
  decennaleRequise,
  DELAI_REVISION_DEVIS_JOURS,
  LIBELLES_SCOPE,
  METIERS_ARTISAN,
  MOMENTS_PHOTO,
  NATURES_TRAVAUX,
  scopeArtisan,
  STATUTS_CRENEAU,
  STATUTS_DEVIS,
  STATUTS_INTERVENTION,
  STATUTS_MISSION_VIVANTE,
  STATUTS_SOLLICITATION,
  VERSIONS_DEVIS_MAX,
} from "../artisans/referentiel";
import { decalerJour } from "@/lib/agenda-gestion";
import {
  BoutonDemanderRevision,
  BoutonRefuserDevis,
  BoutonRetenirDevis,
  BoutonSolliciter,
  FormulaireAnnulationMission,
  FormulaireConsultation,
  FormulaireDecisionAvenant,
  FormulaireEvaluation,
  FormulaireRendezVous,
  FormulaireRendezVousManque,
  FormulaireRevisionImputation,
} from "./formulaires-artisan";
import { baseEspace } from "@/lib/racine-espace";
import { REFERENCES_VERIFIEES_LE, reperesDuMetier } from "@/lib/references-prix-travaux";
import { MARQUE } from "@/lib/marque";

// LE VOLET ARTISAN DE LA FICHE D'INCIDENT — missionner, comparer, suivre.
//
// Il se greffe sur le cycle d'incident existant sans le réécrire : la
// qualification, la contestation, la clôture et la chronologie restent où
// elles sont. Ce volet ajoute les quatre gestes qui manquaient entre
// « qualifié » et « clos » :
//   1. ouvrir une mise en concurrence (RM-7.2.7 : jamais avant la
//      qualification — la base le refuse, l'écran le dit avant) ;
//   2. solliciter jusqu'à DEUX artisans (RM-9.1.1) ;
//   3. retenir un devis — la seconde approbation, celle de l'agence ou du
//      propriétaire, jamais du locataire ni de Gerimmo ;
//   4. suivre la mission, lire le compte rendu, et réviser l'imputation quand
//      l'artisan a signalé une cause différente (RM-7.5.3).
//
// Composant serveur : il fait ses propres lectures, en requêtes PLATES puis
// jointure en mémoire. Aucun embed PostgREST : ces tables portent à la fois
// une clé étrangère simple et une clé composite qui garde l'agence cohérente,
// et le produit a déjà payé le prix d'un embed ambigu — une liste vide qui
// ressemble à « rien à signaler ».

type Consultation = {
  id: string;
  metier: string;
  nature_travaux: string;
  decennale_requise: boolean;
  devis_unique_assume: boolean;
  validite_jours: number;
  statut: string;
  created_at: string;
};

type Sollicitation = {
  id: string;
  consultation_id: string;
  artisan_id: string;
  statut: string;
  envoyee_le: string;
  repondue_le: string | null;
  refus_motif: string | null;
  /** D18 (livraison 2) : le dernier jour où l'artisan peut répondre à une demande de révision (jour de Paris). */
  revision_avant?: string | null;
};

// Audit palier 1 du 22/11/2026, P2-02 : la garantie que l'artisan a annoncée sur son devis, recopiée telle quelle.
// Le gestionnaire la lit avant de choisir, puis au dossier quand un problème revient. C'est l'engagement de l'artisan :
// l'écran le dit, pour que personne ne la prenne pour une garantie de Gerimmo.
function GarantieAnnoncee({ texte }: { texte?: string | null }) {
  const garantie = texte?.trim();
  if (!garantie) return null;
  return (
    <div className="ligne-info" data-garantie-annoncee>
      <span>Garantie annoncée par l’artisan</span>
      <span>
        {garantie}
        <small className="block text-muted-foreground">Engagement de l’artisan, pas de {MARQUE.nom}.</small>
      </span>
    </div>
  );
}

// Audit palier 1 du 22/11/2026, P2-07 : un repère de prix AVANT de solliciter un artisan. Ce sont les repères
// sourcés qui aident déjà l'artisan à préparer son devis ; rien d'autre. Un métier sans repère n'affiche rien. Le
// texte dit ce que le repère n'est pas : ni un tarif, ni un plafond, ni un engagement (formulation à faire relire :
// JURISTE.md, partie 4).
function ReperePrix({ metier }: { metier: string }) {
  const reperes = reperesDuMetier(metier);
  if (reperes.length === 0) return null;
  return (
    <aside className="rounded-lg border border-border p-3 text-sm" aria-label="Repère de prix" data-repere-prix>
      <p className="libelle-champ">Repère de prix</p>
      <ul className="mt-1 space-y-1">
        {reperes.map((r) => (
          <li key={r.code} className="min-w-0 break-words">
            {r.libelle} : <b className="font-semibold">{r.fourchette}</b>{" "}
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="lien-texte whitespace-nowrap">source</a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        Ordre de grandeur relevé le {formaterDate(REFERENCES_VERIFIEES_LE)}, hors déplacement, fournitures et
        majorations. Ce n’est ni un tarif, ni un prix maximum, ni un engagement de {MARQUE.nom} ou de l’artisan : seul le
        devis de l’artisan fixe le prix.
      </p>
    </aside>
  );
}

type Devis = {
  id: string;
  sollicitation_id: string;
  artisan_id: string;
  montant_ttc_cents: number;
  description: string;
  lignes: LigneDevisCalculee[];
  valide_jusqu_au: string;
  document_id: string | null;
  statut: string;
  depose_le: string;
  /** D18 (livraison 1) : la décision prise sur ce devis (refus, révision), son motif et sa date. Nuls tant qu'il attend. */
  decision?: string | null;
  decision_motif?: string | null;
  decide_le?: string | null;
  /** D18 (livraison 2) : le numéro de version (1 par défaut), la version remplacée et « ce qui change ». */
  version?: number | null;
  devis_precedent_id?: string | null;
  note_revision?: string | null;
  /** Audit palier 1, P2-02 : ce que l'artisan a annoncé comme garantie sur son devis. */
  garantie_annoncee?: string | null;
};

type Intervention = {
  id: string;
  artisan_id: string;
  devis_id: string | null;
  nature_travaux: string;
  statut: string;
  confiee_le: string;
  acceptee_le: string | null;
  refusee_le: string | null;
  refus_motif: string | null;
  debut_prevu: string | null;
  fin_prevue: string | null;
  demarree_le: string | null;
  terminee_le: string | null;
  annulation_motif: string | null;
};

type Creneau = {
  id: string;
  intervention_id: string;
  propose_par: string;
  tour: number;
  debut: string;
  fin: string;
  statut: string;
};

type CompteRendu = {
  id: string;
  intervention_id: string;
  travaux_realises: string;
  cause_reelle: string | null;
  imputation_suggeree: string | null;
  montant_final_cents: number | null;
  nouvelle_intervention_necessaire: boolean;
  created_at: string;
};

type Photo = { id: string; intervention_id: string; document_id: string; moment: string };

type Evaluation = {
  id: string;
  intervention_id: string;
  source: string;
  note_globale: number;
  retiree_le: string | null;
};

type Avenant = {
  id: string;
  montant_initial_cents: number;
  nouveau_montant_cents: number;
  motif: string;
  lignes: LigneDevisCalculee[];
  statut: string;
  demande_le: string;
  decision_motif: string | null;
};

type Affectable = {
  artisan_id: string;
  raison_sociale: string;
  // Relecture sécurité du 23/10 (20261023180000) : téléphone et e-mail d'un artisan du réseau ne sont rendus qu'à une
  // organisation qui l'a dans son carnet ; ils deviennent lisibles une fois la demande envoyée.
  telephone: string | null;
  email: string | null;
  rattache: boolean;
  note_publiee: number | null;
  nb_evaluations: number;
  publiable: boolean;
  decennale_valide: boolean;
};

// Le montant d'un devis, en euros lisibles. Les colonnes sont en centimes.
const montant = (cents: number | null | undefined) => eur(centsEnEuros(cents));

// Qui a proposé un créneau, dans une phrase (« proposé par l'artisan ») : le
// libellé seul, « Artisan », ne disait pas qui propose (24/09).
const PAR_AUTEUR_CRENEAU: Record<string, string> = {
  artisan: "l'artisan",
  locataire: "le locataire",
  agence: "l'agence",
};

// Celui qui doit répondre à un créneau en attente : l'autre partie (RM-10.2.2 —
// le locataire choisit parmi les dates de l'artisan, ou contre-propose ; puis
// l'artisan répond aux siennes).
const REPOND_AU_CRENEAU: Record<string, string> = {
  artisan: "du locataire",
  locataire: "de l’artisan",
};

// L'heure seule, à Paris : la fin d'un créneau tombe presque toujours le jour
// de son début — répéter la date alourdissait la ligne (24/09).
function heureParis(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
}

// RM-9.2.3 : un devis expiré est caduc. On le dit avant que la base ne le
// refuse — l'agent n'a pas à essayer pour l'apprendre. Cela couvre le devis encore
// « déposé » dont la date est passée (la tâche quotidienne de 04 h 30 UTC ne l'a pas
// encore traité). Dans les deux cas, le devis reste consultable dans « Devis expirés ».
function devisExpire(d: Devis, aujourdhui: string): boolean {
  return d.statut === "expire" || (d.statut === "depose" && d.valide_jusqu_au < aujourdhui);
}

function devisComparables(devis: Devis[], sollicitations: Sollicitation[], aujourdhui: string): Devis[] {
  const idsSollicitations = new Set(sollicitations.map(s => s.id));
  return devis.filter(d => idsSollicitations.has(d.sollicitation_id) && d.statut === "depose" && !devisExpire(d, aujourdhui));
}

function libelleDelaiRevision(date: string, aujourdhui: string): string {
  if (date < aujourdhui) return `Délai de réponse dépassé (date limite le ${formaterDate(date)})`;
  if (date === aujourdhui) return "Réponse attendue aujourd’hui";
  return `Réponse attendue au plus tard le ${formaterDate(date)}`;
}

export async function VoletArtisan({
  orgId,
  incidentId,
  etat,
  categorie,
  imputation,
  lotId,
  sansLocataire = false,
  estProprietaire = false,
}: {
  orgId: string;
  incidentId: string;
  etat: string;
  categorie: string;
  imputation: string | null;
  lotId: string | null;
  /** Audit du 10/12 (INC-03) : aucun bail rattaché à l'incident, donc aucun locataire pour retenir un créneau. */
  sansLocataire?: boolean;
  estProprietaire?: boolean;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = baseEspace(orgId, estProprietaire);
  // Avant la qualification, il n'y a rien à afficher et rien à faire :
  // RM-7.2.7 interdit d'affecter sans imputation. On l'annonce plutôt que de
  // laisser un formulaire se faire refuser.
  if (etat === "declare" || etat === "rouvert") {
    if (estProprietaire) return null;
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Artisan</CardTitle>
          <CardDescription>
            Qualifiez d’abord l’imputation : aucun artisan n’est
            sollicité tant qu’on ne sait pas qui paie.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const supabase = await createClient();
  const aujourdhui = aujourdhuiParis();
  // P2-04 : l'instant du rendu, pour ne proposer « rendez-vous manqué » qu'une fois l'heure du rendez-vous passée.
  const maintenant = new Date().getTime();

  const [
    { data: consultationsBrutes, error: erreurConsultations },
    { data: sollicitationsBrutes, error: erreurSollicitations },
    { data: devisBruts, error: erreurDevis },
    { data: interventionsBrutes, error: erreurInterventions },
  ] = await Promise.all([
    supabase
      .from("incident_consultations")
      .select(
        "id, metier, nature_travaux, decennale_requise, devis_unique_assume, validite_jours, statut, created_at"
      )
      .eq("organization_id", orgId)
      .eq("incident_id", incidentId)
      .order("created_at", { ascending: false }),
    supabase
      .from("incident_sollicitations")
      .select("id, consultation_id, artisan_id, statut, envoyee_le, repondue_le, refus_motif, revision_avant")
      .eq("organization_id", orgId)
      .eq("incident_id", incidentId)
      .order("envoyee_le", { ascending: true }),
    supabase
      .from("incident_devis")
      .select(
        "id, sollicitation_id, artisan_id, montant_ttc_cents, description, lignes, valide_jusqu_au, document_id, statut, depose_le, decision, decision_motif, decide_le, version, devis_precedent_id, note_revision, garantie_annoncee"
      )
      .eq("organization_id", orgId)
      .eq("incident_id", incidentId)
      .order("montant_ttc_cents", { ascending: true }),
    supabase
      .from("incident_interventions")
      .select(
        "id, artisan_id, devis_id, nature_travaux, statut, confiee_le, acceptee_le, refusee_le, refus_motif, debut_prevu, fin_prevue, demarree_le, terminee_le, annulation_motif"
      )
      .eq("organization_id", orgId)
      .eq("incident_id", incidentId)
      .order("confiee_le", { ascending: false }),
  ]);

  const consultations = (consultationsBrutes ?? []) as Consultation[];
  const sollicitations = (sollicitationsBrutes ?? []) as Sollicitation[];
  const devis = (devisBruts ?? []) as Devis[];
  const interventions = (interventionsBrutes ?? []) as Intervention[];

  const consultationOuverte = consultations.find((c) => c.statut === "ouverte") ?? null;
  let signatureOuverte = false;
  let devisAvecCircuit: ReadonlySet<string> = new Set();
  if (estProprietaire && consultationOuverte && devis.some((offre) => offre.statut === "depose")) {
    const [{ data: exigee }, { data: circuits }, essaiOuvert] = await Promise.all([
      supabase.rpc("signature_devis_ouverte"),
      supabase.from("bail_signature_circuits").select("cible_id")
        .eq("organization_id", orgId).eq("incident_id", incidentId).eq("modele", "devis_artisan")
        .in("etat", ["pret", "preparation", "en_cours", "a_verifier", "termine"]),
      signatureEnEssai(orgId) && servicePayantOuvert(supabase, "signature_electronique"),
    ]);
    // Même lecture du prestataire que l'action de sélection. Les circuits déjà préparés restent accessibles,
    // notamment pour pouvoir annuler un brouillon après la fermeture du service.
    signatureOuverte = (exigee === true || essaiOuvert) && voieElectronique("devis_artisan", orgId, true) === "ouverte";
    devisAvecCircuit = new Set((circuits ?? []).map(({ cible_id }) => cible_id));
  }
  // La mission COURANTE : la vivante s'il y en a une (un index unique partiel
  // garantit qu'il n'y en a jamais deux), sinon la plus récente — celle qu'on
  // vient de terminer, de refuser ou d'annuler.
  const mission =
    interventions.find((i) => STATUTS_MISSION_VIVANTE.includes(i.statut)) ??
    interventions[0] ??
    null;

  const idsInterventions = interventions.map((i) => i.id);
  const idsArtisans = [
    ...new Set([
      ...sollicitations.map((s) => s.artisan_id),
      ...devis.map((d) => d.artisan_id),
      ...interventions.map((i) => i.artisan_id),
    ]),
  ];

  const [
    { data: creneauxBruts, error: erreurCreneaux },
    { data: comptesRendusBruts, error: erreurComptesRendus },
    { data: photosBrutes, error: erreurPhotos },
    { data: evaluationsBrutes, error: erreurEvaluations },
    { data: artisansBruts, error: erreurArtisans },
    { data: bienBrut, error: erreurLot },
    { data: alerteRevision, error: erreurAlerteRevision },
  ] = await Promise.all([
    idsInterventions.length
      ? supabase
          .from("intervention_creneaux")
          .select("id, intervention_id, propose_par, tour, debut, fin, statut")
          .eq("organization_id", orgId)
          .in("intervention_id", idsInterventions)
          .order("debut", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    idsInterventions.length
      ? supabase
          .from("intervention_comptes_rendus")
          .select(
            "id, intervention_id, travaux_realises, cause_reelle, imputation_suggeree, montant_final_cents, nouvelle_intervention_necessaire, created_at"
          )
          .eq("organization_id", orgId)
          .in("intervention_id", idsInterventions)
      : Promise.resolve({ data: [], error: null }),
    idsInterventions.length
      ? supabase
          .from("intervention_photos")
          .select("id, intervention_id, document_id, moment")
          .eq("organization_id", orgId)
          .in("intervention_id", idsInterventions)
      : Promise.resolve({ data: [], error: null }),
    idsInterventions.length
      ? supabase
          .from("artisan_evaluations")
          // Les RETIRÉES sont lues elles aussi, et c'est volontaire :
          // l'unicité (intervention_id, source) tient en base indépendamment
          // du retrait. Les masquer ferait rouvrir un formulaire que la base
          // refuserait — « déjà évaluée par l'agence ».
          .select("id, intervention_id, source, note_globale, retiree_le")
          .eq("organization_id", orgId)
          .in("intervention_id", idsInterventions)
      : Promise.resolve({ data: [], error: null }),
    idsArtisans.length
      ? supabase
          .from("artisans")
          .select("id, raison_sociale, telephone")
          .in("id", idsArtisans)
      : Promise.resolve({ data: [], error: null }),
    // Le code postal du BIEN : RM-8.3 compare la zone d'intervention de
    // l'artisan à celui du lot. Deux requêtes plates — `lots` porte deux clés
    // étrangères vers `biens`, PostgREST refuserait d'arbitrer l'embed.
    lotId
      ? supabase.from("lots").select("bien_id").eq("id", lotId).maybeSingle()
      : supabase.from("incidents").select("bien_id").eq("id", incidentId).eq("organization_id", orgId).maybeSingle(),
    // L'alerte de révision : c'est ELLE qui dit si l'arbitrage reste à faire.
    // Voir plus bas pourquoi la comparaison d'imputations ne le disait pas.
    supabase
      .from("alerts")
      .select("id")
      .eq("organization_id", orgId)
      .eq("type", "incident_imputation_a_reviser")
      .eq("statut", "ouverte")
      .eq("details->>incident_id", incidentId)
      .limit(1),
  ]);

  const creneaux = (creneauxBruts ?? []) as Creneau[];
  const comptesRendus = (comptesRendusBruts ?? []) as CompteRendu[];
  const photos = (photosBrutes ?? []) as Photo[];
  const evaluations = (evaluationsBrutes ?? []) as Evaluation[];
  const { data: avenantsBruts, error: erreurAvenants } = mission
    ? await supabase
        .from("devis_avenants")
        .select("id, montant_initial_cents, nouveau_montant_cents, motif, lignes, statut, demande_le, decision_motif")
        .eq("organization_id", orgId)
        .eq("intervention_id", mission.id)
        .order("demande_le", { ascending: false })
    : { data: [], error: null };
  const avenants = (avenantsBruts ?? []) as Avenant[];
  const nomArtisan = new Map(
    ((artisansBruts ?? []) as { id: string; raison_sociale: string; telephone: string }[]).map(
      (a) => [a.id, a]
    )
  );

  // La commune et la couverture sont déduites du bien côté serveur.
  // Une panne ne doit pas être présentée comme une zone fermée.
  const bienId = (bienBrut as { bien_id: string } | null)?.bien_id ?? null;
  const etatsReseau = bienId
    ? await supabase.rpc("reseau_etats_bien", { p_org: orgId, p_bien: bienId })
    : { data: null, error: erreurLot ?? { message: "Bien introuvable" } };
  const disponibilites = etatsReseau.error ? null : (etatsReseau.data ?? []) as DisponibiliteReseau[];
  const disponibiliteOuverte = disponibilites?.find(d => d.metier === consultationOuverte?.metier && d.nature === consultationOuverte?.nature_travaux);
  // Lot A de l'audit visuel (15/12/2026) : « adresse incomplète » veut dire, en base, adresse incomplète OU commune
  // pas encore confirmée. L'écran disait « Complétez l'adresse » sous une adresse complète ; il lit donc le bien, et
  // seulement dans ce cas, pour dire ce qui manque vraiment.
  let communeSeuleManquante = false;
  if (bienId && disponibilites?.some(d => d.etat === "adresse_incomplete")) {
    const { data: adresse } = await supabase.from("biens").select("address_line1, postal_code, city, commune_insee")
      .eq("id", bienId).eq("organization_id", orgId).maybeSingle();
    communeSeuleManquante = seuleLaCommuneManque(adresse);
  }
  let affectables: Affectable[] = [];
  let erreurAffectables: string | null = null;
  if (consultationOuverte && bienId) {
    const { data, error } = await supabase.rpc("artisans_disponibles_bien", {
      p_org: orgId, p_bien: bienId,
      p_metier: consultationOuverte.metier, p_nature: consultationOuverte.nature_travaux,
    });
    affectables = (data ?? []) as Affectable[];
    if (error) erreurAffectables = error.message;
  }
  const noteDe = new Map(affectables.map((a) => [a.artisan_id, a]));
  // Seconde relecture du 15/10 (invitation d'artisan) : pour un propriétaire, les artisans de son carnet qui ne peuvent
  // pas être sollicités pour CE bien, et pourquoi (zone, décennale, validation, relation), lus au serveur.
  let carnetBien: ArtisanCarnetBien[] | null = null;
  let erreurCarnetBien = false;
  if (estProprietaire && bienId) {
    const { data, error } = await supabase.rpc("carnet_artisans_bien", { p_org: orgId, p_bien: bienId });
    if (error) erreurCarnetBien = true;
    else carnetBien = (data ?? []) as ArtisanCarnetBien[];
  }
  // Audit palier 1 du 22/11/2026, P2-03 : parmi les artisans proposables, ceux qui ont déclaré être absents aujourd'hui,
  // et jusqu'à quand. Si cette lecture échoue, la liste reste proposée telle quelle : la base refuse de toute façon
  // une demande envoyée pendant une absence, en donnant la date de retour.
  const absentsJusquAu = new Map<string, string>();
  if (affectables.length > 0) {
    const { data } = await supabase.rpc("absences_artisans_en_cours", { p_org: orgId, p_artisans: affectables.map((a) => a.artisan_id) });
    for (const absent of (data ?? []) as { artisan_id: string; au: string }[]) absentsJusquAu.set(absent.artisan_id, absent.au);
  }

  const lecturesManquees = [
    erreurConsultations && "les mises en concurrence",
    erreurSollicitations && "les artisans sollicités",
    erreurDevis && "les devis reçus",
    erreurInterventions && "les interventions",
    erreurCreneaux && "les créneaux proposés",
    erreurComptesRendus && "le compte rendu de l’artisan",
    erreurPhotos && "les photos de chantier",
    erreurEvaluations && "les notes déjà données",
    erreurArtisans && "les fiches des artisans",
    erreurAffectables && "les artisans proposables",
    erreurCarnetBien && "les artisans de votre carnet pour ce bien",
    etatsReseau.error && "la disponibilité du réseau pour ce bien",
    erreurAlerteRevision && "la révision d’imputation en attente",
    erreurAvenants && "les demandes de dépassement de devis",
  ].filter((q): q is string => Boolean(q));

  const compteRenduCourant = mission
    ? (comptesRendus.find((c) => c.intervention_id === mission.id) ?? null)
    : null;
  // RM-7.5.3 — CE QUI DIT QUE L'ARBITRAGE RESTE À FAIRE : L'ALERTE OUVERTE.
  //
  // La condition lisait l'ÉCART entre la cause signalée par l'artisan et
  // l'imputation posée. Or l'artisan SIGNALE, il ne requalifie pas : l'agent
  // tranche, et le plus souvent il tranche en maintenant son imputation. La
  // base fermait bien l'alerte, mais l'écart, lui, demeurait — la carte rouge
  // restait donc affichée pour toujours, avec son formulaire, et la révision
  // se re-soumettait sans fin. Elle ne disparaissait que si l'agent ADOPTAIT
  // la suggestion de l'artisan, c'est-à-dire jamais dans le cas que la règle
  // décrit. Constat du 11/09, reproduit en SQL.
  const revisionAttendue =
    (alerteRevision ?? []).length > 0 &&
    compteRenduCourant?.imputation_suggeree != null &&
    (etat === "en_cours" || etat === "termine");

  const nom = (id: string) => nomArtisan.get(id)?.raison_sociale ?? "Artisan";
  const devisRetenu = mission?.devis_id
    ? (devis.find((d) => d.id === mission.devis_id) ?? null)
    : null;
  const noteDuGerant = mission
    ? (evaluations.find(
        (e) => e.intervention_id === mission.id && e.source === "gerant"
      ) ?? null)
    : null;
  // Décision du 24/11/2026 (Q20, reprise M5) : l'organisation lit le motif du retrait de SA note, et seulement de la
  // sienne. La colonne n'est plus lisible directement : la base ne rend le motif qu'à l'auteur de la note.
  const motifRetraitDeMaNote = mission && noteDuGerant?.retiree_le
    ? ((await lireRetraitsDeMesNotes(supabase, orgId)).find((r) => r.intervention_id === mission.id && r.source === "gerant")?.retrait_motif ?? null)
    : null;
  // L'écart devis → réalisé, dit en clair. Le module 9 le veut « alerté sans
  // blocage » : l'artisan justifie, l'agent tranche. Faute de facture dans le
  // produit, on le signale ici, sur le compte rendu.
  // Les créneaux qui attendent une réponse, sur la mission courante
  const creneauxEnAttente = mission
    ? creneaux.filter((c) => c.intervention_id === mission.id && c.statut === "propose")
    : [];
  const ecartCents =
    devisRetenu && compteRenduCourant?.montant_final_cents != null
      ? compteRenduCourant.montant_final_cents - devisRetenu.montant_ttc_cents
      : null;

  const demandesOuvertes = consultationOuverte ? sollicitations.filter(s => s.consultation_id === consultationOuverte.id) : [];
  const devisAExaminer = devisComparables(devis, demandesOuvertes, aujourdhui);
  const devisUnique = devisAExaminer.length === 1 ? devisAExaminer[0] : null;
  const prochaineValidite = devisAExaminer.map(d => d.valide_jusqu_au).sort()[0];
  const prochaineRevision = demandesOuvertes
    .flatMap(s => s.statut === "revision_demandee" && s.revision_avant ? [s.revision_avant] : [])
    .sort()[0];
  const actionDevis = prochaineActionIncident(etat, { statut: mission?.statut, devis: devisAExaminer.length ? "recu" : undefined },
    "Vous", demandesOuvertes.map(s => s.statut));
  const prochainsCreneaux = creneauxEnAttente.filter(c => new Date(c.debut).getTime() > maintenant);
  // Seul le locataire d'un bail rattaché à l'incident peut retenir un créneau (choisir_creneau).
  const choixLocataire = Boolean(lotId) && !sansLocataire;
  const consigne = mission ? consigneMission(mission, prochainsCreneaux, !choixLocataire, Boolean(erreurCreneaux || erreurComptesRendus)) : null;
  const missionProposee = mission?.statut === "proposee" || mission?.statut === "confiee";
  const attendReponseArtisan = Boolean(consigne?.attente && mission && (
    missionProposee || (lotId && !mission.debut_prevu && mission.statut !== "en_cours" && prochainsCreneaux[0]?.propose_par === "locataire")
  ));

  return (
    <div className="space-y-4">
      <EchecLecture quoi={lecturesManquees} />
      {estProprietaire && <>
        {lecturesManquees.length > 0 && <PrioriteIncident id="lecture" action={{ titre: "Vérifier les informations indisponibles", cible: "intervention", responsable: "Vous", priorite: 120, etat: "Suivi à vérifier" }}/>}
        {revisionAttendue && <PrioriteIncident id="revision" action={{ titre: "Décider de la prise en charge après diagnostic", cible: "revision-imputation", responsable: "Vous", priorite: 110 }}/>}
        {prochaineValidite && actionDevis.devis === "recu" && <PrioriteIncident id="devis" action={{
          titre: actionDevis.titre,
          cible: "devis-recus",
          responsable: "Vous",
          priorite: 85,
          etat: devisUnique ? `Devis reçu · ${montant(devisUnique.montant_ttc_cents)} TTC` : `${devisAExaminer.length} devis reçus`,
          echeance: devisUnique ? `Valable jusqu’au ${formaterDate(prochaineValidite)}` : `Fin de validité la plus proche le ${formaterDate(prochaineValidite)}`,
        }}/>}
        {actionDevis.devis === "attendu" && <PrioriteIncident id="attente-devis" action={{
          titre: "Suivre les demandes de devis", cible: "devis-incident", responsable: "Artisan sollicité",
          priorite: 20, etat: "Devis attendu", attenteReponseArtisan: true,
          echeance: prochaineRevision ? libelleDelaiRevision(prochaineRevision, aujourdhui) : undefined,
        }}/>}
        {consultationOuverte && !demandesOuvertes.length && !mission && etat !== "clos" && <PrioriteIncident id="solliciter" action={{ titre: "Suivre les demandes de devis", cible: "devis-incident", responsable: "Vous", priorite: 20, etat: "Artisan à solliciter" }}/>}
        {mission && consigne && !["terminee", "annulee", "refusee"].includes(mission.statut) && <PrioriteIncident id="mission" action={{
          titre: consigne.liens?.[0]?.titre ?? (attendReponseArtisan ? "Voir le suivi" : consigne.titre),
          cible: consigne.liens?.[0]?.cible ?? `mission-${mission.id}`,
          responsable: mission.debut_prevu ? nom(mission.artisan_id) : prochainsCreneaux[0]?.propose_par === "artisan" ? (choixLocataire ? "Locataire" : "Vous") : prochainsCreneaux[0]?.propose_par === "locataire" ? nom(mission.artisan_id) : consigne.attente ? nom(mission.artisan_id) : "Vous et les participants",
          priorite: 30,
          etat: mission.statut === "en_cours" ? "Intervention en cours" : missionProposee ? "Artisan sollicité" : mission.debut_prevu ? "Rendez-vous prévu" : "Rendez-vous à organiser",
          echeance: mission.debut_prevu ? `Prévu le ${formaterDateHeure(mission.debut_prevu)}` : undefined,
          attenteReponseArtisan: attendReponseArtisan,
          aide: attendReponseArtisan ? consigne.texte : undefined,
        }}/>}
        {mission?.statut === "terminee" && !noteDuGerant && !erreurEvaluations && <PrioriteIncident id="evaluation" action={{ titre: `Noter ${nom(mission.artisan_id)}`, cible: `notation-${mission.id}`, responsable: "Vous", priorite: 15, etat: "Intervention réalisée" }}/>}
      </>}

      {/* ─── RM-7.5.3 : la révision d'imputation passe AVANT tout le reste ───
          L'artisan est le seul à avoir vu la cause réelle ; l'agent tranche, et
          il doit trancher avant la facture. */}
      {revisionAttendue && compteRenduCourant && (
        <RubriqueIncident rubrique="suivi"><Card id="revision-imputation" data-tone="critical">
          <CardHeader>
            <p className="eyebrow" style={{ color: "var(--destructive)" }}>
              L’artisan signale une autre cause — à trancher avant facturation
            </p>
            <CardDescription>
              Il a constaté sur place ce que personne d’autre n’a vu. Il
              ne requalifie pas : c’est vous qui décidez, et votre décision
              est opposable.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="border-l-2 border-l-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2.5 text-sm text-[var(--warning-soft-foreground)]">
              <p>« {compteRenduCourant.cause_reelle} »</p>
              <p className="mt-1">
                Imputation actuelle :{" "}
                {imputation ? (IMPUTATIONS_INCIDENT[imputation] ?? imputation) : "—"} · il
                suggère :{" "}
                {IMPUTATIONS_INCIDENT[compteRenduCourant.imputation_suggeree!] ??
                  compteRenduCourant.imputation_suggeree}
              </p>
            </div>
            <FormulaireRevisionImputation orgId={orgId} incidentId={incidentId} />
          </CardContent>
        </Card></RubriqueIncident>
      )}

      {/* ─── La mission en cours, ou la dernière en date ─────────────────── */}

      {mission && !estProprietaire && <EchangesIntervention intervention={mission.id} interlocuteur="gestionnaire" />}
      {mission && (
        <RubriqueIncident rubrique="suivi"><Card id={`mission-${mission.id}`} className={estProprietaire ? "incident-carte-intervention" : undefined}>
          <CardHeader>
            <div className="entete-carte !mb-0">
              <CardTitle className="text-base">
                Intervention — {nom(mission.artisan_id)}
              </CardTitle>
              <span className={COULEURS_INTERVENTION[mission.statut] ?? "puce puce-grise"}>
                {STATUTS_INTERVENTION[mission.statut] ?? mission.statut}
              </span>
            </div>
            <CardDescription>
              {NATURES_TRAVAUX[mission.nature_travaux] ?? mission.nature_travaux} ·
              confiée le {formaterDate(mission.confiee_le)}
              {nomArtisan.get(mission.artisan_id)?.telephone && (
                <>
                  {" · "}
                  {/* 24/09 : par paires et en lien bleu — rappeler l'artisan
                      est le geste courant ; « 0601020304 » gris, souligné au
                      seul survol, ne disait pas qu'il se compose. */}
                  <a
                    href={`tel:${nomArtisan.get(mission.artisan_id)!.telephone.replace(/\s/g, "")}`}
                    className="lien-discret whitespace-nowrap"
                  >
                    {formaterTelephone(nomArtisan.get(mission.artisan_id)!.telephone)}
                  </a>
                </>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {avenants.map((avenant) => (
              <div key={avenant.id} className={`rounded-xl border p-4 ${avenant.statut === "a_decider" ? "border-[var(--warning)] bg-[var(--warning-soft)]" : "border-border"}`}>
                <div className="entete-carte !mb-2">
                  <p className="font-medium">Dépassement demandé</p>
                  <span className={`puce ${avenant.statut === "accepte" ? "puce-loue" : avenant.statut === "refuse" ? "puce-rouge" : "puce-prep"}`}>
                    {avenant.statut === "a_decider" ? "à décider" : avenant.statut === "accepte" ? "accepté" : avenant.statut === "refuse" ? "refusé" : "annulé"}
                  </span>
                </div>
                <p className="text-sm">{montant(avenant.montant_initial_cents)} → <strong>{montant(avenant.nouveau_montant_cents)}</strong></p>
                <p className="mt-1 text-sm text-muted-foreground">{avenant.motif}</p>
                <DetailDevis lignes={avenant.lignes} />
                {avenant.decision_motif && <p className="mt-1 text-xs text-muted-foreground">Décision : {avenant.decision_motif}</p>}
                {avenant.statut === "a_decider" && <div className="mt-3"><FormulaireDecisionAvenant orgId={orgId} avenantId={avenant.id} /></div>}
              </div>
            ))}
            {mission.statut === "refusee" && (
              <div className="err" role="alert">
                <p className="font-medium">
                  Mission refusée le {formaterDate(mission.refusee_le)} — à réaffecter.
                </p>
                <p className="mt-1">
                  {mission.refus_motif ? `« ${mission.refus_motif} » — ` : ""}
                  Le devis retenu est tombé avec elle et l’incident est
                  revenu en attente d’affectation : ouvrez une nouvelle mise
                  en concurrence ci-dessous.
                </p>
              </div>
            )}
            {mission.statut === "annulee" && (
              <p className="text-sm text-muted-foreground">
                Mission annulée{estProprietaire ? "" : " par l’agence"}
                {mission.annulation_motif ? ` : « ${mission.annulation_motif} »` : ""}.
              </p>
            )}

            <div>
              {/* Le montant ENGAGÉ, sur la fiche de la mission : sans lui,
                  l'agent ne peut pas juger le montant final du compte rendu,
                  qui est affiché plus bas. */}
              {devisRetenu && (
                <div className="ligne-info">
                  <span>Devis retenu</span>
                  <span className="montant">{montant(devisRetenu.montant_ttc_cents)}</span>
                </div>
              )}
              <GarantieAnnoncee texte={devisRetenu?.garantie_annoncee} />
              <div className="ligne-info">
                {/* shrink-0 / text-right : la valeur, plus longue depuis le
                    24/09, coupait le libellé en « Rendez- / vous ». */}
                <span className="shrink-0">Rendez-vous</span>
                <span className="text-right">
                  {/* 24/09 : « pas encore fixé » seul laissait croire que
                      c'était au gestionnaire d'agir ; on dit qui doit choisir
                      parmi les créneaux en attente. */}
                  {mission.debut_prevu
                    ? `${formaterDateHeure(mission.debut_prevu)} → ${formaterDateHeure(mission.fin_prevue)}`
                    : creneauxEnAttente.length > 0
                      ? `pas encore fixé — en attente du choix ${
                          REPOND_AU_CRENEAU[creneauxEnAttente[0].propose_par] ?? "de l’autre partie"
                        }`
                      : "pas encore fixé"}
                </span>
              </div>
              {mission.acceptee_le && (
                <div className="ligne-info">
                  <span>Acceptée le</span>
                  <span>{formaterDateHeure(mission.acceptee_le)}</span>
                </div>
              )}
              {mission.demarree_le && (
                <div className="ligne-info">
                  <span>Démarrée le</span>
                  <span>{formaterDateHeure(mission.demarree_le)}</span>
                </div>
              )}
              {mission.terminee_le && (
                <div className="ligne-info">
                  <span>Terminée le</span>
                  <span>{formaterDateHeure(mission.terminee_le)}</span>
                </div>
              )}
            </div>

            {/* Les créneaux : proposés, retenu, et surtout les REFUSÉS — ils
                restent au dossier, un refus persistant est opposable
                (RM-10.4.4). */}
            {creneaux.filter((c) => c.intervention_id === mission.id).length > 0 && (
              <details open={!estProprietaire}>
                <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">Voir toutes les propositions de rendez-vous</summary>
                {creneaux
                  .filter((c) => c.intervention_id === mission.id)
                  .map((c) => (
                    // Deux lignes plutôt qu'une : « 11/09/2026 09:00 →
                    // 11/09/2026 11:00 » plus l'auteur et le tour ne tiennent
                    // pas sur une rangée de 390 px, et .ligne-info ne va pas à
                    // la ligne.
                    <div key={c.id} className="ligne-info">
                      <span className="min-w-0">
                        <b className="block text-[13px] font-medium text-foreground">
                          {formaterDateHeure(c.debut)}
                        </b>
                        {/* 24/09 : « tour 1 » était le vocabulaire interne de
                            la négociation ; il ne paraît plus qu'à partir du
                            deuxième tour, là où il apprend quelque chose. */}
                        <span className="block text-xs text-muted-foreground">
                          jusqu’à{" "}
                          {formaterDate(c.fin) === formaterDate(c.debut)
                            ? heureParis(c.fin)
                            : formaterDateHeure(c.fin)}{" "}
                          · proposé par{" "}
                          {(estProprietaire && c.propose_par === "agence" ? "vous" : PAR_AUTEUR_CRENEAU[c.propose_par]) ??
                            (AUTEURS_CRENEAU[c.propose_par] ?? c.propose_par).toLowerCase()}
                          {c.tour > 1 ? ` · ${c.tour}ᵉ tour` : ""}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 ${
                          c.statut === "retenu"
                            ? "puce puce-loue"
                            : c.statut === "refuse"
                              ? "puce puce-rouge"
                              : c.statut === "propose"
                                ? "puce puce-prep"
                                : "puce puce-grise"
                        }`}
                      >
                        {STATUTS_CRENEAU[c.statut] ?? c.statut}
                      </span>
                    </div>
                  ))}
              </details>
            )}

            {/* RM-10.4.1 : l'arbitrage. Ouvert dès que la mission est acceptée —
                la base borne le geste aux états « acceptée » et « planifiée ».
                Six créneaux refusés, c'est le seuil où l'on cesse d'échanger. */}
            {(mission.statut === "acceptee" || mission.statut === "planifiee") && (
              <details className="border-t border-border pt-3">
                <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                  {creneaux.filter(
                    (c) => c.intervention_id === mission.id && c.statut === "refuse"
                  ).length >= 6
                    ? "Six créneaux refusés — réglez le rendez-vous au téléphone"
                    : // 24/09 : la conséquence se lit AVANT d'ouvrir — elle
                      // n'était écrite qu'au pied du formulaire déplié.
                      creneauxEnAttente.length > 0
                      ? "Fixer le rendez-vous vous-même (annule les créneaux proposés)"
                      : "Fixer le rendez-vous vous-même"}
                </summary>
                <div className="pt-3" id={`rdv-${mission.id}`}>
                  <FormulaireRendezVous orgId={orgId} interventionId={mission.id} />
                </div>
              </details>
            )}

            {/* P2-04 (RM-10.5.3) : l'heure du rendez-vous confirmé est passée et la mission n'a pas démarré. */}
            {mission.statut === "planifiee" && mission.debut_prevu && new Date(mission.debut_prevu).getTime() <= maintenant && (
              <details className="border-t border-border pt-3" data-rdv-passe>
                <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                  Le rendez-vous n’a pas eu lieu ? Consigner qui était absent
                </summary>
                <div className="pt-3">
                  <FormulaireRendezVousManque orgId={orgId} interventionId={mission.id} />
                </div>
              </details>
            )}

            {/* Le compte rendu — la pièce qui conditionne la facturation */}
            {compteRenduCourant ? (
              <div className="border-t border-border pt-3">
                <p className="libelle-champ mb-1">Compte rendu de l’artisan</p>
                <p className="text-sm">« {compteRenduCourant.travaux_realises} »</p>
                <div className="mt-2">
                  <div className="ligne-info">
                    <span>Montant final</span>
                    <span className="montant">
                      {montant(compteRenduCourant.montant_final_cents)}
                    </span>
                  </div>
                  {/* L'écart sur sa propre rangée : une puce ne se coupe pas
                      (white-space: nowrap) et débordait de la rangée du
                      montant sur un pane de 390 px. */}
                  {ecartCents !== null && ecartCents !== 0 && (
                    <div className="ligne-info">
                      <span>Écart avec le devis</span>
                      <span className={`shrink-0 puce ${ecartCents > 0 ? "puce-prep" : "puce-loue"}`}>
                        {ecartCents > 0 ? "+" : "−"}
                        {eur(centsEnEuros(Math.abs(ecartCents)))}
                      </span>
                    </div>
                  )}
                  {compteRenduCourant.cause_reelle && (
                    <div className="ligne-info">
                      <span>Cause constatée</span>
                      <span>{compteRenduCourant.cause_reelle}</span>
                    </div>
                  )}
                  <div className="ligne-info">
                    <span>Déposé le</span>
                    <span>{formaterDateHeure(compteRenduCourant.created_at)}</span>
                  </div>
                </div>
                {compteRenduCourant.nouvelle_intervention_necessaire && (
                  <p className="mt-2 text-sm text-[var(--warning-soft-foreground)]">
                    L’artisan signale qu’une nouvelle intervention sera
                    nécessaire.
                  </p>
                )}
              </div>
            ) : STATUTS_MISSION_VIVANTE.includes(mission.statut) ? (
              <p className="border-t border-border pt-3 text-sm text-muted-foreground">
                Pas encore de compte rendu. L’intervention ne peut pas être
                terminée sans lui — ni sans la photo du travail réalisé.
              </p>
            ) : null}

            {/* Les photos de chantier : le locataire les consulte avant de
                noter, et celle d'« après » est la garde de RM-7.5.2. */}
            {photos.filter((p) => p.intervention_id === mission.id).length > 0 && (
              <div className="border-t border-border pt-3">
                <p className="libelle-champ mb-1.5">Photos de chantier</p>
                <div className="flex flex-wrap gap-2">
                  {photos
                    .filter((p) => p.intervention_id === mission.id)
                    .map((p) => (
                      // La route documents journalise chaque consultation
                      // (RM-A4 : pas de trace, pas d'accès).
                      <a
                        key={p.id}
                        href={`${base}/documents/${p.document_id}/fichier`}
                        target="_blank"
                        rel="noreferrer"
                        className="block"
                        title={`Photo ${MOMENTS_PHOTO[p.moment] ?? p.moment}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`${base}/documents/${p.document_id}/fichier?apercu=image`}
                          alt={`Chantier — ${MOMENTS_PHOTO[p.moment] ?? p.moment}`}
                          className="h-20 w-20 rounded-[var(--rayon-bouton)] border border-border object-cover"
                        />
                      </a>
                    ))}
                </div>
              </div>
            )}

            {/* Module 11 : la clôture « déclenche la notation ». On la propose
                dès que l'intervention est terminée, sans attendre la clôture —
                l'agent a le chantier en tête maintenant. */}
            {mission.statut === "terminee" && !noteDuGerant && (
              <details id={`notation-${mission.id}`} className="border-t border-border pt-3" open={!estProprietaire}>
                <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                  Noter {nom(mission.artisan_id)}
                </summary>
                <div className="pt-3">
                  <FormulaireEvaluation orgId={orgId} interventionId={mission.id} estProprietaire={estProprietaire} />
                </div>
              </details>
            )}
            {noteDuGerant && (
              <p className="border-t border-border pt-3 text-sm text-muted-foreground">
                {noteDuGerant.retiree_le
                  ? // RM-11.4.4 : l'artisan conteste auprès de Gerimmo, pas de
                    // l'agence — « l'agence est juge et partie ». Le retrait est
                    // la décision de la plateforme ; on l'annonce, on ne
                    // rouvre pas le formulaire (une note par acteur, retirée ou
                    // non). Décision du 24/11/2026 (Q20) : le client lit aussi le
                    // motif du retrait de SA note ; l'artisan ne le lit nulle part.
                    phraseNoteRetiree({ note_globale: noteDuGerant.note_globale, retrait_motif: motifRetraitDeMaNote })
                  : `Vous avez noté cette intervention ${noteDuGerant.note_globale}/5`}
                {!noteDuGerant.retiree_le &&
                  (evaluations.some(
                    (e) =>
                      e.intervention_id === mission.id &&
                      e.source === "locataire" &&
                      !e.retiree_le
                  )
                    ? " ; le locataire aussi."
                    : " ; le locataire n’a pas encore donné la sienne — son absence ne bloque rien.")}
              </p>
            )}

            {STATUTS_MISSION_VIVANTE.includes(mission.statut) && (
              <details className="border-t border-border pt-3">
                <summary className="min-h-11 cursor-pointer content-center text-sm text-muted-foreground">
                  Retirer la mission à cet artisan
                </summary>
                <div className="pt-3">
                  <FormulaireAnnulationMission orgId={orgId} interventionId={mission.id} />
                </div>
              </details>
            )}
          </CardContent>
        </Card></RubriqueIncident>
      )}

      {mission && estProprietaire && <RubriqueIncident rubrique="echanges"><details open id={`messages-${mission.id}`} className="incident-messages"><summary>Échanges avec les participants</summary><EchangesIntervention intervention={mission.id}/></details></RubriqueIncident>}

      {/* ─── La mise en concurrence ouverte ──────────────────────────────── */}
      {estProprietaire && devisRetenu && <RubriqueIncident rubrique="devis"><section className="rounded-xl border border-border bg-card p-4 space-y-2"><h3 className="font-semibold">Devis retenu — {montant(devisRetenu.montant_ttc_cents)}</h3><p className="text-sm">{nom(devisRetenu.artisan_id)}</p><GarantieAnnoncee texte={devisRetenu.garantie_annoncee} />{devisRetenu.document_id && <Link className="inline-flex min-h-11 items-center text-sm underline" href={`${base}/documents/${devisRetenu.document_id}/fichier`}>Consulter le devis retenu</Link>}</section></RubriqueIncident>}
      {consultationOuverte && (
        <RubriqueIncident rubrique="devis"><div id="devis-incident" className="space-y-3">
        {bienId && disponibiliteOuverte && <><MessageReseau orgId={orgId} bienId={bienId} disponibilite={disponibiliteOuverte} communeSeuleManquante={communeSeuleManquante} /><InteretReseau key={`${bienId}-${disponibiliteOuverte.metier}-${disponibiliteOuverte.nature}`} orgId={orgId} bienId={bienId} disponibilite={disponibiliteOuverte} /></>}
        <ConsultationOuverte
          orgId={orgId}
          base={base}
          consultation={consultationOuverte}
          sollicitations={demandesOuvertes}
          devis={devis}
          affectables={affectables}
          noteDe={noteDe}
          nom={nom}
          aujourdhui={aujourdhui}
          commune={disponibiliteOuverte?.commune_nom ?? null}
          carnetBien={carnetBien}
          estProprietaire={estProprietaire}
          absentsJusquAu={absentsJusquAu}
          imputation={imputation}
          signatureOuverte={signatureOuverte}
          devisAvecCircuit={devisAvecCircuit}
        />
        </div></RubriqueIncident>
      )}

      {/* ─── Ouvrir une (nouvelle) mise en concurrence ───────────────────── */}
      {!consultationOuverte && etat === "qualifie" && (
        <RubriqueIncident rubrique="suivi"><Card className="incident-recherche-artisan">
          <CardHeader>
            {estProprietaire ? <CardTitle className="text-base">{consultations.length > 0 ? "Choisir un autre artisan" : "Faire intervenir un artisan"}</CardTitle> : <p className="eyebrow" style={{ color: "var(--or-texte)" }}>
              {consultations.length > 0 ? "Réaffecter" : "Confier à un artisan"}
            </p>}
            <CardDescription>
              {estProprietaire ? "Précisez votre besoin pour voir les artisans disponibles." : <>Un incident peut aussi se clore sans artisan — un conseil au
              téléphone suffit parfois. Si des travaux s’imposent, mettez
              deux entreprises en concurrence.</>}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormulaireConsultation
              orgId={orgId}
              incidentId={incidentId}
              bienId={bienId}
              disponibilites={disponibilites}
              communeSeuleManquante={communeSeuleManquante}
              estProprietaire={estProprietaire}
              carnetBien={carnetBien}
              categorieLibelle={
                categorieIncident(categorie)?.libelle ?? titreIncident(categorie)
              }
            />
            {estProprietaire && <div className="incident-solution-alternative"><LienSectionIncident cible="cloture">Le problème est déjà réglé →</LienSectionIncident></div>}
          </CardContent>
        </Card></RubriqueIncident>
      )}

      {/* Les tours précédents restent au dossier : deux consultations sur un
          même incident racontent une réaffectation, pas un doublon. */}
      {consultations.filter((c) => c.statut !== "ouverte").length > 0 && (
        <RubriqueIncident rubrique="historique"><Card size="sm">
          <CardContent className="text-sm text-muted-foreground">
            {consultations.filter((c) => c.statut !== "ouverte").length} mise
            {consultations.filter((c) => c.statut !== "ouverte").length > 1 ? "s" : ""} en
            concurrence close
            {consultations.filter((c) => c.statut !== "ouverte").length > 1 ? "s" : ""} sur
            ce dossier — le détail des devis et des refus est dans la chronologie.
          </CardContent>
        </Card></RubriqueIncident>
      )}
    </div>
  );
}

// La mise en concurrence ouverte : qui a été sollicité, ce qu'ils ont répondu,
// et les devis côte à côte.
const AUCUN_ABSENT: ReadonlyMap<string, string> = new Map();

export function ConsultationOuverte({
  orgId,
  base = baseEspace(orgId, false),
  consultation,
  sollicitations,
  devis,
  affectables,
  noteDe,
  nom,
  aujourdhui,
  commune,
  carnetBien = null,
  estProprietaire = false,
  absentsJusquAu = AUCUN_ABSENT,
  imputation = null,
  signatureOuverte = false,
  devisAvecCircuit,
}: {
  orgId: string;
  /** « /espace/<id> » chez le propriétaire direct, « /agence/<id> » chez une agence (décision D27). */
  base?: string;
  /** Qui paie l'intervention : redit dans la fenêtre « Retenir le devis » (audit des écrans du 05/12, P-42). */
  imputation?: string | null;
  /** Le superviseur a ouvert le service et les devis, ou cet espace de test peut essayer la signature. */
  signatureOuverte?: boolean;
  devisAvecCircuit?: ReadonlySet<string>;
  consultation: Consultation;
  sollicitations: Sollicitation[];
  devis: Devis[];
  affectables: Affectable[];
  noteDe: Map<string, Affectable>;
  nom: (id: string) => string;
  aujourdhui: string;
  commune: string | null;
  /** Propriétaire seulement : son carnet vu pour ce bien (`carnet_artisans_bien`), pour dire qui n'est pas proposé. */
  carnetBien?: ArtisanCarnetBien[] | null;
  /** Un propriétaire direct n'enregistre pas d'entreprise (réservé aux agences) : il invite un artisan. */
  estProprietaire?: boolean;
  /** Audit palier 1, P2-03 : les artisans proposables qui ont déclaré être absents aujourd'hui, et jusqu'à quand. */
  absentsJusquAu?: ReadonlyMap<string, string>;
}) {
  // RM-9.1.1 : deux au maximum EN PARALLÈLE — ce sont les sollicitations
  // vivantes qui comptent, pas celles qu'un artisan a déclinées. D18 (livraison 2) : une demande en révision
  // tient sa place, comme en base (solliciter_artisan).
  const vivantes = sollicitations.filter((s) =>
    ["envoyee", "devis_depose", "retenue", "revision_demandee"].includes(s.statut)
  );
  // D18 (livraison 2) : l'échéance de réponse si une révision est demandée aujourd'hui (jour de Paris).
  const echeanceRevision = formaterDate(decalerJour(aujourdhui, DELAI_REVISION_DEVIS_JOURS));
  const idsSollicites = new Set(sollicitations.map((s) => s.artisan_id));
  const devisDeLaConsultation = devis.filter((d) =>
    sollicitations.some((s) => s.id === d.sollicitation_id)
  );
  const comparables = devisComparables(devis, sollicitations, aujourdhui);
  // Un devis dont la validité est dépassée est passé « expiré » (tâche quotidienne) : il quitte la comparaison,
  // mais l'agent doit pouvoir le relire — ce qu'il a coûté, qui l'avait remis, sa pièce jointe.
  const expires = devisDeLaConsultation.filter((d) => devisExpire(d, aujourdhui));
  // D18 (livraison 1) : un devis refusé reste au dossier, en lecture seule, avec le motif transmis à l'artisan.
  const refuses = devisDeLaConsultation.filter((d) => d.statut === "refuse");
  // D18 (livraison 2) : les versions renvoyées en révision forment l'historique, repliable, par artisan.
  const revises = devisDeLaConsultation
    .filter((d) => d.statut === "revise")
    .sort((a, b) => (a.version ?? 1) - (b.version ?? 1));
  const restants = affectables.filter((a) => !idsSollicites.has(a.artisan_id));

  return (
    <Card className={estProprietaire ? "incident-carte-intervention" : undefined}>
      <CardHeader>
        <div className="entete-carte !mb-0">
          {/* Audit du 10/12 (ECR-07) : « Mise en concurrence » contredisait l'encadré « Devis unique assumé ». */}
          <CardTitle className="text-base">{estProprietaire ? "Artisans et devis" : consultation.devis_unique_assume ? "Consultation des artisans" : "Mise en concurrence"}</CardTitle>
          {/* 24/09 : « 1 artisan sur 2 » se lisait comme une fraction ; le
              « 2 » est le plafond de sollicitations en parallèle (RM-9.1.1).
              Lot A (15/12/2026) : en devis unique, le plafond d'une mise en
              concurrence n'a rien à dire — il contredisait l'encadré dessous. */}
          <span className="mono-discret">
            {vivantes.length} sollicité{vivantes.length > 1 ? "s" : ""}{consultation.devis_unique_assume ? "" : " · 2 au plus en parallèle"}
          </span>
        </div>
        <CardDescription>
          {METIERS_ARTISAN[consultation.metier] ?? consultation.metier} ·{" "}
          {NATURES_TRAVAUX[consultation.nature_travaux] ?? consultation.nature_travaux} ·
          devis valables {consultation.validite_jours} jours
          {/* La colonne est CALCULÉE en base à partir de la nature : la règle ne
              peut pas être décochée à la saisie (RM-8.3.1). */}
          {consultation.decennale_requise || decennaleRequise(consultation.nature_travaux)
            ? " · décennale exigée"
            : " · décennale non exigée pour ces travaux"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Tranché le 2026-07-25 : le devis unique est permis, mais il ne se
            cache pas — le signal est affiché, ici et au rapport de gestion. */}
        {consultation.devis_unique_assume && (
          <div className="border-l-2 border-l-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2.5 text-sm text-[var(--warning-soft-foreground)]">
            Devis unique assumé : ce dossier ne met pas les artisans en
            concurrence. Le propriétaire le verra écrit.
          </div>
        )}

        {/* Qui a été sollicité, et où en est chacun */}
        {sollicitations.length > 0 && (
          <div>
            <p className="libelle-champ mb-1">Artisans sollicités</p>
            {/* Rang empilé (24/09) : le nom — seule information du rang —
                était tronqué (« Plomberie D… ») par la date et la puce figées
                à droite. Il a sa ligne entière ; date et statut dessous. */}
            {sollicitations.map((s) => (
              <div key={s.id} className="ligne-info">
                <span className="min-w-0 flex-1">
                  <b className="block text-sm font-medium break-words">{nom(s.artisan_id)}</b>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="mono-discret">{formaterDate(s.envoyee_le)}</span>
                    <span className={COULEURS_SOLLICITATION[s.statut] ?? "puce puce-grise"}>
                      {STATUTS_SOLLICITATION[s.statut] ?? "État à vérifier"}
                    </span>
                    {/* D18 (livraison 2) : jusqu'à quand l'artisan peut répondre à la révision. */}
                    {s.statut === "revision_demandee" && s.revision_avant && (
                      <span className="text-muted-foreground">
                        {libelleDelaiRevision(s.revision_avant, aujourdhui)}
                      </span>
                    )}
                  </span>
                  {s.refus_motif && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      « {s.refus_motif} »
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* LA COMPARAISON — montants côte à côte, note de l'artisan à côté du
            prix (module 9). Triés du moins-disant au plus cher : c'est la
            lecture qu'on fait spontanément, et la base a déjà trié. */}
        {comparables.length > 0 && (
          <div id={estProprietaire ? "devis-recus" : undefined} className="scroll-mt-24 border-t border-border pt-3">
            <div className="entete-carte">
              <p className="libelle-champ">
                {comparables.length} devis reçu{comparables.length > 1 ? "s" : ""}
              </p>
              {comparables.length === 1 && !consultation.devis_unique_assume && (
                <span className="puce puce-prep">Un seul devis</span>
              )}
            </div>
            {comparables.length === 1 && !consultation.devis_unique_assume && (
              <p className="mb-2 text-xs text-muted-foreground">
                Vous n’avez qu’une proposition : sollicitez un second
                artisan pour comparer, ou retenez celle-ci en connaissance de
                cause.
              </p>
            )}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,30rem),1fr))] gap-3">
              {comparables.map((d) => {
                const fiche = noteDe.get(d.artisan_id);
                const moinsDisant =
                  comparables.length > 1 &&
                  d.montant_ttc_cents === Math.min(...comparables.map((x) => x.montant_ttc_cents));
                return (
                  <div
                    key={d.id}
                    className="min-w-0 space-y-3 rounded-xl border border-border p-3 sm:p-4"
                  >
                    <div className="entete-carte !mb-0">
                      <b className="min-w-0 truncate text-sm">{nom(d.artisan_id)}</b>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {/* D18 (livraison 2) : l'étiquette de version, dès qu'il y en a eu plus d'une. */}
                        {(d.version ?? 1) > 1 && <span className="puce puce-encre">v{d.version}</span>}
                        <span className={COULEURS_DEVIS[d.statut] ?? "puce puce-grise"}>
                          {STATUTS_DEVIS[d.statut] ?? "État à vérifier"}
                        </span>
                      </span>
                    </div>
                    <p className="chiffre montant font-heading text-2xl text-[var(--encre)]">
                      {montant(d.montant_ttc_cents)}
                    </p>
                    {(d.version ?? 1) > 1 && d.note_revision && (
                      <p className="text-sm">Ce qui change : « {d.note_revision} »</p>
                    )}
                    <div>
                      <div className="ligne-info">
                        <span>Note</span>
                        <span>
                          {/* RM-11 : la note n'est publiée qu'au-delà de trois
                              évaluations — avant, on dit « pas encore noté », on
                              n'affiche pas une moyenne de deux avis. 24/09 : sans
                              nommer la plateforme, l'espace est en marque blanche. */}
                          {fiche?.publiable && fiche.note_publiee != null
                            ? `${fiche.note_publiee} / 5 · ${fiche.nb_evaluations} avis`
                            : fiche
                              ? "Pas encore noté"
                              : "—"}
                        </span>
                      </div>
                      <div className="ligne-info">
                        <span>Valable jusqu’au</span>
                        <span>{formaterDate(d.valide_jusqu_au)}</span>
                      </div>
                      <GarantieAnnoncee texte={d.garantie_annoncee} />
                      {moinsDisant && (
                        <div className="ligne-info">
                          <span>Prix</span>
                          <span>Le moins-disant</span>
                        </div>
                      )}
                    </div>
                    <CorpsDevis base={base} d={d} />
                    {!fiche && (
                      <p className="text-xs text-muted-foreground">
                        Cet artisan ne ressort plus de la recherche du jour
                        (décennale, zone, métier ou liste noire) : la sélection
                        sera refusée si son profil n’est plus affectable.
                      </p>
                    )}
                    <div className="space-y-2">
                      {estProprietaire && (signatureOuverte || devisAvecCircuit?.has(d.id)) ? (
                        <SignatureDevisClient orgId={orgId} devisId={d.id} raisonSociale={nom(d.artisan_id)} montantTtcCents={d.montant_ttc_cents} imputation={imputation} estProprietaire={estProprietaire}/>
                      ) : (
                        <BoutonRetenirDevis orgId={orgId} devisId={d.id} raisonSociale={nom(d.artisan_id)} montantTtcCents={d.montant_ttc_cents} imputation={imputation} estProprietaire={estProprietaire}/>
                      )}
                      <div className="flex flex-wrap items-start gap-2">
                        {/* D18 (livraison 2) : demander une révision, trois versions au plus. */}
                        {(d.version ?? 1) < VERSIONS_DEVIS_MAX ? (
                          <BoutonDemanderRevision
                            orgId={orgId}
                            devisId={d.id}
                            raisonSociale={nom(d.artisan_id)}
                            version={d.version ?? 1}
                            echeance={echeanceRevision}
                          />
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Dernière version possible : retenez ce devis ou refusez-le.
                          </p>
                        )}
                        {/* D18 (livraison 1) : refuser, à côté de retenir. Le motif part à l'artisan. */}
                        <BoutonRefuserDevis
                          orgId={orgId}
                          devisId={d.id}
                          raisonSociale={nom(d.artisan_id)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Retenir un devis confie la mission : c’est votre décision, pas
              celle du locataire. Le second artisan est écarté automatiquement.
              Demander une révision renvoie le devis à l’artisan, qui a sept
              jours pour envoyer une nouvelle version (trois au plus) ou renoncer.
              Refuser un devis le clôt pour cet artisan, qui lit votre motif, et
              libère la place pour en solliciter un autre.
            </p>
          </div>
        )}

        {/* L'HISTORIQUE DES VERSIONS (D18, livraison 2) — repliable : chaque version renvoyée en révision, avec ce qui
            a été demandé et quand. Seule la dernière version d'un artisan se retient ; celles-ci se relisent. */}
        {revises.length > 0 && (
          <details className="border-t border-border pt-3" data-devis-versions>
            <summary className="min-h-11 cursor-pointer text-sm font-medium">
              Versions précédentes ({revises.length})
            </summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {revises.map((d) => (
                <div key={d.id} className="space-y-2 rounded-md border border-border p-3">
                  <div className="entete-carte !mb-0">
                    <b className="min-w-0 truncate text-sm">{nom(d.artisan_id)}</b>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="puce puce-encre">v{d.version ?? 1}</span>
                      <span className={COULEURS_DEVIS[d.statut] ?? "puce puce-grise"}>
                        {STATUTS_DEVIS[d.statut] ?? "État à vérifier"}
                      </span>
                    </span>
                  </div>
                  <p className="chiffre montant font-heading text-2xl text-[var(--encre)]">
                    {montant(d.montant_ttc_cents)}
                  </p>
                  <div className="ligne-info">
                    <span>Déposée le</span>
                    <span>{formaterDate(d.depose_le)}</span>
                  </div>
                  <div className="ligne-info">
                    <span>Révision demandée le</span>
                    <span>{formaterDate(d.decide_le)}</span>
                  </div>
                  {d.decision_motif && (
                    <p className="text-sm">Ce que vous avez demandé : « {d.decision_motif} »</p>
                  )}
                  {d.note_revision && (
                    <p className="text-sm text-muted-foreground">Ce qui changeait dans cette version : « {d.note_revision} »</p>
                  )}
                  <CorpsDevis base={base} d={d} versionAncienne />
                </div>
              ))}
            </div>
          </details>
        )}

        {/* LES DEVIS REFUSÉS (D18, livraison 1) — en lecture seule, avec le motif que l'artisan a reçu. */}
        {refuses.length > 0 && (
          <div className="border-t border-border pt-3" data-devis-refuses>
            <div className="entete-carte">
              <p className="libelle-champ">
                {refuses.length} devis refusé{refuses.length > 1 ? "s" : ""}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {refuses.map((d) => (
                <div key={d.id} className="space-y-2 rounded-md border border-border p-3">
                  <div className="entete-carte !mb-0">
                    <b className="min-w-0 truncate text-sm">{nom(d.artisan_id)}</b>
                    <span className={COULEURS_DEVIS[d.statut] ?? "puce puce-grise"}>
                      {STATUTS_DEVIS[d.statut] ?? "État à vérifier"}
                    </span>
                  </div>
                  <p className="chiffre montant font-heading text-2xl text-[var(--encre)]">
                    {montant(d.montant_ttc_cents)}
                  </p>
                  <div className="ligne-info">
                    <span>Refusé le</span>
                    <span>{formaterDate(d.decide_le)}</span>
                  </div>
                  {d.decision_motif && (
                    <p className="text-sm">
                      Motif transmis à l’artisan : « {d.decision_motif} »
                    </p>
                  )}
                  <CorpsDevis base={base} d={d} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* LES DEVIS EXPIRÉS — en lecture seule. Ils ne se comparent plus et ne se retiennent plus (RM-9.2.3), mais
            ils restent au dossier : sans cela, le devis disparaîtrait de l'écran le jour où il expire. */}
        {expires.length > 0 && (
          <div className="border-t border-border pt-3">
            <div className="entete-carte">
              <p className="libelle-champ">
                {expires.length} devis expiré{expires.length > 1 ? "s" : ""}
              </p>
            </div>
            <p className="mb-2 text-xs text-muted-foreground">
              Un devis dont la date de validité est dépassée est caduc : il ne peut plus être retenu.
              Il reste consultable ici.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {expires.map((d) => (
                <div key={d.id} className="space-y-2 rounded-md border border-border p-3">
                  <div className="entete-carte !mb-0">
                    <b className="min-w-0 truncate text-sm">{nom(d.artisan_id)}</b>
                    <span className={COULEURS_DEVIS.expire}>
                      {STATUTS_DEVIS.expire}
                    </span>
                  </div>
                  <p className="chiffre montant font-heading text-2xl text-[var(--encre)]">
                    {montant(d.montant_ttc_cents)}
                  </p>
                  <div className="ligne-info">
                    <span>Valable jusqu’au</span>
                    <span>{formaterDate(d.valide_jusqu_au)}</span>
                  </div>
                  <GarantieAnnoncee texte={d.garantie_annoncee} />
                  <CorpsDevis base={base} d={d} />
                  <p className="text-sm text-destructive">
                    Expiré le {formaterDate(d.valide_jusqu_au)} — caduc. Demandez une proposition à jour.
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── La recherche d'affectation ──────────────────────────────── */}
        {vivantes.length >= 2 ? (
          <p className="border-t border-border pt-3 text-sm text-muted-foreground">
            Deux artisans sont déjà en lice — c’est le maximum. Attendez leurs
            devis, ou retirez-en un en attendant sa réponse.
          </p>
        ) : (
          <div className="border-t border-border pt-3">
            {estProprietaire && <div className="mb-3"><ReperePrix metier={consultation.metier} /></div>}
            <div className="entete-carte">
              <p className="libelle-champ">
                Artisans proposables{commune ? ` à ${commune}` : ""}
              </p>
              {/* 24/09 : l'ordre de la base (note publiée d'abord), dit sans
                  jargon — et seulement au-dessus d'une liste qui a un ordre. */}
              {restants.length > 0 && (
                <span className="mono-discret">les mieux notés d’abord</span>
              )}
            </div>
            {affectables.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aucun artisan ne remonte pour ce métier
                {commune ? ` à ${commune}` : ""}
                {consultation.decennale_requise ? " avec une décennale valide" : ""}.{" "}
                {/* Seconde relecture du 15/10 : le propriétaire invite, l'agence enregistre (ajout par SIRET). */}
                {estProprietaire ? (
                  <Link href={cheminCarnetInvitation(orgId)} className="lien-discret">
                    Invitez un artisan
                  </Link>
                ) : (
                  <Link href={`${base}/artisans`} className="lien-discret">
                    Enregistrez une entreprise dans votre carnet
                  </Link>
                )}
                , ou changez la nature des travaux si vous vous êtes trompé.
              </p>
            ) : restants.length === 0 ? (
              // 24/09 : « aucun artisan » quand il y en a un, déjà sollicité
              // trois lignes plus haut, poussait à corriger la nature des
              // travaux pour rien. Il n'en reste simplement aucun AUTRE.
              <p className="text-sm text-muted-foreground">
                {vivantes.length > 0
                  ? "Tous les artisans qui correspondent sont déjà sollicités — attendez leur devis, ou "
                  : "Tous les artisans qui correspondent ont déjà été sollicités et aucune demande n’est en cours — "}
                {estProprietaire ? (
                  <Link href={cheminCarnetInvitation(orgId)} className="lien-discret">
                    invitez un autre artisan
                  </Link>
                ) : (
                  <Link href={`${base}/artisans`} className="lien-discret">
                    enregistrez une autre entreprise dans votre carnet
                  </Link>
                )}{" "}
                pour mettre en concurrence.
              </p>
            ) : (
              restants.map((a) => (
                <div key={a.artisan_id} className="ligne-info">
                  <span className="min-w-0">
                    {/* 24/09 : plus de `truncate` — même défaut que les
                        sollicités, le nom est ce qu'on lit d'abord. */}
                    <b className="block text-sm font-medium break-words">{a.raison_sociale}</b>
                    <span className="block text-xs text-muted-foreground">
                      {a.publiable && a.note_publiee != null
                        ? `${a.note_publiee} / 5 · ${a.nb_evaluations} avis`
                        : "Pas encore noté"}
                      {" · "}
                      {a.telephone ? (
                        <span className="whitespace-nowrap">{formaterTelephone(a.telephone)}</span>
                      ) : (
                        <span>coordonnées transmises avec votre demande</span>
                      )}
                    </span>
                    {/* L'artisan a déclaré une absence : pas de bouton, et la date à laquelle il redevient joignable.
                        Sous le nom, dans la colonne qui se replie : dans le groupe de droite (`shrink-0`), cette
                        phrase ne passait pas à la ligne et sortait de la carte sur téléphone (capture du 22/11). */}
                    {absentsJusquAu.has(a.artisan_id) && (
                      <span className="mt-1 block text-xs break-words text-muted-foreground" data-artisan-absent>
                        Absent jusqu’au {formaterDate(absentsJusquAu.get(a.artisan_id)!)} — aucune demande ne peut lui être envoyée d’ici là
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {/* D'où il vient : de votre carnet, ou de l'annuaire de la
                        plateforme. C'est la notion `artisan_scope` du wiki,
                        déduite du rattachement — voir referentiel.ts. */}
                    <span className={COULEURS_SCOPE[scopeArtisan(a.rattache)]}>
                      {LIBELLES_SCOPE[scopeArtisan(a.rattache)]}
                    </span>
                    {!absentsJusquAu.has(a.artisan_id) && (
                      <BoutonSolliciter
                        orgId={orgId}
                        consultationId={consultation.id}
                        artisanId={a.artisan_id}
                        raisonSociale={a.raison_sociale}
                      />
                    )}
                  </span>
                </div>
              ))
            )}
            {/* 24/09 : sans « validation Gerimmo » ni « listes noires » — la
                plateforme ne se nomme pas dans un espace en marque blanche. */}
            <p className="mt-2 text-xs text-muted-foreground">
              Ne sont proposés que les artisans du métier et de la zone, validés
              et non écartés, couverts par une décennale valide quand ces
              travaux l’exigent. Un artisan absent d’ici ne peut pas
              être sollicité.
            </p>
            {carnetBien && (
              <div className="mt-2">
                <CarnetNonSollicitable
                  artisans={carnetBien}
                  metier={consultation.metier}
                  decennaleExigee={consultation.decennale_requise}
                />
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Ce que l'agent lit d'un devis, retenable ou non : le détail, le PDF et la pièce déposée par l'artisan.
// D18 : chaque version possède son lien PDF, relié à sa pièce classée. `base` : « /espace/<id> » ou « /agence/<id> » (décision D27).
function CorpsDevis({ base, d }: { base: string; d: Devis; versionAncienne?: boolean }) {
  return (
    <>
      <p className="whitespace-pre-line text-sm text-muted-foreground">{descriptionDevisLisible(d.description)}</p>
      <DetailDevis lignes={d.lignes} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-1">
      <a href={`/api/devis/${d.sollicitation_id}/pdf?version=${d.version ?? 1}`} target="_blank" rel="noreferrer" className="lien-discret">Télécharger le détail du devis (PDF)</a>
      {d.document_id && (
        <a
          href={`${base}/documents/${d.document_id}/fichier`}
          target="_blank"
          rel="noreferrer"
          className="lien-discret"
        >
          Ouvrir le devis
        </a>
      )}
      </div>
    </>
  );
}

function DetailDevis({ lignes }: { lignes: LigneDevisCalculee[] }) {
  if (!lignes?.length) return null;
  return <details className="my-2 text-sm"><summary className="min-h-11 cursor-pointer content-center font-medium">Voir les quantités, les prix et la TVA</summary>
    <div className="mt-2 overflow-x-auto"><table className="w-full text-left"><thead><tr><th>Travaux</th><th>Quantité</th><th>Prix HT</th><th>TVA</th><th>Total TTC</th></tr></thead><tbody>{lignes.map((l,i) => <tr key={i} className="border-t border-border"><td className="py-2">{l.libelle}</td><td>{libelleQuantite(l.quantite)}</td><td>{montant(l.prix_unitaire_ht_cents)}</td><td>{libelleTauxTva(l.tva_bps)}</td><td>{montant(l.montant_ttc_cents)}</td></tr>)}</tbody></table></div>
  </details>;
}
