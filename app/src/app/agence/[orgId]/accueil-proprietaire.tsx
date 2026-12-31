import { titreAlerteLisible } from "@/lib/reperes-intervention";
import { chargerTachesConsommations } from "@/lib/taches-consommations";
import { SuiviEcheanciersCharges } from "@/components/suivi-echeanciers-charges";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Coins, KeyRound, Settings2, TrendingUp, TriangleAlert } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { eur, aujourdhuiParis, moisEnFrancais } from "@/lib/ged";
import { dateDeReference, echeanceDeTache } from "@/lib/echeances";
import { baseEspace } from "@/lib/racine-espace";
import type { ActionDuJour } from "@/lib/actions-du-jour";
import { chargerVerificationsProprietaire } from "@/lib/lecture-verifications-proprietaire";
import { chargerPilotageProprietaire } from "@/lib/pilotage-proprietaire";
import { ParcoursDemarrage } from "@/components/parcours-demarrage";
import { RappelsLoyers } from "@/components/rappels-loyers";
import { ActionsAccueilProprietaire } from "@/components/actions-accueil-proprietaire";
import { ventilerLoyersMensuels } from "@/lib/loyers-parc-mois";
import { lireEcheancesMensuelles, lireSelectionLoyers, lireSuiviMensuelLoyers } from "@/lib/suivi-mensuel-loyers";
import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { avecDetenteur, tacheDansPerimetre, type PerimetreDetenteur } from "@/lib/perimetre-detenteur";
import { AccueilBienvenue } from "@/components/accueil-bienvenue";
import { pointReception } from "@/lib/paliers-reception-loyer";
import { InformationEnvoisProprietaire } from "@/components/information-envois-proprietaire";
import { lireEnvoisProposes } from "@/lib/envois-suspendus";
import { piloteLimite } from "@/lib/perimetre-pilote";
import { CarteTachesProprietaire } from "@/components/carte-taches-proprietaire";
import { poidsDesActions, trierParUrgence, urgenceTache, type TacheAccueil } from "@/lib/taches-accueil-proprietaire";
import { autresTaches, compterTachesProprietaire, lirePreparationLocations, listerTachesAccueil } from "@/lib/compte-taches-proprietaire";
import { ActionsRapidesIncident } from "@/components/actions-rapides-incident";
import { chargerIncidentsVerifications } from "@/lib/incidents-verifications";
import { LiensTableauDeBord } from "@/components/liens-tableau-de-bord";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { CarteEcheances, CarteImmeubles, CarteIncidents, CarteLotsLibres, CarteMessages, CarteReste, NetDuMois } from "@/components/tableau-bord/cartes";
import { LoyersARecevoir } from "@/components/tableau-bord/loyers-du-mois";
import { eurCourt } from "@/lib/montant-court";
import { lireBiensAccueil } from "@/lib/tableau-bord-proprietaire";
import tableau from "@/components/tableau-bord/tableau-bord.module.css";
import styles from "./accueil-proprietaire.module.css";

const TOUT_LE_PATRIMOINE: PerimetreDetenteur = { detenteurs: [], choisi: null, illisible: false };

export async function AccueilProprietaire({ supabase, orgId, prenom = null, userId, lectureSeule = false, perimetre = TOUT_LE_PATRIMOINE }: {
  supabase: SupabaseClient; orgId: string;
  organisation: { name: string; status: string; essai_fin: string | null };
  userId: string; lectureSeule?: boolean; prenom?: string | null;
  /** Le détenteur choisi (nom propre, SCI) : tout l'écran ne montre que ce qui lui revient. */
  perimetre?: PerimetreDetenteur;
}) {
  const { choisi } = perimetre;
  const base = baseEspace(orgId, true);
  const aujourdHui = aujourdhuiParis();
  const mois = aujourdHui.slice(0, 7);
  const [pilotage, lectureVerifications, lectureConsommations, lectureLoyersDuMois] = await Promise.all([
    chargerPilotageProprietaire(supabase, orgId, aujourdHui, choisi),
    chargerVerificationsProprietaire(supabase, orgId, { userId, portefeuille: null, avecPaliers: true, perimetre: choisi }),
    chargerTachesConsommations(supabase, orgId, base, aujourdHui),
    // Un détenteur choisi : la même attribution des loyers que l'écran Finances, à la date de chaque échéance.
    choisi ? lireSuiviMensuelLoyers(supabase, orgId, lireSelectionLoyers({ entite: choisi.id }, aujourdHui)) : lireEcheancesMensuelles(supabase, orgId, mois),
  ]);
  const suivi = lectureLoyersDuMois && !Array.isArray(lectureLoyersDuMois) ? lectureLoyersDuMois : null;
  const echeances = suivi ? (suivi.totaux ? suivi.lignes : null) : lectureLoyersDuMois as LigneQuittancement[] | null;
  /** Lots détenus à plusieurs, ou cédés dans le mois : leur loyer ne revient pas à un seul, il n'est pas compté. */
  const loyersPartages = suivi?.incertaines.length ?? 0;
  const { erreurs, lectureLoyers, verifications } = lectureVerifications;
  const { actions, rappels } = verifications;
  const lectureIncidents = await chargerIncidentsVerifications(supabase, orgId, actions, aujourdHui);
  const suiviIncomplet = rappels.dus.some(l => l.point?.etape === "inconnu");
  const incertain = suiviIncomplet || lectureConsommations.indisponible || Object.values(erreurs).some(Boolean) || Boolean(lectureLoyers.error);
  const cible = (a: ActionDuJour) => a.source === "alerte" ? a.href ?? `${base}/alertes?traiter=${a.alerte.id}` : a.href;
  const geste = (a: ActionDuJour) => a.source === "bail" ? "Ouvrir le bail"
    : a.source === "rapport" ? "Valider"
    : a.href?.startsWith(`${base}/incidents?`) ? "Ouvrir l’incident" : "Traiter";
  const { patrimoine, reglages, diagnostics } = pilotage;
  const envoisOuverts = await lireEnvoisProposes(supabase);
  const loyersMois = echeances ? ventilerLoyersMensuels(echeances) : null;
  const moisSansLoyer = loyersMois?.attendu === 0;
  const arrieresConnus = rappels.dus.some(ligne => ligne.periode.slice(0, 7) < mois && ligne.date_echeance.slice(0, 10) < aujourdHui);
  const encaissementsDuMois = pilotage.encaisse;
  const afficherEncaissements = encaissementsDuMois !== null && loyersPartages === 0 && (!moisSansLoyer || encaissementsDuMois > 0);
  const hrefLoyers = avecDetenteur(`${base}/loyers`, choisi, "entite");
  const hrefDetailLoyers = `${avecDetenteur(`${base}/loyers?detail=1`, choisi, "entite")}#detail-total-loyers`;
  const pourcentage = loyersMois && loyersMois.attendu > 0 ? Math.min(100, Math.round((1 - loyersMois.resteDu / loyersMois.attendu) * 100)) : null;
  const nomsLots = new Map(patrimoine?.lots.map(lot => [lot.id, lot.nom]) ?? []);
  const contexteAction = (action: ActionDuJour) => action.source === "alerte" && typeof action.alerte.details?.lot_id === "string"
    ? nomsLots.get(action.alerte.details.lot_id) : null;
  const critiques = actions.filter(a => a.criticite === "critique");
  const incidentsAvecActions = new Set<string>();
  const listeDemandes = (liste: ActionDuJour[], titre: string, id: string) => liste.length > 0 && <section className={styles.demandes} aria-labelledby={id}>
    <h2 id={id} className="sr-only">{titre}</h2>
    <ul className={`${styles.liste} ${styles.listeDemandes}`}>{liste.map(a => {
      const incidentId = a.source === "alerte" ? a.alerte.details?.incident_id : null;
      const incident = typeof incidentId === "string" && !incidentsAvecActions.has(incidentId) ? lectureIncidents.incidents.get(incidentId) : null;
      if (incident) {
        incidentsAvecActions.add(incident.id);
        return <li key={a.cle} className={styles.demandeIncident}>
          <div className={styles.titreIncident}><div><h3>{titreAlerteLisible(a.titre)}</h3>{contexteAction(a) && <p>{contexteAction(a)}</p>}{a.detail && a.detail.trim() !== incident.description?.trim() && <p>{a.detail}</p>}</div>{a.criticite === "critique" && <strong className={styles.urgent}>Prioritaire</strong>}</div>
          <ActionsRapidesIncident orgId={orgId} href={`${base}/incidents?sel=${incident.id}`} incident={incident} lectureSeule={lectureSeule} />
        </li>;
      }
      return <li key={a.cle}><Link className={styles.rang} href={cible(a)}><span><b>{titreAlerteLisible(a.titre)}</b>{contexteAction(a) && <small className={styles.contexte}>{contexteAction(a)}</small>}{a.detail && <small>{a.detail}</small>}{a.echeance && <small>{echeanceDeTache(a.echeance.slice(0, 10), dateDeReference(aujourdHui))?.texte}</small>}</span><span className={styles.geste}>{a.criticite === "critique" && <strong className={styles.urgent}>Prioritaire</strong>}{geste(a)}<ArrowRight size={14} aria-hidden="true" /></span></Link></li>;
    })}</ul>
  </section>;
  const nomMois = moisEnFrancais(mois);
  // P-20 (audit des écrans du 05/12) : la même liste et le même chiffre que « À faire » (lib/compte-taches-proprietaire.ts).
  const preparation = await lirePreparationLocations(supabase, patrimoine?.lotsSansBail ?? []);
  const taches = listerTachesAccueil({ base, actions, pilotage, consommations: lectureConsommations.taches.filter(t => tacheDansPerimetre(t, choisi)), preparation });
  const compte = compterTachesProprietaire(verifications, autresTaches(taches, actions));
  const poids = poidsDesActions(actions);
  const points = rappels.dus.map(ligne => ligne.point === undefined ? pointReception(ligne, aujourdHui) : ligne.point);
  const loyersAConfirmer = rappels.dus.reduce((n, ligne, i) => n + (points[i]?.aConfirmer ? ligne.dette_bail.echeances : 0), 0);
  // Phase 3, lot 44 (reste du lot 39) : une nouvelle mensualité due d'un bail sous plan d'apurement reste à confirmer, mais
  // aucune relance ne suivra pendant le plan. « avant toute relance » ne se dit que si aucun bail compté n'est sous plan.
  const confirmationSousPlan = rappels.dus.some((ligne, i) => points[i]?.aConfirmer && ligne.plan_apurement_en_cours);
  const totalPrioritaire = critiques.length + loyersAConfirmer;
  const compteNeuf = !choisi && patrimoine !== null && patrimoine.biens === 0 && pilotage.encaisse === 0
    && loyersMois !== null && loyersMois.attendu === 0 && !incertain;
  // Une seule liste visible et un seul compteur, sans changer les calculs ni
  // les commandes existantes de traitement des loyers et incidents.
  const tachesPrioritaires: TacheAccueil[] = critiques.map(a => ({
    cle: a.cle, type: "prioritaire", titre: a.titre, detail: a.detail,
    contexte: contexteAction(a) ?? null, lieu: contexteAction(a) ?? null,
    logementId: a.source === "bail" ? a.logementId : a.source === "alerte" && typeof a.alerte.details?.lot_id === "string" ? a.alerte.details.lot_id : undefined,
    echeance: a.echeance ?? null, href: cible(a), geste: geste(a), nature: "demande", poids: poids.get(a.cle) ?? 1,
  }));
  // La ligne des loyers vaut chaque échéance due, comme « À faire » : celles déjà signalées non reçues, en relance ou
  // sous plan d'apurement y restent comptées, et la ligne le dit au lieu de disparaître (P-20).
  const echeancesDues = rappels.totalEcheancesDues;
  const avantRelance = confirmationSousPlan ? "" : " avant toute relance";
  if (echeancesDues > 0) tachesPrioritaires.push({
    cle: "loyers-a-confirmer", type: "loyers", titre: loyersAConfirmer > 0 ? "Confirmer les loyers reçus" : "Suivre les loyers impayés",
    detail: loyersAConfirmer >= echeancesDues ? `${loyersAConfirmer} échéance${loyersAConfirmer > 1 ? "s" : ""} à vérifier${avantRelance}`
      : loyersAConfirmer > 0 ? `${echeancesDues} échéances dues, dont ${loyersAConfirmer} à vérifier${avantRelance}`
      : `${echeancesDues} échéance${echeancesDues > 1 ? "s" : ""} due${echeancesDues > 1 ? "s" : ""}, suivi en cours`,
    contexte: null, lieu: null, echeance: null, href: hrefLoyers, geste: loyersAConfirmer > 0 ? "Vérifier les loyers" : "Voir les loyers", nature: "demande",
    poids: echeancesDues,
  });
  const tachesAccueil = [...tachesPrioritaires, ...trierParUrgence(taches, aujourdHui)];
  const clesAlertes = new Set([
    ...actions.map(action => action.cle),
    ...tachesPrioritaires.map(tache => tache.cle),
    ...taches.filter(tache => urgenceTache(tache, aujourdHui) !== "suite").map(tache => tache.cle),
  ]);
  // Le bien de chaque bail, pour situer un loyer : « Appartement 2 » existe dans plusieurs immeubles.
  const nomsBiens = !compteNeuf && rappels.dus.length > 0 ? new Map((await lireBiensAccueil(supabase, orgId) ?? []).map(b => [b.id, b.nom])) : new Map<string, string>();
  const bienDuLot = new Map(patrimoine?.lots.map(l => [l.id, nomsBiens.get(l.bien_id)]) ?? []);
  const biensDesBaux = Object.fromEntries((echeances ?? []).flatMap(l => { const bien = bienDuLot.get(l.lot_id); return bien ? [[l.bail_id, bien] as const] : []; }));
  const automatisations = [
    // Audit palier 1 (P1-08) : « suspendu » tant que le superviseur n'a pas ouvert l'envoi ; ensuite, l'accord de l'espace.
    { nom: "Avis d’échéance", suspendu: !envoisOuverts.avis_echeance, active: reglages?.appels_envoi_auto },
    { nom: "Envoi des quittances", active: reglages?.quittances_envoi_auto },
    { nom: "Relances d’impayés", suspendu: !envoisOuverts.relance_loyer, active: reglages?.relances_envoi_auto },
  ];

  // Les cartes du tableau de bord (maquette validée le 30/12/2026). Chaque lecture lente attend dans son propre cadre : le
  // titre, les chiffres et les tâches s'affichent sans elle.
  const contexte = { supabase, orgId, base, aujourdHui, choisi };
  const attente = <div className={tableau.attente} aria-hidden="true" />;
  const occupation = patrimoine && patrimoine.lots.length > 0 ? Math.round((patrimoine.lotsOccupes / patrimoine.lots.length) * 100) : null;
  const phrase = patrimoine === null ? null : `${choisi ? `${choisi.nom} : ` : ""}${patrimoine.biens} bien${patrimoine.biens > 1 ? "s" : ""}, ${patrimoine.lots.length} lot${patrimoine.lots.length > 1 ? "s" : ""}.`;
  const termesDuMois = (echeances ?? []).filter(l => l.statut !== "non_du" && l.statut !== "au_decompte" && Number(l.montant_du) > 0);
  const termesRecus = termesDuMois.filter(l => Number(l.montant_couvert) >= Number(l.montant_du)).length;
  const LIMITE_LOYERS = 5;

  return <main className={`${styles.page} texte-lisible`}>
    <div className={`entete-page ${styles.bandeau}`}>
      <AccueilBienvenue jourParis={aujourdHui} prenom={prenom} phrase={phrase}>
        <FiltreDetenteur perimetre={perimetre} lien={id => avecDetenteur(base, id ? { id } : null)} />
      </AccueilBienvenue>
      {!compteNeuf && <section className={tableau.chiffres} aria-label="Votre patrimoine en bref">
        <Link className={tableau.chiffre} href={loyersMois?.attendu ? hrefDetailLoyers : hrefLoyers}><Coins aria-hidden="true" /><span>
          {loyersMois === null ? <><b>Indisponible</b><small>Montants indisponibles</small></>
            : moisSansLoyer ? <><b>Aucun loyer</b><small>Aucun loyer attendu en {nomMois}.</small></>
            : <><b>{eurCourt(loyersMois.recu)}</b><small>encaissés sur {eurCourt(loyersMois.attendu)}</small></>}
        </span></Link>
        {loyersMois !== null && !moisSansLoyer && <Link className={tableau.chiffre} href={hrefDetailLoyers}><TriangleAlert aria-hidden="true" /><span>
          <b>{eurCourt(loyersMois.aEncaisser)}</b><small>à encaisser{termesDuMois.length > termesRecus && `, ${termesDuMois.length - termesRecus} loyer${termesDuMois.length - termesRecus > 1 ? "s" : ""}`}</small>
        </span></Link>}
        <Link className={tableau.chiffre} href={`${base}/comptabilite`}><TrendingUp aria-hidden="true" /><span>
          <Suspense fallback={<><b>…</b><small>en poche ce mois</small></>}><NetDuMois {...{ supabase, orgId, aujourdHui, choisi }} /></Suspense>
        </span></Link>
        <Link className={tableau.chiffre} href={avecDetenteur(`${base}/parc`, choisi)}><KeyRound aria-hidden="true" /><span>
          {patrimoine === null ? <><b>Indisponible</b><small>Patrimoine indisponible, locations indisponibles</small></>
            : occupation === null ? <><b>0 lot</b><small>Aucun lot enregistré</small></>
            : <><b>{occupation} %</b><small>d’occupation, {patrimoine.lotsOccupes} lot{patrimoine.lotsOccupes > 1 ? "s" : ""} sur {patrimoine.lots.length}</small></>}
        </span></Link>
      </section>}
    </div>

    {compteNeuf && <div className={styles.demarrage}>
      <ParcoursDemarrage supabase={supabase} orgId={orgId} estProprietaire premierBien={compteNeuf} automatiqueProposeAilleurs />
    </div>}

    {!compteNeuf && <ActionsAccueilProprietaire base={base} lots={patrimoine?.lots ?? null} lectureSeule={lectureSeule}/>}

    <div className={compteNeuf ? undefined : tableau.duo}>
      {(!compteNeuf || compte.total > 0) && <CarteTachesProprietaire titre="À faire maintenant" introduction={<p className={tableau.sous}>La plus urgente en premier, {choisi ? `pour ${choisi.nom}` : "tous logements réunis"}</p>} limite={5} compteur={false} surAccueil
        taches={tachesAccueil} base={base} indisponible={incertain || patrimoine === null || diagnostics === null} clesAlertes={clesAlertes} detenteur={choisi}
        prioritesPresentes={false} chambresSansBail={patrimoine?.chambresSansBail ?? 0} />}
      {!compteNeuf && <section className={tableau.carte} aria-labelledby="loyers-mois-titre">
        <header className={tableau.entete}><h2 id="loyers-mois-titre"><Coins size={24} aria-hidden="true" />Loyers du mois</h2></header>
        {loyersMois === null ? <p className={tableau.vide}>Montants indisponibles</p> : moisSansLoyer ? <>
          <p className={tableau.vide}>Aucun loyer attendu en {nomMois}.</p>
          {arrieresConnus && <p className={tableau.sous}>Des loyers de mois précédents restent à traiter.</p>}
        </> : <>
          <p className={tableau.bilan}><span><b>{termesRecus}</b> reçu{termesRecus > 1 ? "s" : ""} sur {termesDuMois.length}</span><span>reste {eurCourt(loyersMois.aEncaisser)}</span></p>
          {pourcentage !== null && <span className={tableau.jauge} role="progressbar" aria-label={`Part des échéances couvertes en ${nomMois}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcentage}><i style={{ width: `${pourcentage}%` }} /></span>}
          {loyersMois.reprisAuDecompte > 0 && <p className={tableau.sous}>{eurCourt(loyersMois.reprisAuDecompte)} repris au décompte de départ</p>}
        </>}
        {loyersPartages > 0 && <p className={tableau.note}>{loyersPartages === 1 ? "Un loyer n’est pas compté" : `${loyersPartages} loyers ne sont pas comptés`} : le lot a plusieurs propriétaires, ou a changé de propriétaire ce mois-ci. <Link href={hrefLoyers}>Voir les finances</Link></p>}
        {rappels.dus.length > 0 && <LoyersARecevoir lignes={rappels.dus.slice(0, LIMITE_LOYERS)} biens={biensDesBaux} lectureSeule={lectureSeule}
          suite={rappels.dus.length > LIMITE_LOYERS && <Link href={hrefLoyers} className={tableau.lienPied}>Voir les {rappels.dus.length - LIMITE_LOYERS} autres</Link>} />}
        {encaissementsDuMois === null ? <p className={tableau.note}>Encaissements du mois indisponibles</p>
          : afficherEncaissements && <div className={`${tableau.note} flex items-center gap-x-1`}>
            <span className="min-w-0 flex-1">{eur(encaissementsDuMois)} reçus en {nomMois}, toutes échéances confondues.</span>
            <InfoContextuelle libelle="Comprendre les encaissements du mois">
              Ce total comprend les règlements dont la date de paiement est dans le mois, même s’ils concernent une autre échéance.
            </InfoContextuelle>
          </div>}
        <Link href={loyersMois?.attendu ? hrefDetailLoyers : hrefLoyers} className={tableau.lienPied}>{loyersMois?.attendu ? "D’où vient ce total ?" : "Voir les finances"}</Link>
      </section>}
    </div>
    {(loyersMois === null || patrimoine === null) && <p className="err" role="alert">Certains chiffres n’ont pas pu être vérifiés. Rechargez la page.</p>}

    {/* Audit du 10/12 (ESP-04, P-34) : ouvert d'office. Entre le premier bien et le premier bail, c'est le moment où
        le bailleur a le plus besoin du guide ; le volet n'existe que tant qu'aucun bail n'est en cours. */}
    {!compteNeuf && !choisi && patrimoine?.contrats === 0 && <details className={styles.suiviPrioritaire} open>
      <summary>Les étapes de ma première location</summary>
      <ParcoursDemarrage supabase={supabase} orgId={orgId} estProprietaire automatiqueProposeAilleurs />
    </details>}

    <SuiviEcheanciersCharges org={orgId} proprietaire base={base} bauxIds={choisi ? [...choisi.baux] : undefined} rappelsSeulement niveauTitre={2} />

    {!compteNeuf && patrimoine && <>
      <div className={tableau.duo}>
        <Suspense fallback={attente}><CarteReste {...{ supabase, orgId, aujourdHui, choisi }} aEncaisser={loyersMois?.aEncaisser ?? 0} /></Suspense>
        <Suspense fallback={attente}><CarteIncidents {...{ supabase, orgId, base, choisi }} lots={patrimoine.lots} /></Suspense>
      </div>
      <div className={tableau.duo}>
        <Suspense fallback={attente}><CarteImmeubles {...{ supabase, orgId, base, choisi }} lots={patrimoine.lots} occupes={patrimoine.idsLotsOccupes ?? []} echeances={echeances} mois={nomMois.split(" ")[0]} /></Suspense>
        <div className={tableau.pile}>
          <Suspense fallback={attente}><CarteLotsLibres {...{ supabase, orgId, base, choisi }} libres={patrimoine.lotsSansBail} /></Suspense>
          <Suspense fallback={attente}><CarteMessages {...{ supabase, orgId, base, choisi }} /></Suspense>
        </div>
      </div>
      <Suspense fallback={attente}><CarteEcheances {...contexte} /></Suspense>
    </>}

    {(!compteNeuf || totalPrioritaire > 0 || incertain || lectureIncidents.indisponible) && <details className={styles.suiviPrioritaire}>
      <summary>Réception des loyers et demandes prioritaires</summary>
      <div id="suivi-prioritaire">
        {totalPrioritaire === 0 && !incertain && <p className={styles.note}>Aucun loyer à confirmer ni demande prioritaire pour le moment.</p>}
        {Object.values(erreurs).some(Boolean) && <p className="err" role="alert">Certaines demandes sont indisponibles. La liste peut être incomplète.</p>}
        {suiviIncomplet && <p className={styles.note}>Le palier de certains loyers n’a pas pu être vérifié. <Link href={`${base}/loyers`}>Voir les finances</Link></p>}
        {lectureIncidents.indisponible && <p className={styles.note}>Certaines actions rapides sont indisponibles. Vous pouvez ouvrir la fiche de l’incident.</p>}
        {listeDemandes(critiques, "Prioritaires", "priorites-titre")}
        <RappelsLoyers supabase={supabase} orgId={orgId} lectureSeule={lectureSeule} rappelsLus={rappels} />
        {/* Audit du 10/12 (ESP-09) : le lien suit toute demande, même quand des loyers attendent une confirmation.
            Le propriétaire n'a pas d'entrée « Alertes » au menu : c'est son seul accès à la liste complète. */}
        {actions.length > 0 && <Link className={styles.toutesDemandes} href={avecDetenteur(`${base}/alertes`, choisi)}>Voir toutes les demandes<ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
    </details>}

    {piloteLimite() && <InformationEnvoisProprietaire base={base} compte={userId} avisProposes={envoisOuverts.avis_echeance} relancesProposees={envoisOuverts.relance_loyer} />}
    {/* Décision du 24/11/2026 (Q18) : Statistiques et Journal s'ouvrent d'ici, le menu reste court. */}
    <LiensTableauDeBord base={base} />
    <details className={styles.reglagesDiscrets}>
      <summary><Settings2 size={17} aria-hidden="true"/>Mes automatismes et outils</summary>
      <div className={styles.outilsSecondaires}>
        <section aria-label="Envois automatiques">
          {reglages ? <dl className={styles.automatismes}>{automatisations.map(a => <div key={a.nom}><dt>{a.nom}</dt><dd data-actif={a.active === true}>{a.suspendu ? "Envoi suspendu" : a.active ? "Activé" : "Manuel"}</dd></div>)}</dl> : <p className="err" role="alert">Réglages d’envoi indisponibles.</p>}
          <Link className={styles.lienPied} href={`${base}/profil#envois`}>Régler les envois<ArrowRight size={15} aria-hidden="true"/></Link>
        </section>
        <nav className={styles.outils} aria-label="Outils du propriétaire">
          <Link href={`${base}/comptabilite/fiscal`}>Préparer ma déclaration<ArrowRight size={16} aria-hidden="true"/></Link>
          <Link href={`${base}/parc/import`}>Importer mon parc<ArrowRight size={16} aria-hidden="true"/></Link>
        </nav>
      </div>
    </details>
  </main>;
}
