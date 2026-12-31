import { listerAVenir, type SuiteAgenda } from "@/lib/agenda-a-venir";
import { dossierLisible } from "@/lib/reperes-intervention";
import { deElide } from "@/lib/elision";
import Link from "next/link";
import { avecDetenteur } from "@/lib/lien-detenteur";
import { ArrowRight, Banknote, Bell, CalendarCheck2, CalendarClock, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, Info, LogOut, MapPin, SearchCheck, Wrench } from "lucide-react";
import { TitreEcran } from "@/components/titre-ecran";
import { LienDecompteDepart } from "@/components/lien-decompte-depart";
import type { chargerAgendaGestion, RendezVousGestion } from "@/app/actions/agenda-gestion";
import { jourParis, decalerJour, TAILLE_PAGE_AGENDA } from "@/lib/agenda-gestion";
import { compteEcheances, echeancesParJour, type EcheanceAgenda, type NatureEcheance } from "@/lib/echeances-agenda";
import type { LectureRappelsAgenda } from "@/lib/rappels-agenda";
import { premier } from "@/lib/postgrest";
import { jourLong, heure, creneauTexte, STATUTS_MISSION } from "@/app/artisan/libelles";
import { EchecLecture } from "../documents/echec-lecture";
import styles from "./agenda-proprietaire.module.css";

type Agenda = Awaited<ReturnType<typeof chargerAgendaGestion>>;
const VUES = [
  { id: "mois", nom: "Calendrier", description: "Vos rendez-vous datés", icone: CalendarDays, ton: "marine" },
  { id: "a-planifier", nom: "Dates à confirmer", description: "Créneaux à convenir", icone: Clock3, ton: "or" },
  { id: "a-verifier", nom: "À vérifier", description: "Interventions à suivre", icone: SearchCheck, ton: "vert" },
] as const;
const JOURS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];

function moisLong(jour: string) {
  return new Date(`${jour}T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });
}

function RendezVous({ rendezVous: r, base }: { rendezVous: RendezVousGestion; base: string }) {
  const incident = premier(r.incident);
  if (!incident) return null;
  const lot = premier(incident.lot);
  const bien = premier(incident.bien) ?? premier(lot?.bien);
  const artisan = premier(r.artisan);
  const adresse = [bien?.address_line1, bien?.city].filter(Boolean).join(", ");
  return <Link href={`${base}/incidents/${incident.id}`} className={styles.rendezVous} data-termine={r.statut === "terminee"}>
    <span className={styles.horaire}><Clock3 size={15} aria-hidden="true" />{creneauTexte(r.debut_prevu, r.fin_prevue)}</span>
    <span className={styles.titreRendezVous}>{lot?.nom || (incident.bien_id ? "Parties communes" : "Logement du dossier")}</span>
    <span className={styles.statut}>{r.statut === "terminee" && <Check size={12} aria-hidden="true" />}{STATUTS_MISSION[r.statut] ?? "À consulter"}</span>
    <span className={styles.detailRendezVous}><Wrench size={14} aria-hidden="true" />{artisan?.raison_sociale || "Artisan du dossier"}</span>
    {adresse && <span className={styles.detailRendezVous}><MapPin size={14} aria-hidden="true" />{adresse}</span>}
    <span className={styles.ouvrir}>{dossierLisible(incident.numero)}<ArrowRight size={15} aria-hidden="true" /></span>
  </Link>;
}

/** Le nom court d'une échéance dans une case, au singulier et au pluriel. Aucun ne finit par « loyer » : suivi du numéro du
    jour d'après, il se lirait comme un montant (« Loyer 16 »). */
const NOMS_ECHEANCE: Record<NatureEcheance, [string, string]> = {
  loyer: ["Loyer appelé", "loyers"], edl: ["État des lieux", "états des lieux"], conge: ["Congé", "congés"], fin_bail: ["Fin de bail", "fins de bail"],
  limite_revision: ["Révision", "révisions"], terme_bail: ["Terme du bail", "termes de bail"], limite_conge_bailleur: ["Limite de congé", "limites de congé"], rappel: ["Rappel", "rappels"],
};
const TON_ECHEANCE: Record<NatureEcheance, "argent" | "limite" | "rendez-vous" | "bail"> = {
  loyer: "argent", edl: "rendez-vous", rappel: "rendez-vous", limite_revision: "limite", limite_conge_bailleur: "limite", conge: "bail", fin_bail: "bail", terme_bail: "bail",
};
const nomEcheance = (nature: NatureEcheance, n: number) => n > 1 ? `${n} ${NOMS_ECHEANCE[nature][1]}` : NOMS_ECHEANCE[nature][0];
function parNature(echeances: EcheanceAgenda[]) {
  const compte = new Map<NatureEcheance, number>();
  for (const e of echeances) compte.set(e.nature, (compte.get(e.nature) ?? 0) + 1);
  return [...compte];
}

const ICONES_ECHEANCE: Record<NatureEcheance, typeof Banknote> = { loyer: Banknote, edl: ClipboardCheck, conge: LogOut, fin_bail: CalendarClock, limite_revision: CalendarClock, terme_bail: CalendarClock, limite_conge_bailleur: CalendarClock, rappel: Bell };

/** Une échéance du jour (audit palier 1, P2-06) : ce qu'elle est, pour qui, où en est-on ; toute la ligne mène à l'écran concerné. */
function Echeance({ echeance: e, base }: { echeance: EcheanceAgenda; base: string }) {
  const Icone = ICONES_ECHEANCE[e.nature];
  return <li><Link href={e.href} className={styles.echeance} data-echeance={e.nature} data-a-faire={e.aFaire}>
    <span className={styles.iconeEcheance}><Icone size={17} aria-hidden="true" /></span>
    <span className={styles.texteEcheance}>
      <strong>{e.titre}</strong>
      <span>{e.detail}</span>
      {e.etat && <span className={styles.etatEcheance} data-etat-echeance>{e.etat}</span>}
    </span>
    <ArrowRight size={15} aria-hidden="true" className={styles.flecheEcheance} />
  </Link>
    <LienDecompteDepart base={base} documentId={e.decompteDocumentId} />
    {e.rattachementRappel && <Link href={e.rattachementRappel.href} className="lien-discret ml-2 mt-1 inline-block text-sm">
      {e.rattachementRappel.libelle}
    </Link>}
  </li>;
}

// Audit du 10/12 (ADM-04) : ces trois morceaux servent aussi à l'agenda de l'agence et de l'agent (page.tsx), pour
// afficher les mêmes échéances de la même façon.

/** Les échéances du jour ouvert ; rien quand il n'y en a pas. */
export function EcheancesDuJour({ echeances, base }: { echeances: EcheanceAgenda[]; base: string }) {
  if (echeances.length === 0) return null;
  return <div className={styles.echeancesDuJour} data-echeances-du-jour>
    <h3>Échéances du jour</h3>
    <ul>{echeances.map((e) => <Echeance key={e.cle} echeance={e} base={base} />)}</ul>
  </div>;
}

/** Le repère d'une case du calendrier : combien d'échéances ce jour-là (le nombre est aussi dans le nom de la case). */
export function RepereEcheances({ nombre, echeances }: { nombre: number; echeances?: EcheanceAgenda[] }) {
  if (nombre === 0) return null;
  if (echeances) {
    // Maquette du 30/12/2026 : la case nomme l'échéance (« 22 loyers », « État des lieux ») ; au-delà de deux natures, le reste se compte.
    const groupes = parNature(echeances);
    return <span className={styles.etiquettes} aria-hidden="true" data-echeances-jour={nombre}>
      {groupes.slice(0, 2).map(([nature, n]) => <span key={nature} className={styles.etiquette} data-ton={TON_ECHEANCE[nature]}>{nomEcheance(nature, n)}</span>)}
      {groupes.length > 2 && <span className={styles.autres}>+{groupes.slice(2).reduce((t, [, n]) => t + n, 0)}</span>}
      <span className={styles.nombreSeul}>{nombre}</span>
    </span>;
  }
  return <span className={styles.repereEcheances} aria-hidden="true" data-echeances-jour={nombre}><span className={styles.pointEcheance} /><span className={styles.nombreEcheances}>{nombre}<span className={styles.motEcheance}> éch.</span></span></span>;
}

/** Les échéances du mois n'ont pas pu être lues : l'écran le dit, sans compte ni fausse absence. */
export function EcheancesIllisibles() {
  return <div className={styles.echeancesIllisibles} role="status" data-echeances-illisibles>
    <p>Les échéances de ce mois (loyers, états des lieux, fins et termes des baux, dates limites de congé et de révision du loyer) n’ont pas pu être lues.</p>
    <p className="mt-1">Les rendez-vous restent affichés ; rechargez la page pour réessayer.</p>
  </div>;
}

export function RappelsIllisibles() {
  return <p className={styles.echeancesIllisibles} role="status">Les rappels de ce mois n’ont pas pu être lus. Rechargez la page pour réessayer.</p>;
}

export function AgendaProprietaire({ datesPartagees, agenda, comptesVues, base, aujourdhui, echeances = null, rappels = null, suite = null, ajout, filtre, detenteur = null }: {
  datesPartagees?: React.ReactNode;
  /** Les pastilles de détenteur, et celui qui est choisi : chaque lien de l'agenda le garde. */
  filtre?: React.ReactNode; detenteur?: { id: string } | null;
  agenda: Agenda; comptesVues: Record<string, number> | null; base: string; aujourdhui: string;
  /** Loyers, états des lieux, fins et termes des baux, congés et dates limites du mois affiché ; `null` hors du calendrier. */
  echeances?: { liste: EcheanceAgenda[]; erreur: boolean } | null;
  rappels?: LectureRappelsAgenda | null;
  /** Le mois suivant, pour « À venir » ; `null` quand on regarde un autre mois que le mois en cours. */
  suite?: SuiteAgenda | null;
  /** « Ajouter un rappel ce jour » ; absent en consultation et pour un jour passé. */
  ajout?: React.ReactNode;
}) {
  const lien = (vue: string, extra: Record<string, string> = {}) => `${base}/agenda?${new URLSearchParams({ vue, ...extra, ...(detenteur ? { detenteur: detenteur.id } : {}) })}`;
  const lienMois = (mois: string, jour?: string) => lien("mois", { mois, ...(jour ? { jour } : {}) });
  const parJour = new Map<string, RendezVousGestion[]>();
  if (agenda.vue === "mois") for (const r of agenda.lignes) {
    if (!r.debut_prevu) continue;
    const jour = jourParis(new Date(r.debut_prevu));
    parJour.set(jour, [...(parJour.get(jour) ?? []), r]);
  }
  const duJour = parJour.get(agenda.jour) ?? [];
  const echeancesLues = [...(echeances?.liste ?? []), ...(rappels?.liste ?? [])];
  const compteEcheancesLisible = echeancesLues.length > 0 || (echeances && !echeances.erreur && !rappels?.erreur);
  const echeancesDuMois = echeancesParJour(echeancesLues);
  const echeancesDuJour = echeancesDuMois.get(agenda.jour) ?? [];
  // Les prochaines dates : à partir d'aujourd'hui et jusqu'à la fin du mois prochain quand on regarde le mois en cours.
  const aVenir = listerAVenir([...echeancesLues, ...(suite?.echeances ?? [])], [...(agenda.vue === "mois" ? agenda.lignes : []), ...(suite?.rendezVous ?? [])], aujourdhui)
    .filter(({ jour }) => jour !== agenda.jour);
  const dateSelectionnee = new Date(`${agenda.jour}T12:00:00Z`);
  const joursFin = (7 - (agenda.mois.decalage + agenda.mois.jours.length) % 7) % 7;
  const moisAffiche = moisLong(agenda.mois.premier);
  const aConfirmer = comptesVues?.["a-planifier"] ?? 0;
  const vueCourante = VUES.find((vue) => vue.id === agenda.vue);

  return <main className={`mx-auto w-full p-4 sm:p-7 ${styles.page}`}>
    <header className={`entete-page ${styles.entete}`}>
      <div><TitreEcran rubrique="agenda">Agenda</TitreEcran>
        <p>{echeances ? "Vos rendez-vous et vos échéances, au même endroit." : "Vos interventions, leurs dates et les rendez-vous à venir."}</p>
        {filtre}
      </div>
      <Link href={avecDetenteur(`${base}/incidents`, detenteur)} className="btn-secondaire"><Wrench size={16} aria-hidden="true" />Voir mes incidents</Link>
    </header>

    {datesPartagees}
    <nav className={styles.vues} aria-label="Vues de l’agenda">
      {VUES.map(({ id, nom, description, icone: Icone, ton }) => {
        const compte = id === "mois" ? (agenda.vue === "mois" && !agenda.erreur ? agenda.total : null) : comptesVues?.[id];
        return <Link key={id} href={lien(id)} aria-current={agenda.vue === id ? "page" : undefined} data-ton={ton} data-attention={id !== "mois" && (compte ?? 0) > 0}>
          <span className={styles.iconeVue}><Icone size={21} aria-hidden="true" /></span>
          <span><strong>{nom}</strong><small>{description}</small></span>
          {compte != null ? <span className={styles.compteur}>{compte}</span> : id !== "mois" && <span className={styles.compteur} aria-label="Nombre indisponible">—</span>}
        </Link>;
      })}
    </nav>

    {agenda.erreur ? <EchecLecture quoi={["vos rendez-vous"]} /> : agenda.vue === "mois" ? <div className={styles.disposition}>
      <section className={styles.calendrier} aria-label={`Calendrier ${deElide(moisAffiche)}`}>
        <header className={styles.enteteMois}>
          <div><h2>{moisAffiche}</h2><p data-compte-mois>{agenda.total} rendez-vous ce mois-ci{compteEcheancesLisible ? ` · ${compteEcheances(echeancesLues.length)}` : ""}</p></div>
          <nav className={styles.navigationMois} aria-label="Changer de mois">
            <Link href={lienMois(agenda.mois.precedent.slice(0, 7))} aria-label="Mois précédent" scroll={false}><ChevronLeft size={18} aria-hidden="true" /></Link>
            <Link href={avecDetenteur(`${base}/agenda`, detenteur)} className={styles.aujourdhuiLien}>Aujourd’hui</Link>
            <Link href={lienMois(agenda.mois.suivant.slice(0, 7))} aria-label="Mois suivant" scroll={false}><ChevronRight size={18} aria-hidden="true" /></Link>
          </nav>
        </header>
        <div className={styles.grille} role="group" aria-label={`Rendez-vous ${deElide(moisAffiche)}`}>
          {JOURS.map((jour) => <span key={jour} className={styles.nomJour} aria-hidden="true">{jour}</span>)}
          {Array.from({ length: agenda.mois.decalage }, (_, i) => <span key={`avant-${i}`} className={styles.horsMois} aria-hidden="true">{Number(decalerJour(agenda.mois.premier, i - agenda.mois.decalage).slice(8))}</span>)}
          {agenda.mois.jours.map((jour, i) => {
            const rendezVous = parJour.get(jour) ?? [];
            const nb = rendezVous.length;
            const nbEcheances = echeancesDuMois.get(jour)?.length ?? 0;
            const jourActuel = jour === aujourdhui;
            return <Link key={jour} href={lienMois(agenda.mois.mois, jour)} scroll={false}
              aria-current={jour === agenda.jour ? "date" : undefined}
              aria-label={`${jourLong(`${jour}T12:00:00Z`)}${jourActuel ? ", aujourd’hui" : ""}, ${nb} rendez-vous${nbEcheances ? `, ${compteEcheances(nbEcheances)}` : ""}`}
              className={styles.jour} data-aujourdhui={jourActuel} data-weekend={(i + agenda.mois.decalage) % 7 >= 5}>
              <span className={styles.numero}>{Number(jour.slice(8))}</span>
              {nb > 0 && <span className={styles.evenement} aria-hidden="true"><span className={styles.pointEvenement} /><span className={styles.heureEvenement}>{heure(rendezVous[0].debut_prevu)}</span><span className={styles.nombreEvenements}>{nb > 1 ? `+${nb - 1}` : "1 RDV"}</span></span>}
              <RepereEcheances nombre={nbEcheances} echeances={echeancesDuMois.get(jour) ?? []} />
            </Link>;
          })}
          {Array.from({ length: joursFin }, (_, i) => <span key={`apres-${i}`} className={styles.horsMois} aria-hidden="true">{i + 1}</span>)}
        </div>
        <footer className={styles.legende}><span><i className={styles.repereAujourdhui} />Aujourd’hui</span><span><i className={styles.repereSelection} />Jour sélectionné</span><span><i className={styles.repereRendezVous} />Rendez-vous</span>{echeances && <><span><i data-ton="argent" />Loyer</span><span><i data-ton="limite" />Date limite</span><span><i data-ton="bail" />Bail</span><span><i data-ton="rendez-vous" />État des lieux, rappel</span></>}<span className={styles.fuseau}>Heure de Paris</span></footer>
        {echeances?.erreur && <EcheancesIllisibles />}
        {rappels?.erreur && <RappelsIllisibles />}
        {rappels?.erreurRattachements && <p className={styles.echeancesIllisibles} role="status">Les biens et lots liés aux rappels n’ont pas pu être lus. Rechargez la page pour réessayer.</p>}
      </section>

      <section id="rendez-vous-du-jour" className={styles.journee} aria-live="polite" aria-label={`Rendez-vous du ${jourLong(`${agenda.jour}T12:00:00Z`)}`}>
        <header className={styles.enteteJournee}>
          <span className={styles.dateBadge} aria-hidden="true"><strong>{dateSelectionnee.getUTCDate()}</strong><span>{dateSelectionnee.toLocaleDateString("fr-FR", { month: "short", timeZone: "Europe/Paris" })}</span></span>
          <div><span className={styles.surtitre}>{agenda.jour === aujourdhui ? "Aujourd’hui" : "Jour sélectionné"}</span><h2>{dateSelectionnee.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" })}</h2><p>{duJour.length} rendez-vous{echeancesDuJour.length > 0 ? ` · ${compteEcheances(echeancesDuJour.length)}` : ""}</p></div>
        </header>
        <EcheancesDuJour echeances={echeancesDuJour} base={base} />
        {duJour.length ? <div className={styles.rendezVousDuJour}>{duJour.map((r) => <RendezVous key={r.id} rendezVous={r} base={base} />)}</div> : echeancesDuJour.length > 0 ? <p className={styles.sansRendezVous}>Aucun rendez-vous d’intervention ce jour.</p> : <div className={styles.journeeVide}>
          <span className={styles.iconeVide}><CalendarCheck2 size={28} strokeWidth={1.5} aria-hidden="true" /></span>
          <h3>Aucun rendez-vous ce jour</h3>
          {aConfirmer > 0 && <Link className={styles.lienAction} href={lien("a-planifier")}>Confirmer une date<ArrowRight size={15} aria-hidden="true" /></Link>}
        </div>}
        {ajout}
        {aVenir.length > 0 && <div className={styles.aVenir}>
          <h3>{suite ? "À venir" : "À venir ce mois-ci"}</h3>
          <ul>{aVenir.map(({ cle, jour, nature, nombre, detail }) => <li key={cle}>
            <Link href={lienMois(jour.slice(0, 7), jour)} scroll={false}>
              <time dateTime={jour} data-ton={nature === "rendez-vous" ? "rendez-vous" : TON_ECHEANCE[nature]}>{new Date(`${jour}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" })}</time>
              <span><strong>{nature === "rendez-vous" ? nombre > 1 ? `${nombre} rendez-vous` : "Rendez-vous" : nomEcheance(nature, nombre)}</strong>{detail && <small>{detail}</small>}</span>
            </Link>
          </li>)}</ul>
        </div>}
        <div className={styles.conseil}><Info size={16} aria-hidden="true" /><p>Les rendez-vous apparaissent ici dès qu’un créneau est convenu dans le dossier d’incident.{echeances && " Les échéances viennent de vos baux : loyers appelés, états des lieux datés, date de fin du bail et congés enregistrés ; le terme du bail et les dates limites sont calculés comme sur la fiche du bail."}{rappels && " Les rappels datés viennent de la page À faire."}</p></div>
      </section>
    </div> : <section className={styles.suivi}>
      <header className={styles.enteteSuivi}><div><h2>{vueCourante?.nom ?? "Interventions"}</h2><p>{agenda.vue === "a-planifier" ? "Ouvrez un dossier pour suivre les propositions de créneaux et convenir d’une date." : "Le créneau est passé. Consultez le dossier pour vérifier si l’intervention est terminée."}</p></div><span className={styles.totalSuivi}>{agenda.total} intervention{agenda.total > 1 ? "s" : ""}</span></header>
      {agenda.lignes.length ? <div className={styles.listeSuivi}>{agenda.lignes.map((r) => <RendezVous key={r.id} rendezVous={r} base={base} />)}</div> : <div className={styles.suiviVide}>
        <span className={styles.iconeVide}><CalendarCheck2 size={30} strokeWidth={1.5} aria-hidden="true" /></span>
        <h3>{agenda.total > 0 ? "Aucune intervention sur cette page" : agenda.vue === "a-planifier" ? "Aucune date à confirmer" : "Aucune intervention à vérifier"}</h3>
        <p>{agenda.total > 0 ? "Retrouvez les interventions sur la première page." : "Retrouvez vos rendez-vous dans le calendrier ou poursuivez le suivi de vos incidents."}</p>
        <Link className={styles.lienAction} href={agenda.total > 0 ? lien(agenda.vue) : lien("mois")}>{agenda.total > 0 ? "Revenir à la première page" : "Revenir au calendrier"}<ArrowRight size={15} aria-hidden="true" /></Link>
      </div>}
      {(agenda.total > TAILLE_PAGE_AGENDA || agenda.page > 1) && <nav className={styles.pagination} aria-label="Pages de l’agenda">
        {agenda.page > 1 && <Link href={lien(agenda.vue, { page: String(agenda.page - 1) })}>Page précédente</Link>}<span>Page {agenda.page}</span>
        {agenda.page * TAILLE_PAGE_AGENDA < agenda.total && <Link href={lien(agenda.vue, { page: String(agenda.page + 1) })}>Page suivante</Link>}
      </nav>}
    </section>}
  </main>;
}
