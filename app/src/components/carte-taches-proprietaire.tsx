import { titreAlerteLisible } from "@/lib/reperes-intervention";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, ClipboardList, FileText, KeyRound, Wrench } from "lucide-react";
import { aujourdhuiParis, formaterDate } from "@/lib/ged";
import { dateDeReference, echeanceDeTache } from "@/lib/echeances";
import { lieuTache, regrouperTachesAccueil, type GroupeTaches, type TacheAccueil } from "@/lib/taches-accueil-proprietaire";
import styles from "./carte-taches-proprietaire.module.css";

const icones = { incident: Wrench, document: FileText, location: KeyRound, demande: ClipboardList };

export function CarteTachesProprietaire({ taches, base, indisponible, prioritesPresentes, chambresSansBail = 0, titre = "Mes tâches", introduction, limite = 5, total, lienToutes = true, compteur = true, regrouperReleves = false, logements }: {
  taches: TacheAccueil[]; base: string; indisponible: boolean; prioritesPresentes: boolean; chambresSansBail?: number;
  titre?: string; introduction?: ReactNode; limite?: number;
  /** Le chiffre de « À faire » (P-20, audit du 05/12) : le même nombre sur l'accueil et sur cette page. */
  total?: number;
  /** Sur « À faire » même, le lien vers « À faire » se tait. */
  lienToutes?: boolean;
  /** Sur « À faire », l'en-tête de la page dit déjà le chiffre (audit visuel du 15/12) : la carte ne le répète pas. */
  compteur?: boolean;
  regrouperReleves?: boolean;
  logements?: { id: string; nom: string }[];
}) {
  // Grand parc : une ligne par obligation, dépliable sur ses lots ; le compteur reste le nombre de tâches.
  const entrees = logements ? taches : regrouperTachesAccueil(taches, regrouperReleves);
  const noms = new Map(logements?.map(logement => [logement.id, logement.nom]));
  const groupesLogements = new Map<string, { nom: string; taches: TacheAccueil[] }>();
  if (logements) for (const tache of taches.slice(limite)) {
    const id = tache.logementId ?? tache.href.match(/\/lots\/([^/#?]+)/)?.[1];
    const nom = id ? noms.get(id) : undefined;
    const cle = id && nom ? id : "autres";
    const groupe = groupesLogements.get(cle) ?? { nom: nom ?? "Autres tâches", taches: [] };
    groupe.taches.push(tache);
    groupesLogements.set(cle, groupe);
  }
  // PRO-03 (audit des écrans du 05/12) : « Échéance : 26/10/2026 » en rouge ne disait le retard qu'à la couleur. La
  // tâche dit maintenant « En retard de 40 jours » ou « À faire avant le 31/12/2026 », comme la page « À faire » (P-30).
  const reference = dateDeReference(aujourdhuiParis());
  const echeance = (date: string) => {
    const e = echeanceDeTache(date.slice(0, 10), reference);
    return e && <small data-en-retard={e.enRetard}><time dateTime={date}>{e.texte}</time></small>;
  };
  // Une ligne compte ce qu'elle représente : la ligne des loyers ses échéances, celle d'un incident ses demandes (P-20).
  const poids = (tache: TacheAccueil) => tache.poids ?? 1;
  const nombre = (liste: (TacheAccueil | GroupeTaches)[]) => liste.reduce((n, e) => n + ("taches" in e ? e.taches.reduce((m, t) => m + poids(t), 0) : poids(e)), 0);
  const compte = total ?? nombre(taches);
  const lignes = (liste: (TacheAccueil | GroupeTaches)[]) => <ul className={styles.liste}>{liste.map(tache => {
    const Icone = icones[tache.nature];
    if ("taches" in tache) return <li key={tache.cle}><details className={styles.groupe}>
      <summary className={styles.tache}>
        <span className={styles.icone}><Icone size={18} aria-hidden="true" /></span>
        <span className={styles.contenu}><b>{titreAlerteLisible(tache.titre)}</b>{tache.detail && <small>{tache.detail}</small>}
          {tache.echeance && (echeanceDeTache(tache.echeance.slice(0, 10), reference)?.enRetard
            ? echeance(tache.echeance)
            : <small>Prochaine échéance : <time dateTime={tache.echeance}>{formaterDate(tache.echeance)}</time></small>)}
        </span>
        <span className={styles.geste}>Voir les {tache.unite}<ChevronDown size={16} aria-hidden="true" /></span>
      </summary>
      {/* Sans préchargement : déplier 300 lots ne doit pas lancer des dizaines de rendus de fiches (relecture TRV-09). */}
      <ul className={styles.lots}>{tache.taches.map(t => <li key={t.cle}><Link href={t.href} prefetch={false}>{lieuTache(t)}
        {!tache.detail && t.detail && <small>{t.detail}</small>}
        {t.echeance && echeance(t.echeance)}
      </Link></li>)}</ul>
    </details></li>;
    return <li key={tache.cle}><Link href={tache.href} className={styles.tache}>
      <span className={styles.icone}><Icone size={18} aria-hidden="true" /></span>
      <span className={styles.contenu}><b>{titreAlerteLisible(tache.titre)}</b>
        {(tache.contexte || tache.detail) && <small>{[tache.contexte, tache.detail].filter(Boolean).join(" · ")}</small>}
        {tache.echeance && echeance(tache.echeance)}
      </span>
      <span className={styles.geste}>{tache.geste}<ArrowRight size={16} aria-hidden="true" /></span>
    </Link></li>;
  })}</ul>;
  return <section id="taches-proprietaire" className={styles.carte} aria-labelledby="taches-proprietaire-titre" tabIndex={-1}>
    <header className={styles.entete}>
      <h2 id="taches-proprietaire-titre">{titre}{compteur && compte > 0 && <span className={styles.compteur}>{compte} tâche{compte > 1 ? "s" : ""} {indisponible ? compte > 1 ? "connues" : "connue" : "dans vos logements"}</span>}</h2>
      {lienToutes && <Link href={`${base}/alertes`}>Toutes les demandes<ArrowRight size={15} aria-hidden="true" /></Link>}
    </header>
    {introduction}
    {indisponible && <p className={styles.incomplet} role="alert">Certaines tâches n’ont pas pu être vérifiées. La liste peut être incomplète.</p>}
    {taches.length > 0 ? <>
      {lignes(entrees.slice(0, limite))}
      {entrees.length > limite && <details className={styles.suite}>
        <summary>{nombre(entrees.slice(limite)) === 1 ? "Voir l’autre tâche" : `Voir les ${nombre(entrees.slice(limite))} autres tâches`}<ChevronDown size={16} aria-hidden="true" /></summary>
        {logements ? <ul className={styles.liste}>{[...groupesLogements].map(([id, groupe]) => <li key={id}>
          <details className={styles.groupe}>
            <summary className={styles.geste}>{groupe.nom} ({nombre(groupe.taches)})<ChevronDown size={16} aria-hidden="true" /></summary>
            {lignes(groupe.taches)}
          </details>
        </li>)}</ul> : lignes(entrees.slice(limite))}
      </details>}
    </> : !indisponible && chambresSansBail === 0 && <p className={styles.calme}><Check size={18} aria-hidden="true" />{prioritesPresentes ? "Aucune autre tâche à traiter pour le moment." : "Aucune tâche détectée pour le moment."}</p>}
    {chambresSansBail > 0 && <Link className={styles.colocations} href={`${base}/parc`}>{chambresSansBail} chambre{chambresSansBail > 1 ? "s" : ""} sans bail en cours · Voir les colocations<ArrowRight size={15} aria-hidden="true" /></Link>}
  </section>;
}
