"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { ArrowRight, Check, Search, X } from "lucide-react";
import { IndicateurLien } from "@/components/ui/indicateur-lien";
import type { PointDeRegle, Ton } from "@/lib/fiche-immeuble";
import { eur } from "@/lib/ged";
import { eurCourt } from "@/lib/montant-court";
import { correspond } from "@/lib/roles-personnes";
import { lotOccupe } from "@/lib/resume-bien-proprietaire";
import type { occupationLot } from "@/lib/occupation-lot";
import commun from "@/components/liste-fiche.module.css";
import styles from "./parc-proprietaire.module.css";

// Biens et locations du propriétaire, d'après la maquette validée le 30/12/2026 : les immeubles en cartes, les lots de
// l'immeuble choisi en tableau, le lot choisi à droite, puis ce qui est en règle dans l'immeuble. L'immeuble se choisit par
// l'adresse (`?sel=bien:…`) : un lien reçu ou le bouton Retour ramènent au même endroit.

type Lecture = { texte: string; ton: Ton };
export type BailDuLot = {
  id: string; personneId: string | null; locataire: string; depuis: string | null; type: string;
  loyer: number | null; loyerDuMois: Lecture; depot: number | null; fin: string | null; reconduit: boolean; revision: Lecture | null;
};
export type LotDuParc = {
  id: string; nom: string; etat: string; type: string; href: string;
  loyer: number | null; fin: string | null; lecture: Lecture; baux: BailDuLot[];
  occupation: ReturnType<typeof occupationLot> | null;
  /** Ce qui reste à renseigner avant de louer ; null : lecture en échec, rien n'est affirmé. */
  controles: { titre: string; ancre: string; fait: boolean }[] | null;
  /** Contrat(s) en préparation : un seul s'ouvre directement, plusieurs renvoient à la fiche (audit #264, CB-03). */
  bailEnPreparation: { href: string; nombre: number } | null;
};
export type BienDuParc = {
  id: string; nom: string; ville: string; adresse: string;
  /** L'état et les locataires de TOUS ses lots : l'occupation se compte ici, la recherche lit les noms. */
  lots: { nom: string; etat: string; locataires: string[] }[];
  loyers: number | null;
  /** Détenteurs en cours de ses lots (audit des écrans du 05/12, P-08) ; null : lecture en échec. */
  detenteurs: string[] | null;
  /** Impayé échu du bien, en centimes ; null : lecture en échec (la page le dit en tête), rien n'est affirmé. */
  impaye: number | null;
};
export type ImmeubleChoisi = { id: string; nom: string; href: string; lots: LotDuParc[]; regles: PointDeRegle[] };

const FILTRES = [["tous", "Tous"], ["loues", "Loués"], ["libres", "Libres"]] as const;
type Filtre = (typeof FILTRES)[number][0];
const garder = (filtre: Filtre, etat: string) => filtre === "tous" || (filtre === "loues") === lotOccupe(etat);
const initiales = (nom: string) => nom.split(/\s+/).map(mot => mot[0]).join("").slice(0, 2).toUpperCase();
/** Au-delà de deux rangées de cartes, le tableau des lots passerait sous l'écran. */
const CARTES_VISIBLES = 8;

export function VueParcProprietaire({ base, choix = "", biens, immeuble, moisNomme }: {
  /** Le détenteur choisi, gardé d'un immeuble à l'autre (`detenteur=…&`). */
  base: string; choix?: string; biens: BienDuParc[]; immeuble: ImmeubleChoisi | null; moisNomme: string;
}) {
  const uid = useId();
  const [recherche, chercher] = useState("");
  const [tout, montrerTout] = useState(false);
  const trouves = biens.filter(b => correspond(recherche, b.nom, b.adresse, ...(b.detenteurs ?? []), ...b.lots.flatMap(l => [l.nom, ...l.locataires])));
  const coupes = tout || recherche ? trouves : trouves.filter((b, i) => i < CARTES_VISIBLES || b.id === immeuble?.id);
  return <div className={commun.page}>
    {biens.length > 4 && <div className={commun.recherche}>
      <Search size={18} aria-hidden="true" />
      <label className="sr-only" htmlFor={`${uid}-recherche`}>Rechercher un bien, un lot ou un locataire</label>
      <input id={`${uid}-recherche`} type="search" value={recherche} onChange={e => chercher(e.target.value)} placeholder="Bien, adresse, locataire…" aria-controls={`${uid}-biens`} />
      {recherche && <button type="button" aria-label="Effacer la recherche" onClick={() => chercher("")}><X size={17} aria-hidden="true" /></button>}
      <span role="status" className={recherche ? commun.trouves : "sr-only"}>{recherche ? `${trouves.length} bien${trouves.length > 1 ? "s" : ""} sur ${biens.length}` : ""}</span>
    </div>}
    <nav id={`${uid}-biens`} aria-label="Vos biens">
      {coupes.length > 0 ? <ul className={styles.immeubles}>{coupes.map(b => <li key={b.id}><CarteImmeuble href={`${base}/parc?${choix}sel=bien:${b.id}`} bien={b} choisi={b.id === immeuble?.id} /></li>)}</ul>
        : <p className={commun.vide}>Aucun bien ne correspond. <button type="button" onClick={() => chercher("")}>Afficher tous les biens</button></p>}
      {coupes.length < trouves.length && <button type="button" className={styles.tousLesBiens} onClick={() => montrerTout(true)}>{trouves.length - coupes.length === 1 ? "Voir l’autre bien" : `Voir les ${trouves.length - coupes.length} autres biens`}</button>}
    </nav>
    {immeuble && <LotsDeLImmeuble key={immeuble.id} base={base} immeuble={immeuble} moisNomme={moisNomme} />}
  </div>;
}

/** La carte d'un bien : où, à qui, combien de lots loués, combien par mois. L'impayé et le préavis se lisent en mots. */
function CarteImmeuble({ href, bien, choisi }: { href: string; bien: BienDuParc; choisi: boolean }) {
  const loues = bien.lots.filter(l => lotOccupe(l.etat)).length;
  const preavis = bien.lots.filter(l => l.etat === "preavis").length;
  const lieu = [bien.ville, bien.detenteurs?.join(" et ")].filter(Boolean).join(", ");
  return <Link href={href} scroll={false} aria-current={choisi ? "true" : undefined} className={styles.immeuble}>
    <strong>{bien.nom}<IndicateurLien /></strong>
    <small>{lieu}</small>
    {bien.lots.length > 0 ? <span className={styles.occupation}>
      <i aria-hidden="true"><i style={{ width: `${(loues / bien.lots.length) * 100}%` }} /></i>
      <b><span aria-hidden="true">{loues} / {bien.lots.length}</span><span className="sr-only">{loues} lot{loues > 1 ? "s" : ""} loué{loues > 1 ? "s" : ""} sur {bien.lots.length}</span></b>
    </span> : <span className={styles.occupation}>Aucun lot</span>}
    <span className={styles.revenu}>
      <span>{bien.loyers === null ? "Loyers non lus" : bien.loyers > 0 ? `${eurCourt(bien.loyers)} par mois` : "Aucun loyer en cours"}</span>
      {(bien.impaye ?? 0) > 0 ? <span data-ton="urgent" data-impaye>Impayé {eurCourt((bien.impaye ?? 0) / 100)}</span>
        : preavis > 0 && <span data-ton="attente" data-preavis>{bien.lots.length > 1 ? `Préavis, ${preavis} lot${preavis > 1 ? "s" : ""}` : "Préavis en cours"}</span>}
    </span>
  </Link>;
}

function LotsDeLImmeuble({ base, immeuble, moisNomme }: { base: string; immeuble: ImmeubleChoisi; moisNomme: string }) {
  const uid = useId();
  const { lots } = immeuble;
  const [filtre, filtrer] = useState<Filtre>("tous");
  // À l'arrivée : le premier lot qui demande quelque chose, sinon le premier.
  const [choisi, choisir] = useState(() => (lots.find(l => l.lecture.ton === "urgent") ?? lots.find(l => l.lecture.ton === "attente") ?? lots[0])?.id ?? null);
  const fiche = useRef<HTMLElement>(null);
  const visibles = lots.filter(l => garder(filtre, l.etat));
  // La fiche montre toujours un lot de la liste affichée : filtrer sur « Libres » ne laisse pas la fiche d'un lot loué.
  const lot = visibles.find(l => l.id === choisi) ?? visibles[0] ?? null;
  const ouvrir = (id: string) => {
    choisir(id);
    // Sous le tableau (téléphone, tablette), la fiche se choisit hors de vue : on y mène. À côté, le focus reste où il est.
    if (window.matchMedia("(max-width: 959px)").matches) requestAnimationFrame(() => {
      fiche.current?.focus({ preventScroll: true });
      fiche.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  };
  return <>
    <div className={commun.duo}>
      <section className={commun.carte} aria-labelledby={`${uid}-titre`}>
        <header className={commun.entete}>
          <h2 id={`${uid}-titre`}><Link href={immeuble.href}>{immeuble.nom}</Link></h2>
          {lots.length > 1 && <div className={commun.filtres} role="group" aria-label="Filtrer les lots">{FILTRES.map(([cle, nom]) =>
            <button key={cle} type="button" aria-pressed={filtre === cle} onClick={() => filtrer(cle)}>{nom}, {lots.filter(l => garder(cle, l.etat)).length}</button>)}</div>}
        </header>
        {lots.length === 0 ? <p className={commun.vide}>Ce bien n’a pas encore de lot. <Link href={immeuble.href}>Ouvrir sa fiche</Link></p>
          : visibles.length === 0 ? <p className={commun.vide}>{filtre === "libres" ? "Aucun lot libre dans cet immeuble." : "Aucun lot loué dans cet immeuble."}</p>
          : <table className={`${commun.tableau} ${styles.lots}`}>
            <caption className="sr-only">Lots : {immeuble.nom}. Choisir un lot affiche son détail.</caption>
            <thead><tr><th scope="col">Lot</th><th scope="col">Locataire</th><th scope="col">Loyer</th><th scope="col">Terme du bail</th><th scope="col">État</th></tr></thead>
            <tbody>{visibles.map(l => <tr key={l.id} data-choisi={l.id === lot?.id || undefined}>
              <th scope="row"><button type="button" data-lot={l.id} aria-pressed={l.id === lot?.id} aria-controls="fiche-bien" onClick={() => ouvrir(l.id)}>{l.nom}</button>{l.type && <small>{l.type}</small>}<small className={commun.quiTelephone}>{nomsLocataires(l)}</small></th>
              <td>{nomsLocataires(l)}</td>
              <td>{l.loyer === null ? "Non lu" : l.loyer > 0 ? eurCourt(l.loyer) : ""}</td>
              <td>{l.fin}</td>
              <td data-ton={l.lecture.ton}>{l.lecture.texte}</td>
            </tr>)}</tbody>
          </table>}
      </section>
      {lot && <section ref={fiche} tabIndex={-1} id="fiche-bien" className={commun.carte} aria-labelledby={`${uid}-lot`}>
        <FicheLot base={base} lot={lot} immeuble={immeuble} moisNomme={moisNomme} idTitre={`${uid}-lot`} />
      </section>}
    </div>
    {immeuble.regles.length > 0 && <section className={commun.carte} aria-labelledby={`${uid}-regles`}>
      <header className={commun.entete}><h2 id={`${uid}-regles`}>L’immeuble en règle</h2><Link href={immeuble.href} className={commun.lien}>Ouvrir la fiche de l’immeuble</Link></header>
      <ul className={styles.regles}>{immeuble.regles.map(r => <li key={r.nom} data-ton={r.ton}><b>{r.nom}</b><strong>{r.etat}</strong><span>{r.detail}</span></li>)}</ul>
    </section>}
  </>;
}

function nomsLocataires(lot: LotDuParc) {
  if (lot.baux.length === 0) return <span className={commun.aucun}>Aucun</span>;
  if (lot.baux.length === 1) return lot.baux[0].locataire;
  return `${lot.baux.length} locataires`;
}

function FicheLot({ base, lot, immeuble, moisNomme, idTitre }: { base: string; lot: LotDuParc; immeuble: ImmeubleChoisi; moisNomme: string; idTitre: string }) {
  const seul = lot.baux.length === 1 ? lot.baux[0] : null;
  const chambres = lot.occupation?.chambresPreparees ?? 0;
  return <>
    <header className={commun.enteteFiche}>
      <h2 id={idTitre}>{lot.nom}</h2>
      <Link href={lot.href} className={commun.lien}>Fiche du logement</Link>
      <p>{[lot.nom === immeuble.nom ? null : immeuble.nom, lot.type || null].filter(Boolean).join(", ")}</p>
    </header>
    {lot.baux.map(bail => <div key={bail.id} className={styles.locataire}>
      <span aria-hidden="true">{initiales(bail.locataire)}</span>
      <div><b>{bail.locataire}</b><small>{seul || !bail.fin ? (bail.depuis ? `Locataire depuis le ${bail.depuis}` : "Bail en cours") : `${bail.reconduit ? "Terme le" : "Jusqu’au"} ${bail.fin}`}</small></div>
      {bail.personneId && <Link href={`${base}/messages?personne=${bail.personneId}`} aria-label={`Écrire à ${bail.locataire}`}>Écrire</Link>}
    </div>)}
    {seul && <dl className={commun.reperes}>
      <div><dt>Loyer, charges comprises</dt><dd>{seul.loyer === null ? "Non lu" : eurCourt(seul.loyer)}</dd></div>
      <div><dt>Loyer {moisNomme}</dt><dd data-ton={seul.loyerDuMois.ton}>{seul.loyerDuMois.texte}</dd></div>
      <div><dt>Dépôt de garantie</dt><dd>{seul.depot === null ? "Non renseigné" : eurCourt(seul.depot)}</dd></div>
      <div><dt>Bail</dt><dd>{seul.type}</dd></div>
      <div><dt>{seul.reconduit ? "Terme du bail" : "Fin de bail"}</dt><dd>{!seul.fin ? "Non calculé" : seul.reconduit ? `${seul.fin}, reconduit sauf congé` : seul.fin}</dd></div>
      <div><dt>Révision du loyer</dt><dd data-ton={seul.revision?.ton}>{seul.revision?.texte ?? "Non lue"}</dd></div>
    </dl>}
    {lot.baux.length > 1 && <dl className={commun.reperes}>
      <div><dt>Loyers, charges comprises</dt><dd>{lot.loyer === null ? "Non lus" : eur(lot.loyer)}</dd></div>
      {lot.baux.map(b => <div key={b.id}><dt>{b.locataire}, loyer {moisNomme}</dt><dd data-ton={b.loyerDuMois.ton}>{b.loyerDuMois.texte}</dd></div>)}
      {chambres > 0 && <div><dt>Chambres louées</dt><dd>{lot.occupation!.chambresLouees} sur {chambres}</dd></div>}
    </dl>}
    {lot.baux.length === 0 && <>
      <p className={styles.libre} data-ton={lot.lecture.ton}><b>{lot.lecture.texte}</b>{lot.etat === "disponible" && " Ce logement peut accueillir une nouvelle location."}</p>
      {lot.controles && <><h3 className={styles.avant}>Avant de louer</h3><ul className={styles.controles}>{lot.controles.map(c => <li key={c.ancre} data-fait={c.fait}>
        <i aria-hidden="true">{c.fait && <Check size={14} />}</i><span>{c.titre}</span>
        {c.fait ? <b data-ton="bon">Fait</b> : <Link href={`${lot.href}#${c.ancre}`}>À compléter<span className="sr-only"> : {c.titre}</span></Link>}
      </li>)}</ul></>}
    </>}
    {lot.bailEnPreparation && <p className={styles.preparation}><Link href={lot.bailEnPreparation.href}>{lot.bailEnPreparation.nombre > 1 ? `${lot.bailEnPreparation.nombre} baux en préparation` : "Reprendre le bail en préparation"}<ArrowRight size={16} aria-hidden="true" /></Link></p>}
    <div className={commun.gestes}>
      {seul && <Link href={`${base}/baux/${seul.id}`}>Voir le bail</Link>}
      {seul && <Link href={`${base}/baux/${seul.id}#loyers`}>Quittances</Link>}
      {seul?.personneId && <Link href={`${base}/personnes/${seul.personneId}`}>Fiche locataire</Link>}
      {lot.baux.length > 1 && lot.baux.map(b => <Link key={b.id} href={`${base}/baux/${b.id}`}>Bail de {b.locataire}</Link>)}
      {lot.baux.length === 0 && !lot.bailEnPreparation && lot.etat === "disponible" && <Link href={`${lot.href}#contrats-lot`} data-principal>Créer une location</Link>}
    </div>
  </>;
}
