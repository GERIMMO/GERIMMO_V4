import { dossierLisible, factureLisible } from "@/lib/reperes-intervention";
import { PresentationSignalementIncident } from "@/components/presentation-signalement-incident";
import { CadreIncident, NavigationIncident, RubriqueIncident } from "@/components/navigation-incident";
import { consigneIncident, libelleEtatIncidentProprietaire } from "@/lib/consigne-incident";
import { FacturesIncident } from "./factures-incident";
import { BilanContactIncident } from "@/components/bilan-contact-incident";
import Link from "next/link";
import { ArrowRight, Building2, Camera, Check, CircleEuro, History, MessageSquareText, UserRound } from "lucide-react";
import { verifierAccesEspace } from "@/lib/espace";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { eur, formaterDate, formaterDateHeure } from "@/lib/ged";
import { premier, type UnOuPlusieurs } from "@/lib/postgrest";
import { nomComplet } from "@/lib/roles-personnes";
import { formaterTelephone } from "@/app/artisan/libelles";
import { mentionEcartChronologie } from "@/lib/rendez-vous-anticipe";
import { avertissementsCloture, lireFacturesEnAttente } from "@/lib/avertissements-cloture-incident";
import { imputationAuLocataire, MOYENS_REGLEMENT, type MoyenReglement } from "@/lib/reglement-facture";
import { libelleMotifRdv } from "@/lib/rendez-vous-locataire";
import {
  CANAUX_INCIDENT,
  COULEURS_ETAT_INCIDENT,
  COULEURS_IMPUTATION,
  ETAPES_INCIDENT,
  ETATS_INCIDENT,
  IMPUTATIONS_INCIDENT,
  MOTIFS_CLOTURE,
  MOTIFS_CLOTURE_PAR_ETAT,
  URGENCES_INCIDENT,
  type EtatIncident,
  categorieIncident,
  libelleEvenementIncident,
  titreIncident,
  titreIncidentProprietaire,
  transitionIncidentPossible,
} from "@/lib/incidents";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  centsEnEuros,
  METIERS_ARTISAN,
  NATURES_TRAVAUX,
} from "../artisans/referentiel";
import { EchecLecture } from "../documents/echec-lecture";
import { VoletArtisan } from "./volet-artisan";
import {
  FormulaireAttribution,
  FormulaireCloture,
  FormulairePhotoIncident,
  FormulaireQualification,
  FormulaireReouverture,
  FormulaireUrgence,
} from "./[incidentId]/actions-incident";
import { baseEspace } from "@/lib/racine-espace";

type Evenement = {
  id: string;
  type: string;
  acteur_account_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type MembreGerant = { account_id: string; email: string; role: string };

// Les libellés COURTS de la barre d'étapes vivent dans le référentiel, à côté de
// ceux des puces (ETAPES_INCIDENT, lib/incidents.ts) : la puce d'état, en haut
// du dossier, porte le libellé entier ; la barre ne fait que situer, avec les
// mêmes mots.

// Le dossier d'un incident, affiché dans la vue scindée de la liste (maquette
// pageIncident). Composant serveur : il fait ses propres requêtes — la page
// liste ne lui passe que le contexte déjà en main (accès vérifié en amont,
// membres déjà chargés pour la colonne).
export async function PaneIncident({
  orgId,
  incidentId,
  monCompte,
  estResponsable,
  membres,
}: {
  orgId: string;
  incidentId: string;
  monCompte: string;
  estResponsable: boolean;
  membres: MembreGerant[];
}) {
  const { supabase, role, user, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  // Audit du 02/12/2026 (PA-ERREUR-04, suite du 03/12) : le volet relit le portefeuille ; s'il est illisible, le dossier
  // n'est ni affiché (refus fermé) ni dit « introuvable » — la liste et ce volet ne lisent pas le portefeuille au même
  // instant, une panne passagère ne doit pas faire croire le dossier supprimé.
  if (portefeuille instanceof PortefeuilleIndisponible) {
    return <EchecLecture quoi={["votre portefeuille"]} />;
  }

  const [
    { data: incident, error: erreurIncident },
    { data: evenements, error: erreurEvenements },
    { data: liens, error: erreurLiens },
  ] = await Promise.all([
      supabase
        .from("incidents")
        .select(
          "*, lot:lots(id, nom, bien_id), bien:biens!incidents_bien_meme_org_fk(id,nom), declarant:persons(id, nom, prenom, telephone), bail:baux!incidents_bail_meme_org_fk(chambre:lot_chambres!baux_chambre_meme_lot_fk(nom), locataire:persons!baux_locataire_meme_org_fk(id, nom, prenom, telephone))"
        )
        .eq("id", incidentId)
        .eq("organization_id", orgId)
        .maybeSingle(),
      supabase
        .from("incident_evenements")
        .select("id, type, acteur_account_id, details, created_at")
        .eq("incident_id", incidentId)
        .eq("organization_id", orgId)
        .order("created_at", { ascending: true }),
      supabase
        .from("document_liens")
        .select("document:documents(id, titre, purged_at)")
        .eq("organization_id", orgId)
        .eq("entite", "incident")
        .eq("entite_id", incidentId),
    ]);
  // Lecture refusée ≠ dossier absent. « Introuvable » ferait croire le dossier
  // supprimé alors que la base n'a pas répondu (relevé du 11/09).
  if (erreurIncident) {
    return <EchecLecture quoi={["ce dossier d’incident"]} />;
  }
  if (!incident || (portefeuille && !portefeuille.has(incident.lot_id))) {
    return (
      <div className="vide-guide">
        <p className="titre">Dossier introuvable</p>
        <p className="explication">
          Ce dossier n’est pas disponible dans votre espace.
          Choisissez un dossier dans la liste.
        </p>
      </div>
    );
  }

  const lot = premier(incident.lot as UnOuPlusieurs<{ id: string; nom: string; bien_id: string }>);
  type Contact = { id: string; nom: string; prenom: string | null; telephone: string | null };
  // FL-01 (audit PR #264) : un incident ouvert par le gérant n'a plus de
  // déclarant ; le contact du logement est alors le locataire du bail rattaché
  // (la chambre choisie en colocation), qui le suit depuis son espace.
  const bail = premier(
    incident.bail as UnOuPlusieurs<{ chambre: UnOuPlusieurs<{ nom: string }>; locataire: UnOuPlusieurs<Contact> }>
  );
  const chambre = premier(bail?.chambre ?? null)?.nom ?? null;
  const declarant = premier(incident.declarant as UnOuPlusieurs<Contact>) ?? premier(bail?.locataire ?? null);
  // Un `declarant` nul veut dire DEUX choses, et l'écran ne doit pas les
  // confondre : soit l'incident n'a pas de déclarant (aucun bail actif sur le
  // lot lors d'une saisie agence), soit il en a un que CET agent n'a pas le
  // droit de lire — `persons` est borné au portefeuille par RLS
  // (20260909230000, persons_agent_portefeuille) alors que la liste des
  // incidents ne filtre rien par portefeuille. Relevé du 11/09 : le volet
  // affirmait « aucun bail actif sur le lot » dans le second cas — un fait
  // faux, là où tout le reste de l'écran sépare « vide » et « lecture refusée ».
  // Depuis FL-01, même chose pour le locataire du bail rattaché ; et « aucun
  // bail actif sur le lot » ne vaut plus pour une colocation dont l'incident
  // touche les parties communes : l'écran dit « aucun locataire rattaché ».
  const declarantIllisible = !declarant && Boolean(incident.declarant_person_id || incident.bail_id);
  const emails = new Map(membres.map((m) => [m.account_id, m.email]));
  const declaration = ((evenements ?? []) as Evenement[]).find(e => e.type === "declaration");
  const nomActeur = (id: string | null) => id === monCompte ? "Vous" : id ? emails.get(id) ?? "Intervenant du dossier" : "Auteur non renseigné";
  const auteurDeclaration = incident.canal === "espace_locataire" && declarant
    ? nomComplet(declarant)
    : (declaration?.acteur_account_id ?? incident.created_by) ? nomActeur(declaration?.acteur_account_id ?? incident.created_by)
    : declarantIllisible ? "Déclarant hors de votre portefeuille" : "Déclarant non renseigné";
  const informationsSignalement = estProprietaire && <><dl className="incident-identite-signalement">
    <div><dt>Déclaré par</dt><dd>{erreurEvenements && !declarant && !incident.created_by ? "Identification indisponible" : incident.canal === "espace_locataire" && declarant ? <Link href={`${base}/personnes/${declarant.id}#messages`}>{auteurDeclaration}</Link> : auteurDeclaration}</dd></div>
    <div><dt>Enregistré le</dt><dd><time dateTime={incident.created_at}>{formaterDateHeure(incident.created_at)}</time></dd></div>
    {incident.date_signalement && incident.date_signalement !== incident.created_at?.slice(0,10) && <div><dt>Date du constat</dt><dd>{formaterDate(incident.date_signalement)}</dd></div>}
  </dl><details className="incident-informations-complementaires"><summary>Contacts et détails du signalement</summary><dl className="incident-identite-signalement">
    <div><dt>Origine</dt><dd>{incident.canal === "agence" ? "Saisie dans cet espace" : CANAUX_INCIDENT[incident.canal] ?? incident.canal ?? "Non renseignée"}</dd></div>
    {declarant && <div><dt>{incident.canal === "espace_locataire" ? "Téléphone du déclarant" : "Contact du logement"}</dt><dd>{incident.canal !== "espace_locataire" && <Link href={`${base}/personnes/${declarant.id}#messages`}>{nomComplet(declarant)}</Link>}{declarant.telephone ? <a className="incident-contact-telephone" href={`tel:${declarant.telephone.replace(/\s/g, "")}`}>{formaterTelephone(declarant.telephone)}</a> : incident.canal === "espace_locataire" ? "Non renseigné" : null}</dd></div>}
    <div><dt>Suivi par</dt><dd>{incident.responsable_account_id ? nomActeur(incident.responsable_account_id) : "Non attribué"}</dd></div>
  </dl></details></>;
  const photos = ((liens ?? []) as unknown as {
    document: UnOuPlusieurs<{ id: string; titre: string | null; purged_at: string | null }>;
  }[])
    .map((l) => premier(l.document))
    .filter((d): d is { id: string; titre: string | null; purged_at: string | null } =>
      Boolean(d && !d.purged_at)
    );

  const categorie = categorieIncident(incident.categorie);
  // L'UI dérive tout du référentiel (lib/incidents.ts), miroir de la machine
  // défendue en base — pas de règle recopiée en dur dans le pane. Depuis le
  // 23/08 la base accepte la requalification : la carte « qui paie » reste
  // donc ouverte à l'état qualifié (réponse à une contestation).
  const etatIncident = incident.etat as EtatIncident;
  const aQualifier = transitionIncidentPossible(etatIncident, "qualifie");
  // 24/09 : ouverte ne veut pas dire « requise ». Un dossier déjà qualifié
  // affichait « votre décision est requise » et un formulaire vide sous la
  // puce « Qualifié ». La décision n'est requise qu'avant la qualification, ou
  // quand le locataire la conteste (la requalification efface la contestation
  // en base) ; sinon on montre la décision, et « Requalifier » se déplie.
  const suiviLocataire = Boolean(incident.bail_id && !incident.imputation_contestee_le && imputationAuLocataire(incident.imputation));
  const decisionRequise =
    ["declare", "rouvert"].includes(etatIncident) || !incident.imputation || Boolean(incident.imputation_contestation);
  const motifsCloture = transitionIncidentPossible(etatIncident, "clos")
    ? (MOTIFS_CLOTURE_PAR_ETAT[etatIncident] ?? [])
    : [];
  // Audit du 10/12 (INC-08) : avant de clore, le dossier dit si une facture de l'artisan attend encore une décision
  // (ni validée ni refusée) et si l'artisan a déclaré des travaux avant le rendez-vous confirmé (chronologie déjà lue
  // ci-dessus). Les factures ne sont lues que si la clôture est proposée ; la clôture n'est jamais bloquée.
  const avertissementsDeCloture = incident.etat !== "clos" && motifsCloture.length > 0
    ? avertissementsCloture({
        facturesEnAttente: await lireFacturesEnAttente(supabase, orgId, incidentId),
        evenements: erreurEvenements ? null : ((evenements ?? []) as Evenement[]),
        formaterDateHeure,
      })
    : [];

  // Barre d'étapes du flux (maquette) : déclaré → qualifié → clos ; un
  // incident rouvert repart de « rouvert » à la place de « déclaré ».
  //
  // Depuis le module artisan (11/09), un dossier PEUT passer par une
  // intervention — mais ce n'est pas obligatoire (RM-7.6.1 : « un incident peut
  // se clore sans artisan »). La barre raconte donc CE dossier-ci : trois
  // étapes quand personne n'est intervenu, cinq dès que la mission existe.
  // Afficher d'office « Affecté » sur un dossier réglé au téléphone laisserait
  // croire à une étape sautée.
  const avecArtisan = ["affecte", "en_cours", "termine"].includes(etatIncident);
  // L'étape de l'artisan porte le mot de la puce : « Affecté » tant que l'artisan
  // n'a pas commencé, « Intervention » ensuite (lot A, 15/12/2026 : la barre
  // disait « Artisan » sous une puce « En cours »).
  const etapeArtisan: EtatIncident = etatIncident === "affecte" ? "affecte" : "en_cours";
  const etapesFlux: EtatIncident[] = avecArtisan
    ? [etatIncident === "rouvert" ? "rouvert" : "declare", "qualifie", etapeArtisan, "termine", "clos"]
    : [etatIncident === "rouvert" ? "rouvert" : "declare", "qualifie", "clos"];
  const positionFlux = avecArtisan
    ? etatIncident === "termine"
      ? 3
      : 2
    : etatIncident === "declare" || etatIncident === "rouvert"
      ? 0
      : etatIncident === "clos"
        ? 2
        : 1;

  // Chronologie : le détail utile de chaque événement, dans les mots du métier
  const detailEvenement = (e: Evenement): string | null => {
    const d = e.details ?? {};
    switch (e.type) {
      case "declaration":
        return [d.parties_communes ? "Parties communes du bâtiment" : d.canal ? CANAUX_INCIDENT[String(d.canal)] ?? String(d.canal) : null, d.doublon_possible ? "Doublon possible signalé" : null].filter(Boolean).join(" · ") || null;
      case "qualification":
        return `${IMPUTATIONS_INCIDENT[String(d.imputation)] ?? d.imputation} — « ${d.justification} »`;
      case "contestation":
        return `« ${d.message} »`;
      case "cloture":
        return `${MOTIFS_CLOTURE[String(d.motif)] ?? d.motif}${d.commentaire ? ` — « ${d.commentaire} »` : ""}`;
      case "reouverture":
        return `« ${d.motif} »`;
      case "attribution":
        return d.responsable
          ? `à ${emails.get(String(d.responsable)) ?? "un gestionnaire"}`
          : "rendu (non attribué)";
      // Gestes du cycle artisan. On ne détaille QUE ce que l'événement porte
      // lui-même : les identifiants d'artisan resteraient des UUID sans une
      // lecture de plus, et une chronologie n'a pas à coûter une requête par
      // ligne. Le nom de l'artisan est dans la carte Intervention, au-dessus.
      case "consultation":
        return `${METIERS_ARTISAN[String(d.metier)] ?? d.metier} · ${
          NATURES_TRAVAUX[String(d.nature_travaux)] ?? d.nature_travaux
        }${d.decennale_requise ? " · décennale exigée" : ""}${
          d.devis_unique_assume ? " · devis unique assumé" : ""
        }`;
      case "devis":
      case "selection_devis":
        return d.montant_ttc_cents != null
          ? eur(centsEnEuros(Number(d.montant_ttc_cents)))
          : null;
      // D18 (livraison 1) : le montant refusé et le motif, celui que l'artisan a reçu.
      case "devis_refuse":
        return [
          d.montant_ttc_cents != null ? eur(centsEnEuros(Number(d.montant_ttc_cents))) : null,
          d.motif ? `« ${d.motif} »` : null,
        ].filter(Boolean).join(" — ") || null;
      // D18 (livraison 2) : ce que le gérant a demandé et jusqu'à quand l'artisan peut répondre.
      case "devis_revision_demandee":
        return [
          d.version != null ? `version ${d.version}` : null,
          d.motif ? `« ${d.motif} »` : null,
          d.revision_avant ? `réponse attendue avant le ${formaterDate(String(d.revision_avant))}` : null,
        ].filter(Boolean).join(" — ") || null;
      // D18 (livraison 2) : la version suivante, son montant et ce qui change.
      case "devis_revise":
        return [
          d.version != null ? `version ${d.version}` : null,
          d.montant_ttc_cents != null ? eur(centsEnEuros(Number(d.montant_ttc_cents))) : null,
          d.note_revision ? `ce qui change : « ${d.note_revision} »` : null,
        ].filter(Boolean).join(" — ") || null;
      case "devis_revision_expiree":
        return d.revision_avant ? `aucune réponse de l’artisan avant le ${formaterDate(String(d.revision_avant))}` : null;
      case "mission_refusee":
      case "creneaux_refuses":
        return d.motif ? `« ${d.motif} »` : null;
      case "facture_deposee":
        return [
          d.montant_ttc_cents != null
            ? `${d.numero ? `${factureLisible(String(d.numero), undefined, "n°")} · ` : ""}${eur(centsEnEuros(Number(d.montant_ttc_cents)))}`
            : null,
          mentionEcartChronologie(d, formaterDateHeure),
        ].filter(Boolean).join(" · ") || null;
      // Audit palier 1 (P1-03) : la facture refusée, avec ce que l'artisan doit corriger.
      case "facture_refusee":
        return [
          d.numero ? factureLisible(String(d.numero), undefined, "n°") : null,
          d.motif ? `« ${d.motif} »` : null,
        ].filter(Boolean).join(" — ") || null;
      // D23 : le règlement déclaré (jamais exécuté par Gerimmo) et son retrait, dans les mots du gérant.
      case "facture_reglee":
        return [
          d.numero ? factureLisible(String(d.numero), undefined, "n°") : null,
          d.montant_cents != null ? eur(centsEnEuros(Number(d.montant_cents))) : null,
          d.date_reglement ? `le ${formaterDate(String(d.date_reglement))}` : null,
          d.moyen ? (MOYENS_REGLEMENT[String(d.moyen) as MoyenReglement] ?? String(d.moyen)).toLowerCase() : null,
          d.reglee === true ? "facture réglée en totalité" : d.reglee === false ? "règlement partiel" : null,
        ].filter(Boolean).join(" · ") || null;
      case "reglement_retire":
        return [
          d.numero ? factureLisible(String(d.numero), undefined, "n°") : null,
          d.montant_cents != null ? eur(centsEnEuros(Number(d.montant_cents))) : null,
          d.motif ? `« ${d.motif} »` : null,
        ].filter(Boolean).join(" · ") || null;
      // D20 (ART-21) : un geste fait plus de 2 h avant le rendez-vous confirmé est inscrit avec son écart.
      case "intervention_demarree":
        return mentionEcartChronologie(d, formaterDateHeure);
      case "arbitrage_creneau":
        return `${formaterDateHeure(String(d.debut))} → ${formaterDateHeure(String(d.fin))}${
          d.motif ? ` — « ${d.motif} »` : ""
        }${d.conflit_confirme && d.conflit_motif
          ? ` — Chevauchement maintenu : « ${d.conflit_motif} »` : ""}`;
      case "compte_rendu":
        return [
          d.cause_reelle ? `cause constatée : « ${d.cause_reelle} »` : null,
          mentionEcartChronologie(d, formaterDateHeure),
        ].filter(Boolean).join(" · ") || null;
      case "revision_imputation":
        return `${IMPUTATIONS_INCIDENT[String(d.imputation)] ?? d.imputation} — « ${d.justification} »`;
      // Audit palier 1 du 22/11/2026, P1-04 : l'ancien et le nouveau niveau, puis le motif.
      case "urgence_corrigee":
        return `${URGENCES_INCIDENT[String(d.urgence_precedente)] ?? d.urgence_precedente} → ${URGENCES_INCIDENT[String(d.urgence)] ?? d.urgence}${d.motif ? ` — « ${d.motif} »` : ""}`;
      // Décision D22 : le report ou l'annulation du rendez-vous par le locataire. Le motif est dit en mots (liste
      // fermée), la précision libre entre guillemets ; les dates à l'heure de Paris.
      case "rdv_report_demande":
        return [
          d.rdv_debut ? `rendez-vous du ${formaterDateHeure(String(d.rdv_debut))}` : null,
          libelleMotifRdv(d.motif_code == null ? null : String(d.motif_code)),
          d.motif ? `« ${d.motif} »` : null,
          d.expire_le ? `réponse attendue avant le ${formaterDateHeure(String(d.expire_le))}` : null,
        ].filter(Boolean).join(" · ");
      case "rdv_report_accepte":
        return d.nouveau_debut
          ? `${d.ancien_debut ? `${formaterDateHeure(String(d.ancien_debut))} → ` : ""}${formaterDateHeure(String(d.nouveau_debut))}`
          : null;
      case "rdv_report_refuse":
        return d.motif ? `« ${d.motif} » — rendez-vous maintenu` : "Rendez-vous maintenu";
      case "rdv_report_retire":
        return d.cause === "annulation" ? "le locataire a annulé le rendez-vous" : "par le locataire";
      case "rdv_report_expire":
        return `rendez-vous maintenu${d.rdv_debut ? ` (${formaterDateHeure(String(d.rdv_debut))})` : ""}`;
      case "rdv_annule_par_locataire":
        return [
          d.rdv_debut ? `rendez-vous du ${formaterDateHeure(String(d.rdv_debut))}` : null,
          libelleMotifRdv(d.motif_code == null ? null : String(d.motif_code)),
          d.motif ? `« ${d.motif} »` : null,
          d.tardive ? "annulation à moins de 24 h" : null,
        ].filter(Boolean).join(" · ");
      // Audit palier 1 (P2-04) : qui était absent, qui le dit, et la précision de celui qui l'a consigné.
      case "rdv_manque":
        return [
          d.rdv_debut ? `rendez-vous du ${formaterDateHeure(String(d.rdv_debut))}` : null,
          d.absent === "artisan" ? "l’artisan était absent" : d.absent === "locataire" ? "le locataire était absent" : null,
          d.par === "artisan" ? "indiqué par l’artisan" : d.par === "gestionnaire" ? "consigné par le gestionnaire" : null,
          d.note ? `« ${d.note} »` : null,
        ].filter(Boolean).join(" · ") || null;
      case "facture_relancee":
        return [
          d.numero ? factureLisible(String(d.numero), undefined, "n°") : null,
          d.relance != null ? `relance n° ${d.relance}` : null,
          d.jours_depuis_depot != null ? `déposée depuis ${d.jours_depuis_depot} jours` : null,
          d.etat === "deposee" ? "pas encore contrôlée"
            : d.reste_cents != null ? `reste à régler : ${eur(centsEnEuros(Number(d.reste_cents)))}` : null,
        ].filter(Boolean).join(" · ") || null;
      default:
        return null;
    }
  };

  // Les deux lectures d'appoint : sans elles, la chronologie et les photos
  // disparaissent du dossier sans que rien ne le dise — un dossier qui a l'air
  // de n'avoir jamais rien vécu.
  const lecturesManquees = [
    erreurEvenements && "la chronologie du dossier",
    erreurLiens && "les photos jointes",
  ].filter((q): q is string => Boolean(q));

  const peutModifierSuivi = etatIncident !== "clos" &&
    (estResponsable || !incident.responsable_account_id || incident.responsable_account_id === monCompte);
  // Audit palier 1 du 22/11/2026, P1-04 : la correction de l'urgence, pour qui peut agir sur le suivi du dossier.
  const correctionUrgence = peutModifierSuivi && <FormulaireUrgence orgId={orgId} incidentId={incidentId} urgente={incident.urgence === "urgente"} />;
  const responsableAffiche = incident.responsable_account_id === monCompte ? "vous" : incident.responsable_account_id ? emails.get(incident.responsable_account_id) ?? "un gestionnaire" : "non attribué";

  // Audit du 10/12 (ECR-07) : un artisan déjà sollicité (l'événement « sollicitation » est dans la chronologie lue
  // ci-dessus), l'en-tête ne redemande plus de le faire ; il renvoie au suivi des demandes, comme le volet Artisan.
  const artisanDejaSollicite = (evenements ?? []).some((e) => e.type === "sollicitation");
  const prochaineAction = aQualifier && decisionRequise
    ? { titre: "Indiquer qui prend en charge", texte: "Choisissez qui paie et expliquez votre décision avant de solliciter un artisan.", cible: "qualification", bouton: "Prendre une décision", ton: "attention" }
    : etatIncident === "qualifie" && artisanDejaSollicite
      ? { titre: "Suivre les demandes de devis", texte: "Un artisan au moins a été sollicité : ses réponses et ses devis arrivent dans la partie Artisan de ce dossier. Vous pouvez aussi clôturer si le problème est réglé.", cible: "intervention", bouton: "Voir les demandes", ton: "info" }
    : etatIncident === "qualifie"
      ? { titre: "Organiser la résolution", texte: "Sollicitez un artisan si nécessaire, ou clôturez le dossier si le problème est réglé.", cible: "intervention", bouton: "Voir les possibilités", ton: "info" }
      : etatIncident === "termine"
        ? { titre: "Vérifier et clôturer", texte: "Consultez le compte rendu de l’intervention avant de clôturer le dossier.", cible: "intervention", bouton: "Voir le compte rendu", ton: "attention" }
        : etatIncident === "clos"
          ? { titre: "Dossier clos", texte: "Retrouvez les décisions et les échanges dans la chronologie.", cible: "chronologie", bouton: "Voir l’historique", ton: "termine" }
          : { titre: "Suivre l’intervention", texte: "Consultez l’avancement et les informations transmises par l’artisan.", cible: "intervention", bouton: "Voir le suivi", ton: "info" };

  const actionPrincipale = {
    titre: etatIncident === "qualifie" && !decisionRequise ? "Voir le suivi du dossier" : prochaineAction.bouton,
    cible: prochaineAction.cible,
    responsable: "Vous",
    priorite: aQualifier && decisionRequise ? 100 : etatIncident === "termine" ? 45 : 0,
  };
  const decisionRepliee = estProprietaire && !(aQualifier && decisionRequise);
  const ConteneurDecision = decisionRepliee ? "details" : "div";
  const consigneDecision = consigneIncident(etatIncident, decisionRequise, Boolean(incident.imputation_contestation), false);
  const ConteneurChronologie = estProprietaire ? "details" : "div";
  const chronologie = (<RubriqueIncident rubrique="historique"><ConteneurChronologie id="chronologie" className={estProprietaire ? "incident-historique" : undefined}>
          {estProprietaire && <summary><History size={16} aria-hidden="true" />Historique et commentaires · {(evenements ?? []).length}</summary>}
          <Card>
            {!estProprietaire && <CardHeader>
              <CardTitle className="text-base"><History size={18} aria-hidden="true" />Chronologie</CardTitle>
            </CardHeader>}
            <CardContent>
              {!erreurEvenements && (evenements ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Aucun événement enregistré dans cet historique.
                </p>
              )}
              <div className="chrono" tabIndex={0} role="region" aria-label="Événements du dossier">
                {((evenements ?? []) as Evenement[]).map((e) => {
                  const detail = detailEvenement(e);
                  return (
                    <div key={e.id}>
                      <p className="libelle-champ">{formaterDateHeure(e.created_at)}{estProprietaire && ` · ${nomActeur(e.acteur_account_id)}`}</p>
                      <p className="text-sm font-medium">
                        {libelleEvenementIncident(e)}
                      </p>
                      {detail && (
                        <p className="text-[length:var(--pas-mention)] text-muted-foreground">{detail}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
          </ConteneurChronologie></RubriqueIncident>);
  const galeriePhotos = photos.length > 0 ? (<div className="flex flex-wrap gap-2">
                  {photos.map((p) => (
                    // La route documents journalise chaque consultation
                    // (RM-A4 : pas de trace, pas d'accès). Le lien ouvre la
                    // photo en grand — la vignette 80px ne se zoome pas au doigt.
                    <a
                      key={p.id}
                      href={`${base}/documents/${p.id}/fichier`}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`${base}/documents/${p.id}/fichier?apercu=image`}
                        alt={p.titre ?? "Photo de l’incident"}
                        className="h-20 w-20 rounded-[var(--rayon-bouton)] border border-border object-cover"
                      />
                    </a>
                  ))}
                </div>) : null;
  const bienConcerne = premier(incident.bien as UnOuPlusieurs<{ id: string; nom: string }>);
  const titreAffiche = titreIncidentProprietaire(incident);
  const descriptionSignalement = incident.description?.trim() ?? "";
  const descriptionSansTitre = descriptionSignalement.startsWith(titreAffiche + "\n")
    ? descriptionSignalement.slice(titreAffiche.length + 1).trim()
    : descriptionSignalement.toLocaleLowerCase("fr-FR") === titreAffiche.toLocaleLowerCase("fr-FR") ? "" : descriptionSignalement;
  const presentationSignalement = estProprietaire && <PresentationSignalementIncident
    compact numero={dossierLisible(incident.numero)} titre={titreAffiche}
    statut={<>{incident.urgence === "urgente" && <span className="puce puce-rouge">Urgent</span>}<span className={`incident-statut ${COULEURS_ETAT_INCIDENT[incident.etat] ?? "puce puce-grise"}`}>{libelleEtatIncidentProprietaire(incident.etat)}</span></>}
    lieu={<div>{lot ? <Link href={`${base}/parc/${lot.bien_id}/lots/${lot.id}`}>{lot.nom}</Link> : <Link href={`${base}/parc?sel=bien:${incident.bien_id}`}>{bienConcerne?.nom ?? "Bien"} · Parties communes</Link>}{(chambre || incident.piece) && <span> · {[...new Set([chambre, incident.piece].filter(Boolean))].join(" · ")}</span>}{incident.anciennete && <small>Depuis : {incident.anciennete}</small>}{/* Audit palier 1, P2-02 : lu sans déplier, avant de proposer un créneau. */}{incident.disponibilites_locataire && <small data-disponibilites-locataire>Disponibilités du locataire : {incident.disponibilites_locataire}</small>}</div>}
    informations={informationsSignalement} description={descriptionSansTitre || null}
    photos={galeriePhotos} nombrePhotos={photos.length} photosIndisponibles={Boolean(erreurLiens)}
    ajoutPhoto={incident.etat !== "clos" ? <FormulairePhotoIncident orgId={orgId} incidentId={incidentId}/> : null}
  />;
  const blocDecision = (<RubriqueIncident rubrique="suivi">
          <ConteneurDecision id="qualification" className={decisionRepliee ? "incident-decision-rangee" : undefined}>
          {decisionRepliee && <summary>Prise en charge{incident.imputation ? ` · ${IMPUTATIONS_INCIDENT[incident.imputation] ?? incident.imputation}` : " enregistrée"}</summary>}
          {aQualifier && decisionRequise ? (
            <Card className="incident-qualification">
              <CardHeader>
                {estProprietaire && <span className="incident-consigne-repere">À faire maintenant</span>}
                <CardTitle className="text-base"><CircleEuro size={19} aria-hidden="true" />{estProprietaire ? consigneDecision?.titre ?? "Décider de la prise en charge" : "Qui prend en charge ?"}</CardTitle>
                {estProprietaire && consigneDecision && <CardDescription>{consigneDecision.texte}</CardDescription>}
                {!estProprietaire && <CardDescription>
                  {etatIncident === "qualifie"
                    ? "Déjà qualifié — requalifier répond à une contestation ou corrige la décision."
                    : "Sélectionnez la prise en charge et précisez la raison de votre choix."}
                </CardDescription>}
              </CardHeader>
              <CardContent className="space-y-4">
                {incident.imputation_contestation && (
                  <div className="border-l-2 border-l-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2.5 text-sm text-[var(--warning-soft-foreground)]">
                    {`Le locataire conteste l’imputation : « ${incident.imputation_contestation} » — requalifiez pour répondre, maintenir l’imputation vaut réponse.`}
                  </div>
                )}
                {incident.imputation && (
                  <div className="space-y-1 text-sm">
                    <p>
                      <span
                        className={COULEURS_IMPUTATION[incident.imputation] ?? "puce puce-grise"}
                      >
                        {IMPUTATIONS_INCIDENT[incident.imputation]}
                      </span>
                    </p>
                    {incident.imputation_justification && (
                      <p className="text-muted-foreground">
                        « {incident.imputation_justification} »
                      </p>
                    )}
                  </div>
                )}
                {/* Sur contestation, la décision en place est rechargée :
                    la maintenir ne doit pas obliger à la ressaisir. À
                    qualifier (déclaré, rouvert), rien n'est coché (RM-7.2.1). */}
                <FormulaireQualification
                  estProprietaire={estProprietaire}
                  informeLocataire={Boolean(incident.declarant_person_id || incident.bail_id)}
                  orgId={orgId}
                  incidentId={incidentId}
                  categorie={incident.categorie}
                  imputation={etatIncident === "qualifie" ? incident.imputation : null}
                  justification={
                    etatIncident === "qualifie" ? incident.imputation_justification : null
                  }
                />
                {/* Une fois l'imputation tranchée, le geste suivant est la
                    clôture — sa carte est au bas de la même colonne et l'agent
                    la cherchait au défilement (relevé du 11/09). Un ancrage,
                    pas une fusion : les deux formulaires restent distincts, la
                    clôture garde son motif et son commentaire (RM-7.6.1) et la
                    base refuse de toute façon les motifs de l'autre état. */}
                {incident.imputation && motifsCloture.length > 0 && (
                  <a href="#cloture" className="lien-discret">
                    Passer à la clôture ↓
                  </a>
                )}
              </CardContent>
            </Card>
          ) : aQualifier ? (
            // Qualifié, sans contestation : la décision est prise. Même titre
            // neutre que la carte des états suivants ; la requalification
            // reste à portée, repliée et préremplie (24/09).
            <Card>
              <CardHeader>
                <CardTitle className="text-base"><CircleEuro size={18} aria-hidden="true" />Prise en charge</CardTitle>
                {!estProprietaire && <CardDescription>La décision enregistrée dans ce dossier.</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-4">
                {incident.imputation && (
                  <div className="space-y-1 text-sm">
                    <p>
                      <span
                        className={COULEURS_IMPUTATION[incident.imputation] ?? "puce puce-grise"}
                      >
                        {IMPUTATIONS_INCIDENT[incident.imputation]}
                      </span>
                    </p>
                    {incident.imputation_justification && (
                      <p className="text-muted-foreground">
                        « {incident.imputation_justification} »
                      </p>
                    )}
                  </div>
                )}
                <details className="border-t border-border pt-3">
                  <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                    {estProprietaire ? "Modifier ma décision" : "Requalifier"}
                  </summary>
                  <div className="pt-3">
                    <FormulaireQualification
                      estProprietaire={estProprietaire}
                      informeLocataire={Boolean(incident.declarant_person_id || incident.bail_id)}
                      orgId={orgId}
                      incidentId={incidentId}
                      categorie={incident.categorie}
                      imputation={incident.imputation}
                      justification={incident.imputation_justification}
                    />
                  </div>
                </details>
                {motifsCloture.length > 0 && (
                  <a href="#cloture" className="lien-discret">
                    Passer à la clôture ↓
                  </a>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base"><CircleEuro size={18} aria-hidden="true" />Prise en charge</CardTitle>
                {!estProprietaire && <CardDescription>La décision enregistrée dans ce dossier.</CardDescription>}
              </CardHeader>
              <CardContent>
                {incident.imputation ? (
                  <div className="space-y-3 text-sm">
                    <p>
                      <span
                        className={COULEURS_IMPUTATION[incident.imputation] ?? "puce puce-grise"}
                      >
                        {IMPUTATIONS_INCIDENT[incident.imputation]}
                      </span>
                    </p>
                    <p className="text-muted-foreground">
                      « {incident.imputation_justification} »
                    </p>
                    {incident.imputation_contestee_le && (
                      <div className="border-l-2 border-l-[var(--warning)] pl-3">
                        <p className="libelle-champ">
                          Contestée le {formaterDate(incident.imputation_contestee_le)}
                        </p>
                        <p className="mt-0.5 text-muted-foreground">
                          « {incident.imputation_contestation} » — la contestation est
                          tracée, elle ne suspend pas la réparation.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Clos sans qualification ({MOTIFS_CLOTURE[incident.cloture_motif ?? ""] ?? "—"}).
                  </p>
                )}
              </CardContent>
            </Card>
          )}
          </ConteneurDecision></RubriqueIncident>
  );
  if(!incident.lot_id && incident.bien_id){
    const bienIncident=premier(incident.bien as UnOuPlusieurs<{id:string;nom:string}>);
    const note=incident.description?.startsWith(incident.titre+"\n")?incident.description.slice(incident.titre.length+1):incident.description===incident.titre?null:incident.description;
    const decisionCommuns = (aQualifier && <details id="qualification" open={decisionRequise} className="incident-decision-communs rounded-lg border border-border p-4"><summary className="min-h-11 cursor-pointer content-center font-semibold">Prise en charge de l’intervention</summary><FormulaireQualification orgId={orgId} incidentId={incidentId} categorie={incident.categorie} estProprietaire={estProprietaire} informeLocataire={false} partiesCommunes imputation="proprietaire" justification={incident.imputation_justification??`Intervention sur les parties communes de ${bienIncident?.nom??"l’immeuble"}.`} /></details>);
    return <CadreIncident key={incidentId} actif={estProprietaire} action={actionPrincipale} etat={etatIncident}><div className="incident-dossier incident-communs min-w-0 space-y-3" data-proprietaire={estProprietaire || undefined}>
      {estProprietaire ? presentationSignalement : (
      <section className="incident-entete" aria-label="Résumé du signalement des parties communes">
        <div className="incident-entete-haut"><div><p className="incident-reference">{dossierLisible(incident.numero)}</p><h2>{incident.titre?.trim() || "Incident du bâtiment"}</h2></div><span className={`incident-statut ${COULEURS_ETAT_INCIDENT[incident.etat]??"puce puce-grise"}`}>{ETATS_INCIDENT[incident.etat]??incident.etat}</span></div>
        <p className="incident-commun-lieu"><Building2 size={16} aria-hidden="true"/>{bienIncident?.nom??"Bien"} · Parties communes</p>
        {note && note.trim().toLocaleLowerCase("fr-FR") !== incident.titre?.trim().toLocaleLowerCase("fr-FR") && <p className="incident-description-resume">{note}</p>}
      </section>
      )}
      <EchecLecture quoi={lecturesManquees}/>
      {correctionUrgence}
      <NavigationIncident/>
      {estProprietaire && <RubriqueIncident rubrique="devis"><p className="text-sm text-muted-foreground">Les devis et factures reçus pour cet incident apparaissent ici. Le dépôt d’une facture ne vaut pas règlement.</p></RubriqueIncident>}
      {estProprietaire && <RubriqueIncident rubrique="echanges"><p className="text-sm text-muted-foreground">Les échanges avec les participants de l’intervention restent rattachés à ce dossier.</p>{declarant && <Link className="inline-flex min-h-11 items-center text-sm underline" href={`${base}/personnes/${declarant.id}#messages`}>Écrire au locataire</Link>}</RubriqueIncident>}
      <RubriqueIncident rubrique="suivi">{(!estProprietaire || decisionRequise) && decisionCommuns}</RubriqueIncident>
      <div id="intervention"><VoletArtisan orgId={orgId} incidentId={incidentId} etat={incident.etat} categorie={incident.categorie} imputation={incident.imputation} lotId={null} estProprietaire={estProprietaire}/></div>
      <RubriqueIncident rubrique="suivi">{estProprietaire && !decisionRequise && decisionCommuns}</RubriqueIncident>
      <RubriqueIncident rubrique="devis"><div id="factures" className="space-y-4"><FacturesIncident orgId={orgId} incidentId={incidentId} imputation={incident.imputation} base={base}
        suiviLocataire={suiviLocataire}/></div></RubriqueIncident>
      <Link href={`${base}/parc?sel=bien:${incident.bien_id}#consommations`} className={estProprietaire ? "incident-lien-depenses" : "btn-or"}>Dépenses et charges du bien →</Link>
      <RubriqueIncident rubrique="suivi">{incident.etat==="clos"?<p id="cloture" className="text-sm">Incident clos{incident.clos_le?` le ${formaterDate(incident.clos_le)}`:""}.</p>:motifsCloture.length>0&&<details id="cloture"><summary className="cursor-pointer py-3 font-medium">Clôturer l’incident</summary><FormulaireCloture orgId={orgId} incidentId={incidentId} motifs={motifsCloture} avertissements={avertissementsDeCloture}/></details>}</RubriqueIncident>
      {chronologie}
    </div></CadreIncident>;
  }
  return (
    <CadreIncident key={incidentId} actif={estProprietaire} action={actionPrincipale} etat={etatIncident}><div className="incident-dossier min-w-0 space-y-4" data-proprietaire={estProprietaire || undefined}>
      {incident.etat === "clos" && <RubriqueIncident rubrique="historique"><BilanContactIncident orgId={orgId} incidentId={incidentId} /></RubriqueIncident>}
      <EchecLecture quoi={lecturesManquees} />
      {estProprietaire ? presentationSignalement : (
      <section className="incident-entete" aria-label="Résumé du signalement">
        <div className="incident-entete-haut">
          <div>
            <p className="incident-reference">{dossierLisible(incident.numero)}{!estProprietaire && <> · <time dateTime={incident.created_at}>{formaterDateHeure(incident.created_at)}</time></>}</p>
            <h2>{estProprietaire ? titreIncidentProprietaire(incident) : titreIncident(incident.categorie)}</h2>
          </div>
          <div className="incident-badges">
            {incident.urgence === "urgente" && <span className="puce puce-rouge">Urgent</span>}
            <span className={`incident-statut ${COULEURS_ETAT_INCIDENT[incident.etat] ?? "puce puce-grise"}`}>{ETATS_INCIDENT[incident.etat] ?? incident.etat}</span>
          </div>
        </div>
        {estProprietaire && incident.description?.trim() && incident.description.trim().toLocaleLowerCase("fr-FR") !== titreIncidentProprietaire(incident).toLocaleLowerCase("fr-FR") && <p className="incident-description-resume">{incident.description}</p>}
        <div className="incident-reperes">
          <div><Building2 size={17} aria-hidden="true" /><div><span>Logement concerné</span>
            {lot ? <Link href={`${base}/parc/${lot.bien_id}/lots/${lot.id}`}>{lot.nom}</Link> : <strong>Lot non disponible</strong>}
            {incident.piece && <small>{incident.piece}</small>}
            {estProprietaire && incident.anciennete && <small>Depuis : {incident.anciennete}</small>}
          </div></div>
          {(!estProprietaire || declarant || declarantIllisible) && <div><UserRound size={17} aria-hidden="true" /><div><span>{incident.canal === "espace_locataire" ? "Déclaré par" : "Contact du logement"}</span>
            {declarant ? <>
              <Link href={`${base}/personnes/${declarant.id}#messages`}>{nomComplet(declarant)}</Link>
              {declarant.telephone && <a href={`tel:${declarant.telephone.replace(/\s/g, "")}`} className="incident-telephone">{formaterTelephone(declarant.telephone)}</a>}
            </> : <strong>{declarantIllisible ? "Déclarant hors de votre portefeuille" : estProprietaire ? "Aucun locataire rattaché au dossier" : "Aucun bail actif sur le lot"}</strong>}
          </div></div>}
        </div>
        {!estProprietaire && (peutModifierSuivi ? (
          <details className="incident-attribution" open={!incident.responsable_account_id}>
            <summary><span>Suivi du dossier : <b>{responsableAffiche}</b></span><span>Modifier</span></summary>
            <div><FormulaireAttribution orgId={orgId} incidentId={incidentId} responsable={incident.responsable_account_id} membres={membres} monCompte={monCompte} estResponsable={estResponsable} /></div>
          </details>
        ) : <p className="incident-suivi-lecture">Suivi du dossier : <b>{responsableAffiche}</b></p>)}
        {!estProprietaire && <ol className="incident-etapes" aria-label="Avancement du dossier">
          {etapesFlux.map((f, n) => <li key={f} data-etat={n < positionFlux ? "fait" : n === positionFlux ? "courant" : "a-venir"} aria-current={n === positionFlux ? "step" : undefined}>
            <span>{n < positionFlux ? <Check size={12} aria-hidden="true" /> : n + 1}</span>{ETAPES_INCIDENT[f] ?? f}
          </li>)}
        </ol>}
      </section>
      )}
      {correctionUrgence}
      <NavigationIncident/>
      {estProprietaire && <RubriqueIncident rubrique="devis"><p className="text-sm text-muted-foreground">Les devis et factures reçus pour cet incident apparaissent ici. Le dépôt d’une facture ne vaut pas règlement.</p></RubriqueIncident>}
      {estProprietaire && <RubriqueIncident rubrique="echanges"><p className="text-sm text-muted-foreground">Les échanges avec les participants de l’intervention restent rattachés à ce dossier.</p>{declarant && <Link className="inline-flex min-h-11 items-center text-sm underline" href={`${base}/personnes/${declarant.id}#messages`}>Écrire au locataire</Link>}</RubriqueIncident>}
      {!estProprietaire && <div className="incident-prochaine-action" data-ton={prochaineAction.ton}>
        <div>{!estProprietaire && <span>Prochaine étape</span>}<strong>{prochaineAction.titre}</strong>{!estProprietaire && <p>{prochaineAction.texte}</p>}</div>
        <a href={`#${prochaineAction.cible}`}>{prochaineAction.bouton}<ArrowRight size={16} aria-hidden="true" /></a>
      </div>}
      <div className="incident-contenu">

        <div className="min-w-0 space-y-4">

          <div className="incident-contexte">
          {!estProprietaire && <Card className="incident-signalement">
            <CardHeader>
              <CardTitle className="text-base"><MessageSquareText size={18} aria-hidden="true" />
                {incident.canal === "espace_locataire"
                  ? "Ce qu’a dit le locataire"
                  : "Le signalement"}
              </CardTitle>
              {categorie && !estProprietaire && <CardDescription>{categorie.libelle} · {CANAUX_INCIDENT[incident.canal] ?? incident.canal}</CardDescription>}
            </CardHeader>
            <CardContent className="space-y-4">
              {incident.description ? (
                <p className="text-sm">« {incident.description} »</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Aucune description ajoutée.
                </p>
              )}
              {!estProprietaire && galeriePhotos}
              {/* 24/09 : pièce, canal et date de déclaration sont déjà dans
                  l'en-tête du dossier, juste au-dessus. Ne reste que ce qu'il
                  ne dit pas — l'ancienneté, quand le locataire l'a donnée. */}
              {incident.anciennete && (
                <div className="ligne-info">
                  <span>Ancienneté</span>
                  <span>{incident.anciennete}</span>
                </div>
              )}
              {/* Audit palier 1, P2-02 : ce que le locataire a dit de ses disponibilités en signalant. */}
              {incident.disponibilites_locataire && (
                <div className="ligne-info" data-disponibilites-locataire>
                  <span>Disponibilités du locataire</span>
                  <span>{incident.disponibilites_locataire}</span>
                </div>
              )}
            </CardContent>
          </Card>}

          {!estProprietaire && chronologie}

          </div>

          {!decisionRepliee && blocDecision}

          {/* Le volet artisan : missionner, comparer les devis, suivre la
              mission, réviser l'imputation après diagnostic. Il vit ENTRE la
              qualification et la clôture parce que c'est sa place dans le
              cycle — on ne peut pas l'ouvrir avant d'avoir tranché qui paie
              (RM-7.2.7), et la clôture attend son compte rendu (RM-7.5.1). */}
          <div id="intervention">
          <VoletArtisan
            orgId={orgId}
            incidentId={incidentId}
            etat={incident.etat}
            categorie={incident.categorie}
            imputation={incident.imputation}
            lotId={incident.lot_id}
            sansLocataire={!incident.bail_id}
            estProprietaire={estProprietaire}
          />

          </div>

          {decisionRepliee && blocDecision}
          <RubriqueIncident rubrique="devis"><div id="factures" className="space-y-4"><FacturesIncident orgId={orgId} incidentId={incidentId} imputation={incident.imputation} base={base}
            suiviLocataire={suiviLocataire} /></div></RubriqueIncident>
          <RubriqueIncident rubrique="suivi">{(!estProprietaire || motifsCloture.length > 0 || incident.etat === "clos") && <details id="cloture" open={!estProprietaire || incident.etat === "termine"} className="rounded-xl border border-border bg-card p-4">
            <summary className="min-h-11 cursor-pointer content-center font-semibold">{incident.etat === "clos" ? "Incident clos · consulter" : "Clôturer l’incident"}</summary>
          <Card className="mt-3 border-0 shadow-none">
            <CardHeader>
              <CardTitle className="text-base">
                {incident.etat === "clos" ? "Incident clos" : "Clôture"}
              </CardTitle>
              {/* 24/09 : « peut se clore sans artisan » n'est dit que si la
                  clôture est ouverte. Pendant une intervention, il contredisait
                  la phrase juste dessous (« la clôture attend le compte
                  rendu ») : le corps de la carte dit alors seul pourquoi. */}
              {(incident.etat === "clos" || motifsCloture.length > 0) && (
                <CardDescription>
                  {incident.etat === "clos"
                    ? `${MOTIFS_CLOTURE[incident.cloture_motif ?? ""] ?? "—"} · le ${formaterDateHeure(incident.clos_le)}`
                    : "Un incident peut se clore sans artisan — un conseil au téléphone suffit parfois."}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent>
              {incident.etat === "clos" ? (
                <div className="space-y-4">
                  {incident.cloture_commentaire && (
                    <p className="text-sm text-muted-foreground">
                      « {incident.cloture_commentaire} »
                    </p>
                  )}
                  <FormulaireReouverture orgId={orgId} incidentId={incidentId} />
                </div>
              ) : motifsCloture.length > 0 ? (
                <FormulaireCloture
                  orgId={orgId}
                  incidentId={incidentId}
                  motifs={motifsCloture}
                  avertissements={avertissementsDeCloture}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  {incident.etat === "en_cours"
                    ? "Une intervention est en cours : la clôture attend le compte rendu de l’artisan."
                    : incident.etat === "affecte"
                      ? // Depuis le 11/09 cet état existe vraiment : la mission
                        // est confiée, l'artisan n'a pas encore répondu.
                        "La mission est confiée : la clôture attend que l’artisan intervienne et rende compte."
                      : incident.etat === "rouvert"
                        ? "Un incident rouvert repasse d’abord par la qualification."
                        : "La clôture viendra après l’intervention."}
                </p>
              )}
            </CardContent>
          </Card></details>}</RubriqueIncident>
          {estProprietaire && chronologie}
        </div>

        <div className="incident-photos space-y-4">
          {!estProprietaire && incident.etat !== "clos" && (
            <details open={!estProprietaire} className="rounded-xl border border-border bg-card p-4"><summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold"><Camera size={18} aria-hidden="true"/>Ajouter des photos au dossier</summary><Card className="mt-3 border-0 shadow-none">
              <CardHeader>
                <CardTitle className="text-base"><Camera size={18} aria-hidden="true" />Ajouter une photo</CardTitle>
                <CardDescription>
                  Constat sur place, avant/après — elles suivent le dossier.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FormulairePhotoIncident orgId={orgId} incidentId={incidentId} />
              </CardContent>
            </Card></details>
          )}
        </div>
      </div>
    </div></CadreIncident>
  );
}
