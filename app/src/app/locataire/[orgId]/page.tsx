import { lireIdentiteContact } from "./identite-contact";
import { interlocuteurDeLIdentite } from "@/lib/identite-contact-locataire";
import { RendezVousLocataireConfirme } from "@/components/rendez-vous-locataire-confirme";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import type { MonReleveConsommation } from "@/lib/consommations";
import { SuiviEcheanciersCharges } from "@/components/suivi-echeanciers-charges";
import { etatAssuranceLocataire } from "@/lib/assurance-locataire";
import { disponibilitesQuittances } from "@/lib/quittance-conforme";
import { deElide } from "@/lib/elision";
import { Banknote, Files, Wrench } from "lucide-react";
import { libelleDocumentLoyer } from "@/lib/documents-loyer";
import Link from "next/link";
import { aujourdhuiParis, estARenouveler, eur, formaterDate } from "@/lib/ged";
import { verifierAccesEspaceLocataire } from "@/lib/espace";
import { buttonVariants } from "@/components/ui/button";
import { ValeurVivante } from "@/components/valeur-vivante";
import { ConsultationDocument } from "./consultation-document";
import { CarteGestionnaire, type Gestionnaire } from "./cartes-laterales";
import { CarteDepotGarantie, type RestitutionLocataire } from "./carte-depot-garantie";
import { aEchoue, LectureImpossible, PanneLecture } from "./panne-lecture";
import type { IncidentLocataire } from "./incidents-locataire";
import { noteSignalementFerme, situationLocataire, type BailLocataire } from "./types";
import { mentionEtage } from "@/lib/etage";
import { COULEURS_STATUT_APPEL_LOYER, soldeDesTermesLocataire, termeLocataireARegler, termeSolidariteAVerifier } from "@/lib/baux";
import { LIBELLE_PAIEMENT_PARTIEL, tagLocataire } from "./pastille-locataire";
import { FIN_ENGAGEMENT_EPOUX_PACS } from "@/lib/locataire-textes";
import { colocationDesBaux, montantCommun, MONTANT_COMMUN_COLOCATION, VotreColocation, type MembreColocation } from "./votre-colocation";
import { nombreAffiche } from "@/lib/nombre-affiche";

// Les cartes indicateurs se cliquent EN ENTIER (24/09), comme les tuiles
// a.kpi de l'agence : seul le lien de 12 px du bas réagissait, le gros
// chiffre et le titre restaient inertes. Le lien principal s'étire sur toute
// la carte (::after) ; les liens secondaires passent au-dessus (z-10).
//
// Design System « Maison » (20/11) : la carte reste une carte — fond blanc,
// filet, ombre de repos. Plus de fond en dégradé ni de bord haut coloré (la
// classe `carte-rubrique` les posait) : le ton de la rubrique vit dans
// l'icône, par `data-ton`. Au survol, la carte se soulève comme toute
// carte-lien (ombre portée, 2 px) ; le `!` est requis, le filet et l'ombre de
// `.loc-carte` étant posés hors couche.
const CARTE_KPI =
  "loc-carte loc-kpi relative transition-[translate,box-shadow,border-color] duration-[var(--duree)] ease-[var(--courbe)] hover:!border-[color-mix(in_srgb,var(--marque)_28%,var(--filet))] hover:!shadow-[var(--ombre-2)] motion-safe:hover:-translate-y-0.5";
const LIEN_ETIRE =
  "lien-discret after:absolute after:inset-0 after:rounded-[var(--rayon-carte)] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring";
// Lot 61 (E139) : ces liens isolés ne faisaient que 19 px de haut à la souris ; le remplissage vertical porte la cible
// au-dessus de 24 px sans déplacer le texte (py sur un élément en ligne n'agrandit pas la ligne).
const LIEN_KPI_SECONDAIRE = "lien-discret relative z-10 py-1.5";

// Pas de titre propre : celui de l'accueil est le titre par défaut du layout,
// « Mon espace — <agence> » (24/09 : l'onglet parlait au nom de Gerimmo dans
// un espace à la marque de l'agence).

// Accueil de l'espace locataire (maquette v10) : l'essentiel du logement en
// un regard — ce qui l'attend, le logement, le prochain loyer, les documents,
// les demandes — et à droite, qui s'occupe de moi.
export default async function PageAccueilLocataire(props: PageProps<"/locataire/[orgId]">) {
  const { orgId } = await props.params;
  const { supabase, personne, adhesionActive } = await verifierAccesEspaceLocataire(orgId);

  const identiteContact = await lireIdentiteContact(orgId);
  // Lot 47 : « votre gestionnaire » seulement dans un espace d'agence ; chez un propriétaire, « votre bailleur ».
  const qui = interlocuteurDeLIdentite(identiteContact);
  const avisCharges = await supabase.rpc("mes_avis_decompte",{p_org:orgId});
  const [
    { data: baux, error: eBaux },
    { data: depart, error: eDepart },
    { data: echeancier, error: eEcheancier },
    { data: pieces, error: ePieces },
    { data: incidentsBruts, error: eIncidents },
    { data: gestionnaires, error: eGestionnaire },
    { data: annonces, error: eAnnonces },
    { data: piecesDemandees, error: eDemandes },
    rendezVous,
    { data: creneaux, error: eCreneaux },
    { data: restitutions, error: eRestitution },
    { data: colocationLignes, error: eColocation },
  ] = await Promise.all([
    supabase.rpc("mon_bail_locataire", { p_org: orgId }),
    supabase.rpc("mon_depart_individuel_locataire", { p_org: orgId }),
    supabase.rpc("mon_echeancier_locataire", { p_org: orgId }),
    supabase.rpc("mes_pieces_locataire", { p_org: orgId }),
    supabase.rpc("mes_incidents_locataire", { p_org: orgId }),
    supabase.rpc("mon_gestionnaire_locataire", { p_org: orgId }),
    supabase.rpc("mes_annonces_locataire", { p_org: orgId }),
    // La lecture que le menu faisait déjà de son côté : elle alimente
    // « Ce qui vous attend » (occasion relevée le 11/09) et remet l'accueil
    // d'accord avec le badge « Mes documents ». (Décision Q21 du 24/11 : l'ancien
    // parcours « télécharger, signer, redéposer » est retiré ; la signature
    // électronique se lit dans « Mes documents ».)
    supabase.rpc("mes_pieces_demandees", { p_org: orgId }),
    // Le rendez-vous à choisir : c'est le SEUL geste que l'intervention demande
    // au locataire, et il n'apparaissait que dans « Mes demandes ». Celui qui
    // n'ouvre pas cet écran ne sait pas qu'on attend sa disponibilité, et le
    // dossier s'arrête là (RM-19.2.3, constat du 11/09).
    adhesionActive ? supabase.rpc("mes_rendez_vous_locataire", { p_org: orgId }) : Promise.resolve({data:[], error:null}),
    supabase.rpc("mes_creneaux_locataire", { p_org: orgId }),
    // Décision D36 : le dépôt de garantie en cours de restitution, ou son décompte
    // établi, se lit dès l'accueil — la page « Mes paiements » le portait seule.
    supabase.rpc("ma_restitution_locataire", { p_org: orgId }),
    // Audit des écrans du 05/12 (L-01) : en bail unique de colocation, avec qui le bail est partagé, et la part de chacun.
    supabase.rpc("ma_colocation_locataire", { p_org: orgId }),
  ]);
  const bail = ((baux ?? []) as BailLocataire[])[0];
  const restitution = ((restitutions ?? []) as RestitutionLocataire[])[0];
  const jourParis = aujourdhuiParis();
  const mesBaux = (baux ?? []) as BailLocataire[];
  const colocation = colocationDesBaux(colocationLignes as MembreColocation[] | null, mesBaux.map(b => b.bail_id), jourParis);
  // Recette 03/10 : la porte vers le signalement ne s'ouvre que sur un bail
  // actif ; en brouillon, la page d'en face refusait et le locataire tournait
  // en rond entre l'accueil et « Signaler un problème ».
  // Audit du 01/12/2026 : la lecture de la situation (départ, bail terminé, bail en préparation) est partagée avec « Mes
  // demandes » et « Signaler un problème » (situationLocataire).
  const { peutSignaler, departIndividuel, historique, enAttente } = situationLocataire({
    adhesionActive, baux: baux as BailLocataire[] | null, erreurBaux: eBaux, depart, erreurDepart: eDepart,
  });
  const lignes = (echeancier ?? []) as {
    bail_id?: string | null;
    periode: string;
    montant_du: number;
    montant_couvert: number;
    statut: string;
    quittance_id: string | null;
  }[];
  const retards = lignes.filter(termeLocataireARegler);
  const totalRetard = soldeDesTermesLocataire(lignes);
  const totalAVerifier = soldeDesTermesLocataire(lignes, termeSolidariteAVerifier);
  // Même règle que « Mes paiements » : tant qu'une période de solidarité reste à vérifier, rien n'est dit « à jour ».
  const solidariteIncertaine = lignes.some(termeSolidariteAVerifier);
  const prochaine = retards[0] ?? lignes.find(l => l.statut === "attendu");
  // Le reste à régler d'une échéance du bail de colocation est celui de tout le logement : la phrase le dit, sans quoi
  // chacun croit le devoir seul (L-01). Jamais pour une échéance d'un autre bail.
  const pourLaColocation = montantCommun(colocation, prochaine ? [prochaine] : []) ? " pour toute la colocation," : "";
  const mesPieces = (pieces ?? []) as {
    type: string;
    depose_le: string;
    expire_le: string | null;
    verifie_le: string | null;
  }[];
  const attestations = mesPieces
    .filter((p) => p.type === "attestation_assurance")
    .sort((a, b) => b.depose_le.localeCompare(a.depose_le));
  const derniere = attestations[0];
  const etatAssurance = etatAssuranceLocataire(derniere);
  const attestationValide = etatAssurance.nonExpiree;
  const assuranceDateInconnue = Boolean(derniere && !etatAssurance.dateConnue);
  // Même vocabulaire que la page Documents : déposée mais pas encore validée
  // par le gestionnaire = « en cours de vérification », pas « à jour »
  const assuranceEnVerification = attestationValide && !derniere?.verifie_le;
  // « En cours de vérification » et « un renouvellement est déjà déposé » ne
  // sont pas la même chose, et c'est la seconde seule qui doit faire taire le
  // rappel de J-30. `assuranceEnVerification` est vraie pour TOUTE dernière
  // attestation non validée — y compris celle déposée il y a onze mois que
  // personne n'a jamais vérifiée (rien ne force la vérification : le dépôt ne
  // pose qu'une alerte côté agence). À J-30, ce dossier-là affichait un
  // message rassurant et ne réclamait rien, pendant que /documents disait
  // « expire dans 20 j » et que le badge du menu s'allumait (relevé du 11/09).
  // Le bon test existait cinq écrans plus loin, dans documents/page.tsx : une
  // attestation VALIDÉE et non expirée, ET une autre qui attend le
  // gestionnaire. On le reprend plutôt que d'en écrire un cinquième.
  const renouvellementDepose =
    attestations.some((p) => etatAssuranceLocataire(p).validee) &&
    attestations.some((p) => !p.verifie_le);
  // Même règle que le badge du menu (audit 06/09) : sans bail actif, aucune
  // assurance n'est réclamée — sinon l'accueil s'alarmait quand le menu, lui,
  // ne comptait rien.
  const assuranceAJour = !bail || attestationValide;
  // RM-0b.5.1 et le tableau des seuils de [[Dossier locataire]] : le rappel de
  // renouvellement est dû AU LOCATAIRE à J-30. Relevé du 11/09 : l'accueil
  // lisait estExpiree (strict « < aujourd'hui ») et affichait « ✓ Assurance à
  // jour » la veille de l'expiration pendant que /documents disait déjà
  // « expire dans 1 j ». estARenouveler est le seuil déjà en service côté
  // agence et en base (documents_a_renouveler) — on le réutilise, on n'en
  // écrit pas un quatrième. RM-0b.6.4 : cela alerte, cela ne verrouille rien.
  // « Aucune alerte si le bail se termine avant l'échéance »
  // ([[Dossier locataire]], sous le tableau des seuils). Un locataire en
  // préavis dont le bail s'achève dans vingt jours n'a pas à renouveler une
  // assurance pour cinq jours de couverture.
  const bailFiniAvantEcheance = Boolean(
    bail?.date_fin && derniere?.expire_le && bail.date_fin <= derniere.expire_le
  );
  const assuranceARenouveler =
    Boolean(bail) &&
    attestationValide &&
    !bailFiniAvantEcheance &&
    estARenouveler(derniere?.expire_le);
  const disponibilites = await disponibilitesQuittances(supabase, lignes.map(l => l.quittance_id));
  const quittances = lignes.filter((l) => l.quittance_id && disponibilites[l.quittance_id] === "disponible");
  const quittancesDispo = quittances.length;
  // mon_echeancier_locataire trie par période croissante : la dernière ligne
  // quittancée est la quittance la plus récente.
  const derniereQuittance = quittances[quittances.length - 1];
  const nbDocuments = mesPieces.length + quittancesDispo;
  // Le compteur ne disait pas ce qu'il comptait (relevé 11/09) : /documents
  // porte déjà la quittance, le bail et les attestations, et l'accueil les
  // cachait derrière un nombre. On ne nomme que ce qui est réellement là.
  // Audit visuel du 15/12/2026 (L3) : la phrase devient « 1 document disponible : votre bail » ; chaque mot suit son
  // nombre (« votre quittance », « vos quittances »), et « dont » remplace les deux-points quand une pièce d'un autre
  // type est comptée sans être nommée.
  const nommer = (n: number, un: string, plusieurs: string) => (n === 0 ? null : n > 1 ? plusieurs : un);
  const contenuDocuments = [
    nommer(quittances.filter((l) => l.statut === "paye").length, "votre quittance", "vos quittances"),
    nommer(quittances.filter((l) => l.statut !== "paye").length, "votre reçu de paiement", "vos reçus de paiement"),
    mesPieces.some((p) => p.type === "bail") ? "votre bail" : null,
    nommer(mesPieces.filter((p) => p.type === "attestation_assurance").length, "votre attestation", "vos attestations"),
  ].filter((m): m is string => Boolean(m));
  const documentsTousNommes = mesPieces.every((p) => p.type === "bail" || p.type === "attestation_assurance");
  const enumererFr = (mots: string[]) =>
    mots.length > 1 ? `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}` : mots[0];
  const incidentsEnCours = ((incidentsBruts ?? []) as IncidentLocataire[]).filter(
    (i) => i.etat !== "clos"
  );
  // Incidents mis à la charge du locataire dont la fenêtre de contestation lui
  // est encore ouverte. Conditions COPIÉES du bouton « Contester » de la liste
  // (incidents-locataire.tsx:99-103) : réservé au TITULAIRE (le déclarant, ou le
  // locataire du bail rattaché par le gérant, FL-01) — les colocataires
  // sont informés mais les fonctions en base n'acceptent que lui — tant que le
  // dossier n'est pas clos et que la contestation n'a pas déjà été déposée.
  // Revue du 11/09 : annoncer « Voir / contester » à un colocataire l'enverrait
  // sur une carte sans bouton. RM-7.2.5 : la contestation est tracée, jamais
  // bloquante.
  const aContester = incidentsEnCours.filter(
    (i) =>
      i.est_declarant &&
      (i.imputation === "locataire" || i.imputation === "degradation_fautive") &&
      !i.imputation_contestee_le
  );
  const gestionnaire = ((gestionnaires ?? []) as Gestionnaire[])[0];
  const nbPiecesDemandees = ((piecesDemandees ?? []) as unknown[]).length;
  const creneauxAChoisir = (creneaux ?? []) as { intervention_id: string; categorie: string }[];
  const interventionsAPlanifier = new Set(creneauxAChoisir.map((c) => c.intervention_id)).size;

  const moisLong = (d: string) =>
    new Date(d).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  const maintenant = new Date();
  const aujourdhui = maintenant.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
  const enRetard = prochaine && (prochaine.statut === "impaye" || prochaine.statut === "partiel");
  // Décision D36 : la carte « Votre dépôt de garantie » prend la place de « Rien à
  // régler » — jamais celle d'un loyer à suivre, ni d'un échéancier illisible.
  const afficherCarteDepot = !eEcheancier && !(bail && prochaine);
  const resteADevoir = prochaine
    ? Number(prochaine.montant_du) - Number(prochaine.montant_couvert)
    : 0;

  const prochainsRendezVous = rendezVous.error ? [] : rendezVous.data ?? [];
  const aUnRendezVousConfirme = prochainsRendezVous.some(
    (rdv: { statut_mission: string; rdv_debut: string | null; rdv_fin: string | null }) =>
      rdv.statut_mission === "planifiee" && rdv.rdv_debut && rdv.rdv_fin && Date.parse(rdv.rdv_fin) > maintenant.getTime()
  );
  const rendezVousConfirme = <RendezVousLocataireConfirme orgId={orgId} lignes={prochainsRendezVous} />;
  // « Ce qui vous attend » : tout ce que le menu comptait déjà en badges, dit
  // en clair et avec le geste à côté. Le loyer en retard y prend sa place —
  // il avait sa propre carte plus bas, qui répétait la même chose.
  const aFaire: { cle: string; titre: string; detail: string; href: string; action: string }[] = [];
  const lectureReleves = await lireToutesLesPages<MonReleveConsommation>((debut, fin) => supabase.rpc("mes_releves_consommation", { p_org: orgId }, { count: "exact" }).order("demande_id").range(debut, fin), r => r.demande_id);
  const relevesAttendus = (lectureReleves.lignes ?? []).filter((d: { peut_repondre: boolean }) => d.peut_repondre).length;
  if (lectureReleves.echec || relevesAttendus > 0) aFaire.push({ cle: "releves", titre: lectureReleves.echec ? "Vérifier mes demandes de relevés" : `${relevesAttendus} relevé${relevesAttendus > 1 ? "s" : ""} à transmettre`, detail: lectureReleves.echec ? "Le suivi n’a pas pu être chargé." : `Recopiez l’index de votre compteur ; votre ${qui} le recevra ici.`, href: `/locataire/${orgId}/releves`, action: "Voir mes relevés" });
  if (eCreneaux) {
    // La lecture des rendez-vous a échoué. Ne rien dire ferait croire au
    // locataire qu'on n'attend rien de lui — et le dossier s'arrêterait là,
    // sans que personne ne sache pourquoi. On ne prétend pas non plus qu'un
    // rendez-vous attend : on dit qu'on n'a pas pu vérifier.
    aFaire.push({
      cle: "creneau-illisible",
      titre: "Un rendez-vous attend peut-être votre choix",
      detail:
        "Nous n’avons pas pu le vérifier à l’instant. Ouvrez « Mes demandes » : s’il y a des dates à choisir, elles s’y trouvent.",
      href: `/locataire/${orgId}/demandes`,
      action: "Vérifier",
    });
  } else if (interventionsAPlanifier > 0) {
    aFaire.push({
      cle: "creneau",
      titre:
        interventionsAPlanifier > 1
          ? `${interventionsAPlanifier} rendez-vous attendent votre choix`
          : "Un rendez-vous attend votre choix",
      detail:
        "L’artisan a proposé des dates. Tant que vous n’en choisissez pas une, l’intervention n’est pas programmée.",
      href: `/locataire/${orgId}/demandes`,
      action: "Choisir",
    });
  }
  // Audit du 10/12 (ECR-06) : avec plusieurs échéances à régler, la tâche donne le total, comme la tuile voisine.
  // Elle ne citait que le reste du plus ancien mois, plus petit que le montant réellement dû.
  if (bail && enRetard && prochaine && retards.length > 1) {
    const pourToute = montantCommun(colocation, retards) ? " pour toute la colocation," : "";
    aFaire.push({
      cle: "loyer",
      titre: `${retards.length} échéances de loyer à régler`,
      detail: `${eur(totalRetard)} à régler au total${pourToute} par virement à votre ${qui}, en commençant par ${moisLong(prochaine.periode)}.`,
      href: `/locataire/${orgId}/loyers`,
      action: "Mes paiements",
    });
  } else if (bail && enRetard && prochaine) {
    aFaire.push({
      cle: "loyer",
      titre: `Loyer ${deElide(moisLong(prochaine.periode))} à régler`,
      detail:
        prochaine.statut === "partiel"
          ? `Il reste ${eur(resteADevoir)} à régler${pourLaColocation} par virement à votre ${qui}.`
          : `${eur(resteADevoir)} à régler${pourLaColocation} par virement à votre ${qui}.`,
      href: `/locataire/${orgId}/loyers`,
      action: "Mes paiements",
    });
  }
  if (adhesionActive && !assuranceAJour) {
    aFaire.push({
      cle: "assurance",
      titre: assuranceDateInconnue
        ? "La date de votre assurance est à vérifier"
        : derniere
        ? "Votre attestation d’assurance a expiré"
        : "Votre attestation d’assurance manque",
      detail: assuranceDateInconnue
        ? `Votre attestation est déposée, mais sa date d’expiration n’est pas renseignée. Vérifiez-la avec votre ${qui}.`
        : "L’assurance habitation est obligatoire pendant toute la durée du bail — une photo lisible suffit.",
      href: assuranceDateInconnue ? `/locataire/${orgId}/contact` : `/locataire/${orgId}/documents#assurance`,
      action: assuranceDateInconnue ? "Contacter" : "Déposer",
    });
  } else if (assuranceARenouveler && !renouvellementDepose && derniere) {
    // Seul un renouvellement RÉELLEMENT déposé fait taire le rappel : réclamer
    // une pièce qu'on a déjà entre les mains contredirait la pastille.
    aFaire.push({
      cle: "assurance",
      titre: `Votre attestation d’assurance expire le ${formaterDate(derniere.expire_le)}`,
      detail:
        "L’assurance habitation est obligatoire pendant toute la durée du bail — déposez la nouvelle attestation dès que votre assureur vous l’envoie, une photo lisible suffit.",
      href: `/locataire/${orgId}/documents#assurance`,
      action: "Renouveler",
    });
  }
  if (aContester.length > 0) {
    // Une ligne, même pour plusieurs dossiers : « Ce qui vous attend » est une
    // liste de gestes, pas un journal.
    const seul = aContester.length === 1 ? aContester[0] : undefined;
    aFaire.push({
      cle: "imputation",
      titre: seul
        ? `Votre signalement ${seul.numero} est à votre charge`
        : `${aContester.length} signalements sont mis à votre charge`,
      detail:
        seul?.imputation_justification ||
        `Votre ${qui} a tranché qui paie la réparation. Vous pouvez contester : c’est tracé et cela ne bloque rien.`,
      href: `/locataire/${orgId}/demandes`,
      action: "Voir / contester",
    });
  }
  if (nbPiecesDemandees > 0) {
    aFaire.push({
      cle: "pieces",
      titre:
        nbPiecesDemandees > 1
          ? `${nbPiecesDemandees} pièces vous sont demandées`
          : "Une pièce vous est demandée",
      detail: `Votre ${qui} les attend pour compléter votre dossier.`,
      href: `/locataire/${orgId}/documents`,
      action: "Déposer",
    });
  }

  const priorite = peutSignaler
    ? aFaire.find((t) => t.cle === "creneau") ?? aFaire.find((t) => t.cle === "loyer") ??
      (!aUnRendezVousConfirme && prochaine && resteADevoir > 0 ? {
        cle: "echeance",
        titre: `Prochain loyer ${deElide(moisLong(prochaine.periode))}`,
        detail: `${eur(resteADevoir)} à régler${pourLaColocation} par virement à votre ${qui}.`,
        href: `/locataire/${orgId}/loyers`,
        action: "Mes paiements",
      } : null)
    : null;
  const autresActions = aFaire.filter((t) => t !== priorite);
  const documents = <Link href={`/locataire/${orgId}/documents`} className={buttonVariants({ variant: "outline", size: "sm" })}>Mes documents</Link>;
  const contact = <Link href={`/locataire/${orgId}/contact`} className={buttonVariants({ variant: "outline", size: "sm" })}>Écrire à mon {qui}</Link>;
  const decomptes = avisCharges.error ? <p role="alert" className="err !mb-0">Les avis de charges sont momentanément indisponibles.</p> :
    (avisCharges.data ?? []).map((avis: { document_id: string; annee: number; avis_le: string }) =>
      <section className="loc-carte" key={avis.document_id}>
        <h2>Décompte de charges {avis.annee}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Mis à disposition le {formaterDate(avis.avis_le.slice(0, 10))}</p>
        <ConsultationDocument titre={`Décompte de charges ${avis.annee}`} cible={{ fichier: `/locataire/${orgId}/documents/${avis.document_id}/fichier`, mime: "application/pdf" }} className="lien-discret">Voir le PDF</ConsultationDocument>
      </section>);

  if (historique) {
    const { data: soldeHistorique, error: eSoldeHistorique } = await supabase.rpc("mon_reste_du_historique_locataire", { p_org: orgId });
    return (
      <div className="texte-lisible flex flex-col gap-4">
        <section className="loc-carte">
          {departIndividuel ? <h1>Vous avez quitté ce logement</h1> : <h1>Votre bail est terminé</h1>}
          <p className="mt-2 text-sm text-muted-foreground">Vos quittances et documents restent consultables.</p>
          {eSoldeHistorique ? <LectureImpossible quoi="vos paiements" /> : Number(soldeHistorique) > 0 && (
            <p className="mt-2 text-sm"><strong>Loyers et charges restant dus (montant indicatif)</strong> · {eur(Number(soldeHistorique))}</p>
          )}
          {!eEcheancier && totalAVerifier > 0 && <p className="mt-2 text-sm">{eur(totalAVerifier)} à vérifier pour les périodes à cheval sur la fin de solidarité.</p>}
          {departIndividuel && <p className="mt-2 text-sm text-muted-foreground">{FIN_ENGAGEMENT_EPOUX_PACS}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {documents}
            <Link href={`/locataire/${orgId}/loyers`} className={buttonVariants({ variant: "outline", size: "sm" })}>Mes paiements</Link>
            <Link href={`/locataire/${orgId}/logement#etats-des-lieux`} className={buttonVariants({ variant: "outline", size: "sm" })}>Mes états des lieux</Link>
          </div>
        </section>
        {decomptes}
        {eRestitution ? (
          <section className="loc-carte"><LectureImpossible quoi="votre dépôt de garantie" /></section>
        ) : restitution ? (
          <CarteDepotGarantie orgId={orgId} restitution={restitution} classeCarte={CARTE_KPI} classeLien={LIEN_ETIRE} />
        ) : !eSoldeHistorique && !eEcheancier && !prochaine && totalAVerifier === 0 && (
          <p className="text-sm text-muted-foreground">Rien à régler pour l’instant.</p>
        )}
      </div>
    );
  }

  if (enAttente) return (
    <section className="texte-lisible loc-carte">
      <h1>Votre bail n’est pas encore actif</h1>
      <p className="mt-2 text-sm text-muted-foreground">Aucun bail actif n’est encore visible dans votre espace. Votre {qui} doit vérifier votre dossier et activer le bail quand il est prêt.</p>
      <p className="mt-2 text-sm">Responsable de la prochaine étape : votre {qui}.{nbPiecesDemandees > 0 && " Des pièces vous sont aussi demandées dans Mes documents."}</p>
      <div className="mt-3 flex flex-wrap gap-2">{documents}{contact}</div>
    </section>
  );

  return (
    // `flex` + `gap` et non `space-y-4` : entre deux `.loc-carte` voisines, la règle commune pose 28 px, entre une
    // carte et une grille 16 px. L'accueil garde un seul pas, 16 px, entre tous ses blocs.
    <div className="texte-lisible flex flex-col gap-4">
      {/* Le titre de l'écran d'abord (20/11) : le rendez-vous confirmé, les
          décomptes de charges et les rappels passaient AVANT le h1, et leurs
          h2 et h3 précédaient le titre de la page. La carte est une carte du
          système — fond blanc, filet, ombre de repos — sans dégradé ; le h1
          prend la taille commune des titres d'écran (`--titre-1`). */}
      <div className="entete-page">
        <div>
          <p>{aujourdhui}</p>
          <h1>
            Bonjour{personne?.prenom ? ` ${personne.prenom}` : ""},
          </h1>
          {bail?.lot_nom && <p>{bail.lot_nom}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {documents}{contact}
          {peutSignaler && <Link href={`/locataire/${orgId}/incident`} className={buttonVariants({ size: "sm" })}>Signaler un problème</Link>}
        </div>
      </div>
      {/* Deux colonnes sur un poste (maquette du 30/12/2026) : ce qui attend le locataire, puis son logement et son contact. */}
      <div className="loc-accueil">
      <div className="loc-accueil-principal">
      {priorite && (
        <section className="loc-carte" aria-labelledby="priorite-locataire">
          <h2 id="priorite-locataire" className="titre-carte text-base font-medium">À faire en priorité</h2>
          <p className="mt-2 text-base font-medium">{priorite.titre}</p>
          <p className="mt-1 text-base text-muted-foreground">{priorite.detail}</p>
          <Link href={priorite.href} className={`mt-3 ${buttonVariants({ size: "sm" })}`}>{priorite.action}</Link>
        </section>
      )}
      {!priorite && rendezVousConfirme}
      {decomptes}
      <SuiviEcheanciersCharges org={orgId} proprietaire={false} base={`/locataire/${orgId}`} rappelsSeulement niveauTitre={2} />

      {aEchoue(
        eBaux,
        eDepart,
        eEcheancier,
        ePieces,
        eIncidents,
        eGestionnaire,
        eAnnonces,
        eDemandes
      ) && <PanneLecture quoi="l’essentiel de votre logement" interlocuteur={qui} />}

      {priorite && rendezVousConfirme}

      {autresActions.length > 0 && (
        <div className="loc-carte">
          <div className="entete-carte !mb-1">
            <h2 className="titre-carte text-base font-medium">Ce qui vous attend</h2>
            {/* « 3 points » se lisait comme un score (24/09) */}
            <span className="loc-tag ambre">{autresActions.length} à faire</span>
          </div>
          {/* Le rang ENTIER est le lien (24/09) : seul le petit bouton de
              droite réagissait, le titre et l'explication — 70 % de la
              largeur — restaient inertes. Survol .rang, comme côté agence ;
              le geste devient une pastille non cliquable (pas de lien dans
              le lien). -mx-4 : le rang déborde dans la marge de la carte
              pour que son texte reste aligné sur le titre. */}
          <ul className="divide-y divide-border">
            {autresActions.map((t) => (
              <li key={t.cle}>
                <Link href={t.href} className="rang group -mx-4 text-sm">
                  <span className="min-w-0 flex-1">
                    <b className="block font-medium">{t.titre}</b>
                    {/* 13 px et non <small> (≈ 11 px) : c'est la phrase qui dit
                        la conséquence, pas une note de bas de page (24/09). */}
                    <span className="block text-[length:var(--pas-mention)] text-muted-foreground">{t.detail}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--filet)] bg-[var(--carte)] px-2.5 py-1 text-xs font-semibold text-[var(--marque-sombre)] transition-colors group-hover:border-[var(--marque)]">
                    {t.action}
                    <span aria-hidden>›</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {enRetard && (
            <p className="mt-3 text-sm text-muted-foreground">
              Une difficulté de paiement ? Écrivez à votre {qui} : une
              solution se trouve toujours plus tôt que tard.
            </p>
          )}
        </div>
      )}

      {/* Annonces de l'agence pour l'immeuble (backend v10) */}
      {((annonces ?? []) as { id: string; texte: string }[]).map((a) => (
        <div key={a.id} className="loc-carte">
          <p className="text-sm">
            <b className="font-semibold">Dans votre immeuble</b> — {a.texte}
          </p>
        </div>
      ))}

      <div className="loc-grille loc-accueil-grille">
        {/* Téléphone (24/09) : une carte par ligne. À deux colonnes de 177 px,
            « Mes demandes » restait seule à demi-largeur et les liens se
            cassaient en trois lignes, flèche orpheline comprise. Le ! garde la
            main sur toute règle .grille-kpi posée hors couche. */}
        <div className="grille-kpi max-sm:!grid-cols-1">
          {/* Décision D36 : tant qu'une restitution existe (en cours ou décompte établi) et
              qu'il n'y a pas de loyer à suivre, la carte dit où en est le dépôt de garantie
              — « Rien à régler » aurait menti à un locataire dont le décompte établit une
              créance. Un loyer encore à suivre garde sa carte. */}
          {afficherCarteDepot && restitution ? (
            <CarteDepotGarantie
              orgId={orgId}
              restitution={restitution}
              classeCarte={CARTE_KPI}
              classeLien={LIEN_ETIRE}
            />
          ) : (
          <div className={CARTE_KPI} data-ton="bleu">
            <p className="titre-rubrique text-sm font-semibold"><Banknote size={20} aria-hidden="true" />{enRetard ? "Loyer restant à régler" : "Prochain loyer"}</p>
            {eEcheancier ? (
              <div className="mt-2">
                <LectureImpossible quoi="votre échéancier" />
              </div>
            ) : bail && prochaine ? (
              <>
                <p className="v montant"><ValeurVivante valeur={enRetard ? totalRetard : resteADevoir}>{eur(enRetard ? totalRetard : resteADevoir)}</ValeurVivante></p>
                {/* Audit visuel du 15/12/2026 (L2) : le verbe de « Mes paiements » (« Total à régler »), et pour un mois payé
                    en partie le libellé et la couleur de sa pastille là-bas (ambre ; le rouge reste à l'impayé). */}
                <p className="text-xs text-muted-foreground">{enRetard && retards.length > 1 ? `${retards.length} échéances à régler` : moisLong(prochaine.periode)}</p>
                {montantCommun(colocation, enRetard ? retards : [prochaine]) && <p className="text-xs text-muted-foreground">{MONTANT_COMMUN_COLOCATION}</p>}
                {(enRetard || !solidariteIncertaine) && (
                  <span className={`${enRetard ? tagLocataire(COULEURS_STATUT_APPEL_LOYER[prochaine.statut]) : "loc-tag vert"} mt-2.5`}>
                    {prochaine.statut === "impaye"
                      ? "En retard — régularisez vite"
                      : prochaine.statut === "partiel"
                        ? LIBELLE_PAIEMENT_PARTIEL
                        : "✓ À jour"}
                  </span>
                )}
              </>
            ) : eRestitution ? (
              // Sans cette lecture, « Rien à régler » pourrait cacher un décompte établi
              <div className="mt-2">
                <LectureImpossible quoi="votre dépôt de garantie" />
              </div>
            ) : totalAVerifier === 0 && (
              <p className="mt-2 text-sm text-muted-foreground">
                Rien à régler pour l’instant.
              </p>
            )}
            {!eEcheancier && totalAVerifier > 0 && <p className="mt-2 text-sm">{eur(totalAVerifier)} à vérifier pour les périodes à cheval sur la fin de solidarité.</p>}
            <Link href={`/locataire/${orgId}/loyers`} className={`${LIEN_ETIRE} mt-3 block`}>
              Voir mes paiements{"\u00a0"}→
            </Link>
          </div>
          )}
          <div className={CARTE_KPI} data-ton="violet">
            <p className="titre-rubrique text-sm font-semibold"><Files size={20} aria-hidden="true" />Mes documents</p>
            {ePieces || eEcheancier || eDemandes ? (
              <div className="mt-2">
                <LectureImpossible quoi="vos documents" />
              </div>
            ) : (
              <>
                <p className="v"><ValeurVivante valeur={nbDocuments}>{nbDocuments}</ValeurVivante></p>
                {/* Audit visuel du 15/12/2026 (L3) : « 1 » puis « votre bail » ne disait pas ce qui était compté. Le
                    nombre se lit avec le mot de la page Documents : « 1 document disponible : votre bail ». */}
                <p className="text-xs text-muted-foreground">
                  {nbDocuments === 0
                    ? "Aucun document pour l’instant"
                    : `document${nbDocuments > 1 ? "s" : ""} disponible${nbDocuments > 1 ? "s" : ""}${
                        contenuDocuments.length === 0 ? "" : `${documentsTousNommes ? " :" : ", dont"} ${enumererFr(contenuDocuments)}`}`}
                </p>
                <span
                  className={`loc-tag mt-2.5 ${
                    nbPiecesDemandees > 0
                      ? "ambre"
                      : !bail
                      ? "bleu"
                      : renouvellementDepose || assuranceEnVerification || assuranceARenouveler || !attestationValide
                        ? "ambre"
                        : "vert"
                  }`}
                >
                  {nbPiecesDemandees > 0
                    ? `${nbPiecesDemandees} pièce${nbPiecesDemandees > 1 ? "s" : ""} à déposer`
                    : assuranceDateInconnue
                    ? "Assurance : date à vérifier"
                    : !bail
                    ? assuranceEnVerification ? "Assurance en cours de vérification" : attestationValide ? "✓ Assurance à jour" : "Documents à votre disposition"
                    : renouvellementDepose
                      ? "Renouvellement déposé — en cours de vérification"
                      : assuranceARenouveler && derniere
                        ? `Assurance à renouveler avant le ${formaterDate(derniere.expire_le)}`
                        : assuranceEnVerification
                          ? "Assurance en cours de vérification"
                          : attestationValide
                            ? "✓ Assurance à jour"
                            : "Assurance à déposer"}
                </span>
              </>
            )}
            {/* L'accueil comptait les quittances sans jamais en ouvrir une
                (relevé 11/09) : quittance_id est déjà dans l'échéancier lu
                ligne 30, aucune requête de plus. Le lien se pose ici et non
                sur « Prochain loyer », qui affiche le mois IMPAYÉ : deux mois
                différents sous un seul montant se lisent de travers. Même
                page authentifiée qu'ailleurs — le périmètre est porté par la
                RPC quittance_detail (RM-3.12.2), pas par l'emplacement du
                lien. Pas de nouvel onglet : sur un téléphone, le retour par
                le sélecteur d'onglets coûte plus cher que le bouton Retour. */}
            {derniereQuittance?.quittance_id && (
              <Link
                href={`/quittance/${derniereQuittance.quittance_id}`}
                className={`${LIEN_KPI_SECONDAIRE} mt-3 block`}
              >
                Dernier document — {libelleDocumentLoyer(derniereQuittance.statut)} {deElide(moisLong(derniereQuittance.periode))}{"\u00a0"}→
              </Link>
            )}
            <Link href={`/locataire/${orgId}/documents`} className={`${LIEN_ETIRE} mt-3 block`}>
              Voir mes documents{"\u00a0"}→
            </Link>
          </div>
          <div className={CARTE_KPI} data-ton="or">
            <p className="titre-rubrique text-sm font-semibold"><Wrench size={20} aria-hidden="true" />Mes demandes</p>
            {eIncidents ? (
              <div className="mt-2">
                <LectureImpossible quoi="vos demandes" />
              </div>
            ) : incidentsEnCours.length === 0 ? (
              <>
                <p className="mt-1.5 font-heading text-xl text-[var(--encre)]">
                  Aucune demande en cours
                </p>
              </>
            ) : (
              <>
                <p className="v"><ValeurVivante valeur={incidentsEnCours.length}>{incidentsEnCours.length}</ValeurVivante></p>
                <p className="text-xs text-muted-foreground">
                  demande{incidentsEnCours.length > 1 ? "s" : ""} en cours de traitement
                </p>
                {/* La pastille disait « Suivie(s) par votre gestionnaire »
                    même quand l'imputation venait d'être mise à la charge du
                    locataire et que sa fenêtre de contestation était ouverte
                    (relevé 11/09) : à ce moment-là, c'est lui qui a la main.
                    RM-19.2.3 : le statut se lit depuis l'accueil. L'ambre est
                    la couleur des gestes attendus : sans décision à prendre,
                    la pastille est bleue et tient sur une ligne (24/09). */}
                <span className={`loc-tag mt-2.5 ${aContester.length > 0 ? "ambre" : "bleu"}`}>
                  {aContester.length > 1
                    ? "Des décisions vous attendent"
                    : aContester.length === 1
                      ? "Une décision vous attend"
                      : "Suivi en cours"}
                </span>
              </>
            )}
            {/* Les DEUX portes, au lieu d'une qui bascule : le ternaire
                d'origine retirait « Signaler un problème » dès qu'un dossier
                était ouvert — c'est-à-dire au moment où un second incident
                est le plus probable, et où plus aucun écran ne menait au
                formulaire (relevé 11/09). Bail terminé, /incident n'est qu'un
                cul-de-sac : on ne propose alors que l'historique. La carte
                entière mène au suivi (24/09) : le lien vers la liste est
                donc toujours là, même sans demande en cours. */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              {peutSignaler && (
                <Link href={`/locataire/${orgId}/incident`} className={LIEN_KPI_SECONDAIRE}>
                  Signaler un problème{"\u00a0"}→
                </Link>
              )}
              {adhesionActive && !peutSignaler && (
                <span className="text-xs text-muted-foreground">{noteSignalementFerme(qui)}</span>
              )}
              <Link
                href={`/locataire/${orgId}/demandes`}
                className={LIEN_ETIRE}
              >
                {incidentsEnCours.length > 0
                  ? `Suivre mes demandes (${incidentsEnCours.length})`
                  : "Voir mes demandes"}
                {"\u00a0"}→
              </Link>
            </div>
          </div>
        </div>

      </div>
      </div>
        <div className="loc-accueil-cote">
      {bail && (
        <div className="loc-carte">
          {/* 24/09 : plus de vignette à initiale (une lettre qui ne disait rien)
              ni de slogan Gerimmo sous la marque de l'agence. Le titre est
              l'ADRESSE, que le locataire connaît ; le nom du lot, saisi par
              l'agence, passe en appui avec les caractéristiques. */}
          <div className="min-w-0">
            <p className="font-heading text-xl text-[var(--encre)]">{bail.adresse || bail.lot_nom}</p>
            <p className="mt-0.5 text-[length:var(--pas-mention)] text-muted-foreground">
              {[
                bail.adresse ? bail.lot_nom : null,
                bail.surface_m2 != null ? `${nombreAffiche(Number(bail.surface_m2))}\u00a0m²` : null,
                bail.pieces != null ? `${bail.pieces} pièce${bail.pieces > 1 ? "s" : ""}` : null,
                mentionEtage(bail.etage, bail.lot_nom),
                bail.meuble ? "meublé" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {/* Le bail signé avait deux portes (/logement et /documents) et
                l'accueil n'en nommait aucune (relevé 11/09). La route
                /bail/fichier refait elle-même le contrôle d'accès — parcours
                1.14, locataire principal ou colocataire, bail actif ou en
                préavis : le lecteur ne déplace aucun droit. document_signe est
                déjà porté par mon_bail_locataire, aucune lecture de plus.
                En fenêtre, comme depuis « Mes documents » (27/10, ED-04) : le
                même bail s'ouvrait ici dans un nouvel onglet.
                pointer-coarse:min-h-11 : les liens stylés en bouton sm (28 px)
                échappent au filet tactile du socle. */}
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Link
                href={`/locataire/${orgId}/logement`}
                className={`pointer-coarse:min-h-11 ${buttonVariants({ variant: "outline", size: "sm" })}`}
              >
                Voir les détails →
              </Link>
              {bail.document_signe && (
                <ConsultationDocument
                  titre="Mon bail signé"
                  cible={{ fichier: `/locataire/${orgId}/bail/fichier`, mime: null }}
                  className={`pointer-coarse:min-h-11 ${buttonVariants({ variant: "outline", size: "sm" })}`}
                >
                  Consulter mon bail signé
                </ConsultationDocument>
              )}
            </div>
          </div>
        </div>
      )}

          <VotreColocation colocation={colocation} erreur={Boolean(eColocation) && mesBaux.some(b => b.type === "colocation")} aujourdHui={jourParis} qui={qui} />
          <CarteGestionnaire orgId={orgId} gestionnaire={gestionnaire} identite={identiteContact} />
        </div>
      </div>
    </div>
  );
}
