"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ChevronRight, Inbox, MessageCircle, PenLine, Search, UsersRound, X } from "lucide-react";
import { TitreEcran } from "@/components/titre-ecran";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initiales, correspond } from "@/lib/roles-personnes";
import { avecDetenteur } from "@/lib/lien-detenteur";
import { formaterDateHeure } from "@/lib/ged";
import { NouveauMessage } from "./nouveau-message";
import styles from "./messagerie.module.css";
import { useBaseEspace } from "@/components/racine-espace-contexte";

export type FilConversation = {
  person_id: string; nom: string; prenom: string | null; dernier: string | null;
  dernier_le: string | null; dernier_auteur: "locataire" | "gerant" | null; non_lus: number;
};

export function MessagerieProprietaire({ orgId, fils, selection, conversation, assistant, erreurContacts = false, filtre, detenteur = null, logements = {}, contexte }: {
  orgId: string; fils: FilConversation[]; selection?: string; conversation?: ReactNode; assistant?: ReactNode; erreurContacts?: boolean;
  /** Les pastilles de détenteur, et celui qui est choisi : les liens de la page le gardent. */
  filtre?: ReactNode; detenteur?: { id: string; nom: string } | null;
  /** « Appartement 6, Les Tilleuls » de chaque personne qui loge chez vous, et la colonne à droite de la conversation. */
  logements?: Record<string, string>; contexte?: ReactNode;
}) {
  const [recherche, setRecherche] = useState("");
  const [nonLuesSeulement, setNonLuesSeulement] = useState(false);
  const idRecherche = useId();
  const idListe = useId();
  const base = useBaseEspace(orgId); // décision D27 : /espace chez le propriétaire direct
  const actives = fils.filter((fil) => fil.non_lus > 0);
  const nonLus = fils.reduce((total, fil) => total + fil.non_lus, 0);
  const visibles = fils.filter((fil) => (!nonLuesSeulement || fil.non_lus > 0) && correspond(recherche, fil.nom, fil.prenom, fil.dernier, logements[fil.person_id]));
  const ouverte = fils.find((fil) => fil.person_id === selection);
  return <main className={`mx-auto w-full p-4 sm:p-7 ${styles.page}`}>
    <header className={`entete-page ${styles.entete}`}>
      <div><TitreEcran rubrique="messages">Messages</TitreEcran>{nonLus > 0 && <p>{nonLus} message{nonLus > 1 ? "s" : ""} non lu{nonLus > 1 ? "s" : ""}</p>}{filtre}</div>
      {fils.length > 0 && <NouveauMessage destinataires={fils.map(f => ({ id: f.person_id, nom: f.nom, prenom: f.prenom, logement: logements[f.person_id], href: avecDetenteur(`${base}/messages?personne=${encodeURIComponent(f.person_id)}`, detenteur) }))} />}
    </header>

    {erreurContacts && <p role="alert" className="mb-3 text-sm text-destructive">Certains contacts n’ont pas pu être chargés. Vos échanges existants restent disponibles.</p>}
    <nav aria-label="Types de discussions" className="dossier-nav mb-4"><Link className="agenda-onglet-actif inline-flex items-center font-semibold" aria-current="page" href={avecDetenteur(`${base}/messages`, detenteur)}>Locataires</Link><Link className="inline-flex items-center font-semibold" href={avecDetenteur(`${base}/messages?vue=interventions`, detenteur)}>Interventions</Link></nav>

    <div className={styles.messagerie} data-selection={Boolean(ouverte)} data-vide={fils.length === 0} data-contexte={Boolean(ouverte && contexte)}>
      {fils.length > 0 && <section className={styles.annuaire} aria-label="Conversations">
        <header className={styles.enteteAnnuaire}><h2>Conversations</h2></header>
        <div className={styles.outils}>
          <div className={styles.recherche}><Search size={17} aria-hidden="true" /><Label htmlFor={idRecherche} className="sr-only">Rechercher une conversation</Label>
            <Input id={idRecherche} type="search" placeholder="Nom, logement ou message…" value={recherche} onChange={(event) => setRecherche(event.target.value)} aria-controls={idListe} />
            {recherche && <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche"><X size={15} /></button>}
          </div>
          <div className={styles.filtres} role="group" aria-label="Filtrer les conversations">
            <button type="button" aria-pressed={!nonLuesSeulement} aria-controls={idListe} onClick={() => setNonLuesSeulement(false)}>Toutes</button>
            <button type="button" aria-pressed={nonLuesSeulement} aria-controls={idListe} onClick={() => setNonLuesSeulement(true)}>Non lues{actives.length > 0 && <span>{actives.length}</span>}</button>
          </div>
        </div>
        <div id={idListe} className={styles.liste}>
          {visibles.length ? <ul>{visibles.map((fil) => <li key={fil.person_id}>
            <Link href={avecDetenteur(`${base}/messages?personne=${encodeURIComponent(fil.person_id)}`, detenteur)} prefetch={false} scroll={false}
              aria-current={ouverte?.person_id === fil.person_id ? "page" : undefined} className={styles.fil} data-non-lu={fil.non_lus > 0}>
              <span className={styles.avatar} aria-hidden="true">{initiales(fil.nom, fil.prenom)}</span>
              <span className={styles.apercuFil}><strong>{[fil.prenom, fil.nom].filter(Boolean).join(" ")}</strong>{logements[fil.person_id] && <span>{logements[fil.person_id]}</span>}<span>{fil.dernier_auteur === "gerant" ? "Vous : " : ""}{fil.dernier || "Écrire un premier message"}</span>
                {fil.dernier_le && <time dateTime={fil.dernier_le}>{formaterDateHeure(fil.dernier_le)}</time>}
              </span>
              {fil.non_lus > 0 ? <span className={styles.badgeNonLu} aria-label={`${fil.non_lus} message${fil.non_lus > 1 ? "s" : ""} non lu${fil.non_lus > 1 ? "s" : ""}`}>{fil.non_lus}</span> : <ChevronRight size={15} className={styles.chevron} aria-hidden="true" />}
            </Link>
          </li>)}</ul> : <div className={styles.listeVide} role="status"><Inbox size={28} strokeWidth={1.5} aria-hidden="true" />
            <strong>{recherche ? "Aucun résultat" : nonLuesSeulement ? "Aucune conversation non lue" : "Aucune conversation"}</strong>
            <p>{recherche ? "Essayez un autre nom ou mot-clé." : nonLuesSeulement ? "Vos conversations lues restent disponibles dans « Toutes »." : "Vos échanges apparaîtront ici après le premier message."}</p>
            {(recherche || nonLuesSeulement) && <button type="button" onClick={() => { setRecherche(""); setNonLuesSeulement(false); }}>Afficher toutes les conversations</button>}
          </div>}
        </div>
        <Link href={avecDetenteur(`${base}/personnes`, detenteur)} className={styles.annuaireLien}><UsersRound size={16} aria-hidden="true" />Personnes<ArrowRight size={14} aria-hidden="true" /></Link>
      </section>}

      <section className={styles.conversation} aria-label={ouverte ? `Conversation avec ${[ouverte.prenom, ouverte.nom].filter(Boolean).join(" ")}` : "Vos échanges"}>
        {ouverte ? <>
          <header className={styles.enteteConversation}>
            <Link href={avecDetenteur(`${base}/messages`, detenteur)} className={styles.retour} aria-label="Retour aux conversations"><ArrowLeft size={18} aria-hidden="true" /></Link>
            <span className={styles.avatar} aria-hidden="true">{initiales(ouverte.nom, ouverte.prenom)}</span>
            <div><h2>{[ouverte.prenom, ouverte.nom].filter(Boolean).join(" ")}</h2>{logements[ouverte.person_id] && <p>{logements[ouverte.person_id]}</p>}</div>
            <Link href={`${base}/personnes/${ouverte.person_id}`} prefetch={false} className={styles.ficheLien}>Voir sa fiche<ArrowRight size={14} aria-hidden="true" /></Link>
          </header>
          <div className={styles.contenuConversation}>{conversation}</div>
        </> : <div className={styles.accueilConversation}>
          <MessageCircle size={30} strokeWidth={1.4} aria-hidden="true" />
          <h2>{fils.length ? "Ouvrez une conversation" : "Aucun échange pour l’instant"}</h2>
          <p>{fils.length ? "Sélectionnez un locataire pour lire ses messages et lui répondre." : "Choisissez un locataire pour lui écrire depuis sa fiche."}</p>
          {!fils.length && <Link href={avecDetenteur(`${base}/personnes`, detenteur)} className="btn-or"><PenLine size={16} aria-hidden="true" />Nouveau message</Link>}
        </div>}
      </section>
      {ouverte && contexte}
    </div>
    {assistant && <div className={styles.assistant}>{assistant}</div>}
  </main>;
}
