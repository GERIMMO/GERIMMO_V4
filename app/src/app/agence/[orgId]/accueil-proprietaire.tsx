import { deElide } from "@/lib/elision";
import { chargerTachesConsommations } from "@/lib/taches-consommations";
import { SuiviEcheanciersCharges } from "@/components/suivi-echeanciers-charges";
import Link from "next/link";
import { ArrowRight, Banknote, Building2, FileText, Settings2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { eur, formaterDate, aujourdhuiParis } from "@/lib/ged";
import { baseEspace } from "@/lib/racine-espace";
import type { ActionDuJour } from "@/lib/actions-du-jour";
import { chargerVerificationsProprietaire } from "@/lib/lecture-verifications-proprietaire";
import { chargerPilotageProprietaire } from "@/lib/pilotage-proprietaire";
import { ParcoursDemarrage } from "@/components/parcours-demarrage";
import { RappelsLoyers } from "@/components/rappels-loyers";
import { ActionsAccueilProprietaire } from "@/components/actions-accueil-proprietaire";
import { ConseilsAccueilProprietaire } from "@/components/conseils-accueil-proprietaire";
import { MontantsDuLoyer } from "@/components/montants-loyer";
import { ventilerLoyersMensuels } from "@/lib/loyers-parc-mois";
import { lireEcheancesMensuelles } from "@/lib/suivi-mensuel-loyers";
import { AccueilBienvenue } from "@/components/accueil-bienvenue";
import { pointReception } from "@/lib/paliers-reception-loyer";
import { InformationEnvoisProprietaire } from "@/components/information-envois-proprietaire";
import { lireEnvoisProposes } from "@/lib/envois-suspendus";
import { piloteLimite } from "@/lib/perimetre-pilote";
import { CarteTachesProprietaire } from "@/components/carte-taches-proprietaire";
import { construireTachesAccueil, type TacheAccueil } from "@/lib/taches-accueil-proprietaire";
import { ActionsRapidesIncident } from "@/components/actions-rapides-incident";
import { chargerIncidentsVerifications } from "@/lib/incidents-verifications";
import { ValeurVivante } from "@/components/valeur-vivante";
import { LiensTableauDeBord } from "@/components/liens-tableau-de-bord";
import { InfoContextuelle } from "@/components/info-contextuelle";
import styles from "./accueil-proprietaire.module.css";

export async function AccueilProprietaire({ supabase, orgId, prenom = null, userId, lectureSeule = false }: {
  supabase: SupabaseClient; orgId: string;
  organisation: { name: string; status: string; essai_fin: string | null };
  userId: string; lectureSeule?: boolean; prenom?: string | null;
}) {
  const base = baseEspace(orgId, true);
  const aujourdHui = aujourdhuiParis();
  const mois = aujourdHui.slice(0, 7);
  const [pilotage, lectureVerifications, lectureConsommations, echeances] = await Promise.all([
    chargerPilotageProprietaire(supabase, orgId, aujourdHui),
    chargerVerificationsProprietaire(supabase, orgId, { userId, portefeuille: null, avecPaliers: true }),
    chargerTachesConsommations(supabase, orgId, base, aujourdHui),
    lireEcheancesMensuelles(supabase, orgId, mois),
  ]);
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
  const afficherEncaissements = encaissementsDuMois !== null && (!moisSansLoyer || encaissementsDuMois > 0);
  const hrefDetailLoyers = `${base}/loyers?detail=1#detail-total-loyers`;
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
          <div className={styles.titreIncident}><div><h3>{a.titre}</h3>{contexteAction(a) && <p>{contexteAction(a)}</p>}{a.detail && a.detail.trim() !== incident.description?.trim() && <p>{a.detail}</p>}</div>{a.criticite === "critique" && <strong className={styles.urgent}>Prioritaire</strong>}</div>
          <ActionsRapidesIncident orgId={orgId} href={`${base}/incidents?sel=${incident.id}`} incident={incident} lectureSeule={lectureSeule} />
        </li>;
      }
      return <li key={a.cle}><Link className={styles.rang} href={cible(a)}><span><b>{a.titre}</b>{contexteAction(a) && <small className={styles.contexte}>{contexteAction(a)}</small>}{a.detail && <small>{a.detail}</small>}{a.echeance && <small>Échéance : {formaterDate(a.echeance)}</small>}</span><span className={styles.geste}>{a.criticite === "critique" && <strong className={styles.urgent}>Prioritaire</strong>}{geste(a)}<ArrowRight size={14} aria-hidden="true" /></span></Link></li>;
    })}</ul>
  </section>;
  const date = new Date(`${aujourdHui}T12:00:00Z`);
  const nomMois = date.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });
  const candidats = patrimoine?.lotsSansBail.slice(0, 3) ?? [];
  const preparation = await Promise.all(candidats.map(async lot => {
    try {
      const { data, error } = await supabase.rpc("lot_blocages_location", { p_lot: lot.id });
      return { lot, blocages: error || !Array.isArray(data) ? null : data as string[] };
    } catch { return { lot, blocages: null }; }
  }));
  const taches = construireTachesAccueil({ base, actions, lots: patrimoine?.lots ?? [], lotsSansBail: patrimoine?.lotsSansBail ?? [], lotsEnPreparation: patrimoine?.lotsEnPreparation ?? [], preparation, diagnostics: diagnostics ?? [] });
  if (pilotage.coordonneesACompleter) taches.unshift({
    cle: "coordonnees-courriers", type: "coordonnees", titre: "Compléter les coordonnées pour vos courriers",
    detail: null, contexte: null, lieu: null, echeance: null, href: `${base}/profil`, geste: "Compléter le profil", nature: "demande",
  });
  taches.push(...lectureConsommations.taches);
  const points = rappels.dus.map(ligne => ligne.point === undefined ? pointReception(ligne, aujourdHui) : ligne.point);
  const loyersAConfirmer = rappels.dus.reduce((n, ligne, i) => n + (points[i]?.aConfirmer ? ligne.dette_bail.echeances : 0), 0);
  // Phase 3, lot 44 (reste du lot 39) : une nouvelle mensualité due d'un bail sous plan d'apurement reste à confirmer, mais
  // aucune relance ne suivra pendant le plan. « avant toute relance » ne se dit que si aucun bail compté n'est sous plan.
  const confirmationSousPlan = rappels.dus.some((ligne, i) => points[i]?.aConfirmer && ligne.plan_apurement_en_cours);
  const totalPrioritaire = critiques.length + loyersAConfirmer;
  const compteNeuf = patrimoine !== null && patrimoine.biens === 0 && pilotage.encaisse === 0
    && loyersMois !== null && loyersMois.attendu === 0 && !incertain;
  // Une seule liste visible et un seul compteur, sans changer les calculs ni
  // les commandes existantes de traitement des loyers et incidents.
  const tachesPrioritaires: TacheAccueil[] = critiques.map(a => ({
    cle: a.cle, type: "prioritaire", titre: a.titre, detail: a.detail,
    contexte: contexteAction(a) ?? null, lieu: contexteAction(a) ?? null,
    echeance: a.echeance ?? null, href: cible(a), geste: geste(a), nature: "demande",
  }));
  if (loyersAConfirmer > 0) tachesPrioritaires.push({
    cle: "loyers-a-confirmer", type: "loyers", titre: "Confirmer les loyers reçus",
    detail: `${loyersAConfirmer} échéance${loyersAConfirmer > 1 ? "s" : ""} à vérifier${confirmationSousPlan ? "" : " avant toute relance"}`,
    contexte: null, lieu: null, echeance: null, href: `${base}/loyers`, geste: "Vérifier les loyers", nature: "demande",
  });
  const tachesAccueil = [...tachesPrioritaires, ...taches];
  const automatisations = [
    // Audit palier 1 (P1-08) : « suspendu » tant que le superviseur n'a pas ouvert l'envoi ; ensuite, l'accord de l'espace.
    { nom: "Avis d’échéance", suspendu: !envoisOuverts.avis_echeance, active: reglages?.appels_envoi_auto },
    { nom: "Envoi des quittances", active: reglages?.quittances_envoi_auto },
    { nom: "Relances d’impayés", suspendu: !envoisOuverts.relance_loyer, active: reglages?.relances_envoi_auto },
  ];

  return <main className={`${styles.page} texte-lisible`}>
    <AccueilBienvenue jourParis={aujourdHui} prenom={prenom} base={base} lectureSeule={lectureSeule} />

    {compteNeuf && <div className={styles.demarrage}>
      <ParcoursDemarrage supabase={supabase} orgId={orgId} estProprietaire premierBien={compteNeuf} automatiqueProposeAilleurs />
    </div>}

    {(!compteNeuf || actions.length > 0 || loyersAConfirmer > 0 || lectureConsommations.taches.length > 0) && <CarteTachesProprietaire titre="À faire maintenant" limite={3}
      taches={tachesAccueil} base={base} indisponible={incertain || patrimoine === null || diagnostics === null}
      prioritesPresentes={false} chambresSansBail={patrimoine?.chambresSansBail ?? 0} />}

    {!compteNeuf && <section className={styles.indicateurs} aria-label="Votre patrimoine en bref">
      <div className={styles.indicateur}>
        <span><Banknote size={22} aria-hidden="true"/>Loyers du mois</span>
        {loyersMois === null ? <small>Montants indisponibles</small> : moisSansLoyer ? <>
          <small>Aucun loyer attendu en {nomMois}.</small>
          {arrieresConnus && <small>Des loyers de mois précédents restent à traiter.</small>}
        </> : <>
          <small>Échéances {deElide(nomMois)}</small>
          <MontantsDuLoyer montants={loyersMois} hrefDecompte={hrefDetailLoyers} compact />
          {pourcentage !== null && <div className={styles.progressionLoyer}><span role="progressbar" aria-label={`Part des échéances couvertes en ${nomMois}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcentage}><i style={{width:`${pourcentage}%`}}/></span><small>{pourcentage} %</small></div>}
        </>}
        {encaissementsDuMois === null ? <small>Encaissements du mois indisponibles</small>
          : afficherEncaissements && <small>{eur(encaissementsDuMois)} reçus ce mois-ci</small>}
        <div className="flex flex-wrap items-center gap-x-2">
          <Link href={loyersMois?.attendu ? hrefDetailLoyers : `${base}/loyers`} className="inline-flex min-h-11 items-center gap-2 text-sm underline">{loyersMois?.attendu ? "D’où vient ce total ?" : "Voir les finances"}<ArrowRight size={16} aria-hidden="true" /></Link>
          {afficherEncaissements && <InfoContextuelle libelle="Comprendre les encaissements du mois">
            Ce total comprend les règlements dont la date de paiement est dans le mois, même s’ils concernent une autre échéance.
          </InfoContextuelle>}
        </div>
      </div>
      <Link href={`${base}/parc`} className={styles.apercuPatrimoine}>
        <dl>
          <div className={styles.lignePatrimoine}>
            <dt><Building2 size={18} aria-hidden="true" />Patrimoine</dt>
            <dd>{patrimoine ? <>
              <strong><ValeurVivante valeur={patrimoine.biens}>{`${patrimoine.biens} bien${patrimoine.biens > 1 ? "s" : ""}`}</ValeurVivante></strong>
              <span aria-hidden="true">·</span>
              <span>{patrimoine.lots.length} lot{patrimoine.lots.length > 1 ? "s" : ""}</span>
            </> : "Patrimoine indisponible"}</dd>
          </div>
          <div className={styles.lignePatrimoine}>
            <dt><FileText size={18} aria-hidden="true" />Locations en cours</dt>
            <dd>{patrimoine ? <>
              <strong><ValeurVivante valeur={patrimoine.contrats}>{`${patrimoine.contrats} contrat${patrimoine.contrats > 1 ? "s" : ""}`}</ValeurVivante></strong>
              <span aria-hidden="true">·</span>
              <span>{patrimoine.lotsOccupes} lot{patrimoine.lotsOccupes > 1 ? "s occupés" : " occupé"}</span>
            </> : "Locations indisponibles"}</dd>
          </div>
        </dl>
        <ArrowRight size={18} className={styles.flecheIndicateur} aria-hidden="true" />
      </Link>
    </section>}
    {(loyersMois === null || patrimoine === null) && <p className="err" role="alert">Certains chiffres n’ont pas pu être vérifiés. Rechargez la page.</p>}

    {!compteNeuf && patrimoine?.contrats === 0 && <details className={styles.suiviPrioritaire}>
      <summary>Les étapes de ma première location</summary>
      <ParcoursDemarrage supabase={supabase} orgId={orgId} estProprietaire automatiqueProposeAilleurs />
    </details>}

    {(!compteNeuf || totalPrioritaire > 0 || incertain || lectureIncidents.indisponible) && <details className={styles.suiviPrioritaire}>
      <summary>Réception des loyers et demandes prioritaires</summary>
      <div id="suivi-prioritaire">
        {totalPrioritaire === 0 && !incertain && <p className={styles.note}>Aucun loyer à confirmer ni demande prioritaire pour le moment.</p>}
        {Object.values(erreurs).some(Boolean) && <p className="err" role="alert">Certaines demandes sont indisponibles. La liste peut être incomplète.</p>}
        {suiviIncomplet && <p className={styles.note}>Le palier de certains loyers n’a pas pu être vérifié. <Link href={`${base}/loyers`}>Voir les finances</Link></p>}
        {lectureIncidents.indisponible && <p className={styles.note}>Certaines actions rapides sont indisponibles. Vous pouvez ouvrir la fiche de l’incident.</p>}
        {listeDemandes(critiques, "Prioritaires", "priorites-titre")}
        <RappelsLoyers supabase={supabase} orgId={orgId} lectureSeule={lectureSeule} rappelsLus={rappels} />
        {(critiques.length > 0 || (actions.length > 0 && !loyersAConfirmer)) && <Link className={styles.toutesDemandes} href={`${base}/alertes`}>Voir toutes les demandes<ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
    </details>}

    {!compteNeuf && <ActionsAccueilProprietaire base={base} lots={patrimoine?.lots ?? null} lectureSeule={lectureSeule}/>}

    <SuiviEcheanciersCharges org={orgId} proprietaire base={base} rappelsSeulement niveauTitre={2} />

    <div className={styles.grille}>
      <div className={styles.principal}>
        {piloteLimite() && <InformationEnvoisProprietaire base={base} compte={userId} avisProposes={envoisOuverts.avis_echeance} relancesProposees={envoisOuverts.relance_loyer} />}
      </div>
      <aside className={styles.secondaire} aria-label="Articles et outils du propriétaire">
        <ConseilsAccueilProprietaire db={supabase} base={base}/>
      </aside>
    </div>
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
