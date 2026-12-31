import { titreAlerteLisible } from "@/lib/reperes-intervention";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, ClipboardList, FileText, KeyRound, Wrench } from "lucide-react";
import { aujourdhuiParis, formaterDate } from "@/lib/ged";
import { dateDeReference, echeanceDeTache } from "@/lib/echeances";
import { lieuTache, regrouperTachesAccueil, type GroupeTaches, type TacheAccueil } from "@/lib/taches-accueil-proprietaire";
import { BoutonPlusTaches } from "./bouton-plus-taches";
import { avecDetenteur } from "@/lib/lien-detenteur";
import styles from "./carte-taches-proprietaire.module.css";

const icones = { incident: Wrench, document: FileText, location: KeyRound, demande: ClipboardList };

function presenterGroupeAccueil(groupe: GroupeTaches): { titre: string; detail: string | null; destination?: string } {
  const type = groupe.taches[0]?.type;
  const nombre = groupe.taches.length;
  if (type === "zone_tendue_a_verifier") return { titre: `${nombre} durées de préavis à vérifier`,
    detail: groupe.detail ?? "La zone tendue reste à renseigner pour ces logements.", destination: "Voir le bail" };
  if (type === "assurance") return { titre: `${nombre} attestations d’assurance non classées`,
    detail: groupe.detail, destination: "Justificatifs" };
  return groupe;
}

export function CarteTachesProprietaire({ taches, base, indisponible, prioritesPresentes, chambresSansBail = 0, titre = "Mes tâches", introduction, limite = 5, total, lienToutes = true, surAccueil = false, compteur = true, regrouperReleves = false, id = "taches-proprietaire", seuil, clesAlertes, detenteur = null }: {
  taches: TacheAccueil[]; base: string; indisponible: boolean; prioritesPresentes: boolean; chambresSansBail?: number;
  titre?: string; introduction?: ReactNode; limite?: number;
  /** Le chiffre de « À faire » (P-20, audit du 05/12) : le même nombre sur l'accueil et sur cette page. */
  total?: number;
  /** Sur « À faire » même, le lien vers « À faire » se tait. */
  lienToutes?: boolean;
  surAccueil?: boolean;
  /** Sur « À faire », l'en-tête de la page dit déjà le chiffre (audit visuel du 15/12) : la carte ne le répète pas. */
  compteur?: boolean;
  regrouperReleves?: boolean;
  /** « À faire » pose une carte par urgence : chacune a son identifiant et réunit une même obligation dès deux lots. */
  id?: string; seuil?: number;
  clesAlertes?: ReadonlySet<string>;
  /** Le détenteur choisi, gardé par le lien vers « À faire ». */
  detenteur?: { id: string } | null;
}) {
  // Grand parc : une ligne par obligation, dépliable sur ses lots ; le compteur reste le nombre de tâches.
  const entrees = regrouperTachesAccueil(taches, regrouperReleves, seuil);
  const suite = entrees.slice(limite);
  const idSuite = surAccueil && suite.length > 0 ? `${id}-suite` : undefined;
  // PRO-03 (audit des écrans du 05/12) : « Échéance : 26/10/2026 » en rouge ne disait le retard qu'à la couleur. La
  // tâche dit maintenant « En retard de 40 jours » ou « À faire avant le 31/12/2026 », comme la page « À faire » (P-30).
  const reference = dateDeReference(aujourdhuiParis());
  const echeance = (date: string) => {
    const e = echeanceDeTache(date.slice(0, 10), reference);
    return e && <small data-en-retard={e.enRetard} data-urgent={(!e.enRetard && e.jours <= 1) || undefined}><time dateTime={date}>{e.texte}</time></small>;
  };
  // Une ligne compte ce qu'elle représente : la ligne des loyers ses échéances, celle d'un incident ses demandes (P-20).
  const poids = (tache: TacheAccueil) => tache.poids ?? 1;
  const nombre = (liste: (TacheAccueil | GroupeTaches)[]) => liste.reduce((n, e) => n + ("taches" in e ? e.taches.reduce((m, t) => m + poids(t), 0) : poids(e)), 0);
  const compte = total ?? nombre(taches);
  const nombreSuite = nombre(suite);
  const estAlerte = (tache: TacheAccueil) => clesAlertes?.has(tache.cle) || undefined;
  const lignes = (liste: (TacheAccueil | GroupeTaches)[]) => <ul className={styles.liste}>{liste.map(tache => {
    const Icone = icones[tache.nature];
    if ("taches" in tache) {
      const { titre, detail, destination } = surAccueil ? presenterGroupeAccueil(tache) : { ...tache, destination: undefined };
      return <li key={tache.cle}><details className={styles.groupe} name={surAccueil ? `groupes-${id}` : undefined}>
        <summary className={styles.tache} data-signal-alerte={tache.taches.some(estAlerte) || undefined}>
          <span className={styles.icone} data-nature={tache.nature}><Icone size={18} aria-hidden="true" /></span>
          <span className={styles.contenu}><b>{titreAlerteLisible(titre)}</b>{!surAccueil && detail && <small>{detail}</small>}
            {tache.echeance && ((echeanceDeTache(tache.echeance.slice(0, 10), reference)?.jours ?? 2) <= 1
              ? echeance(tache.echeance)
              : !titre.includes(formaterDate(tache.echeance)) && <small>Prochaine échéance : <time dateTime={tache.echeance}>{formaterDate(tache.echeance)}</time></small>)}
          </span>
          <span className={styles.geste}>{!surAccueil && `Voir les ${tache.unite}`}<ChevronDown size={16} aria-hidden="true" /></span>
        </summary>
        {surAccueil && detail && <p className={styles.detailGroupe}>{detail}</p>}
        {/* Sans préchargement : déplier 300 lots ne doit pas lancer des dizaines de rendus de fiches (relecture TRV-09). */}
        <ul className={styles.lots}>{tache.taches.map(t => {
          const libelle = <>{lieuTache(t)}
            {!tache.detail && t.detail && <small>{t.detail}</small>}
            {t.echeance && echeance(t.echeance)}
          </>;
          return <li key={t.cle}><Link href={t.href} prefetch={false} data-signal-alerte={estAlerte(t)}>
            {surAccueil ? <><span>{libelle}</span><span className={styles.destinationLot}>{destination}<ArrowRight size={16} aria-hidden="true" /></span></> : libelle}
          </Link></li>;
        })}</ul>
      </details></li>;
    }
    return <li key={tache.cle}><Link href={tache.href} className={styles.tache} data-signal-alerte={estAlerte(tache)}>
      <span className={styles.icone} data-nature={tache.nature} data-type={tache.type}><Icone size={18} aria-hidden="true" /></span>
      <span className={styles.contenu}><b>{titreAlerteLisible(tache.titre)}</b>
        {(tache.contexte || tache.detail) && <small>{[tache.contexte, tache.detail].filter(Boolean).join(" · ")}</small>}
        {tache.echeance && echeance(tache.echeance)}
      </span>
      <span className={styles.geste}>{tache.geste}<ArrowRight size={16} aria-hidden="true" /></span>
    </Link></li>;
  })}</ul>;
  return <section id={id} className={surAccueil ? `${styles.carte} ${styles.carteAccueil}` : styles.carte} aria-labelledby={`${id}-titre`} tabIndex={-1}>
    <header className={styles.entete}>
      <h2 id={`${id}-titre`}>{titre}{compteur && compte > 0 && <span className={styles.compteur}>{compte} tâche{compte > 1 ? "s" : ""} {indisponible ? compte > 1 ? "connues" : "connue" : "dans vos logements"}</span>}</h2>
      {lienToutes && !surAccueil && <Link href={avecDetenteur(`${base}/alertes`, detenteur)}>Toutes les demandes<ArrowRight size={15} aria-hidden="true" /></Link>}
    </header>
    {introduction}
    {indisponible && <p className={styles.incomplet} role="alert">Certaines tâches n’ont pas pu être vérifiées. La liste peut être incomplète.</p>}
    {taches.length > 0 ? <>
      {lignes(entrees.slice(0, limite))}
      {suite.length > 0 && <details id={idSuite} className={idSuite ? styles.suiteEnPied : styles.suite}>
        {idSuite ? <>
          <summary hidden>Autres tâches</summary>
          <h3 className={styles.titreSuite}>Autres tâches à faire</h3>
        </>
          : <summary>{nombreSuite === 1 ? "Voir l’autre tâche" : `Voir les ${nombreSuite} autres tâches`}<ChevronDown size={16} aria-hidden="true" /></summary>}
        {lignes(suite)}
      </details>}
    </> : !indisponible && chambresSansBail === 0 && <p className={styles.calme}><Check size={18} aria-hidden="true" />{prioritesPresentes ? "Aucune autre tâche à traiter pour le moment." : "Aucune tâche détectée pour le moment."}</p>}
    {chambresSansBail > 0 && <Link className={styles.colocations} href={`${base}/parc`}>{chambresSansBail} chambre{chambresSansBail > 1 ? "s" : ""} sans bail en cours · Voir les colocations<ArrowRight size={15} aria-hidden="true" /></Link>}
    {idSuite && <div className={styles.pied}><BoutonPlusTaches cible={idSuite} /></div>}
  </section>;
}
